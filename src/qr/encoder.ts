/**
 * QR-энкодер по ISO/IEC 18004: версии 1–6, байтовый режим, UTF-8, уровни L/M/Q/H.
 *
 * Помимо готовой матрицы энкодер отдаёт «паспорт» каждого модуля: к какому
 * служебному узлу или кодовому слову он относится, каким по счёту его посетила
 * змейка и был ли он перевёрнут маской.
 *
 * ECI-заголовок UTF-8 намеренно не пишется: так поступают почти все массовые
 * генераторы, а камеры телефонов определяют UTF-8 по содержимому.
 */
import { reedSolomonEncode } from './gf256';

export type EcLevel = 'L' | 'M' | 'Q' | 'H';
export const EC_LEVELS: readonly EcLevel[] = ['L', 'M', 'Q', 'H'];

export type ModuleType =
  | 'finder'
  | 'separator'
  | 'timing'
  | 'alignment'
  | 'format'
  | 'dark'
  | 'data'
  | 'ec'
  /** 7 остаточных модулей версий 2–6: место под них есть, информации в них нет. */
  | 'remainder';

export interface QrModule {
  row: number;
  col: number;
  type: ModuleType;
  /** Итоговый цвет после маски: 1 — чёрный. */
  value: 0 | 1;
  /** Значение до маски. Для служебных модулей совпадает с value. */
  raw: 0 | 1;
  /** Перевернула ли маска этот модуль. */
  flipped: boolean;
  /** Номер кодового слова в чередованном потоке, −1 для служебных модулей. */
  byteIndex: number;
  /** Разряд внутри байта: 7 — старший (укладывается первым), 0 — младший; −1 вне потока. */
  bitIndex: number;
  /** Порядковый номер на маршруте змейки, −1 для служебных модулей. */
  orderIndex: number;
  /** Для finder/separator: 0 — левый верхний, 1 — правый верхний, 2 — левый нижний. */
  finderId: number;
  /** Для format: номер копии (0 — у левого верхнего глаза, 1 — разнесённая) и разряд 14..0. */
  formatCopy: number;
  formatBit: number;
}

export type SegmentKind = 'mode' | 'length' | 'char' | 'terminator' | 'padbits' | 'pad';

/** Логический отрезок битового потока данных (до разбиения на блоки). */
export interface Segment {
  kind: SegmentKind;
  /** Первый бит в потоке данных и длина в битах. */
  start: number;
  length: number;
  bits: string;
  /** Символ исходного текста и номер символа (для kind = 'char'). */
  char?: string;
  charIndex?: number;
  /** Какой по счёту байт UTF-8 этого символа и сколько их всего. */
  byteInChar?: number;
  bytesInChar?: number;
}

export interface Codeword {
  /** Позиция в чередованном потоке — именно в этом порядке слова ложатся в матрицу. */
  index: number;
  kind: 'data' | 'ec';
  value: number;
  block: number;
  /** Позиция внутри своего блока. */
  indexInBlock: number;
  /** Для data: номер байта в исходном потоке данных. Для ec: −1. */
  dataIndex: number;
}

export interface Block {
  index: number;
  data: Uint8Array;
  ec: Uint8Array;
  /** Сколько кодовых слов с неизвестным положением ошибки чинит блок: ⌊EC / 2⌋. */
  correctable: number;
}

export interface PenaltyDefects {
  /** Правило 1: одноцветные отрезки длиной ≥ 5. */
  runs: { row: number; col: number; length: number; vertical: boolean; score: number }[];
  /** Правило 2: одноцветные квадраты 2×2 (координата левого верхнего модуля). */
  squares: { row: number; col: number }[];
  /** Правило 3: последовательность 1:1:3:1:1 со светлым полем в 4 модуля (11 модулей). */
  finderLike: { row: number; col: number; vertical: boolean }[];
  /** Правило 4: доля чёрных модулей, 0..1. */
  darkRatio: number;
}

export interface PenaltyReport {
  n1: number;
  n2: number;
  n3: number;
  n4: number;
  total: number;
  defects: PenaltyDefects;
}

export interface MaskResult {
  mask: number;
  matrix: Uint8Array;
  penalty: PenaltyReport;
}

