/**
 * Scan test: matrix → frame → ZXing → exactly the original string.
 * The decoder gets nothing but pixels. Any mismatch ends the process with code 1.
 */
import { byteCapacity, EC_LEVELS, encodeQr, utf8, type QrCode } from '../src/qr/encoder';
import {
  applyDamage, cutCenter, diagnose, emptyDamage, fillQuietZone, frameMatrix, healCodewords, Op, paintFinder,
  paintDisc, sideOf, stampLogo, wipeFormat, type DamageLayer,
} from '../src/qr/damage';
import './load-scanner';
import { DM_SIZE, encodeDataMatrix } from '../src/qr/dataMatrix';
import { checkDigit, encodeEan13 } from '../src/qr/ean13';
import { binarize, toGray } from '../src/qr/binarize';
import { scanFrame, scanGrid, scanOther, type Shot } from '../src/qr/scan';

let passed = 0;
const failures: string[] = [];
const expect = (name: string, actual: unknown, expected: unknown) => {
  if (actual === expected) passed++;
  else failures.push(`${name}\n    expected: ${JSON.stringify(expected)}\n    received: ${JSON.stringify(actual)}`);
};
const group = (title: string, body: () => void) => {
  const before = [passed, failures.length];
  const t0 = performance.now();
  body();
  const bad = failures.length - before[1];
  console.log(
    `  ${bad ? '✗' : '✓'} ${title}: ${passed - before[0]} of ${passed - before[0] + bad} (${Math.round(performance.now() - t0)} ms)`,
  );
};
const scan = (qr: QrCode, d: DamageLayer = emptyDamage(qr.size), shot?: Shot) =>
  scanGrid(applyDamage(frameMatrix(qr.matrix, qr.size), d), sideOf(qr.size), shot);

const TEXTS: Record<string, string> = {
  latin: 'HELLO QR',
  URL: 'https://example.com/demo',
  cyrillic: 'Чиним код полиномами',
  'URL with parameters': 'https://example.com/p?id=42&utm=qr#top',
  'one character': 'я',
  mixed: 'QR-код №7: ёжик, 100% → ok',
  emoji: 'QR 👁 4 байта',
  'many zeros': '@@@@@@@@@@@@@@@@@@@@@@@@@@',
};

console.log('Scanning with ZXing');

group('8 strings × L/M/Q/H × 8 masks and automatic choice', () => {
  for (const [name, text] of Object.entries(TEXTS)) {
    for (const level of EC_LEVELS) {
      for (const mask of [undefined, 0, 1, 2, 3, 4, 5, 6, 7]) {
        const qr = encodeQr(text, level, { mask });
        // A clean code must scan at any scale and rotation.
        for (const shot of [{ scale: 4, turned: false }, { scale: 4, turned: true }, { scale: 3, turned: false }, { scale: 8, turned: true }]) {
          expect(`${name}, ${level}, mask ${mask ?? 'auto'}, ×${shot.scale}${shot.turned ? ' turned' : ''}`, scan(qr, undefined, shot), text);
        }
      }
    }
  }
});

group('Versions 1–6 × L/M/Q/H, filled to the limit (Latin and Cyrillic)', () => {
  for (const level of EC_LEVELS) {
    for (let version = 1; version <= 6; version++) {
      const cap = byteCapacity(version, level);
      for (const text of ['A'.repeat(cap), 'Ж'.repeat(cap >> 1), 'Съешь ещё этих мягких булок '.repeat(9)]) {
        let t = text;
        while (utf8(t).length > cap) t = [...t].slice(0, -1).join('');
        expect(`${version}-${level} ${t.slice(0, 12)}…`, scan(encodeQr(t, level, { minVersion: version })), t);
      }
    }
  }
});

let seed = 20240607;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
const randomText = (maxBytes: number) => {
  const target = 1 + Math.floor(rnd() * maxBytes);
  let t = '';
  while (utf8(t).length + 2 <= target) t += rnd() < 0.5 ? String.fromCharCode(33 + Math.floor(rnd() * 93)) : String.fromCharCode(0x410 + Math.floor(rnd() * 64));
  return t || '?';
};
group('800 random strings', () => {
  for (let i = 0; i < 800; i++) {
    const level = EC_LEVELS[i % 4];
    const text = randomText(byteCapacity(6, level));
    expect(`random #${i} ${level}`, scan(encodeQr(text, level)), text);
  }
});

