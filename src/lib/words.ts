import type { Translate } from './lang';

export const plural = (n: number, one: string, few: string, many: string) => {
  const d = Math.abs(n) % 10;
  const h = Math.abs(n) % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
};

/** Английское число с существительным: 1 byte, 2 bytes. */
export const en = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const words = (n: number, t: Translate) => t(`${n} ${plural(n, 'слово', 'слова', 'слов')}`, en(n, 'codeword'));
export const bytes = (n: number, t: Translate) => t(`${n} ${plural(n, 'байт', 'байта', 'байт')}`, en(n, 'byte'));
export const cells = (n: number, t: Translate) => t(`${n} ${plural(n, 'клетка', 'клетки', 'клеток')}`, en(n, 'cell'));