export interface QrCode {
  text: string;
  level: EcLevel;
  version: number;
  size: number;
  mask: number;
  /** Итоговая матрица, 1 — чёрный, по строкам. */
  matrix: Uint8Array;
  /** Матрица до маски: служебные узлы на месте, данные сырые. */
  rawMatrix: Uint8Array;
  rawPenalty: PenaltyReport;
  masks: MaskResult[];
  modules: QrModule[];
  /** Маршрут змейки: индексы модулей (row·size + col) в порядке укладки. */
  path: number[];
  codewords: Codeword[];
  blocks: Block[];
  segments: Segment[];
  /** Номер отрезка segments для каждого бита потока данных. */
  segmentOfBit: Int16Array;
  /** 15 бит формата после XOR с 0x5412. */
  formatBits: number;
  textBytes: number;
  capacityBytes: number;
}

export const MIN_VERSION = 1;
export const MAX_VERSION = 6;
export const QUIET_ZONE = 4;

/** Число EC-слов на блок и длины блоков данных. ISO/IEC 18004, таблица 9. */
const EC_TABLE: Record<EcLevel, readonly { ec: number; blocks: readonly number[] }[]> = {
  L: [
    { ec: 7, blocks: [19] },
    { ec: 10, blocks: [34] },
    { ec: 15, blocks: [55] },
    { ec: 20, blocks: [80] },
    { ec: 26, blocks: [108] },
    { ec: 18, blocks: [68, 68] },
  ],
  M: [
    { ec: 10, blocks: [16] },
    { ec: 16, blocks: [28] },
    { ec: 26, blocks: [44] },
    { ec: 18, blocks: [32, 32] },
    { ec: 24, blocks: [43, 43] },
    { ec: 16, blocks: [27, 27, 27, 27] },
  ],
  Q: [
    { ec: 13, blocks: [13] },
    { ec: 22, blocks: [22] },
    { ec: 18, blocks: [17, 17] },
    { ec: 26, blocks: [24, 24] },
    { ec: 18, blocks: [15, 15, 16, 16] },
    { ec: 24, blocks: [19, 19, 19, 19] },
  ],
  H: [
    { ec: 17, blocks: [9] },
    { ec: 28, blocks: [16] },
    { ec: 22, blocks: [13, 13] },
    { ec: 16, blocks: [9, 9, 9, 9] },
    { ec: 22, blocks: [11, 11, 12, 12] },
    { ec: 28, blocks: [15, 15, 15, 15] },
  ],
};

/** Два бита уровня коррекции в строке формата. */
const LEVEL_BITS: Record<EcLevel, number> = { L: 0b01, M: 0b00, Q: 0b11, H: 0b10 };

export const MASK_FORMULAS: readonly string[] = [
  '(r + c) mod 2 = 0',
  'r mod 2 = 0',
  'c mod 3 = 0',
  '(r + c) mod 3 = 0',
  '(⌊r/2⌋ + ⌊c/3⌋) mod 2 = 0',
  '(r·c) mod 2 + (r·c) mod 3 = 0',
  '((r·c) mod 2 + (r·c) mod 3) mod 2 = 0',
  '((r + c) mod 2 + (r·c) mod 3) mod 2 = 0',
];

/** true — маска переворачивает модуль (row, col). */
export function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: throw new RangeError(`Нет маски ${mask}`);
  }
}

