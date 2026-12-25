/**
 * Автотест сканируемости: матрица → кадр → ZXing → строго исходная строка.
 * Декодер получает только пиксели. Любое расхождение завершает процесс с кодом 1.
 */
import { byteCapacity, EC_LEVELS, encodeQr, utf8, type QrCode } from '../src/qr/encoder';
import {
  applyDamage, cutCenter, diagnose, emptyDamage, fillQuietZone, frameMatrix, Op, paintFinder,
  paintDisc, sideOf, stampLogo, wipeFormat, type DamageLayer,
} from '../src/qr/damage';
import './load-scanner';
import { DM_SIZE, encodeDataMatrix } from '../src/qr/dataMatrix';
import { checkDigit, encodeEan13 } from '../src/qr/ean13';
import { scanGrid, scanOther, type Shot } from '../src/qr/scan';

let passed = 0;
const failures: string[] = [];
const expect = (name: string, actual: unknown, expected: unknown) => {
  if (actual === expected) passed++;
  else failures.push(`${name}\n    ожидалось: ${JSON.stringify(expected)}\n    получено:  ${JSON.stringify(actual)}`);
};
const group = (title: string, body: () => void) => {
  const before = [passed, failures.length];
  const t0 = performance.now();
  body();
  const bad = failures.length - before[1];
  console.log(
    `  ${bad ? '✗' : '✓'} ${title}: ${passed - before[0]} из ${passed - before[0] + bad} (${Math.round(performance.now() - t0)} мс)`,
  );
};
const scan = (qr: QrCode, d: DamageLayer = emptyDamage(qr.size), shot?: Shot) =>
  scanGrid(applyDamage(frameMatrix(qr.matrix, qr.size), d), sideOf(qr.size), shot);

const TEXTS: Record<string, string> = {
  латиница: 'HELLO QR',
  URL: 'https://example.com/demo',
  кириллица: 'Чиним код полиномами',
  'URL с параметрами': 'https://example.com/p?id=42&utm=qr#top',
  'один символ': 'я',
  смешанный: 'QR-код №7: ёжик, 100% → ok',
  эмодзи: 'QR 👁 4 байта',
  'много нулей': '@@@@@@@@@@@@@@@@@@@@@@@@@@',
};

console.log('Сканируемость через ZXing');

group('8 строк × L/M/Q/H × 8 масок и автовыбор', () => {
  for (const [name, text] of Object.entries(TEXTS)) {
    for (const level of EC_LEVELS) {
      for (const mask of [undefined, 0, 1, 2, 3, 4, 5, 6, 7]) {
        const qr = encodeQr(text, level, { mask });
        // Чистый код обязан читаться в любом масштабе и повороте.
        for (const shot of [{ scale: 4, turned: false }, { scale: 4, turned: true }, { scale: 3, turned: false }, { scale: 8, turned: true }]) {
          expect(`${name}, ${level}, маска ${mask ?? 'авто'}, ×${shot.scale}${shot.turned ? ' повёрнут' : ''}`, scan(qr, undefined, shot), text);
        }
      }
    }
  }
});

group('Версии 1–6 × L/M/Q/H, заполнены до предела (латиница и кириллица)', () => {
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
group('800 случайных строк', () => {
  for (let i = 0; i < 800; i++) {
    const level = EC_LEVELS[i % 4];
    const text = randomText(byteCapacity(6, level));
    expect(`случайная #${i} ${level}`, scan(encodeQr(text, level)), text);
  }
});

group('Счётчик «X из Y допустимых»: ровно Y испорченных слов читаются, Y + 1 — нет', () => {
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
        expect(`${version}-${level} счётчик`, info.badCodewords.size, info.correctable + extra);
        expect(`${version}-${level} +${extra}`, scan(qr, d), extra ? null : text);
      }
    }
  }
});

group('Четыре атаки раздела 06 на уровне H', () => {
  const samples = [...Object.values(TEXTS), ...Array.from({ length: 40 }, () => randomText(58))];
  for (const text of samples) {
    const qr = encodeQr(text, 'H');
    expect(`вырез 25 % «${text}»`, scan(qr, cutCenter(qr).damage), text);
    expect(`штамп логотипа «${text}»`, scan(qr, stampLogo(qr.size)), text);
    expect(`глаз «${text}»`, scan(qr, paintFinder(qr.size, 0)), null);
    expect(`одна полоса формата «${text}»`, scan(qr, wipeFormat(qr.size, [0])), text);
    expect(`обе полосы формата «${text}»`, scan(qr, wipeFormat(qr.size, [0, 1])), null);
    expect(`тихая зона «${text}»`, scan(qr, fillQuietZone(qr.size)), null);
    for (const [name, d] of [
      ['глаз', paintFinder(qr.size, 0)], ['формат', wipeFormat(qr.size, [0, 1])], ['тихая зона', fillQuietZone(qr.size)],
    ] as const) expect(`причина отказа названа: ${name}`, diagnose(qr, d).causes.length > 0, true);
  }
});

group('600 случайных мазков: порча одних данных в пределах запаса не мешает, а любой отказ объяснён', () => {
  for (let i = 0; i < 600; i++) {
    const text = randomText(i % 3 ? 58 : 14);
    const qr = encodeQr(text, EC_LEVELS[2 + (i & 1)]);
    const d = emptyDamage(qr.size);
    let x = 4 + rnd() * qr.size;
    let y = 4 + rnd() * qr.size;
    const width = 2 + rnd() * 2;
    const touched = new Set<number>();
    for (let k = 0; k < 25; k++) {
      x += (rnd() - 0.45) * 1.6;
      y += (rnd() - 0.45) * 1.6;
      paintDisc(d, x, y, width, [Op.White, Op.Black, Op.Invert][i % 3], touched);
    }
    const reads = scan(qr, d) === text;
    const { causes } = diagnose(qr, d);
    if (causes.length === 0) expect(`мазок #${i}: причин нет, код обязан читаться`, reads, true);
    if (!reads) expect(`мазок #${i}: отказ объяснён`, causes.length > 0, true);
  }
});

group('Штрихкод EAN-13 и Data Matrix из раздела 01 читает тот же сканер', () => {
  /** Рисунок → кадр в оттенках серого с белым полем: cols клеток в строке, height строк на клетку. */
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

if (failures.length) {
  console.error(`\nПРОВАЛЕНО ${failures.length}:\n- ${failures.slice(0, 20).join('\n- ')}`);
  process.exit(1);
}
console.log(`\nСканируемость: ${passed} проверок из ${passed}, 100 %.`);
