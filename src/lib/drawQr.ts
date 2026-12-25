import { applyDamage, frameMatrix, type DamageLayer } from '../qr/damage';
import { QUIET_ZONE, type QrCode } from '../qr/encoder';
import { DAMAGE, INK, mix, WHITE, xrayColor } from './palette';

/** Привязка сетки модулей к холсту: сторона модуля — целое число физических пикселей. */
export interface Geometry {
  cell: number;
  /** Левый верхний угол символа (уже без тихой зоны). */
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

/** Чёрно-белая матрица без рамки — для миниатюр. */
export function drawPlain(ctx: Ctx, g: Geometry, matrix: Uint8Array, size: number, color = INK) {
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (matrix[r * size + c]) fillCell(ctx, g, r, c, color);
  }
}

/** Контур вокруг группы модулей: рисуются только внешние рёбра. */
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
  /** Чистый контраст без единой пометки: только то, что увидит камера. */
  camera: boolean;
  damage: DamageLayer;
  highlight?: readonly number[];
  secondary?: readonly number[];
  /** Приглушить всё, кроме выделенной группы. */
  dim?: boolean;
}

/** Символ вместе с тихой зоной и повреждениями. */
export function drawSymbol(ctx: Ctx, g: Geometry, qr: QrCode, style: SymbolStyle) {
  const { size } = qr;
  const { side, cells } = style.damage;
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
      if (style.camera) {
        if (dark) fillCell(ctx, g, row, col, '#000000');
        continue;
      }
      const flipped = seen[i] !== framed[i];
      let color: string | null = null;
      if (flipped) color = dark ? DAMAGE : WHITE;
      else if (inside && style.xray && !cells[i]) color = xrayColor(qr.modules[row * size + col].type, dark);
      else if (dark) color = INK;
      if (color && style.dim && !(inside && lit.has(row * size + col))) color = mix(color, WHITE, 0.62);
      if (color) fillCell(ctx, g, row, col, color);
      if (cells[i] && !(flipped && dark)) {
        // Стёртый чёрный модуль — красная рамка; закрашенный «в свой цвет» — точка: вреда нет.
        const x = g.ox + col * g.cell;
        const y = g.oy + row * g.cell;
        if (flipped) {
          const w = Math.max(1, g.cell * 0.11);
          ctx.strokeStyle = DAMAGE;
          ctx.lineWidth = w;
          ctx.strokeRect(x + w, y + w, g.cell - w * 2, g.cell - w * 2);
        } else if (inside) {
          const d = Math.max(1.5, g.cell * 0.18);
          ctx.fillStyle = dark ? '#E9A9A9' : '#D98C8C';
          ctx.fillRect(x + (g.cell - d) / 2, y + (g.cell - d) / 2, d, d);
        }
      }
    }
  }

  if (!style.camera) {
    if (style.secondary?.length) strokeGroup(ctx, g, size, style.secondary, INK, 1);
    if (style.highlight?.length) strokeGroup(ctx, g, size, style.highlight, INK, Math.max(2, g.cell * 0.16));
  }
}
