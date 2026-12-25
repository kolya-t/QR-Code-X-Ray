/**
 * The Galois field GF(256) and Reed–Solomon codes for QR (ISO/IEC 18004).
 *
 * Elements of the field are bytes 0..255 seen as polynomials of degree < 8 over GF(2).
 * Addition is XOR. Multiplication is polynomial multiplication modulo the primitive
 * polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D). The generator element is α = 2.
 */

export const PRIMITIVE_POLYNOMIAL = 0x11d;

/** EXP[i] = α^i. The table is doubled to avoid taking the index modulo 255 when multiplying. */
const EXP = new Uint8Array(512);
/** LOG[α^i] = i. The value of LOG[0] is undefined and never read. */
const LOG = new Uint8Array(256);

{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= PRIMITIVE_POLYNOMIAL;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

export const gfAdd = (a: number, b: number): number => a ^ b;

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

export function gfDiv(a: number, b: number): number {
  if (b === 0) throw new RangeError('GF(256): деление на ноль');
  if (a === 0) return 0;
  return EXP[LOG[a] + 255 - LOG[b]];
}

/** α^power, the exponent is taken modulo 255. */
export function gfPow(power: number): number {
  return EXP[((power % 255) + 255) % 255];
}

export function gfLog(value: number): number {
  if (value === 0) throw new RangeError('GF(256): логарифм нуля не определён');
  return LOG[value];
}

/** The value of a polynomial at x (Horner's scheme). Coefficients from highest to lowest. */
export function polyEval(poly: ArrayLike<number>, x: number): number {
  let y = 0;
  for (let i = 0; i < poly.length; i++) y = gfMul(y, x) ^ poly[i];
  return y;
}

/** The product of polynomials, coefficients from highest to lowest. */
export function polyMul(a: ArrayLike<number>, b: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) out[i + j] ^= gfMul(a[i], b[j]);
  }
  return out;
}

const generatorCache = new Map<number, Uint8Array>();

/** The generator polynomial g(x) = (x − α^0)(x − α^1)…(x − α^(degree−1)). */
export function generatorPolynomial(degree: number): Uint8Array {
  const cached = generatorCache.get(degree);
  if (cached) return cached;
  let g: Uint8Array = Uint8Array.of(1);
  for (let i = 0; i < degree; i++) g = polyMul(g, [1, gfPow(i)]);
  generatorCache.set(degree, g);
  return g;
}

/** Correction bytes: the remainder of data(x)·x^ecCount divided by g(x). */
export function reedSolomonEncode(data: ArrayLike<number>, ecCount: number): Uint8Array {
  const g = generatorPolynomial(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) rem[j] ^= gfMul(g[j + 1], factor);
    }
  }
  return rem;
}

/**
 * Syndromes of a received block (data + EC). All zeros ⇔ the word is divisible
 * by g(x), so there are no errors.
 */
export function syndromes(block: ArrayLike<number>, ecCount: number): Uint8Array {
  const s = new Uint8Array(ecCount);
  for (let i = 0; i < ecCount; i++) s[i] = polyEval(block, gfPow(i));
  return s;
}
