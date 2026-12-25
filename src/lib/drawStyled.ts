import { emptyDamage, Op, type DamageLayer } from '../qr/damage';
import { QUIET_ZONE, type QrCode } from '../qr/encoder';

export type Shape = 'square' | 'round' | 'dot';

export interface QrStyle {
  shape: Shape;
  /** The eyes are drawn as solid rings or fall apart into the same shapes as the cells. */
  solidEyes: boolean;
  dark: string;
  light: string;
  /** The side of the logo in cells, 0 for no logo. */
  logo: number;
  image: HTMLCanvasElement | null;
}

/** File → a canvas of at most 512 pixels. Through <img>, because createImageBitmap does not open SVG. */
export async function loadLogo(file: File): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  await img.decode();
  // An SVG without width and height may have no size of its own.
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  const k = 512 / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  // If the browser forbids reading such a canvas, better to learn it here than in the scanner.
  ctx.getImageData(0, 0, 1, 1);
  return canvas;
}

/** The logo takes a whole number of cells and sits exactly in the center. */
export function logoCells(size: number, share: number): number {
  const n = Math.round(size * share);
  if (n < 2) return 0;
  return n % 2 === size % 2 ? n : n + 1;
}

/** Cells under the logo: the scanner sees something other than what is stored there. */
export function logoLayer(size: number, logo: number): DamageLayer {
  const layer = emptyDamage(size);
  const from = (size - logo) / 2 + QUIET_ZONE;
  for (let r = 0; r < logo; r++) {
    for (let c = 0; c < logo; c++) layer.cells[(from + r) * layer.side + from + c] = Op.White;
  }
  return layer;
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, e: number, round: boolean, color: string) {
  const box = (inset: number, r: number) => ctx.roundRect(x + inset * e, y + inset * e, (7 - inset * 2) * e, (7 - inset * 2) * e, round ? r * e : 0);
  ctx.fillStyle = color;
  ctx.beginPath();
  box(0, 2.2);
  box(1, 1.4);
  ctx.fill('evenodd');
  ctx.beginPath();
  box(2, 1.1);
  ctx.fill();
}

/** The fallback logo: a disc with a “play” triangle. */
function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, style: QrStyle) {
  const c = s / 2;
  ctx.fillStyle = style.dark;
  ctx.beginPath();
  ctx.arc(x + c, y + c, c, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = style.light;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.38, y + s * 0.27);
  ctx.lineTo(x + s * 0.76, y + c);
  ctx.lineTo(x + s * 0.38, y + s * 0.73);
  ctx.fill();
}

/** Draws the styled code. The frame for the scanner is made by the same function. */
export function drawStyled(ctx: CanvasRenderingContext2D, qr: QrCode, style: QrStyle, ox: number, oy: number, cell: number) {
  const { size } = qr;
  const from = (size - style.logo) / 2;
  const covered = (r: number, c: number) => r >= from && c >= from && r < size - from && c < size - from && style.logo > 0;
  const radius = style.shape === 'dot' ? 0.3 : 0.5;
  ctx.fillStyle = style.dark;
  for (const m of qr.modules) {
    if (!m.value || covered(m.row, m.col) || (m.type === 'finder' && style.solidEyes)) continue;
    const x = ox + m.col * cell;
    const y = oy + m.row * cell;
    if (style.shape === 'square') ctx.fillRect(x, y, cell, cell);
    else {
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, cell * radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (style.solidEyes) {
    for (const [r, c] of [[0, 0], [0, size - 7], [size - 7, 0]]) ring(ctx, ox + c * cell, oy + r * cell, cell, style.shape !== 'square', style.dark);
  }
  if (style.logo > 0) {
    const pad = 0.5 * cell;
    const x = ox + from * cell + pad;
    const y = oy + from * cell + pad;
    const s = style.logo * cell - pad * 2;
    if (style.image) {
      const k = Math.min(s / style.image.width, s / style.image.height);
      const w = style.image.width * k;
      const h = style.image.height * k;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(style.image, x + (s - w) / 2, y + (s - h) / 2, w, h);
    } else drawMark(ctx, x, y, s, style);
  }
}

/** Color luminance as defined by WCAG. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast between the background and the cells. Below 1 the cells are lighter than the background. */
export const contrast = (dark: string, light: string) => (luminance(light) + 0.05) / (luminance(dark) + 0.05);

const PX = 6;

/** Blur, noise and uneven light: a camera shot is never as clean as a drawing. */
function roughen(img: ImageData, seed: number) {
  const { data, width, height } = img;
  const src = new Uint8ClampedArray(data);
  let state = seed;
  const noise = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 4294967296 - 0.5;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const light = 0.82 + (0.18 * (x + y)) / (width + height);
      const n = (noise() + noise()) * 34;
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(width - 1, Math.max(0, x + dx));
            const yy = Math.min(height - 1, Math.max(0, y + dy));
            sum += src[(yy * width + xx) * 4 + k];
          }
        }
        data[(y * width + x) * 4 + k] = (sum / 9) * light + n;
      }
    }
  }
}

/** Three frames with shooting defects: a camera also looks more than once and from more than one angle. */
export function photograph(qr: QrCode, style: QrStyle): ImageData[] {
  const side = (qr.size + QUIET_ZONE * 2) * PX;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [0, 1, 2].map((turn) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = style.light;
    ctx.fillRect(0, 0, side, side);
    ctx.translate(side / 2, side / 2);
    ctx.rotate((turn * Math.PI) / 2);
    ctx.translate(-side / 2, -side / 2);
    drawStyled(ctx, qr, style, QUIET_ZONE * PX, QUIET_ZONE * PX, PX);
    const img = ctx.getImageData(0, 0, side, side);
    roughen(img, 7919 * (turn + 1));
    return img;
  });
}
