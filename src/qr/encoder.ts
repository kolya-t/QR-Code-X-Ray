/**
 * QR encoder by ISO/IEC 18004: versions 1–6, byte mode, UTF-8, levels L/M/Q/H.
 *
 * Besides the finished matrix the encoder gives a “passport” of every module:
 * which function pattern or codeword it belongs to, when the snake visited it
 * and whether the mask flipped it.
 *
 * The ECI header for UTF-8 is left out on purpose: most common generators do the
 * same, and phone cameras recognize UTF-8 by its content.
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
  /** 7 remainder modules of versions 2–6: there is room for them but no information in them. */
  | 'remainder';

export interface QrModule {
  row: number;
  col: number;
  type: ModuleType;
  /** The final color after the mask: 1 is black. */
  value: 0 | 1;
  /** The value before the mask. Equals value for function modules. */
  raw: 0 | 1;
  /** Whether the mask flipped this module. */
  flipped: boolean;
  /** Codeword number in the interleaved stream, −1 for function modules. */
  byteIndex: number;
  /** Bit inside the byte: 7 is the most significant (laid down first), 0 the least; −1 outside the stream. */
  bitIndex: number;
  /** Position on the route of the snake, −1 for function modules. */
  orderIndex: number;
  /** For finder/separator: 0 is top left, 1 top right, 2 bottom left. */
  finderId: number;
  /** For format: the copy (0 by the top left eye, 1 the split one) and the bit 14..0. */
  formatCopy: number;
  formatBit: number;
}

export type SegmentKind = 'mode' | 'length' | 'char' | 'terminator' | 'padbits' | 'pad';

/** A logical piece of the data bit stream (before it is split into blocks). */
export interface Segment {
  kind: SegmentKind;
  /** The first bit in the data stream and the length in bits. */
  start: number;
  length: number;
  bits: string;
  /** The character of the source text and its number (for kind = 'char'). */
  char?: string;
  charIndex?: number;
  /** Which UTF-8 byte of the character this is and how many there are. */
  byteInChar?: number;
  bytesInChar?: number;
}

export interface Codeword {
  /** Position in the interleaved stream: this is the order codewords go into the matrix. */
  index: number;
  kind: 'data' | 'ec';
  value: number;
  block: number;
  /** Position inside its own block. */
  indexInBlock: number;
  /** For data: byte number in the original data stream. For ec: −1. */
  dataIndex: number;
}

export interface Block {
  index: number;
  data: Uint8Array;
  ec: Uint8Array;
  /** How many codewords with unknown error positions a block fixes: ⌊EC / 2⌋. */
  correctable: number;
}

export interface PenaltyDefects {
  /** Rule 1: runs of one color, length ≥ 5. */
  runs: { row: number; col: number; length: number; vertical: boolean; score: number }[];
  /** Rule 2: 2×2 squares of one color (coordinates of the top left module). */
  squares: { row: number; col: number }[];
  /** Rule 3: the sequence 1:1:3:1:1 with a light margin of 4 modules (11 modules). */
  finderLike: { row: number; col: number; vertical: boolean }[];
  /** Rule 4: the share of black modules, 0..1. */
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
  /** The final matrix row by row, 1 is black. */
  matrix: Uint8Array;
  /** The matrix before the mask: function patterns in place, data raw. */
  rawMatrix: Uint8Array;
  rawPenalty: PenaltyReport;
  masks: MaskResult[];
  modules: QrModule[];
  /** The route of the snake: module indexes (row·size + col) in the order they are laid down. */
  path: number[];
  codewords: Codeword[];
  blocks: Block[];
  segments: Segment[];
  /** The segments index for every bit of the data stream. */
  segmentOfBit: Int16Array;
  /** 15 format bits after XOR with 0x5412. */
  formatBits: number;
  textBytes: number;
  capacityBytes: number;
}

export const MIN_VERSION = 1;
export const MAX_VERSION = 6;
export const QUIET_ZONE = 4;

/** EC codewords per block and data block lengths. ISO/IEC 18004, table 9. */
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

/** Two bits of the correction level in the format string. */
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

/** true: the mask flips module (row, col). */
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

/** How many bytes of text a version holds: minus 4 mode bits and 8 length bits. */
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

/** The 15-bit format string: 2 level bits + 3 mask bits + 10 BCH(15,5) bits, XOR 0x5412. */
export function formatString(level: EcLevel, mask: number): number {
  const data = (LEVEL_BITS[level] << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

/** Coordinates of both copies of the format string, array index = bit number (0..14). */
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
/* 1. Data bit stream                                                  */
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
/* 2. Reed–Solomon blocks and interleaving                             */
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
/* 3. Function patterns                                                */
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

  // Timing: alternating modules in row 6 and column 6. The eyes will cover the excess.
  for (let i = 0; i < size; i++) {
    put(6, i, 'timing', i % 2 === 0);
    put(i, 6, 'timing', i % 2 === 0);
  }

  // Three 7×7 finder patterns with white separators around them.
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

  // The only 5×5 alignment pattern of versions 2–6.
  if (version >= 2) {
    const center = size - 7;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        put(center + dr, center + dc, 'alignment', Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }

  // Room for two copies of the format (filled in once the mask is chosen) and the dark module.
  formatPositions(size).forEach((copy, formatCopy) =>
    copy.forEach(([r, c], formatBit) => put(r, c, 'format', false, { formatCopy, formatBit })),
  );
  put(size - 8, 8, 'dark', true);
  return grid;
}

/** The route of the snake: pairs of columns from right to left, alternating direction, column 6 skipped. */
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
/* 4. Penalty points                                                   */
/* ------------------------------------------------------------------ */

const FINDER_LIKE_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
const FINDER_LIKE_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

/**
 * Rules 1–4 (N1 = 3, N2 = 3, N3 = 40, N4 = 10).
 * Rule 3 is checked inside the symbol: 11 modules “1:1:3:1:1 + 4 light ones”
 * on either side. The quiet zone is not taken into account.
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
  // In integers: ⌊|share − 50%| / 5%⌋ · 10, without rounding errors at the boundaries.
  const n4 = Math.floor((Math.abs(dark * 2 - total) * 10) / total) * 10;
  return { n1, n2, n3, n4, total: n1 + n2 + n3 + n4, defects };
}

/* ------------------------------------------------------------------ */
/* 5. Assembly                                                         */
/* ------------------------------------------------------------------ */

export interface EncodeOptions {
  /** Forced mask 0..7. By default the mask with the lowest penalty is chosen. */
  mask?: number;
  /** The lowest version allowed. */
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

/** The piece of the data stream a module belongs to, or null (function pattern, EC, remainder). */
export function segmentIndexOf(qr: QrCode, mod: QrModule): number {
  if (mod.type !== 'data') return -1;
  const cw = qr.codewords[mod.byteIndex];
  return qr.segmentOfBit[cw.dataIndex * 8 + (7 - mod.bitIndex)];
}

/** How many bytes the largest code holds, 177×177 cells. */
export const CAPACITY: Record<EcLevel, number> = { L: 2953, M: 2331, Q: 1663, H: 1273 };
