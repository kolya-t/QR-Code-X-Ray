/** Texts whose beginning makes a phone offer an action. No React here: scripts/test-limits.ts checks them too. */
import type { Text } from '../lib/lang';
import { encodeQr, pickVersion, utf8, type QrCode } from '../qr/encoder';

/** These characters are reserved in a Wi-Fi record, so inside a name or a password they need a backslash. */
const escapeWifi = (value: string) => value.replace(/[\\;,:"]/g, '\\$&');

export const wifiText = (name: string, password: string) =>
  password === ''
    ? `WIFI:T:nopass;S:${escapeWifi(name)};;`
    : `WIFI:T:WPA;S:${escapeWifi(name)};P:${escapeWifi(password)};;`;

export const WIFI_SAMPLE = { name: 'Home-Guest', password: 'green-tea-42' };

/** A number from the range set aside for fictional phones in the US. */
export const PHONE = '+12025550143';

/** An ordinary link rather than geo: because every camera opens it, while not every Android understands geo:. */
const PLACE = 'https://maps.google.com/?q=48.8584,2.2945';

/** vCard and iCalendar require every line to end with CR LF. */
const lines = (...rows: string[]) => rows.map((row) => `${row}\r\n`).join('');

const contact = (last: string, first: string) =>
  lines('BEGIN:VCARD', 'VERSION:3.0', `N:${last};${first};;;`, `FN:${first} ${last}`, `TEL;TYPE=CELL:${PHONE}`, 'END:VCARD');

/** The middle of the total eclipse near Luxor. A calendar may reject an event without UID, DTSTAMP and PRODID. */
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
  /** Longer than encodeQr can handle, so scripts/make-game-qr.ts prepares its matrices. */
  event: { ru: eclipse('Затмение Солнца'), en: eclipse('Total solar eclipse') },
  place: { ru: PLACE, en: PLACE },
  sms: { ru: `SMSTO:${PHONE}:Привет из QR-кода`, en: `SMSTO:${PHONE}:Hello from a QR code` },
} satisfies Record<string, Text>;

/** Level M, or L if the text does not fit. null: too long even for L. */
export function phoneCode(text: string): QrCode | null {
  const size = utf8(text).length;
  const level = (['M', 'L'] as const).find((l) => pickVersion(size, l) !== null);
  return level ? encodeQr(text, level) : null;
}
