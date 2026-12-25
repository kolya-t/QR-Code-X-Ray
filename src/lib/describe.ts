import { QUIET_ZONE, segmentIndexOf, type QrCode, type QrModule, type Segment } from '../qr/encoder';
import { TYPE_COLOR } from './palette';
import type { Text, Translate } from './lang';
import { bytes, en, plural } from './words';

const byteMaps = new WeakMap<QrCode, Int32Array>();

/** The module that holds a bit of the data stream (before the blocks are interleaved). */
export function moduleOfDataBit(qr: QrCode, bit: number): number {
  let map = byteMaps.get(qr);
  if (!map) {
    map = new Int32Array(qr.codewords.length);
    for (const cw of qr.codewords) if (cw.dataIndex >= 0) map[cw.dataIndex] = cw.index;
    byteMaps.set(qr, map);
  }
  return qr.path[map[bit >> 3] * 8 + (bit & 7)];
}

export const segmentModules = (qr: QrCode, s: Segment): number[] =>
  Array.from({ length: s.length }, (_, i) => moduleOfDataBit(qr, s.start + i));

export const codewordModules = (qr: QrCode, index: number): number[] => qr.path.slice(index * 8, index * 8 + 8);

export const hex = (v: number) => '0x' + v.toString(16).toUpperCase().padStart(2, '0');

export const showChar = (c: string) => (c === ' ' ? '␣' : c === '\n' ? '↵' : c);

export interface Description {
  title: string;
  text: string;
  /** What the standard calls it and what an engineer should know beyond the main text. */
  term: string;
  deep: string;
  color: string;
  /** The whole logical group of the module. */
  group: number[];
  /** Related modules: the other bytes of the same letter. */
  related: number[];
  /** Bits of the group if the group is a number, most significant bit first. */
  bits?: { value: number; index: number }[];
  /** The numeric value of the group if it holds exactly one byte. */
  value?: number;
}

const FINDER_TITLES: Text[] = [
  { ru: 'Левый верхний «глаз»', en: 'Top-left eye' },
  { ru: 'Правый верхний «глаз»', en: 'Top-right eye' },
  { ru: 'Левый нижний «глаз»', en: 'Bottom-left eye' },
];

/** In plain words: title and text. Then for engineers: the term and what the text does not say. */
type Copy = [title: string, text: string, term: string, deep: string];

