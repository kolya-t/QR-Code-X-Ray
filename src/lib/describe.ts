import { QUIET_ZONE, segmentIndexOf, type QrCode, type QrModule, type Segment } from '../qr/encoder';
import { TYPE_COLOR } from './palette';
import type { Text, Translate } from './lang';
import { bytes, en, plural } from './words';

const byteMaps = new WeakMap<QrCode, Int32Array>();

/** Индекс модуля, в котором лежит бит потока данных (до чередования блоков). */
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
  color: string;
  /** Вся логическая группа модуля. */
  group: number[];
  /** Родственные модули: остальные байты той же буквы. */
  related: number[];
  /** Биты группы, если группа — число: по порядку от старшего к младшему. */
  bits?: { value: number; index: number }[];
  /** Числовое значение группы, если в ней ровно байт. */
  value?: number;
}

const FINDER_TITLES: Text[] = [
  { ru: 'Левый верхний «глаз»', en: 'Top-left eye' },
  { ru: 'Правый верхний «глаз»', en: 'Top-right eye' },
  { ru: 'Левый нижний «глаз»', en: 'Bottom-left eye' },
];

/** Заголовок и текст обычными словами, затем заголовок и текст терминами. */
type Copy = [plainTitle: string, plainText: string, fullTitle: string, fullText: string];

