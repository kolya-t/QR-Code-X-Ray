// Создано скриптом scripts/make-game-qr.ts, руками не править.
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
  snake: { version: 25, level: 'L', size: 117, bytes: 1210, bits: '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' },
  breakout: { version: 25, level: 'L', size: 117, bytes: 1246, bits: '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' },
};

/** Событие календаря из phoneCodes.ts. */
export const EVENT_QR: Record<'ru' | 'en', StoredQr> = {
  ru: { version: 11, level: 'M', size: 61, bytes: 244, bits: '/r0HOO4zW/wRjim7OgTQbqSbH7qonrt0uUwEqkhV26e97Pszsy7BXtuEQEAxB/qqqqqqqq/gBvehGzfsAKNXlD/+uukvorzRikIG5gOgtru/+5vvGwmoOINIeyXm9nXYnPx8MoTKPM5sYmDNIvycEX7YPgntesQCAeM7mVurqOzEh6CEiNDkhDQej3JDJsJE8vs1r2EzqDuINzZx//779tqjUMBASpgumXoSdiZppvUg+gsuy/BpJ1uJtm295PyLNi7yqigt2oaUQj+f4vShgU8of8SIhPlLo/uoyv+kf8QUYKqsQSuhJKv9y+vlFSsJEJrrHl/xCg/rqt+nqmA2qEZKKEzGA+KHd/zfWfWsSEgIITB8APO8vr/4GBJljzaGgq7u3EnauChqiTURiLJ0iRj2YrD8b8/WfGtJsohAIwPk0QU+BmLrdhGg0GiI+xwG972j+v3/b8Ty3BAoYGrruHlM5YTi24st7FqLXI7I6hWi73zM2rEll81EYKYYT9uQv+aDvPvQwzsqbySSfy3u1P64yvwAQLa8QGosV/qAJOplKqvwT8azEsKBErpZVm/r78+V0vvLZWJEoi6mOyaNrEJnBLloVzMjKo/v5Pj//JZmgA==' },
  en: { version: 11, level: 'M', size: 61, bytes: 234, bits: '/s6uJc5wm/wR82qgw/bQboURRzkmLrt1acMPQcbV26kplPgvhy7BWpR0Z1xxB/qqqqqqqq/gF5AjFQ8NAIvb76+PfefIqQ0iUjPBuXKzuz0cdacMoTmGEWDGU00500OfgI2/Kg1brYlwE4eKq5QEKZ1XmZFIkQo64s0aCr7w0SrY8YzkbNwVhzh9hGV7QwodMKsWIVlAPQB5uk6gXeOqeCjUY7GlHBtoCWLx4ZaFNtYt89igO5vmOzJOrjpasItHy2nn2+2xAvpeeJ0R1BDRzZUynEqgY/6acvy0u/lUabtkZ7bUR2viVGvFKCvRH1ErHqILFP/Vyi+abd/2wvy8/DeNtDmMEoRk+cQ9Ud38UKu0GVGxfMJys949YMR73qGeM2Dt9DJO4svktrNp66JLUpauuVXiPH7Pj0EWRYIxwR+/1s0HfmpyVKpjXlzjtaPPuLjSvcfM2IhxBGLPfhjj6ichSqUYRZs6LKvFZG2l2h6EbQ0Lxs4KYQ6YEWFED68KxQUNhAHQapJDjKqqXyKrhvmkuvsAQOrsR3ZUU/uUpypdyWtQTxqRFvhhHLrOkW+LKc+F07g8OtOPvm6MvB5yBhqFBNamb2y9km/uPwk4o4+hgA==' },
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
