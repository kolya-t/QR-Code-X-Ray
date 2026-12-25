/**
 * Checks the math of the encoder without a decoder:
 *  1) published test vectors (EC bytes, generator polynomial, format strings);
 *  2) the syndromes of every block are zero;
 *  3) a bit-for-bit match with the independent encoder `qrcode` (node-qrcode)
 *     for versions 1–6 × L/M/Q/H × 8 masks, and matching scores for rules 1–3.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import { generatorPolynomial, gfLog, gfMul, reedSolomonEncode, syndromes } from '../src/qr/gf256';
import { byteCapacity, computePenalty, EC_LEVELS, encodeQr, formatString, utf8 } from '../src/qr/encoder';

import { DM_SIZE, encodeDataMatrix } from '../src/qr/dataMatrix';
import { checkDigit, decodeEan13, encodeEan13, isValid, possibleFixes } from '../src/qr/ean13';

const DM_REFERENCE: Record<string, string> = {
  '4601234567893':
    '1010101010101011000110111001100011111011001011000010110110111011001110100111101101011001101101110011011100000101100000100011101101101001100111110110000000111010110100111100101011101011111111111111',
  '12':
    '1010101010101011011001101111100001100100001001110100100111000110110000100010110011111001100101101010000100100101101010101100001101000001011111100110001110111101001101111001110000110011111111111111',
  '1234567890123456':
    '1010101010101011001001010111110011000001001100011110111111101000100000100011010111111011000000000010010010010101100110101100001011010100011111010001010110100011110101111101000111111011111111111111',
  '7':
    '1010101010101011011001110111100001100000001001110000100111000111101100100010000010111001111110011010000110011001101011101011101010110110000110100101001010111110101010111001110000110011111111111111',
  '00000000000000':
    '1010101010101011001000011001100010010011001010000000000110100100101010100000010101111001011110000010001001100101110001101000001001000001101111000001000110101000110001011100110000100011111111111111',
  '9876543210987':
    '1010101010101011100010011001100110010011001110001111110110111000011010101001011000111010010110001011110011101111100100001011001000011001010111110100000100101000110011111100111111100011111111111111',
};
const EAN_REFERENCE = '10101011110100111001100100100110100001001110101010100111010100001000100100100011101001000010101';

const require = createRequire(import.meta.url);
const refMask = require('qrcode/lib/core/mask-pattern.js');

let checks = 0;
const ok = (name: string) => console.log(`  ✓ ${name}`);

console.log('GF(256) and Reed–Solomon');
// Reduction modulo 0x11D: α^8 = 0x1D.
assert.equal(gfMul(0x80, 2), 0x1d);
for (let a = 1; a < 256; a++) for (const b of [1, 2, 3, 29, 255]) { assert.equal(gfMul(a, b), gfMul(b, a)); checks++; }
ok('α⁸ = 0x1D, multiplication is commutative');
assert.deepEqual([...generatorPolynomial(7)].map(gfLog), [0, 87, 229, 146, 149, 238, 102, 21]);
ok('g₇(x) has exponents 0, 87, 229, 146, 149, 238, 102, 21 (ISO, annex A)');
assert.deepEqual(
  [...reedSolomonEncode([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)],
  [196, 35, 39, 119, 235, 215, 231, 226, 93, 23],
);
ok('EC bytes of “HELLO WORLD” 1-M match the published ones');

console.log('Format string BCH(15,5)');
assert.equal(formatString('L', 0), 0b111011111000100);
assert.equal(formatString('M', 0), 0b101010000010010);
assert.equal(formatString('M', 5), 0b100000011001110);
assert.equal(formatString('Q', 0), 0b011010101011111);
assert.equal(formatString('H', 7), 0b000100000111011);
const all = EC_LEVELS.flatMap((l) => [0, 1, 2, 3, 4, 5, 6, 7].map((m) => formatString(l, m)));
for (const a of all) for (const b of all) {
  if (a === b) continue;
  let d = 0;
  for (let x = a ^ b; x; x &= x - 1) d++;
  assert.ok(d >= 7);
}
ok('5 strings from the table in the standard, minimum distance between the 32 strings ≥ 7');

console.log('Comparison with the independent encoder node-qrcode');
let compared = 0;
for (const level of EC_LEVELS) {
  for (let version = 1; version <= 6; version++) {
    const cap = byteCapacity(version, level);
    for (const bytes of [cap, Math.max(1, cap - 1), Math.max(1, cap >> 1)]) {
      const text = Array.from({ length: bytes }, (_, i) => String.fromCharCode(97 + ((i * 7 + version) % 26))).join('');
      for (let mask = 0; mask < 8; mask++) {
        const mine = encodeQr(text, level, { mask, minVersion: version });
        const ref = QRCode.create([{ data: Buffer.from(utf8(text)), mode: 'byte' }] as never, {
          version, errorCorrectionLevel: level, maskPattern: mask as never,
        });
        assert.equal(mine.version, version);
        assert.equal(ref.modules.size, mine.size);
        assert.deepEqual([...mine.matrix], [...ref.modules.data].map(Number), `${version}-${level} mask ${mask}`);
        const p = computePenalty(mine.matrix, mine.size);
        assert.equal(p.n1, refMask.getPenaltyN1(ref.modules));
        assert.equal(p.n2, refMask.getPenaltyN2(ref.modules));
        assert.equal(p.n3, refMask.getPenaltyN3(ref.modules));
        for (const b of mine.blocks) {
          assert.ok(syndromes([...b.data, ...b.ec], b.ec.length).every((s) => s === 0));
        }
        compared++;
      }
    }
  }
}
ok(`${compared} matrices match module for module; scores of rules 1–3 match; syndromes are zero`);

console.log('Module metadata');
for (const [text, level] of [['HELLO QR', 'H'], ['Рентген QR-кода', 'Q'], ['https://example.com/demo', 'L']] as const) {
  const qr = encodeQr(text, level);
  assert.equal(qr.modules.length, qr.size ** 2);
  assert.equal(qr.path.length, qr.codewords.length * 8 + (qr.version > 1 ? 7 : 0));
  const back = new Uint8Array(qr.codewords.length);
  for (const m of qr.modules) {
    assert.equal(m.value, qr.matrix[m.row * qr.size + m.col]);
    assert.equal(m.value, m.raw ^ Number(m.flipped));
    if (m.byteIndex >= 0) back[m.byteIndex] |= m.raw << m.bitIndex;
  }
  assert.deepEqual([...back], qr.codewords.map((c) => c.value));
  assert.equal(qr.segments.filter((s) => s.kind === 'char' && s.byteInChar === 0).map((s) => s.char).join(''), text);
}
ok('bytes put back together from byteIndex/bitIndex of the modules equal the original codewords');
console.log('EAN-13 barcode');
const bits = (digits: number[]) => encodeEan13(digits).map((b) => Number(b.dark)).join('');
// The reference comes from the independent library JsBarcode (without the empty margin on the left).
assert.equal(bits([4, 6, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 3]), EAN_REFERENCE);
for (let first = 0; first < 10; first++) {
  for (let k = 0; k < 50; k++) {
    const twelve = [first, ...Array.from({ length: 11 }, (_, i) => (k * 7 + i * (first + 3) + k * i) % 10)];
    const code = [...twelve, checkDigit(twelve)];
    assert.deepEqual(decodeEan13([...bits(code)].map(Number)), code);
    for (let i = 0; i < 13; i++) {
      const wrong = code.map((d, j) => (j === i ? (d + 1 + (k % 9)) % 10 : d));
      assert.equal(isValid(wrong), false);
      const fixes = possibleFixes(wrong);
      assert.equal(fixes[i], code[i]);
      fixes.forEach((f, j) => assert.ok(isValid(wrong.map((d, x) => (x === j ? f : d)))));
    }
  }
}
ok('the pattern matches the reference; every single error is noticed; each of the 13 digits can be fixed');
console.log('Data Matrix');
for (const [digits, reference] of Object.entries(DM_REFERENCE)) {
  const cells = encodeDataMatrix(digits);
  assert.equal(cells.length, DM_SIZE * DM_SIZE);
  assert.equal(cells.map((c) => (c.dark ? 1 : 0)).join(''), reference, digits);
}
ok(`the pattern matches the bwip-js reference for ${Object.keys(DM_REFERENCE).length} samples`);
console.log(`\nEncoder: all checks passed (${checks + compared}).`);
