/**
 * Checks the section on limits: games and phone codes are read from the cells character
 * for character, game files stay within the limit, the capacity table matches `qrcode`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { EVENT_QR, GAMES, gameGrid, storedGrid, type GameId } from '../src/data/gameQr';
import { PHONE_TEXTS, phoneCode, WIFI_SAMPLE, wifiText } from '../src/data/phoneCodes';
import { frameMatrix, sideOf } from '../src/qr/damage';
import { CAPACITY, EC_LEVELS, utf8 } from '../src/qr/encoder';
import './load-scanner';
import { scanGrid } from '../src/qr/scan';

const ok = (name: string) => console.log(`  ✓ ${name}`);

console.log('Games');
const FILES: Record<GameId, { file: string; limit: number }> = {
  snake: { file: 'snakeGame.html', limit: 1500 },
  breakout: { file: 'breakout.html', limit: 2000 },
  tetris: { file: 'tetris.html', limit: 2303 },
};
for (const id of Object.keys(GAMES) as GameId[]) {
  const { file, limit } = FILES[id];
  const { version, size, bytes } = GAMES[id];
  const raw = readFileSync(new URL(`../src/data/${file}`, import.meta.url));
  const html = raw.toString('utf8');
  assert.ok(raw.length <= limit, `${file}: ${raw.length} bytes, the limit is ${limit}`);
  assert.ok(raw.every((b) => b < 128), `${file}: has characters outside ASCII`);
  assert.doesNotMatch(html, /https?:|\/\/|localStorage|alert\(/, `${file}: an external request or something the sandbox forbids`);
  assert.equal(size, version * 4 + 17);
  assert.equal(bytes, raw.length, `${file} has changed, run scripts/make-game-qr.ts`);
  assert.equal(scanGrid(gameGrid(id), sideOf(size)), html, `${file} has changed, run scripts/make-game-qr.ts`);
  ok(`${file}: ${raw.length} of ${limit} bytes, version ${version}-L, ${size}×${size}, the scanner returned the whole file`);
}

console.log('Capacity of version 40');
const fits = (length: number, level: keyof typeof CAPACITY) => {
  try {
    return QRCode.create([{ data: Buffer.alloc(length, 97), mode: 'byte' }] as never, { version: 40, errorCorrectionLevel: level }).version === 40;
  } catch {
    return false;
  }
};
assert.deepEqual(CAPACITY, { L: 2953, M: 2331, Q: 1663, H: 1273 });
for (const level of EC_LEVELS) {
  assert.ok(fits(CAPACITY[level], level), `${level}: ${CAPACITY[level]} bytes must fit`);
  assert.ok(!fits(CAPACITY[level] + 1, level), `${level}: ${CAPACITY[level] + 1} bytes must not fit`);
}
ok('L, M, Q, H: exactly the limit fits, one byte more does not');

console.log('Phone codes');
const reads = (name: string, text: string) => {
  const qr = phoneCode(text);
  assert.ok(qr, `${name}: ${utf8(text).length} bytes do not fit`);
  assert.equal(scanGrid(frameMatrix(qr.matrix, qr.size), sideOf(qr.size)), text, name);
  return `${qr.version}-${qr.level}`;
};
const { event, ...short } = PHONE_TEXTS;
for (const [id, text] of Object.entries(short)) {
  ok(`${id}: ru ${reads(`${id} ru`, text.ru)}, en ${reads(`${id} en`, text.en)}`);
}
for (const lang of ['ru', 'en'] as const) {
  const { size, version, level, bytes } = EVENT_QR[lang];
  assert.equal(scanGrid(storedGrid(EVENT_QR[lang]), sideOf(size)), event[lang], 'The event has changed, run scripts/make-game-qr.ts');
  assert.equal(bytes, utf8(event[lang]).length);
  // Phones parse calendars strictly: every line ends with CR LF, times are in UTC, required fields are present.
  const rows = event[lang].split('\r\n');
  assert.equal(rows.pop(), '');
  assert.ok(rows.every((row) => !/[\r\n]/.test(row) && utf8(row).length <= 75));
  for (const field of ['VERSION:2.0', 'PRODID:', 'UID:', 'DTSTAMP:', 'SUMMARY:', 'DTSTART:20270802T100000Z', 'DTEND:20270802T101000Z']) {
    assert.equal(rows.filter((row) => row.startsWith(field)).length, 1, field);
  }
  assert.deepEqual([rows[0], rows[3], ...rows.slice(-2)], ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'END:VEVENT', 'END:VCALENDAR']);
  ok(`event ${lang}: ${version}-${level}, ${bytes} bytes`);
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
ok(`Wi-Fi: ${NETWORKS.map(([name, password]) => reads(`network ${name}`, wifiText(name, password))).join(', ')}`);
assert.equal(phoneCode('x'.repeat(135)), null);
ok('135 bytes are rejected');

console.log('\nLimits section: all checks passed.');