group('Counter “X of Y allowed”: exactly Y damaged codewords scan, Y + 1 do not', () => {
  for (const level of EC_LEVELS) {
    for (let version = 1; version <= 6; version++) {
      const cap = byteCapacity(version, level);
      const text = 'x7Q'.repeat(60).slice(0, cap);
      const qr = encodeQr(text, level);
      for (const extra of [0, 1]) {
        const d = emptyDamage(qr.size);
        const left = qr.blocks.map((b, i) => b.correctable + (i === 0 ? extra : 0));
        for (const cw of qr.codewords) {
          if (left[cw.block]-- <= 0) continue;
          const m = qr.modules.find((x) => x.byteIndex === cw.index && x.bitIndex === 3)!;
          d.cells[(m.row + 4) * d.side + m.col + 4] = Op.Invert;
        }
        const info = diagnose(qr, d);
        expect(`${version}-${level} counter`, info.badCodewords.size, info.correctable + extra);
        expect(`${version}-${level} +${extra}`, scan(qr, d), extra ? null : text);
      }
    }
  }
});

group('Four attacks of section 06 at level H', () => {
  const samples = [...Object.values(TEXTS), ...Array.from({ length: 40 }, () => randomText(58))];
  for (const text of samples) {
    const qr = encodeQr(text, 'H');
    expect(`25% cut-out “${text}”`, scan(qr, cutCenter(qr).damage), text);
    expect(`logo stamp “${text}”`, scan(qr, stampLogo(qr.size)), text);
    expect(`eye “${text}”`, scan(qr, paintFinder(qr.size, 0)), null);
    expect(`one format strip “${text}”`, scan(qr, wipeFormat(qr.size, [0])), text);
    expect(`both format strips “${text}”`, scan(qr, wipeFormat(qr.size, [0, 1])), null);
    expect(`quiet zone “${text}”`, scan(qr, fillQuietZone(qr.size)), null);
    for (const [name, d] of [
      ['eye', paintFinder(qr.size, 0)], ['format', wipeFormat(qr.size, [0, 1])], ['quiet zone', fillQuietZone(qr.size)],
    ] as const) expect(`the failure reason is named: ${name}`, diagnose(qr, d).causes.length > 0, true);
  }
});

group('A negative: it scans, only what differs from it is damage, and the same spare applies', () => {
  for (const level of EC_LEVELS) {
    for (let version = 1; version <= 6; version++) {
      const text = 'x7Q'.repeat(60).slice(0, byteCapacity(version, level));
      const qr = encodeQr(text, level);
      const name = `${version}-${level}`;
      for (const extra of [0, 1]) {
        const d = emptyDamage(qr.size);
        d.cells.fill(Op.Invert);
        if (!extra) expect(`${name} clean`, [scan(qr, d), diagnose(qr, d).badCodewords.size, diagnose(qr, d).flippedModules].join(), [text, 0, 0].join());
        // The worst case for telling a negative: all eight cells of every damaged byte are back.
        const left = qr.blocks.map((b, i) => b.correctable + (i === 0 ? extra : 0));
        const lost = qr.codewords.filter((cw) => left[cw.block]-- > 0).map((cw) => cw.index);
        const hit = healCodewords(qr, d, lost);
        const info = diagnose(qr, hit);
        expect(`${name} counter +${extra}`, [info.negative, info.badCodewords.size].join(), [true, info.correctable + extra].join());
        expect(`${name} +${extra}`, scan(qr, hit), extra ? null : text);
      }
      const white = emptyDamage(qr.size);
      for (const m of qr.modules) white.cells[(m.row + 4) * white.side + m.col + 4] = Op.Invert;
      expect(`${name} with a white margin`, scan(qr, white), null);
      expect(`${name} with a white margin: the reason`, diagnose(qr, white).causes[0].plain.en.startsWith('The code is flipped'), true);
      for (const op of [Op.White, Op.Black]) {
        const solid = emptyDamage(qr.size);
        solid.cells.fill(op);
        expect(`${name} solid ${op} is not a negative`, diagnose(qr, solid).negative, false);
      }
    }
  }
});

group('The brushes: a second pass changes nothing, and the restoring one brings every cell back', () => {
  const qr = encodeQr('HELLO QR', 'H');
  const stroke = (d: DamageLayer, op: Op) => {
    for (let k = 0; k < 20; k++) paintDisc(d, 6 + k, 14 + (k % 3), 3, op);
    return [...d.cells].join('');
  };
  for (const op of [Op.White, Op.Black, Op.Invert]) {
    const d = emptyDamage(qr.size);
    const once = stroke(d, op);
    expect(`brush ${op} once and twice`, stroke(d, op), once);
    expect(`brush ${op} restored`, stroke(d, Op.None), [...emptyDamage(qr.size).cells].join(''));
  }
});

