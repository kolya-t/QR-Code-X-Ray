/**
 * Собирает большие QR-коды, которые не под силу encodeQr (версии 1–6): игры из src/data
 * и событие календаря. Матрицы записывает в src/data/gameQr.ts.
 * Запускать после правки игры или события: npx tsx scripts/make-game-qr.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { PHONE_TEXTS } from '../src/data/phoneCodes';

const path = (name: string) => new URL(`../src/data/${name}`, import.meta.url);

function pack(name: string, data: Buffer, level: 'L' | 'M') {
  const qr = QRCode.create([{ data, mode: 'byte' }] as never, { errorCorrectionLevel: level });
  const { size } = qr.modules;
  const packed = Buffer.alloc(Math.ceil((size * size) / 8));
  qr.modules.data.forEach((dark, i) => {
    if (dark) packed[i >> 3] |= 0x80 >> (i & 7);
  });
  console.log(`${name}: ${data.length} байт, версия ${qr.version}-${level}, ${size}×${size} клеток`);
  return `{ version: ${qr.version}, level: '${level}', size: ${size}, bytes: ${data.length}, bits: '${packed.toString('base64')}' }`;
}
const game = (file: string) => pack(file, readFileSync(path(file)), 'L');
const event = (lang: 'ru' | 'en') => pack(`событие ${lang}`, Buffer.from(PHONE_TEXTS.event[lang]), 'M');

writeFileSync(
  path('gameQr.ts'),
  `// Создано скриптом scripts/make-game-qr.ts, руками не править.
import { QUIET_ZONE, type EcLevel } from '../qr/encoder';

/** bytes — длина текста, bits — матрица по строкам, старший бит первый, в base64. */
export interface StoredQr {
  version: number;
  level: EcLevel;
  size: number;
  bytes: number;
  bits: string;
}

export type GameId = 'snake' | 'breakout';

export const GAMES: Record<GameId, StoredQr> = {
  snake: ${game('snakeGame.html')},
  breakout: ${game('breakout.html')},
};

/** Событие календаря из phoneCodes.ts. */
export const EVENT_QR: Record<'ru' | 'en', StoredQr> = {
  ru: ${event('ru')},
  en: ${event('en')},
};

/** Матрица вместе с белым полем, в том виде, который ждёт scanGrid: 1 — чёрная клетка. */
export function storedGrid({ size, bits }: StoredQr): Uint8Array {
  const side = size + QUIET_ZONE * 2;
  const packed = atob(bits);
  const grid = new Uint8Array(side * side);
  for (let i = 0; i < size * size; i++) {
    const dark = (packed.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    grid[(Math.floor(i / size) + QUIET_ZONE) * side + (i % size) + QUIET_ZONE] = dark;
  }
  return grid;
}

export const gameGrid = (id: GameId) => storedGrid(GAMES[id]);
`,
);
