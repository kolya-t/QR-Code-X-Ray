/**
 * Damage lives on the grid of modules together with the quiet zone: side = size + 8.
 * One cell holds one operation. The scanner, the codeword counter and the canvas
 * read the same grid, so what is shown always equals what is checked.
 */
import type { Text } from '../lib/lang';
import { formatPositions, formatString, EC_LEVELS, QUIET_ZONE, type QrCode } from './encoder';

export const enum Op {
  None = 0,
  White = 1,
  Black = 2,
  Invert = 3,
}

export interface DamageLayer {
  side: number;
  cells: Uint8Array;
}

export const sideOf = (size: number) => size + QUIET_ZONE * 2;

export const emptyDamage = (size: number): DamageLayer => {
  const side = sideOf(size);
  return { side, cells: new Uint8Array(side * side) };
};

export const isClean = (d: DamageLayer) => d.cells.every((v) => v === 0);

/** The matrix of the symbol framed by the quiet zone. */
export function frameMatrix(matrix: Uint8Array, size: number): Uint8Array {
  const side = sideOf(size);
  const out = new Uint8Array(side * side);
  for (let r = 0; r < size; r++) {
    out.set(matrix.subarray(r * size, (r + 1) * size), (r + QUIET_ZONE) * side + QUIET_ZONE);
  }
  return out;
}

export function applyDamage(framed: Uint8Array, damage: DamageLayer): Uint8Array {
  const out = framed.slice();
  damage.cells.forEach((op, i) => {
    if (op === Op.White) out[i] = 0;
    else if (op === Op.Black) out[i] = 1;
    else if (op === Op.Invert) out[i] ^= 1;
  });
  return out;
}

const OPPOSITE = [Op.Invert, Op.Black, Op.White, Op.None];
/** The layer that gives the same picture with its colors swapped. Applied twice, it gives the layer back. */
export const negativeOf = (d: DamageLayer): DamageLayer => ({ side: d.side, cells: d.cells.map((op) => OPPOSITE[op]) });

/**
 * Whether the damage has turned the code into its negative: over two thirds of the cells changed color.
 * Solid paint changes about half of them, and the spare never covers a third.
 */
export function isNegative(qr: QrCode, damage: DamageLayer): boolean {
  let changed = 0;
  for (const m of qr.modules) {
    const op = damage.cells[framedIndex(qr, m)];
    if (op === Op.Invert || (op === Op.White && m.value) || (op === Op.Black && !m.value)) changed++;
  }
  return changed * 3 > qr.modules.length * 2;
}

/** Moves the damage to a symbol of another size and keeps relative coordinates. */
export function resampleDamage(d: DamageLayer, size: number): DamageLayer {
  const side = sideOf(size);
  if (d.side === side) return d;
  const oldSize = d.side - QUIET_ZONE * 2;
  const back = (v: number) => {
    const m = v - QUIET_ZONE;
    if (m < 0) return v;
    if (m >= size) return m - size + oldSize + QUIET_ZONE;
    return Math.min(oldSize - 1, Math.floor(((m + 0.5) * oldSize) / size)) + QUIET_ZONE;
  };
  const cells = new Uint8Array(side * side);
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) cells[r * side + c] = d.cells[back(r) * d.side + back(c)];
  }
  return { side, cells };
}

/**
 * Paints a disc of the brush. Coordinates are fractional modules from the corner of the quiet zone.
 * Every operation is relative to the original cell, so a second pass changes nothing, and None restores it.
 */
export function paintDisc(d: DamageLayer, x: number, y: number, diameter: number, op: Op) {
  const radius = diameter / 2;
  const { side, cells } = d;
  for (let r = Math.max(0, Math.floor(y - radius)); r <= Math.min(side - 1, Math.floor(y + radius)); r++) {
    for (let c = Math.max(0, Math.floor(x - radius)); c <= Math.min(side - 1, Math.floor(x + radius)); c++) {
      const under = Math.floor(x) === c && Math.floor(y) === r;
      if (!under && Math.hypot(c + 0.5 - x, r + 0.5 - y) > radius) continue;
      const i = r * side + c;
      cells[i] = op;
    }
  }
}

function fillRect(d: DamageLayer, row: number, col: number, height: number, width: number, op: Op) {
  for (let r = row; r < row + height; r++) {
    for (let c = col; c < col + width; c++) d.cells[(r + QUIET_ZONE) * d.side + c + QUIET_ZONE] = op;
  }
}

/* ------------------------------------------------------------------ */
/* Ready-made attacks                                                  */
/* ------------------------------------------------------------------ */

function centerRect(size: number, height: number, width: number, base = emptyDamage(size)): DamageLayer {
  const d: DamageLayer = { side: base.side, cells: base.cells.slice() };
  fillRect(d, (size - height) / 2, (size - width) / 2, height, width, Op.White);
  return d;
}