export class QrCapacityError extends Error {
  constructor(
    readonly bytes: number,
    readonly capacity: number,
    readonly level: EcLevel,
  ) {
    super(`${bytes} байт не помещаются: предел версии ${MAX_VERSION}-${level} — ${capacity} байт`);
    this.name = 'QrCapacityError';
  }
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** Сколько байт текста вмещает версия: минус 4 бита режима и 8 бит длины. */
export function byteCapacity(version: number, level: EcLevel): number {
  return Math.floor((sum(EC_TABLE[level][version - 1].blocks) * 8 - 12) / 8);
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

export function pickVersion(bytes: number, level: EcLevel): number | null {
  for (let v = MIN_VERSION; v <= MAX_VERSION; v++) {
    if (byteCapacity(v, level) >= bytes) return v;
  }
  return null;
}

/** 15-битная строка формата: 2 бита уровня + 3 бита маски + 10 бит BCH(15,5), XOR 0x5412. */
export function formatString(level: EcLevel, mask: number): number {
  const data = (LEVEL_BITS[level] << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

/** Координаты обеих копий строки формата, индекс массива = номер разряда (0..14). */
export function formatPositions(size: number): [row: number, col: number][][] {
  const near: [number, number][] = [];
  const split: [number, number][] = [];
  for (let bit = 0; bit < 15; bit++) {
    if (bit <= 5) near.push([bit, 8]);
    else if (bit === 6) near.push([7, 8]);
    else if (bit === 7) near.push([8, 8]);
    else if (bit === 8) near.push([8, 7]);
    else near.push([8, 14 - bit]);

    if (bit <= 7) split.push([8, size - 1 - bit]);
    else split.push([size - 15 + bit, 8]);
  }
  return [near, split];
}

/* ------------------------------------------------------------------ */
/* 1. Битовый поток данных                                             */
/* ------------------------------------------------------------------ */

function buildDataStream(text: string, dataCodewords: number) {
  const segments: Segment[] = [];
  const bits: number[] = [];
  const push = (kind: SegmentKind, value: number, length: number, extra: Partial<Segment> = {}) => {
    const start = bits.length;
    let str = '';
    for (let i = length - 1; i >= 0; i--) {
      const b = (value >> i) & 1;
      bits.push(b);
      str += b;
    }
    segments.push({ kind, start, length, bits: str, ...extra });
  };

  const bytes = utf8(text);
  push('mode', 0b0100, 4);
  push('length', bytes.length, 8);

  let charIndex = 0;
  for (const char of text) {
    const charBytes = utf8(char);
    charBytes.forEach((b, i) =>
      push('char', b, 8, { char, charIndex, byteInChar: i, bytesInChar: charBytes.length }),
    );
    charIndex++;
  }

  const totalBits = dataCodewords * 8;
  const terminator = Math.min(4, totalBits - bits.length);
  if (terminator > 0) push('terminator', 0, terminator);
  const toByte = (8 - (bits.length % 8)) % 8;
  if (toByte > 0) push('padbits', 0, toByte);
  for (let i = 0; bits.length < totalBits; i++) push('pad', i % 2 === 0 ? 0xec : 0x11, 8);

  const data = new Uint8Array(dataCodewords);
  bits.forEach((b, i) => {
    if (b) data[i >> 3] |= 0x80 >> (i & 7);
  });
  const segmentOfBit = new Int16Array(totalBits);
  segments.forEach((s, si) => segmentOfBit.fill(si, s.start, s.start + s.length));
  return { segments, data, segmentOfBit, textBytes: bytes.length };
}

/* ------------------------------------------------------------------ */
/* 2. Блоки Рида — Соломона и чередование                              */
/* ------------------------------------------------------------------ */

function buildCodewords(data: Uint8Array, version: number, level: EcLevel) {
  const spec = EC_TABLE[level][version - 1];
  const blocks: Block[] = [];
  const offsets: number[] = [];
  let offset = 0;
  spec.blocks.forEach((length, index) => {
    const chunk = data.slice(offset, offset + length);
    offsets.push(offset);
    blocks.push({
      index,
      data: chunk,
      ec: reedSolomonEncode(chunk, spec.ec),
      correctable: Math.floor(spec.ec / 2),
    });
    offset += length;
  });

  const codewords: Codeword[] = [];
  const longest = Math.max(...spec.blocks);
  for (let i = 0; i < longest; i++) {
    for (const b of blocks) {
      if (i < b.data.length) {
        codewords.push({
          index: codewords.length, kind: 'data', value: b.data[i],
          block: b.index, indexInBlock: i, dataIndex: offsets[b.index] + i,
        });
      }
    }
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const b of blocks) {
      codewords.push({
        index: codewords.length, kind: 'ec', value: b.ec[i],
        block: b.index, indexInBlock: b.data.length + i, dataIndex: -1,
      });
    }
  }
  return { blocks, codewords };
}

/* ------------------------------------------------------------------ */
/* 3. Служебные узлы                                                   */
/* ------------------------------------------------------------------ */

function buildFunctionPatterns(size: number, version: number): (QrModule | null)[] {
  const grid: (QrModule | null)[] = new Array(size * size).fill(null);
  const put = (row: number, col: number, type: ModuleType, dark: boolean, extra: Partial<QrModule> = {}) => {
    const v = dark ? 1 : 0;
    grid[row * size + col] = {
      row, col, type, value: v, raw: v, flipped: false,
      byteIndex: -1, bitIndex: -1, orderIndex: -1, finderId: -1, formatCopy: -1, formatBit: -1,
      ...extra,
    };
  };

  // Синхронизация: чередование в строке 6 и столбце 6. Глаза перекроют лишнее.
  for (let i = 0; i < size; i++) {
    put(6, i, 'timing', i % 2 === 0);
    put(i, 6, 'timing', i % 2 === 0);
  }

  // Три поисковых квадрата 7×7 и белые разделители вокруг них.
  const origins: [number, number][] = [[0, 0], [0, size - 7], [size - 7, 0]];
  origins.forEach(([r0, c0], finderId) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        if (ring === 4) put(r, c, 'separator', false, { finderId });
        else put(r, c, 'finder', ring !== 2, { finderId });
      }
    }
  });