/** What this module is. */
export function describeModule(qr: QrCode, index: number, t: Translate): Description {
  const mod = qr.modules[index];
  const color = TYPE_COLOR[mod.type];
  const same = (test: (m: QrModule) => boolean) => qr.modules.flatMap((m, i) => (test(m) ? [i] : []));
  const asBits = (group: number[]) => group.map((i) => ({ value: qr.modules[i].raw, index: i }));
  const base = { color, related: [] as number[] };
  const say = (ru: Copy, en: Copy) => {
    const [title, text, term, deep] = t(ru, en);
    return { title, text, term, deep };
  };

  switch (mod.type) {
    case 'finder': {
      const name = FINDER_TITLES[mod.finderId];
      return {
        ...base,
        ...say(
          [
            name.ru,
            'По трём таким квадратам камера находит код в кадре. Четвёртый угол намеренно пустой: по нему видно, как код повёрнут.',
            'Поисковый узор',
            'Любая прямая через его центр даёт полосы 1:1:3:1:1, под каким бы углом её ни провели.',
          ],
          [
            name.en,
            'The camera finds the code in the frame by three squares like this. The fourth corner is left empty on purpose: it shows which way the code is turned.',
            'Finder pattern',
            'Any line through its center gives stripes in the ratio 1:1:3:1:1, whatever the angle.',
          ],
        ),
        group: same((m) => m.type === 'finder' && m.finderId === mod.finderId),
      };
    }
    case 'separator':
      return {
        ...base,
        ...say(
          ['Белая полоска у «глаза»', 'Отделяет «глаз» от остального рисунка, чтобы они не слились.', 'Разделитель', 'Полоса шириной в один модуль.'],
          ['White strip by the eye', 'Keeps the eye apart from the rest of the picture so they do not merge.', 'Separator', 'A strip one module wide.'],
        ),
        group: same((m) => m.type === 'separator' && m.finderId === mod.finderId),
      };
    case 'timing':
      return {
        ...base,
        ...say(
          [
            'Линейка', `Чёрные и белые клетки чередуются по одной. По ним сканер считает, сколько клеток в строке: здесь ${qr.size}.`,
            'Полосы синхронизации', 'Строка 6 и столбец 6, счёт с нуля. Они задают шаг сетки.',
          ],
          [
            'Ruler', `Black and white cells take turns, one by one. The scanner uses them to count the cells in a row: ${qr.size} here.`,
            'Timing patterns', 'Row 6 and column 6, counting from zero. They set the pitch of the grid.',
          ],
        ),
        group: same((m) => m.type === 'timing'),
      };
    case 'alignment':
      return {
        ...base,
        ...say(
          [
            'Малый квадрат', 'Помогает выпрямить картинку, если код сняли под углом или он лежит на изогнутой поверхности.',
            'Выравнивающий узор', 'Дополнительная опорная точка для поправки на перспективу. Есть начиная с версии 2.',
          ],
          [
            'Small square', 'Helps straighten the picture when the code is shot at an angle or sits on a curved surface.',
            'Alignment pattern', 'An extra reference point for correcting perspective. Present from version 2 up.',
          ],
        ),
        group: same((m) => m.type === 'alignment'),
      };
    case 'dark':
      return {
        ...base,
        ...say(
          ['Всегда чёрная клетка', 'Так требует стандарт. Информации в ней нет.', 'Тёмный модуль', 'Его место зависит только от версии V: строка 4V + 9, столбец 8.'],
          ['Always black', 'The standard says so. This cell carries no information.', 'Dark module', 'Its place depends only on the version V: row 4V + 9, column 8.'],
        ),
        group: [index],
      };
    case 'remainder':
      return {
        ...base,
        ...say(
          [
            'Лишние клетки', 'Байту нужно 8 клеток, а в конце их осталось только 7. Они ничего не значат.',
            'Остаточные биты', 'В них пишут нули, а маска действует и на них.',
          ],
          [
            'Leftover cells', 'A byte needs 8 cells, and only 7 are left at the end. They mean nothing.',
            'Remainder bits', 'They are set to zero, and the mask applies to them too.',
          ],
        ),
        group: same((m) => m.type === 'remainder'),
      };
    case 'format': {
      const group = same((m) => m.type === 'format' && m.formatCopy === mod.formatCopy)
        .sort((a, b) => qr.modules[b].formatBit - qr.modules[a].formatBit);
      const copy = mod.formatCopy + 1;
      return {
        ...base,
        ...say(
          [
            `Служебная запись, копия ${copy} из 2`,
            `Инструкция для сканера: на код наложена маска ${qr.mask}, уровень защиты ${qr.level}. Без неё остальное не прочитать, поэтому запись хранится в двух местах.`,
            'Строка формата',
            '15 бит: 2 бита уровня, 3 бита номера маски и 10 проверочных. Код BCH(15, 5) исправляет до 3 ошибок в каждой копии.',
          ],
          [
            `Format note, copy ${copy} of 2`,
            `Instructions for the scanner: mask ${qr.mask} was applied, and the protection level is ${qr.level}. Nothing else can be read without it, so it is stored in two places.`,
            'Format string',
            '15 bits: 2 for the level, 3 for the mask number and 10 check bits. The BCH(15, 5) code fixes up to 3 errors in each copy.',
          ],
        ),
        group,
        bits: asBits(group),
      };
    }
    case 'ec': {
      const cw = qr.codewords[mod.byteIndex];
      const block = qr.blocks[cw.block];
      const group = codewordModules(qr, cw.index);
      const at = cw.indexInBlock - block.data.length + 1;
      const all = block.ec.length;
      const fix = block.correctable;
      const many = qr.blocks.length > 1;
      return {
        ...base,
        ...say(
          [
            `Запасной байт ${at} из ${all}`,
            `Букв здесь нет. Это число, вычисленное сразу из всего текста${many ? ' своей части' : ''}. По таким байтам сканер восстанавливает стёртое: этого запаса хватит на ${fix} ${plural(fix, 'испорченный байт', 'испорченных байта', 'испорченных байт')}.`,
            'Байт Рида — Соломона',
            `В блоке слов данных ${block.data.length}, проверочных ${all}. Предел коррекции: ⌊${all} / 2⌋ = ${fix}.`,
          ],
          [
            `Spare byte ${at} of ${all}`,
            `There are no letters here. This is a number calculated from ${many ? 'its whole part of the text' : 'the whole text'} at once. The scanner rebuilds erased bytes from numbers like this: the supply covers ${en(fix, 'damaged byte')}.`,
            'Reed–Solomon byte',
            `The block has ${block.data.length} data codewords and ${all} check codewords. Correction limit: ⌊${all} / 2⌋ = ${fix}.`,
          ],
        ),
        group,
        bits: asBits(group),
        value: cw.value,
      };
    }
    case 'data': {
      const s = qr.segments[segmentIndexOf(qr, mod)];
      const group = segmentModules(qr, s);
      const common = { ...base, group, bits: asBits(group), value: s.length === 8 ? parseInt(s.bits, 2) : undefined };
      switch (s.kind) {
        case 'mode':
          return {
            ...common,
            ...say(
              ['Тип записи', 'Первые четыре клетки сообщают сканеру, что дальше идёт текст, записанный байтами.', 'Индикатор режима', '0100 — байтовый режим. Есть ещё цифровой, буквенно-цифровой и кандзи.'],
              ['Type of content', 'The first four cells tell the scanner that what follows is text written as bytes.', 'Mode indicator', '0100 is byte mode. There are also numeric, alphanumeric and kanji modes.'],
            ),
          };
        case 'length':
          return {
            ...common,
            ...say(
              [
                'Длина текста', `Отсюда сканер узнаёт, где остановиться: текст занимает ${bytes(qr.textBytes, (ru) => ru)}.`,
                'Счётчик символов', 'В байтовом режиме занимает 8 бит, а начиная с версии 10 — 16.',
              ],
              [
                'Text length', `This tells the scanner where to stop: the text takes ${en(qr.textBytes, 'byte')}.`,
                'Character count', 'In byte mode it takes 8 bits, and 16 from version 10 up.',
              ],
            ),
          };
        case 'char': {
          const related = qr.segments
            .filter((x) => x.kind === 'char' && x.charIndex === s.charIndex && x !== s)
            .flatMap((x) => segmentModules(qr, x));
          const total = s.bytesInChar!;
          const face = showChar(s.char!);
          const value = parseInt(s.bits, 2);
          const nth = s.byteInChar! + 1;
          const code = 'U+' + s.char!.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
          return {
            ...common,
            related,
            ...(total > 1
              ? say(
                  [
                    `Знак «${face}», байт ${nth} из ${total}`,
                    `Этот знак занимает ${total} байта, здесь выделен один из них. Остальные обведены тонкой линией.`,
                    'UTF-8',
                    `Код в Юникоде ${code}. Первые биты каждого байта служебные.`,
                  ],
                  [
                    `Character “${face}”, byte ${nth} of ${total}`,
                    `This character takes ${total} bytes, and one of them is highlighted here. The others have a thin outline.`,
                    'UTF-8',
                    `Its Unicode code point is ${code}. The leading bits of every byte are service bits.`,
                  ],
                )
              : say(
                  [
                    `Знак «${face}»`,
                    `Компьютер хранит знаки как числа. У «${face}» номер ${value}, и эти 8 клеток — он же, записанный нулями и единицами.`,
                    'UTF-8',
                    `Код в Юникоде ${code}, один байт, как в ASCII.`,
                  ],
                  [
                    `Character “${face}”`,
                    `Computers store characters as numbers. “${face}” is number ${value}, and these 8 cells are that number written in zeros and ones.`,
                    'UTF-8',
                    `Its Unicode code point is ${code}, one byte, the same as in ASCII.`,
                  ],
                )),
          };
        }
        case 'terminator':
          return {
            ...common,
            ...say(
              ['Конец текста', 'Четыре нуля означают, что дальше текста нет.', 'Терминатор', 'Стоит на месте индикатора режима и равен 0000.'],
              ['End of text', 'Four zeros mean there is no more text.', 'Terminator', 'It sits where a mode indicator would be and equals 0000.'],
            ),
          };
        default:
          return {
            ...common,
            ...say(
              [
                'Свободное место', 'Текст короче, чем место под него. Остаток заполняют двумя чередующимися байтами, смысла в них нет.',
                'Байты-заполнители', '0xEC и 0x11 по очереди, пока не кончится место под данные.',
              ],
              [
                'Free space', 'The text is shorter than the space set aside for it. The rest is filled with two alternating bytes that mean nothing.',
                'Pad codewords', '0xEC and 0x11 in turn until the data capacity is full.',
              ],
            ),
          };
      }
    }
  }
}

/** The module under a point of the canvas, or null. Coordinates are in modules from the corner of the quiet zone. */
export function moduleAt(size: number, x: number, y: number): number | null {
  const c = Math.floor(x) - QUIET_ZONE;
  const r = Math.floor(y) - QUIET_ZONE;
  return r >= 0 && c >= 0 && r < size && c < size ? r * size + c : null;
}