/**
 * A white cut-out in the center: a rectangle (almost a square) that damages
 * a share of codewords closest to share. The spare of a correction level is
 * measured in codewords, not in area.
 *
 * If the level withstands share in total, the cut-out must not overflow any
 * single block either: a stain hits blocks unevenly, and each has its own spare.
 */
export function cutCenter(qr: QrCode, share = 0.25): { damage: DamageLayer; width: number; height: number; bad: number } {
  const total = qr.codewords.length;
  const affordable = qr.blocks.reduce((a, b) => a + b.correctable, 0) >= share * total;
  const fits = (bad: Set<number>) => {
    if (!affordable) return true;
    const perBlock = qr.blocks.map(() => 0);
    bad.forEach((i) => perBlock[qr.codewords[i].block]++);
    return perBlock.every((n, i) => n <= qr.blocks[i].correctable);
  };
  let best = { damage: centerRect(qr.size, 1, 1), width: 1, height: 1, bad: 1 };
  // Beyond size − 14 the cut-out would touch the eyes themselves.
  for (let e = 3; e < qr.size - 14; e += 2) {
    for (const [height, width] of [[e - 2, e], [e, e]]) {
      const damage = centerRect(qr.size, height, width);
      const bad = damagedCodewords(qr, damage);
      const closer = Math.abs(bad.size - share * total) < Math.abs(best.bad - share * total);
      if (closer && fits(bad)) best = { damage, width, height, bad: bad.size };
    }
  }
  return best;
}

/** The logo stamp of the workbench: the same share of the side at any level. */
export const stampEdge = (size: number) => 2 * Math.round((size * 0.26 - 1) / 2) + 1;
export const stampLogo = (size: number, base?: DamageLayer) => centerRect(size, stampEdge(size), stampEdge(size), base);

export function paintFinder(size: number, finderId: 0 | 1 | 2, op = Op.Black): DamageLayer {
  const d = emptyDamage(size);
  fillRect(d, finderId === 2 ? size - 7 : 0, finderId === 1 ? size - 7 : 0, 7, 7, op);
  return d;
}

export function wipeFormat(size: number, copies: readonly (0 | 1)[]): DamageLayer {
  const d = emptyDamage(size);
  const positions = formatPositions(size);
  for (const copy of copies) for (const [r, c] of positions[copy]) fillRect(d, r, c, 1, 1, Op.White);
  return d;
}

export function fillQuietZone(size: number): DamageLayer {
  const d = emptyDamage(size);
  d.cells.fill(Op.Black);
  fillRect(d, 0, 0, size, size, Op.None);
  return d;
}

/* ------------------------------------------------------------------ */
/* Diagnosis                                                           */
/* ------------------------------------------------------------------ */

/** Codewords in which at least one bit is read wrong. */
export function damagedCodewords(qr: QrCode, damage: DamageLayer): Set<number> {
  const framed = frameMatrix(qr.matrix, qr.size);
  const seen = applyDamage(framed, damage);
  return wrongCodewords(qr, framed, seen);
}

const framedIndex = (qr: QrCode, m: { row: number; col: number }) => (m.row + QUIET_ZONE) * sideOf(qr.size) + m.col + QUIET_ZONE;

/** The value of a codeword as the scanner sees it under the damage, with the mask taken off. */
export function readCodeword(qr: QrCode, damage: DamageLayer, index: number): number {
  const seen = applyDamage(frameMatrix(qr.matrix, qr.size), damage);
  return qr.path.slice(index * 8, index * 8 + 8).reduce((v, i) => {
    const m = qr.modules[i];
    return (v << 1) | (seen[framedIndex(qr, m)] ^ (m.flipped ? 1 : 0));
  }, 0);
}

/** The same damage without the cells of the given codewords. */
export function healCodewords(qr: QrCode, damage: DamageLayer, codewords: readonly number[]): DamageLayer {
  const cells = damage.cells.slice();
  for (const index of codewords) for (const i of qr.path.slice(index * 8, index * 8 + 8)) cells[framedIndex(qr, qr.modules[i])] = Op.None;
  return { side: damage.side, cells };
}

/** One layer of damage on top of another. */
export function stackDamage(under: DamageLayer, over: DamageLayer): DamageLayer {
  return { side: under.side, cells: under.cells.map((op, i) => over.cells[i] || op) };
}

function wrongCodewords(qr: QrCode, framed: Uint8Array, seen: Uint8Array): Set<number> {
  const bad = new Set<number>();
  for (const m of qr.modules) {
    if (m.byteIndex < 0) continue;
    const i = framedIndex(qr, m);
    if (framed[i] !== seen[i]) bad.add(m.byteIndex);
  }
  return bad;
}