/** Что это за модуль. detail = false — обычными словами, true — терминами стандарта. */
export function describeModule(qr: QrCode, index: number, detail: boolean, t: Translate): Description {
  const mod = qr.modules[index];
  const color = TYPE_COLOR[mod.type];
  const same = (test: (m: QrModule) => boolean) => qr.modules.flatMap((m, i) => (test(m) ? [i] : []));
  const asBits = (group: number[]) => group.map((i) => ({ value: qr.modules[i].raw, index: i }));
  const base = { color, related: [] as number[] };
  const say = (ru: Copy, en: Copy) => {
    const copy = t(ru, en);
    return detail ? { title: copy[2], text: copy[3] } : { title: copy[0], text: copy[1] };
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
            name.ru,
            'Любая прямая через его центр даёт полосы 1:1:3:1:1 под любым углом. По трём таким квадратам камера находит код и понимает, как он повёрнут.',
          ],
          [
            name.en,
            'The camera finds the code in the frame by three squares like this. The fourth corner is left empty on purpose: it shows which way the code is turned.',
            name.en,
            'Any line through its center gives stripes in the ratio 1:1:3:1:1, at any angle. By three such finder patterns the camera locates the symbol and its orientation.',
          ],
        ),
        group: same((m) => m.type === 'finder' && m.finderId === mod.finderId),
      };
    }
    case 'separator':
      return {
        ...base,
        ...say(
          ['Белая полоска у «глаза»', 'Отделяет «глаз» от остального рисунка, чтобы они не слились.', 'Разделитель', 'Белая полоса в один модуль не даёт данным слиться с рамкой «глаза».'],
          ['White strip by the eye', 'Keeps the eye apart from the rest of the picture so they do not merge.', 'Separator', 'A white strip one module wide keeps the data from merging with the frame of the finder pattern.'],
        ),
        group: same((m) => m.type === 'separator' && m.finderId === mod.finderId),
      };
    case 'timing':
      return {
        ...base,
        ...say(
          [
            'Линейка', `Чёрные и белые клетки чередуются по одной. По ним сканер считает, сколько клеток в строке: здесь ${qr.size}.`,
            'Полоса синхронизации', `Чередование чёрных и белых модулей в строке 6 и столбце 6. По нему сканер отсчитывает шаг сетки: здесь ${qr.size} модулей на сторону.`,
          ],
          [
            'Ruler', `Black and white cells take turns, one by one. The scanner uses them to count the cells in a row: ${qr.size} here.`,
            'Timing pattern', `Alternating black and white modules in row 6 and column 6. The scanner measures the pitch of the grid by them: ${qr.size} modules per side here.`,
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
            'Выравнивающий узел', 'Четвёртая опорная точка. По ней сканер исправляет перспективу, когда код снят под углом. Есть начиная с версии 2.',
          ],
          [
            'Small square', 'Helps straighten the picture when the code is shot at an angle or sits on a curved surface.',
            'Alignment pattern', 'The fourth reference point. The scanner corrects perspective by it when the code is shot at an angle. Present from version 2 up.',
          ],
        ),
        group: same((m) => m.type === 'alignment'),
      };
    case 'dark':
      return {
        ...base,
        ...say(
          ['Всегда чёрная клетка', 'Так требует стандарт. Информации в ней нет.', 'Тёмный модуль', 'Всегда чёрный. Стандарт закрепил это место, данных в нём нет.'],
          ['Always black', 'The standard says so. This cell carries no information.', 'Dark module', 'Always black. The standard reserves this spot, and it holds no data.'],
        ),
        group: [index],
      };
    case 'remainder':
      return {
        ...base,
        ...say(
          [
            'Лишние клетки', 'Байту нужно 8 клеток, а в конце их осталось только 7. Они ничего не значат.',
            'Остаточные модули', 'Площадь этой версии не делится на 8 нацело, и 7 модулей лишние. Их заполняют нулями и маскируют вместе со всеми.',
          ],
          [
            'Leftover cells', 'A byte needs 8 cells, and only 7 are left at the end. They mean nothing.',
            'Remainder modules', 'The data area of this version does not divide evenly by 8, so 7 modules are left over. They are set to zero and masked like the rest.',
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
            `Строка формата, копия ${copy} из 2`,
            `15 бит: 2 бита уровня (${qr.level}), 3 бита номера маски (${qr.mask}) и 10 проверочных бит BCH. Код BCH исправляет до 3 ошибок в каждой копии.`,
          ],
          [
            `Format note, copy ${copy} of 2`,
            `Instructions for the scanner: mask ${qr.mask} was applied, and the protection level is ${qr.level}. Nothing else can be read without it, so it is stored in two places.`,
            `Format string, copy ${copy} of 2`,
            `15 bits: 2 for the level (${qr.level}), 3 for the mask number (${qr.mask}) and 10 BCH check bits. The BCH code fixes up to 3 errors in each copy.`,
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
            `Байт Рида — Соломона ${at} из ${all}`,
            `Вычислен сразу из всех ${block.data.length} байт данных${many ? ` блока ${cw.block + 1}` : ''}. Своего смысла не несёт, но вместе с остальными чинит до ${fix} испорченных слов.`,
          ],
          [
            `Spare byte ${at} of ${all}`,
            `There are no letters here. This is a number calculated from ${many ? 'its whole part of the text' : 'the whole text'} at once. The scanner rebuilds erased bytes from numbers like this: the supply covers ${en(fix, 'damaged byte')}.`,
            `Reed–Solomon byte ${at} of ${all}`,
            `Calculated from all ${block.data.length} data bytes${many ? ` of block ${cw.block + 1}` : ''} at once. It means nothing alone, but together these bytes fix up to ${fix} damaged codewords.`,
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
              ['Тип записи', 'Первые четыре клетки сообщают сканеру, что дальше идёт текст, записанный байтами.', 'Заголовок: режим', '0100 означает байтовый режим: дальше идут байты текста в UTF-8.'],
              ['Type of content', 'The first four cells tell the scanner that what follows is text written as bytes.', 'Header: mode', '0100 means byte mode: UTF-8 bytes of the text follow.'],
            ),
          };
        case 'length':
          return {
            ...common,
            ...say(
              [
                'Длина текста', `Отсюда сканер узнаёт, где остановиться: текст занимает ${bytes(qr.textBytes, (ru) => ru)}.`,
                'Заголовок: длина', `Сканер читает отсюда, сколько байт занимает сообщение: ${qr.textBytes}.`,
              ],
              [
                'Text length', `This tells the scanner where to stop: the text takes ${en(qr.textBytes, 'byte')}.`,
                'Header: length', `The scanner reads the size of the message here, in bytes: ${qr.textBytes}.`,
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
          const place = s.charIndex! + 1;
          const nth = s.byteInChar! + 1;
          return {
            ...common,
            related,
            ...(total > 1
              ? say(
                  [
                    `Знак «${face}», байт ${nth} из ${total}`,
                    `Этот знак занимает ${total} байта, здесь выделен один из них. Остальные обведены тонкой линией.`,
                    `Символ «${face}», байт ${nth} из ${total}`,
                    `В UTF-8 этот символ занимает ${total} байта. Соседние байты обведены тонкой линией. Место в сообщении: ${place}.`,
                  ],
                  [
                    `Character “${face}”, byte ${nth} of ${total}`,
                    `This character takes ${total} bytes, and one of them is highlighted here. The others have a thin outline.`,
                    `Character “${face}”, byte ${nth} of ${total}`,
                    `This character takes ${total} bytes in UTF-8. Its other bytes have a thin outline. Position in the message: ${place}.`,
                  ],
                )
              : say(
                  [
                    `Знак «${face}»`,
                    `Компьютер хранит знаки как числа. У «${face}» номер ${value}, и эти 8 клеток — он же, записанный нулями и единицами.`,
                    `Символ «${face}»`,
                    `Место в сообщении: ${place}. Число ${value} — код символа в таблице ASCII.`,
                  ],
                  [
                    `Character “${face}”`,
                    `Computers store characters as numbers. “${face}” is number ${value}, and these 8 cells are that number written in zeros and ones.`,
                    `Character “${face}”`,
                    `Position in the message: ${place}. The number ${value} is its ASCII code.`,
                  ],
                )),
          };
        }
        case 'terminator':
          return {
            ...common,
            ...say(
              ['Конец текста', 'Четыре нуля означают, что дальше текста нет.', 'Конец сообщения', 'Режим 0000: полезных данных дальше нет.'],
              ['End of text', 'Four zeros mean there is no more text.', 'Terminator', 'Mode 0000: no more useful data.'],
            ),
          };
        default:
          return {
            ...common,
            ...say(
              [
                'Свободное место', 'Текст короче, чем место под него. Остаток заполняют двумя чередующимися байтами, смысла в них нет.',
                'Заполнитель', 'Сообщение короче места, отведённого под данные. Остаток забивают чередованием байтов 0xEC и 0x11.',
              ],
              [
                'Free space', 'The text is shorter than the space set aside for it. The rest is filled with two alternating bytes that mean nothing.',
                'Padding', 'The message is shorter than the data capacity. The rest is filled by alternating bytes 0xEC and 0x11.',
              ],
            ),
          };
      }
    }
  }
}

/** Индекс модуля под точкой холста или null. Координаты — в модулях от угла тихой зоны. */
export function moduleAt(size: number, x: number, y: number): number | null {
  const c = Math.floor(x) - QUIET_ZONE;
  const r = Math.floor(y) - QUIET_ZONE;
  return r >= 0 && c >= 0 && r < size && c < size ? r * size + c : null;
}
