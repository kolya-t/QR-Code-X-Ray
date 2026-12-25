import { pick, type Text, type Translate } from '../lib/lang';
import { TYPE_COLOR } from '../lib/palette';
import type { ModuleType, QrCode } from '../qr/encoder';

export interface Part {
  title: Text;
  text: Text;
  types: ModuleType[];
}

/** The color of a part in the current style. */
export const partColor = (p: Part) => TYPE_COLOR[p.types[0]];
export const partOf = (type: ModuleType) => PARTS.findIndex((p) => p.types.includes(type));

/** The description of a part, with the text of the code put in. */
export function partText(p: Part, t: Translate, qr: QrCode): string {
  const chars = [...qr.text];
  // A non-breaking space keeps a short example on one line.
  const shown = chars.length > 24 ? `${chars.slice(0, 22).join('').trim()}…` : qr.text.replaceAll(' ', '\u00a0');
  return pick(t, p.text).replace('{text}', () => shown);
}

/** In the order the scanner reads the parts. */
export const PARTS: Part[] = [
  {
    title: { ru: 'Ориентиры', en: 'Landmarks' },
    text: {
      ru: 'Сначала камера ищет три больших квадрата в углах, их называют «глазами». По ним понятно, где код и как он повёрнут.',
      en: 'First the camera looks for the three big squares in the corners, known as eyes. They show where the code is and which way it is turned.',
    },
    types: ['finder', 'separator', 'timing', 'alignment', 'dark'],
  },
  {
    title: { ru: 'Служебная запись', en: 'Format note' },
    text: {
      ru: 'Затем сканер читает короткую инструкцию: как расшифровать остальные клетки.',
      en: 'Then the scanner reads a short instruction on how to decode the rest of the cells.',
    },
    types: ['format'],
  },
  {
    title: { ru: 'Текст', en: 'Text' },
    text: {
      ru: 'Дальше само сообщение, клетка за клеткой. Здесь это «{text}».',
      en: 'Next comes the message itself, cell by cell. Here it is “{text}”.',
    },
    types: ['data'],
  },
  {
    title: { ru: 'Запас', en: 'Spare' },
    text: {
      ru: 'И наконец числа, вычисленные из текста. По ним сканер восстанавливает то, что стёрто, испачкано или закрыто логотипом.',
      en: 'And finally, numbers calculated from the text. With them the scanner rebuilds whatever is erased, stained or covered by a logo.',
    },
    types: ['ec', 'remainder'],
  },
];