export interface Diagnosis {
  /** The colors are swapped as a whole, and everything below is counted against the negative. */
  negative: boolean;
  /** Modules whose color has changed. */
  flippedModules: number;
  /** Modules the brush went over without changing their color. */
  harmlessModules: number;
  badCodewords: Set<number>;
  badData: number;
  badEc: number;
  perBlock: { bad: number; limit: number }[];
  correctable: number;
  /** Reasons for the failure, the most likely one first. */
  causes: Cause[];
}

/** The reason in plain words and what an engineer would add to it. */
export interface Cause {
  plain: Text;
  deep: Text;
}

const FINDER_NAMES: Text[] = [
  { ru: 'левый верхний', en: 'top-left' },
  { ru: 'правый верхний', en: 'top-right' },
  { ru: 'левый нижний', en: 'bottom-left' },
];
const names = (ids: number[], lang: keyof Text) => ids.map((id) => FINDER_NAMES[id][lang]).join(', ');

const popcount = (x: number) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
};

/** Whether a finder pattern keeps the ratio 1:1:3:1:1 in three rows and three columns of its core. */
function finderIntact(at: (r: number, c: number) => number, size: number, id: number): boolean {
  const r0 = id === 2 ? size - 7 : 0;
  const c0 = id === 1 ? size - 7 : 0;
  const pattern = [0, 1, 0, 1, 1, 1, 0, 1, 0];
  let good = 0;
  for (let k = 2; k <= 4; k++) {
    if (pattern.every((v, i) => at(r0 + k, c0 - 1 + i) === v)) good++;
    if (pattern.every((v, i) => at(r0 - 1 + i, c0 + k) === v)) good++;
  }
  return good >= 4;
}

