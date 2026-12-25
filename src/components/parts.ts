import type { Text } from '../lib/lang';
import { TYPE_COLOR } from '../lib/palette';
import type { ModuleType } from '../qr/encoder';

export const SAMPLE = 'HELLO QR';
/** Non-breaking space: the example must not be split between lines. */
const SHOWN = SAMPLE.replace(' ', '\u00a0');

export interface Part {
  title: Text;
  text: Text;
  types: ModuleType[];
  /** A polyline from the edge of the part to its number and on to the label; one unit is a cell. */
  from: [number, number];
  mark: [number, number];
}

/** The color of a part in the current style. */
export const partColor = (p: Part) => TYPE_COLOR[p.types[0]];
export const partOf = (type: ModuleType) => PARTS.findIndex((p) => p.types.includes(type));

/** In the order the scanner reads the parts. */
export const PARTS: Part[] = [
  {
    title: { ru: 'Ориентиры', en: 'Landmarks' },
    text: {
      ru: 'Сначала камера ищет три больших квадрата в углах, их называют «глазами». По ним понятно, где код и как он повёрнут.',
      en: 'First the camera looks for the three big squares in the corners, known as eyes. They show where the code is and which way it is turned.',
    },
    types: ['finder', 'separator', 'timing', 'alignment', 'dark'],
    from: [29, 7.5],
    mark: [31, 7.5],
  },
  {
    title: { ru: 'Служебная запись', en: 'Format note' },
    text: {
      ru: 'Затем сканер читает короткую инструкцию: как расшифровать остальные клетки.',
      en: 'Then the scanner reads a short instruction on how to decode the rest of the cells.',
    },
    types: ['format'],
    from: [29, 12.5],
    mark: [31, 12.5],
  },
  {
    title: { ru: 'Текст', en: 'Text' },
    text: {
      ru: `Дальше само сообщение, клетка за клеткой. Здесь это «${SHOWN}».`,
      en: `Next comes the message itself, cell by cell. Here it is “${SHOWN}”.`,
    },
    types: ['data'],
    from: [29, 20.6],
    mark: [31, 20.6],
  },
  {
    title: { ru: 'Запас', en: 'Spare' },
    text: {
      ru: 'И наконец числа, вычисленные из текста. По ним сканер восстанавливает то, что стёрто, испачкано или закрыто логотипом.',
      en: 'And finally, numbers calculated from the text. With them the scanner rebuilds whatever is erased, stained or covered by a logo.',
    },
    types: ['ec', 'remainder'],
    from: [15, 29],
    mark: [15, 31],
  },
];
