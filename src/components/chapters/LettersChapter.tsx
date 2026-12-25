import { useEffect, useMemo, useState } from 'react';
import { hex, showChar } from '../../lib/describe';
import { INK, WHITE } from '../../lib/palette';
import { useT } from '../../lib/lang';
import { en } from '../../lib/words';
import { utf8, type QrCode } from '../../qr/encoder';
import { Button } from '../ui';
import { Term } from '../Engineering';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

/** The character these bytes make, or null if no such sequence exists. */
function decode(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if ([...text].length !== 1 || /[\p{C}\p{Z}]/u.test(text)) return text === ' ' ? text : null;
    return text;
  } catch {
    return null;
  }
}

export function LettersChapter({ qr }: { qr: QrCode }) {
  const t = useT();
  const chars = useMemo(() => [...qr.text], [qr.text]);
  const [index, setIndex] = useState(0);
  const char = chars[index] ?? chars[0];
  const [bytes, setBytes] = useState(() => utf8(char));
  useEffect(() => setIndex(0), [qr.text]);
  useEffect(() => setBytes(utf8(char)), [char, index]);

  const original = utf8(char);
  const edited = bytes.length === original.length && bytes.some((b, i) => b !== original[i]);
  const result = decode(bytes);
  const toggle = (row: number, weight: number) => setBytes(bytes.map((b, i) => (i === row ? b ^ weight : b)));

  return (
    <Chapter
      id="letters"
      number="02"
      title={t('Как буква становится клетками', 'How a letter becomes cells')}
      note={t('Байты и биты', 'Bytes and bits')}
      lead={t(
        'Код может быть и цветным, но сканер про каждую клетку решает одно: тёмная она или светлая. Это два варианта, поэтому текст сначала переводят в нули и единицы. У каждого знака есть номер в общей таблице: у H это 72. Номер собирают из чисел 128, 64, 32, 16, 8, 4, 2 и 1. Число взяли — клетка чёрная, не взяли — белая. Клетка — это бит, восемь клеток — байт.',
        'A code can be in color, but the scanner decides just one thing about each cell: is it dark or light? That gives two options, so the text is first turned into zeros and ones. Every character has a number in a shared table: H is 72. That number is put together from 128, 64, 32, 16, 8, 4, 2 and 1. If a number is used, its cell is black; if not, it is white. One cell is a bit, and eight cells make a byte.',
      )}
      deep={
        <>
          {t(
            'Таблица называется Юникод, а способ записи — UTF-8: первые 128 номеров занимают один байт и совпадают с ASCII. В знаке из нескольких байт старшие биты служебные: 110, 1110 или 11110 в первом байте и 10 в остальных. Поэтому случайная правка часто даёт несуществующий знак.',
            'The table is called Unicode, and the way it is written down is UTF-8: the first 128 numbers take one byte and match ASCII. In a multi-byte character the leading bits are service bits: 110, 1110 or 11110 in the first byte and 10 in the rest. That is why a random edit often gives a character that does not exist.',
          )}
          <Cite id="utf8" />
        </>
      }
    >
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,38rem)_minmax(0,11rem)_minmax(0,1fr)]">
        <div>
          <div className="grid gap-4">
            {[...bytes].map((byte, row) => {
              const taken = WEIGHTS.filter((w) => byte & w);
              return (
                <div key={row}>
                  <div className="grid grid-cols-8 gap-1">
                    {WEIGHTS.map((w) => {
                      const on = (byte & w) !== 0;
                      return (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={on}
                          aria-label={t(`Байт ${row + 1}, число ${w}: ${on ? 'взято' : 'не взято'}`, `Byte ${row + 1}, number ${w}: ${on ? 'used' : 'not used'}`)}
                          onClick={() => toggle(row, w)}
                          className="group text-center"
                        >
                          <span className={`block font-mono text-[14px] sm:text-[16px] ${on ? 'font-semibold' : 'text-muted'}`}>{w}</span>
                          <span
                            className={`mt-1 grid w-full place-items-center border border-ink font-mono text-[20px] group-hover:border-data group-hover:outline-2 group-hover:outline-data ${bytes.length > 2 ? 'h-10' : 'aspect-square max-h-16'}`}
                            style={{ background: on ? INK : WHITE, color: on ? WHITE : INK }}
                          >
                            {on ? 1 : 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 font-mono text-[16px]">
                    {taken.length > 1 ? `${taken.join(' + ')} = ` : ''}<b className="font-semibold">{byte}</b>
                    <Term className="ml-3">{hex(byte)}</Term>
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex max-h-32 flex-wrap gap-1 overflow-y-auto" role="group" aria-label={t('Знаки твоего текста', 'Characters of your text')}>
            {chars.map((c, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === index}
                onClick={() => { setIndex(i); setBytes(utf8(c)); }}
                className={`min-h-11 min-w-11 border px-2 font-mono text-[20px] font-medium ${i === index ? 'border-data bg-data text-white' : 'border-data bg-white hover:bg-panel'}`}
              >
                {showChar(c)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-40 flex-col items-center justify-center border border-rule bg-white p-3 text-center">
          <span className={`leading-none font-semibold ${result === null ? 'text-[44px] text-muted' : 'text-[96px]'}`}>{result === null ? '—' : showChar(result)}</span>
          <span className="mt-3 text-[14px] leading-snug text-muted">{result === null ? t('такого знака нет', 'no such character') : t(`знак из ${bytes.length} ${bytes.length === 1 ? 'байта' : 'байт'}`, `takes ${en(bytes.length, 'byte')}`)}</span>
        </div>

        <div className="text-[16px] leading-relaxed">
          <p>
            {t(
              'Щёлкай по клеткам и смотри, как меняется знак. Так же он изменился бы, если бы сканер ошибся в одной клетке и нечем было его поправить.',
              'Click the cells and watch the character change. The same would happen if the scanner got one cell wrong and had nothing to correct it with.',
            )}
          </p>
          <p className="mt-3">
            {t(
              'Английская буква занимает один байт, русская — два, эмодзи — обычно четыре. Поэтому код с русским текстом получается крупнее, чем с английским той же длины.',
              'An English letter takes one byte, an accented or Cyrillic one takes two, and an emoji usually takes four. So a code with Russian text comes out bigger than one with English text of the same length.',
            )}
          </p>
          <Button className="mt-4" onClick={() => setBytes(original)} disabled={!edited}>{t(`Вернуть «${showChar(char)}»`, `Back to “${showChar(char)}”`)}</Button>
        </div>
      </div>
    </Chapter>
  );
}