export function diagnose(qr: QrCode, painted: DamageLayer): Diagnosis {
  const negative = isNegative(qr, painted);
  const damage = negative ? negativeOf(painted) : painted;
  const { size } = qr;
  const side = sideOf(size);
  const framed = frameMatrix(qr.matrix, size);
  const seen = applyDamage(framed, damage);
  const at = (r: number, c: number) => seen[(r + QUIET_ZONE) * side + c + QUIET_ZONE];

  let flippedModules = 0;
  let harmlessModules = 0;
  damage.cells.forEach((op, i) => {
    if (!op) return;
    if (framed[i] !== seen[i]) flippedModules++;
    else harmlessModules++;
  });

  const badCodewords = wrongCodewords(qr, framed, seen);
  const perBlock = qr.blocks.map((b) => ({ bad: 0, limit: b.correctable }));
  let badData = 0;
  let badEc = 0;
  for (const i of badCodewords) {
    const cw = qr.codewords[i];
    perBlock[cw.block].bad++;
    if (cw.kind === 'data') badData++;
    else badEc++;
  }

  const causes: Cause[] = [];
  /** Order: plain words (ru, en), then the detail (ru, en). */
  const add = (ru: string, en: string, deepRu: string, deepEn: string) => causes.push({ plain: { ru, en }, deep: { ru: deepRu, en: deepEn } });

  // Quiet zone: how much of the ring 4 modules wide is filled.
  let quietDark = 0;
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const inside = r >= QUIET_ZONE && c >= QUIET_ZONE && r < side - QUIET_ZONE && c < side - QUIET_ZONE;
      if (!inside && seen[r * side + c]) quietDark++;
    }
  }
  const quietShare = quietDark / (side * side - size * size);
  if (quietShare > 0.5 && negative) {
    add(
      'Код перевёрнут, а поле вокруг осталось белым: «глаза» слились с ним, и камера их не находит. Переверни и поле.',
      'The code is flipped, but the margin around it is still white: the corner eyes blend into it, and the camera cannot find them. Flip the margin too.',
      'Негативу нужна тёмная тихая зона.',
      'A negative needs a dark quiet zone.',
    );
  } else if (quietShare > 0.5) {
    add(
      'Вокруг кода нет белой рамки: «глаза» слились с фоном, и камера их не находит.',
      'There is no white margin around the code: the corner eyes blend into the background, and the camera cannot find them.',
      'Нет тихой зоны: пропорция 1:1:3:1:1 нигде не находится.',
      'No quiet zone: the 1:1:3:1:1 ratio is nowhere to be found.',
    );
  }

  const broken = [0, 1, 2].filter((id) => !finderIntact(at, size, id));
  if (broken.length > 0 && quietShare <= 0.5) {
    const one = broken.length === 1;
    const ru = names(broken, 'ru');
    const en = names(broken, 'en');
    add(
      one
        ? `Испорчен ${ru} «глаз»: без него камера не понимает, где код и как он повёрнут.`
        : `Испорчены «глаза» (${ru}): камера не понимает, где код и как он повёрнут.`,
      one
        ? `The ${en} corner eye is ruined: without it the camera cannot tell where the code is or which way it is turned.`
        : `Corner eyes are ruined (${en}): the camera cannot tell where the code is or which way it is turned.`,
      `Целых поисковых узоров ${3 - broken.length} из 3: декодеру не к чему привязать сетку.`,
      `Finder patterns intact: ${3 - broken.length} of 3. The decoder has nothing to fit the grid to.`,
    );
  }

  // Format: a copy is readable if the nearest of the 32 strings is at most 3 bits away and correct.
  const copies = formatPositions(size).map((copy) =>
    copy.reduce((acc, [r, c], bit) => acc | (at(r, c) << bit), 0),
  );
  const distances = copies.map((bits) => popcount(bits ^ qr.formatBits));
  if (distances.every((d) => d > 3)) {
    add(
      'Стёрты обе копии служебной записи: сканер не знает, какая маска наложена на код.',
      'Both copies of the format note are gone: the scanner does not know which mask was applied.',
      `Строка формата: в копиях неверны ${distances.join(' и ')} бит из 15, а BCH исправляет до 3.`,
      `Format string: ${distances.join(' and ')} bits out of 15 are wrong in the two copies, and BCH fixes up to 3.`,
    );
  } else if (distances.some((d) => d > 3)) {
    const other = copies.find((_, i) => distances[i] > 3)!;
    const clash = EC_LEVELS.some((l) =>
      [0, 1, 2, 3, 4, 5, 6, 7].some((m) => popcount(formatString(l, m) ^ other) === 0),
    );
    if (clash) {
      add(
        'Служебная запись исказилась и указывает на другую маску.',
        'The format note got garbled and now points to a different mask.',
        'Искажённая копия совпала с другой допустимой строкой BCH.',
        'The garbled copy matches another valid BCH string.',
      );
    }
  }

  const over = perBlock.map((b, i) => ({ ...b, i })).filter((b) => b.bad > b.limit);
  if (over.length > 0) {
    const worst = over.reduce((a, b) => (b.bad - b.limit > a.bad - a.limit ? b : a));
    const single = qr.blocks.length === 1;
    const { bad, limit } = worst;
    const part = `${worst.i + 1}`;
    const total = qr.blocks.length;
    const lost = `испорчено ${bad} ${plural(bad, 'байт', 'байта', 'байт')}, а запаса хватает на ${limit}`;
    const spare = qr.blocks[worst.i].ec.length;
    add(
      single ? `Потеряно слишком много: ${lost}.` : `Потеряно слишком много: в части ${part} из ${total} ${lost}. Соседние части помочь не могут.`,
      single
        ? `Too much is lost: ${bad} bytes are damaged, and the spare bytes cover ${limit}.`
        : `Too much is lost: ${bad} bytes are damaged in part ${part} of ${total}, and its spare bytes cover ${limit}. The other parts cannot help.`,
      `Предел Рида — Соломона${single ? '' : ' для блока'}: ⌊${spare} / 2⌋ = ${limit} кодовых слов.`,
      `Reed–Solomon limit${single ? '' : ' per block'}: ⌊${spare} / 2⌋ = ${limit} codewords.`,
    );
  }

  // Patterns that are hit but not destroyed. They do not guarantee a failure,
  // so they come last and are shown only if the decoder has failed.
  let alignment = 0;
  const edges = [0, 0, 0];
  for (const m of qr.modules) {
    if (at(m.row, m.col) === m.value) continue;
    if (m.type === 'alignment') alignment++;
    else if (m.finderId >= 0) edges[m.finderId]++;
  }
  if (alignment > 0) {
    add(
      'Задет малый квадрат внизу справа: по нему сканер выравнивает сетку, и теперь она съезжает.',
      'The small square at the bottom right is damaged: the scanner aligns the grid by it, and now the grid slips.',
      `Выравнивающий узор: неверны ${alignment} ${plural(alignment, 'модуль', 'модуля', 'модулей')} из 25.`,
      `Alignment pattern: ${alignment} of 25 modules are wrong.`,
    );
  }
  const worn = [0, 1, 2].filter((id) => edges[id] > 0 && !broken.includes(id));
  if (worn.length > 0) {
    add(
      `Задет край «глаза» (${names(worn, 'ru')}): камера определяет его место неточно.`,
      `The edge of a corner eye is damaged (${names(worn, 'en')}): the camera misjudges its position.`,
      'Пропорция 1:1:3:1:1 в поисковом узоре местами сбита.',
      'The 1:1:3:1:1 ratio in the finder pattern is off in places.',
    );
  }

  return {
    negative,
    flippedModules,
    harmlessModules,
    badCodewords,
    badData,
    badEc,
    perBlock,
    correctable: perBlock.reduce((a, b) => a + b.limit, 0),
    causes,
  };
}
