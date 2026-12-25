/**
 * Data Matrix ECC 200, 14×14 symbol: the code from cans and medicine, compared
 * with QR in section 01. It does only what is needed there: digits, one size,
 * 8 data bytes and 10 Reed–Solomon bytes.
 */

export const DM_SIZE = 14;
const INNER = DM_SIZE - 2;
const DATA_BYTES = 8;
const EC_BYTES = 10;

export interface DmCell {
  dark: boolean;
  /** frame is the solid sides, ticks the dashed ones. */
  kind: 'frame' | 'ticks' | 'data' | 'ec' | 'fill';
}

/** Multiplication in GF(256) with the polynomial 0x12D: QR uses another one, 0x11D. */
function mul(a: number, b: number): number {
  let r = 0;
  for (let x = a, y = b; y; y >>= 1) {
    if (y & 1) r ^= x;
    x = (x << 1) ^ (x & 0x80 ? 0x12d : 0);
  }
  return r;
}

function ecBytes(data: number[]): number[] {
  // Generator polynomial with roots α¹…α¹⁰, leading coefficient first.
  let gen = [1];
  for (let i = 0, root = 2; i < EC_BYTES; i++, root = mul(root, 2)) {
    gen = [...gen, 0].map((c, k) => c ^ (k ? mul(gen[k - 1], root) : 0));
  }
  const rest = new Array<number>(EC_BYTES).fill(0);
  for (const d of data) {
    const f = d ^ rest[0];
    for (let k = 0; k < EC_BYTES; k++) rest[k] = (rest[k + 1] ?? 0) ^ mul(gen[k + 1], f);
  }
  return rest;
}

/** Pairs of digits take a byte each: the number + 130. The rest is filled with byte 129. */
export function dmCodewords(digits: string): number[] {
  const data: number[] = [];
  for (let i = 0; i < digits.length; ) {
    if (i + 1 < digits.length) {
      data.push(130 + Number(digits.slice(i, i + 2)));
      i += 2;
    } else data.push(digits.charCodeAt(i++) + 1);
  }
  if (data.length > DATA_BYTES) throw new RangeError('Data Matrix 14×14: не больше 16 цифр');
  for (let first = true; data.length < DATA_BYTES; first = false) {
    const position = data.length + 1;
    const pad = 129 + ((149 * position) % 253) + 1;
    data.push(first ? 129 : pad > 254 ? pad - 254 : pad);
  }
  return [...data, ...ecBytes(data)];
}

/** Placement by the standard: each byte is a shape of 8 cells, and shapes go along diagonals. */
function placement(): Int16Array {
  const n = INNER;
  const map = new Int16Array(n * n).fill(-1);
  const put = (row: number, col: number, bit: number) => {
    let r = row;
    let c = col;
    if (r < 0) { r += n; c += 4 - ((n + 4) % 8); }
    if (c < 0) { c += n; r += 4 - ((n + 4) % 8); }
    map[r * n + c] = bit;
  };
  let byte = 0;
  const shape = (cells: [number, number][]) => {
    cells.forEach(([r, c], k) => put(r, c, byte * 8 + k));
    byte++;
  };
  const utah = (r: number, c: number) =>
    shape([[r - 2, c - 2], [r - 2, c - 1], [r - 1, c - 2], [r - 1, c - 1], [r - 1, c], [r, c - 2], [r, c - 1], [r, c]]);

  let r = 4;
  let c = 0;
  do {
    // The corner shape that occurs at this size.
    if (r === n && c === 0) shape([[n - 1, 0], [n - 1, 1], [n - 1, 2], [0, n - 2], [0, n - 1], [1, n - 1], [2, n - 1], [3, n - 1]]);
    do {
      if (r < n && c >= 0 && map[r * n + c] < 0) utah(r, c);
      r -= 2;
      c += 2;
    } while (r >= 0 && c < n);
    r += 1;
    c += 3;
    do {
      if (r >= 0 && c < n && map[r * n + c] < 0) utah(r, c);
      r += 2;
      c -= 2;
    } while (r < n && c >= 0);
    r += 3;
    c += 1;
  } while (r < n || c < n);
  return map;
}

export function encodeDataMatrix(digits: string): DmCell[] {
  const words = dmCodewords(digits);
  const map = placement();
  return Array.from({ length: DM_SIZE * DM_SIZE }, (_, i): DmCell => {
    const row = Math.floor(i / DM_SIZE);
    const col = i % DM_SIZE;
    if (col === 0 || row === DM_SIZE - 1) return { dark: true, kind: 'frame' };
    if (row === 0) return { dark: col % 2 === 0, kind: 'ticks' };
    if (col === DM_SIZE - 1) return { dark: row % 2 === 1, kind: 'ticks' };
    const bit = map[(row - 1) * INNER + col - 1];
    // The unused bottom right corner is filled with a checkerboard.
    if (bit < 0) return { dark: (row + col) % 2 === 0, kind: 'fill' };
    const word = bit >> 3;
    return { dark: ((words[word] >> (7 - (bit & 7))) & 1) === 1, kind: word < DATA_BYTES ? 'data' : 'ec' };
  });
}
