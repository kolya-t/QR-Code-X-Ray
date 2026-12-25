/** Тексты, по началу которых телефон предлагает действие. Без React: их же проверяет scripts/test-limits.ts. */
import type { Text } from '../lib/lang';
import { encodeQr, pickVersion, utf8, type QrCode } from '../qr/encoder';

/** Эти знаки в записи Wi-Fi служебные, поэтому внутри имени и пароля перед ними ставят обратную черту. */
const escapeWifi = (value: string) => value.replace(/[\\;,:"]/g, '\\$&');

export const wifiText = (name: string, password: string) =>
  password === ''
    ? `WIFI:T:nopass;S:${escapeWifi(name)};;`
    : `WIFI:T:WPA;S:${escapeWifi(name)};P:${escapeWifi(password)};;`;

export const WIFI_SAMPLE = { name: 'Home-Guest', password: 'green-tea-42' };

/** Номер из диапазона, который в США отведён для вымышленных телефонов. */
export const PHONE = '+12025550143';

/** Обычная ссылка, а не geo: — её открывает любая камера, geo: на Android понимают не все. */
const PLACE = 'https://maps.google.com/?q=48.8584,2.2945';

/** vCard и iCalendar требуют заканчивать каждую строку парой CR LF. */
const lines = (...rows: string[]) => rows.map((row) => `${row}\r\n`).join('');

const contact = (last: string, first: string) =>
  lines('BEGIN:VCARD', 'VERSION:3.0', `N:${last};${first};;;`, `FN:${first} ${last}`, `TEL;TYPE=CELL:${PHONE}`, 'END:VCARD');

/** Середина полного затмения у Луксора. Поля UID, DTSTAMP и PRODID обязательны, без них календарь вправе отказаться. */
const eclipse = (summary: string) =>
  lines(
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR X-Ray//EN',
    'BEGIN:VEVENT',
    'UID:eclipse-20270802@example.com',
    'DTSTAMP:20261225T000000Z',
    `SUMMARY:${summary}`,
    'DTSTART:20270802T100000Z',
    'DTEND:20270802T101000Z',
    'END:VEVENT',
    'END:VCALENDAR',
  );

export const PHONE_TEXTS = {
  contact: { ru: contact('Орлова', 'Вера'), en: contact('Lee', 'Anna') },
  /** Длиннее, чем умеет encodeQr, поэтому его матрицы готовит scripts/make-game-qr.ts. */
  event: { ru: eclipse('Затмение Солнца'), en: eclipse('Total solar eclipse') },
  place: { ru: PLACE, en: PLACE },
  sms: { ru: `SMSTO:${PHONE}:Привет из QR-кода`, en: `SMSTO:${PHONE}:Hello from a QR code` },
} satisfies Record<string, Text>;

/** Уровень M, а если текст на нём не помещается, то L. null: слишком длинно и для L. */
export function phoneCode(text: string): QrCode | null {
  const size = utf8(text).length;
  const level = (['M', 'L'] as const).find((l) => pickVersion(size, l) !== null);
  return level ? encodeQr(text, level) : null;
}
