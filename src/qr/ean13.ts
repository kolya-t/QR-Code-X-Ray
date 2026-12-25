/**
 * EAN-13 barcode: 12 digits and a check digit. 95 bars of equal width, black or
 * white. Section 01 uses it to compare a barcode with a QR code in practice.
 */

/** The pattern of a digit in set L (left half, odd). G and R are derived from it. */
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const flip = (s: string) => [...s].map((b) => (b === '1' ? '0' : '1')).join('');
const R = L.map(flip);
const G = R.map((s) => [...s].reverse().join(''));

/** The first digit has no bars of its own: it is encoded by the choice of L/G sets for the six left ones. */
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export const EAN_WIDTH = 95;

/** The sum with weights 1, 3, 1, 3…: divisible by 10 for a valid code. */
export const weightedSum = (digits: readonly number[]) => digits.reduce((a, d, i) => a + d * (i % 2 ? 3 : 1), 0);

export const checkDigit = (first12: readonly number[]) => (10 - (weightedSum(first12.slice(0, 12)) % 10)) % 10;

export const isValid = (digits: readonly number[]) => digits.length === 13 && weightedSum(digits) % 10 === 0;

/**
 * What each digit would have to become for the check sum to match. The weights 1
 * and 3 are coprime with 10, so every position has exactly one answer.
 */
export function possibleFixes(digits: readonly number[]): number[] {
  return digits.map((d, i) => {
    const rest = weightedSum(digits) - d * (i % 2 ? 3 : 1);
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((x) => (rest + x * (i % 2 ? 3 : 1)) % 10 === 0)!;
  });
}

export interface Bar {
  dark: boolean;
  /** The digit 1..12 a bar belongs to, or −1 for guards. */
  digit: number;
}

export function encodeEan13(digits: readonly number[]): Bar[] {
  const bars: Bar[] = [];
  const put = (bits: string, digit: number) => {
    for (const b of bits) bars.push({ dark: b === '1', digit });
  };
  put('101', -1);
  for (let i = 1; i <= 6; i++) put((PARITY[digits[0]][i - 1] === 'L' ? L : G)[digits[i]], i);
  put('01010', -1);
  for (let i = 7; i <= 12; i++) put(R[digits[i]], i);
  put('101', -1);
  return bars;
}

/** Reads one row of 95 bars. null: the pattern is unreadable or the sum does not match. */
export function decodeEan13(row: ArrayLike<number>): number[] | null {
  const bits = Array.from(row, (v) => (v ? '1' : '0')).join('');
  if (bits.length !== EAN_WIDTH || bits.slice(0, 3) !== '101' || bits.slice(45, 50) !== '01010' || bits.slice(92) !== '101') return null;
  const digits: number[] = [];
  let parity = '';
  for (let i = 0; i < 6; i++) {
    const s = bits.slice(3 + i * 7, 10 + i * 7);
    const inL = L.indexOf(s);
    const inG = G.indexOf(s);
    if (inL < 0 && inG < 0) return null;
    parity += inL >= 0 ? 'L' : 'G';
    digits.push(inL >= 0 ? inL : inG);
  }
  for (let i = 0; i < 6; i++) {
    const d = R.indexOf(bits.slice(50 + i * 7, 57 + i * 7));
    if (d < 0) return null;
    digits.push(d);
  }
  const first = PARITY.indexOf(parity);
  if (first < 0) return null;
  const all = [first, ...digits];
  return isValid(all) ? all : null;
}
