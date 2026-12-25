/**
 * Проверка раздела «Сколько влезает»: игры и коды для телефона читаются из клеток
 * символ в символ, файлы игр не превышают предел, таблица вместимости совпадает с `qrcode`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { CAPACITY } from '../src/components/chapters/LimitsChapter';
import { EVENT_QR, GAMES, gameGrid, storedGrid, type GameId } from '../src/data/gameQr';
import { PHONE_TEXTS, phoneCode, WIFI_SAMPLE, wifiText } from '../src/data/phoneCodes';
import { frameMatrix, sideOf } from '../src/qr/damage';
import { EC_LEVELS, utf8 } from '../src/qr/encoder';
import './load-scanner';
import { scanGrid } from '../src/qr/scan';

const ok = (name: string) => console.log(`  ✓ ${name}`);

console.log('Игры');
const FILES: Record<GameId, { file: string; limit: number }> = {
  snake: { file: 'snakeGame.html', limit: 1500 },
  breakout: { file: 'breakout.html', limit: 2000 },
};
for (const id of Object.keys(GAMES) as GameId[]) {
  const { file, limit } = FILES[id];
  const { version, size, bytes } = GAMES[id];
  const raw = readFileSync(new URL(`../src/data/${file}`, import.meta.url));
  const html = raw.toString('utf8');
  assert.ok(raw.length <= limit, `${file}: ${raw.length} байт, предел ${limit}`);
  assert.ok(raw.every((b) => b < 128), `${file}: есть знаки не из ASCII`);
  assert.doesNotMatch(html, /https?:|\/\/|localStorage|alert\(/, `${file}: внешний запрос или то, что запрещено в песочнице`);
  assert.equal(size, version * 4 + 17);
  assert.equal(bytes, raw.length, `${file} изменился, запусти scripts/make-game-qr.ts`);
  assert.equal(scanGrid(gameGrid(id), sideOf(size)), html, `${file} изменился, запусти scripts/make-game-qr.ts`);
  ok(`${file}: ${raw.length} байт из ${limit}, версия ${version}-L, ${size}×${size}, сканер вернул файл целиком`);
}

console.log('Вместимость версии 40');
const fits = (length: number, level: keyof typeof CAPACITY) => {
  try {
    return QRCode.create([{ data: Buffer.alloc(length, 97), mode: 'byte' }] as never, { version: 40, errorCorrectionLevel: level }).version === 40;
  } catch {
    return false;
  }
};
assert.deepEqual(CAPACITY, { L: 2953, M: 2331, Q: 1663, H: 1273 });
for (const level of EC_LEVELS) {
  assert.ok(fits(CAPACITY[level], level), `${level}: ${CAPACITY[level]} байт должны помещаться`);
  assert.ok(!fits(CAPACITY[level] + 1, level), `${level}: ${CAPACITY[level] + 1} байт не должны помещаться`);
}
ok('L, M, Q, H: ровно предел помещается, на байт больше уже нет');

console.log('Коды для телефона');
const reads = (name: string, text: string) => {
  const qr = phoneCode(text);
  assert.ok(qr, `${name}: ${utf8(text).length} байт не помещаются`);
  assert.equal(scanGrid(frameMatrix(qr.matrix, qr.size), sideOf(qr.size)), text, name);
  return `${qr.version}-${qr.level}`;
};
const { event, ...short } = PHONE_TEXTS;
for (const [id, text] of Object.entries(short)) {
  ok(`${id}: ru ${reads(`${id} ru`, text.ru)}, en ${reads(`${id} en`, text.en)}`);
}
for (const lang of ['ru', 'en'] as const) {
  const { size, version, level, bytes } = EVENT_QR[lang];
  assert.equal(scanGrid(storedGrid(EVENT_QR[lang]), sideOf(size)), event[lang], 'Событие изменилось, запусти scripts/make-game-qr.ts');
  assert.equal(bytes, utf8(event[lang]).length);
  // Телефоны разбирают календарь строго: каждая строка кончается CR LF, время в UTC, обязательные поля на месте.
  const rows = event[lang].split('\r\n');
  assert.equal(rows.pop(), '');
  assert.ok(rows.every((row) => !/[\r\n]/.test(row) && utf8(row).length <= 75));
  for (const field of ['VERSION:2.0', 'PRODID:', 'UID:', 'DTSTAMP:', 'SUMMARY:', 'DTSTART:20270802T100000Z', 'DTEND:20270802T101000Z']) {
    assert.equal(rows.filter((row) => row.startsWith(field)).length, 1, field);
  }
  assert.deepEqual([rows[0], rows[3], ...rows.slice(-2)], ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'END:VEVENT', 'END:VCALENDAR']);
  ok(`событие ${lang}: ${version}-${level}, ${bytes} байт`);
}
assert.match(short.contact.en, /^BEGIN:VCARD\r\nVERSION:3\.0\r\nN:Lee;Anna;;;\r\nFN:Anna Lee\r\nTEL;TYPE=CELL:\+12025550143\r\nEND:VCARD\r\n$/);
assert.equal(wifiText('a\\b;c,d:e"f', 'p;1'), 'WIFI:T:WPA;S:a\\\\b\\;c\\,d\\:e\\"f;P:p\\;1;;');
assert.equal(wifiText('Cafe', ''), 'WIFI:T:nopass;S:Cafe;;');
const NETWORKS: [name: string, password: string][] = [
  [WIFI_SAMPLE.name, WIFI_SAMPLE.password],
  ['a\\b;c,d:e"f', '\\;,:"\\;,:"'],
  ['Дача: 2 этаж', 'пароль;с,знаками'],
  ["O'Neil & Sons <5G>", 'p@$$ w0rd!'],
  ['Cafe', ''],
  ['x'.repeat(32), 'y'.repeat(63)],
];
ok(`Wi-Fi: ${NETWORKS.map(([name, password]) => reads(`сеть ${name}`, wifiText(name, password))).join(', ')}`);
assert.equal(phoneCode('x'.repeat(135)), null);
ok('135 байт отклонены');

console.log('\nРаздел «Сколько влезает»: все проверки пройдены.');
