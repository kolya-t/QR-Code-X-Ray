import { applyDamage, frameMatrix, isNegative, negativeOf, type DamageLayer } from '../qr/damage';
import { QUIET_ZONE, type QrCode } from '../qr/encoder';
import { DAMAGE, INK, mix, WHITE, xrayColor } from './palette';

/** Ties the grid of modules to the canvas: a module side is a whole number of physical pixels. */
export interface Geometry {
  cell: number;
  /** The top left corner of the symbol, quiet zone excluded. */
  ox: number;
  oy: number;
}

export function geometry(width: number, height: number, size: number, dpr: number, quiet = QUIET_ZONE): Geometry {
  const side = size + quiet * 2;
  const cell = Math.max(1, Math.floor((Math.min(width, height) * dpr) / side)) / dpr;
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  return {
    cell,
    ox: snap((width - cell * side) / 2 + quiet * cell),
    oy: snap((height - cell * side) / 2 + quiet * cell),
  };
}

export type Ctx = CanvasRenderingContext2D;

export function fillCell(ctx: Ctx, g: Geometry, row: number, col: number, color: string, inset = 0) {
  ctx.fillStyle = color;
  ctx.fillRect(g.ox + col * g.cell + inset, g.oy + row * g.cell + inset, g.cell - inset * 2, g.cell - inset * 2);
}

/** A black and white matrix without a margin, for thumbnails. */
export function drawPlain(ctx: Ctx, g: Geometry, matrix: Uint8Array, size: number, color = INK) {
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (matrix[r * size + c]) fillCell(ctx, g, r, c, color);
  }
}

/** An outline around a group of modules: only the outer edges are drawn. */
export function strokeGroup(ctx: Ctx, g: Geometry, size: number, group: Iterable<number>, color: string, width: number) {
  const set = group instanceof Set ? (group as Set<number>) : new Set(group);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const i of set) {
    const r = Math.floor(i / size);
    const c = i % size;
    const x = g.ox + c * g.cell;
    const y = g.oy + r * g.cell;
    const e = g.cell;
    if (!set.has(i - size)) { ctx.moveTo(x, y); ctx.lineTo(x + e, y); }
    if (!set.has(i + size)) { ctx.moveTo(x, y + e); ctx.lineTo(x + e, y + e); }
    if (c === 0 || !set.has(i - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + e); }
    if (c === size - 1 || !set.has(i + 1)) { ctx.moveTo(x + e, y); ctx.lineTo(x + e, y + e); }
  }
  ctx.stroke();
}

export interface SymbolStyle {
  xray: boolean;
  /** Black and white without a single damage mark. */
  unmarked?: boolean;
  damage: DamageLayer;
  highlight?: readonly number[];
  secondary?: readonly number[];
  /** Dim everything except the highlighted group. */
  dim?: boolean;
}

/** The symbol with its quiet zone and damage. */
export function drawSymbol(ctx: Ctx, g: Geometry, qr: QrCode, style: SymbolStyle) {
  const { size } = qr;
  // In a negative the damaged cells are the ones that differ from the negative.
  const negative = isNegative(qr, style.damage);
  const { side, cells } = negative ? negativeOf(style.damage) : style.damage;
  const framed = frameMatrix(qr.matrix, size);
  const seen = applyDamage(framed, style.damage);
  const lit = new Set(style.highlight);
  style.secondary?.forEach((i) => lit.add(i));

  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const i = r * side + c;
      const row = r - QUIET_ZONE;
      const col = c - QUIET_ZONE;
      const inside = row >= 0 && col >= 0 && row < size && col < size;
      const dark = seen[i] === 1;
      if (style.unmarked) {
        if (dark) fillCell(ctx, g, row, col, '#000000');
        continue;
      }
      const flipped = (seen[i] !== framed[i]) !== negative;
      let color: string | null = null;
      if (flipped) color = dark ? INK : WHITE;
      else if (inside && style.xray && !cells[i]) color = xrayColor(qr.modules[row * size + col].type, dark);
      else if (dark) color = INK;
      if (color && style.dim && !(inside && lit.has(row * size + col))) color = mix(color, WHITE, 0.62);
      if (color) fillCell(ctx, g, row, col, color);
      if (cells[i]) {
// A red frame is a damaged cell, and inside it looks the way the scanner sees it. A phone camera
        // takes solid red on black for light. A dot in the corner: painted in the color it already had.
        const x = g.ox + col * g.cell;
        const y = g.oy + row * g.cell;
        if (flipped) {
          // On white the frame is thinner and lighter, otherwise it gives an erased cell its darkness back.
          const w = Math.max(1, g.cell * (dark ? 0.11 : 0.07));
          ctx.strokeStyle = dark ? DAMAGE : mix(DAMAGE, WHITE, 0.35);
          ctx.lineWidth = w;
          ctx.strokeRect(x + w, y + w, g.cell - w * 2, g.cell - w * 2);
        } else if (inside) {
          const d = Math.max(1.5, g.cell * 0.2);
          ctx.fillStyle = dark ? '#E9A9A9' : '#D98C8C';
          ctx.fillRect(x + g.cell * 0.1, y + g.cell * 0.1, d, d);
        }
      }
    }
  }

  if (!style.unmarked) {
    if (style.secondary?.length) strokeGroup(ctx, g, size, style.secondary, INK, 1);
    if (style.highlight?.length) strokeGroup(ctx, g, size, style.highlight, INK, Math.max(2, g.cell * 0.16));
  }
}