  // Единственный выравнивающий узел 5×5 версий 2–6.
  if (version >= 2) {
    const center = size - 7;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        put(center + dr, center + dc, 'alignment', Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }

  // Место под две копии формата (значения впишем после выбора маски) и тёмный модуль.
  formatPositions(size).forEach((copy, formatCopy) =>
    copy.forEach(([r, c], formatBit) => put(r, c, 'format', false, { formatCopy, formatBit })),
  );
  put(size - 8, 8, 'dark', true);
  return grid;
}

/** Маршрут змейки: пары столбцов справа налево, направление чередуется, столбец 6 пропущен. */
function snakePath(size: number, occupied: (i: number) => boolean): number[] {
  const path: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const col of [right, right - 1]) {
        const i = row * size + col;
        if (!occupied(i)) path.push(i);
      }
    }
    upward = !upward;
  }
  return path;
}

/* ------------------------------------------------------------------ */
/* 4. Штрафные баллы                                                   */
/* ------------------------------------------------------------------ */

const FINDER_LIKE_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
const FINDER_LIKE_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

/**
 * Правила 1–4 (N1 = 3, N2 = 3, N3 = 40, N4 = 10).
 * Правило 3 проверяется внутри символа: 11 модулей «1:1:3:1:1 + 4 светлых»
 * с любой стороны. Тихая зона в расчёт не берётся.
 */
export function computePenalty(m: Uint8Array, size: number): PenaltyReport {
  const defects: PenaltyDefects = { runs: [], squares: [], finderLike: [], darkRatio: 0 };
  let n1 = 0;

  for (const vertical of [false, true]) {
    const at = (line: number, pos: number) => (vertical ? m[pos * size + line] : m[line * size + pos]);
    for (let line = 0; line < size; line++) {
      let start = 0;
      for (let pos = 1; pos <= size; pos++) {
        if (pos < size && at(line, pos) === at(line, start)) continue;
        const length = pos - start;
        if (length >= 5) {
          const score = 3 + (length - 5);
          n1 += score;
          defects.runs.push({
            row: vertical ? start : line, col: vertical ? line : start, length, vertical, score,
          });
        }
        start = pos;
      }
      for (let pos = 0; pos + 11 <= size; pos++) {
        const matches = (p: number[]) => p.every((v, k) => at(line, pos + k) === v);
        if (matches(FINDER_LIKE_A) || matches(FINDER_LIKE_B)) {
          defects.finderLike.push({ row: vertical ? pos : line, col: vertical ? line : pos, vertical });
        }
      }
    }
  }

  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = m[r * size + c];
      dark += v;
      if (
        r + 1 < size && c + 1 < size &&
        v === m[r * size + c + 1] && v === m[(r + 1) * size + c] && v === m[(r + 1) * size + c + 1]
      ) {
        defects.squares.push({ row: r, col: c });
      }
    }
  }

  const total = size * size;
  defects.darkRatio = dark / total;
  const n2 = defects.squares.length * 3;
  const n3 = defects.finderLike.length * 40;
  // Целочисленно: ⌊|доля − 50 %| / 5 %⌋ · 10, без ошибок округления на границах.
  const n4 = Math.floor((Math.abs(dark * 2 - total) * 10) / total) * 10;
  return { n1, n2, n3, n4, total: n1 + n2 + n3 + n4, defects };
}