group('600 random strokes: damage to data alone within the limit does no harm, and every failure is explained', () => {
  for (let i = 0; i < 600; i++) {
    const text = randomText(i % 3 ? 58 : 14);
    const qr = encodeQr(text, EC_LEVELS[2 + (i & 1)]);
    const d = emptyDamage(qr.size);
    let x = 4 + rnd() * qr.size;
    let y = 4 + rnd() * qr.size;
    const width = 2 + rnd() * 2;
    for (let k = 0; k < 25; k++) {
      x += (rnd() - 0.45) * 1.6;
      y += (rnd() - 0.45) * 1.6;
      paintDisc(d, x, y, width, [Op.White, Op.Black, Op.Invert][i % 3]);
    }
    const reads = scan(qr, d) === text;
    const { causes } = diagnose(qr, d);
    if (causes.length === 0) expect(`stroke #${i}: no reasons found, the code must scan`, reads, true);
    if (!reads) expect(`stroke #${i}: the failure is explained`, causes.length > 0, true);
  }
});

group('The EAN-13 barcode and Data Matrix of section 01 are read by the same scanner', () => {
  /** A drawing → a grayscale frame with a white margin: cols cells per row, height rows per cell. */
  const frame = (dark: boolean[], cols: number, scale: number, height: number) => {
    const quiet = 11;
    const rows = dark.length / cols;
    const w = (cols + quiet * 2) * scale;
    const h = (rows * height + quiet * 2) * scale;
    const gray = new Uint8Array(w * h).fill(255);
    for (let y = quiet * scale; y < h - quiet * scale; y++) {
      const r = Math.floor((y / scale - quiet) / height);
      for (let x = quiet * scale; x < w - quiet * scale; x++) if (dark[r * cols + Math.floor(x / scale) - quiet]) gray[y * w + x] = 0;
    }
    return { gray, w };
  };
  for (let i = 0; i < 40; i++) {
    const twelve = i ? Array.from({ length: 12 }, () => Math.floor(rnd() * 10)) : [4, 6, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const code = [...twelve, checkDigit(twelve)];
    const text = code.join('');
    const bars = encodeEan13(code).map((b) => b.dark);
    const ean = frame(bars, bars.length, 3, 30);
    expect(`EAN-13 ${text}`, scanOther('EAN-13', ean.gray, ean.w), text);
    const dm = frame(encodeDataMatrix(text).map((c) => c.dark), DM_SIZE, 5, 1);
    expect(`Data Matrix ${text}`, scanOther('DataMatrix', dm.gray, dm.w), text);
  }
});

group('The curtain of section 07 is honest: a shot and the same shot split into dark and light get one verdict', () => {
  const qr = encodeQr('HELLO QR', 'H');
  const side = sideOf(qr.size);
  const grid = frameMatrix(qr.matrix, qr.size);
  const scale = 6;
  const w = side * scale;
  let read = 0;
  // From black on white to cells that are hardly darker than the background, with noise and a shadow.
  for (let contrast = 4; contrast <= 240; contrast += 4) {
    const shot = new Uint8ClampedArray(w * w * 4).fill(255);
    for (let i = 0; i < w * w; i++) {
      const [x, y] = [i % w, Math.floor(i / w)];
      const cell = grid[Math.floor(y / scale) * side + Math.floor(x / scale)];
      const v = (255 - (cell ? contrast : 0)) * (0.82 + (0.18 * (x + y)) / (2 * w)) + (rnd() + rnd() - 1) * 34;
      shot.fill(v, i * 4, i * 4 + 3);
    }
    const split = new Uint8ClampedArray(shot);
    binarize(toGray(shot), w).forEach((dark, i) => split.fill(dark ? 0 : 255, i * 4, i * 4 + 3));
    const verdict = scanFrame(shot, w);
    if (verdict) read++;
    expect(`contrast ${contrast}`, scanFrame(split, w), verdict);
  }
  expect('some shots read and some do not', read > 30 && read < 60, true);
});

if (failures.length) {
  console.error(`\nFAILED ${failures.length}:\n- ${failures.slice(0, 20).join('\n- ')}`);
  process.exit(1);
}
console.log(`\nScanning: ${passed} of ${passed} checks, 100%.`);