/* ------------------------------------------------------------------ */
/* 5. Сборка                                                           */
/* ------------------------------------------------------------------ */

export interface EncodeOptions {
  /** Принудительная маска 0..7. По умолчанию выбирается маска с наименьшим штрафом. */
  mask?: number;
  /** Нижняя граница версии. */
  minVersion?: number;
}

export function encodeQr(text: string, level: EcLevel, options: EncodeOptions = {}): QrCode {
  const byteLength = utf8(text).length;
  const fit = pickVersion(byteLength, level);
  if (fit === null) throw new QrCapacityError(byteLength, byteCapacity(MAX_VERSION, level), level);
  const version = Math.max(fit, options.minVersion ?? MIN_VERSION);
  const size = 17 + 4 * version;

  const dataCodewords = sum(EC_TABLE[level][version - 1].blocks);
  const { segments, data, segmentOfBit, textBytes } = buildDataStream(text, dataCodewords);
  const { blocks, codewords } = buildCodewords(data, version, level);

  const grid = buildFunctionPatterns(size, version);
  const path = snakePath(size, (i) => grid[i] !== null);
  path.forEach((i, order) => {
    const cw = codewords[order >> 3] as Codeword | undefined;
    const bitIndex = 7 - (order & 7);
    const bit = (cw ? (cw.value >> bitIndex) & 1 : 0) as 0 | 1;
    grid[i] = {
      row: Math.floor(i / size), col: i % size,
      type: cw ? cw.kind : 'remainder',
      value: bit, raw: bit, flipped: false,
      byteIndex: cw ? cw.index : -1,
      bitIndex: cw ? bitIndex : -1,
      orderIndex: order,
      finderId: -1, formatCopy: -1, formatBit: -1,
    };
  });
  const modules = grid as QrModule[];

  const render = (mask: number | null, formatMask: number): Uint8Array => {
    const bits = formatString(level, formatMask);
    const out = new Uint8Array(size * size);
    modules.forEach((mod, i) => {
      if (mod.type === 'format') out[i] = (bits >> mod.formatBit) & 1;
      else if (mod.orderIndex >= 0 && mask !== null && maskBit(mask, mod.row, mod.col)) out[i] = mod.raw ^ 1;
      else out[i] = mod.raw;
    });
    return out;
  };

  const masks: MaskResult[] = [];
  for (let mask = 0; mask < 8; mask++) {
    const matrix = render(mask, mask);
    masks.push({ mask, matrix, penalty: computePenalty(matrix, size) });
  }
  const mask =
    options.mask ?? masks.reduce((best, m) => (m.penalty.total < best.penalty.total ? m : best)).mask;

  const matrix = masks[mask].matrix;
  const rawMatrix = render(null, mask);
  modules.forEach((mod, i) => {
    mod.value = matrix[i] as 0 | 1;
    if (mod.orderIndex >= 0) mod.flipped = maskBit(mask, mod.row, mod.col);
    else mod.raw = mod.value;
  });

  return {
    text, level, version, size, mask, matrix, rawMatrix,
    rawPenalty: computePenalty(rawMatrix, size),
    masks, modules, path, codewords, blocks, segments, segmentOfBit,
    formatBits: formatString(level, mask),
    textBytes,
    capacityBytes: byteCapacity(version, level),
  };
}

/** Отрезок потока данных, которому принадлежит модуль, или null (служебный, EC, остаток). */
export function segmentIndexOf(qr: QrCode, mod: QrModule): number {
  if (mod.type !== 'data') return -1;
  const cw = qr.codewords[mod.byteIndex];
  return qr.segmentOfBit[cw.dataIndex * 8 + (7 - mod.bitIndex)];
}

/** Сколько байт вмещает самый большой код, 177×177 клеток. */
export const CAPACITY: Record<EcLevel, number> = { L: 2953, M: 2331, Q: 1663, H: 1273 };
