import { useCallback, useMemo, useState } from 'react';
import { Canvas, type Draw } from '../../lib/Canvas';
import { useT } from '../../lib/lang';
import { drawSymbol, geometry } from '../../lib/drawQr';
import { DAMAGE, DATA, EC, STEEL, WHITE } from '../../lib/palette';
import { applyDamage, emptyDamage, frameMatrix, Op, type DamageLayer } from '../../qr/damage';
import { decodeEan13, EAN_WIDTH, encodeEan13, isValid, possibleFixes } from '../../qr/ean13';
import { encodeQr, QUIET_ZONE } from '../../qr/encoder';
import { useScanner } from '../../lib/scanner';
import { scanGrid } from '../../qr/scan';
import { Button, Segmented } from '../ui';
import { CanCode } from './CanCode';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

const NUMBER = [4, 6, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 3];
const LEFT = 11;
const RIGHT = 7;
const HEIGHT = 40;

type Scratch = 'none' | 'across' | 'along';

/** The scratch: a share of the side, the same for both codes. */
const SCRATCH = { from: 0.42, to: 0.5 };

function Barcode({ digits, wrong, scratch = 'none', height = HEIGHT }: { digits: readonly number[]; wrong?: ReadonlySet<number>; scratch?: Scratch; height?: number }) {
  const bars = useMemo(() => encodeEan13(digits), [digits]);
  const width = LEFT + EAN_WIDTH + RIGHT;
  const t = useT();
  return (
    <svg viewBox={`0 0 ${width} ${height + 8}`} className="block w-full border border-rule bg-white" role="img" aria-label={`${t('Штрихкод', 'Barcode')} ${digits.join('')}`} shapeRendering="crispEdges">
      {bars.map((b, i) =>
        b.dark ? (
          <rect
            key={i}
            x={LEFT + i}
            y={4}
            width={1}
            height={height - (b.digit < 0 ? 0 : 3)}
            fill={b.digit < 0 ? STEEL : wrong?.has(b.digit) ? DAMAGE : b.digit === 12 ? EC : DATA}
          />
        ) : null,
      )}
      {scratch === 'across' && <rect x={0} y={4 + height * SCRATCH.from} width={width} height={height * (SCRATCH.to - SCRATCH.from)} fill={WHITE} stroke={DAMAGE} strokeWidth={0.3} />}
      {scratch === 'along' && <rect x={LEFT + EAN_WIDTH * SCRATCH.from} y={0} width={EAN_WIDTH * (SCRATCH.to - SCRATCH.from)} height={height + 8} fill={WHITE} stroke={DAMAGE} strokeWidth={0.3} />}
    </svg>
  );
}

/** The scan line crosses the code at different heights: one intact row is enough. */
function scanBarcode(digits: readonly number[], scratch: Scratch): boolean {
  const bars = encodeEan13(digits);
  for (let y = 0.5; y < HEIGHT; y++) {
    const row = bars.map((b, x) => {
      const hit =
        (scratch === 'across' && y >= HEIGHT * SCRATCH.from && y <= HEIGHT * SCRATCH.to) ||
        (scratch === 'along' && x + 0.5 >= EAN_WIDTH * SCRATCH.from && x + 0.5 <= EAN_WIDTH * SCRATCH.to);
      return b.dark && !hit ? 1 : 0;
    });
    if (decodeEan13(row)?.join('') === digits.join('')) return true;
  }
  return false;
}

function scratchQr(size: number, scratch: Scratch): DamageLayer {
  const d = emptyDamage(size);
  if (scratch === 'none') return d;
  const from = Math.round(size * SCRATCH.from);
  const to = Math.round(size * SCRATCH.to);
  for (let k = from; k < to; k++) {
    for (let i = 0; i < size; i++) {
      const [r, c] = scratch === 'across' ? [k, i] : [i, k];
      d.cells[(r + QUIET_ZONE) * d.side + c + QUIET_ZONE] = Op.White;
    }
  }
  return d;
}

function Verdict({ ok }: { ok: boolean }) {
  const t = useT();
  return <span className={`text-[19px] font-semibold ${ok ? 'text-ec' : 'text-damage'}`}>{ok ? t('Читается', 'Scans') : t('Не читается', 'Does not scan')}</span>;
}

export function BarcodeChapter() {
  const t = useT();
  const [digits, setDigits] = useState<number[]>(NUMBER);
  const changed = new Set(digits.flatMap((d, i) => (d !== NUMBER[i] ? [i] : [])));
  const valid = isValid(digits);
  const fixes = useMemo(() => possibleFixes(digits), [digits]);
  const bump = (i: number) => setDigits(digits.map((d, k) => (k === i ? (d + 1) % 10 : d)));

  const [scratch, setScratch] = useState<Scratch>('along');
  const text = NUMBER.join('');
  const qr = useMemo(() => encodeQr(text, 'H'), [text]);
  const layer = useMemo(() => scratchQr(qr.size, scratch), [qr, scratch]);
  const ready = useScanner() === 'ready';
  const qrReads = useMemo(() => ready && scanGrid(applyDamage(frameMatrix(qr.matrix, qr.size), layer), layer.side) === text, [ready, qr, layer, text]);
  const barReads = useMemo(() => scanBarcode(NUMBER, scratch), [scratch]);
  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      drawSymbol(ctx, geometry(w, h, qr.size, dpr), qr, { xray: true, damage: layer });
    },
    [qr, layer],
  );

  return (
    <Chapter
      id="barcode"
      number="01"
      title={t('От штрихкода к QR', 'From barcode to QR')}
      note={t('Та же идея, но в одну строку', 'The same idea in a single row')}
      lead={
        <>
          {t(
            'Штрихкод на товаре тоже записывает данные чёрным и белым, но полосками в один ряд, и влезает в него 13 цифр. Последняя цифра контрольная: её вычисляют из остальных. Если сканер ошибся, сумма не сойдётся, и он это заметит.',
            'A product barcode also stores data in black and white, but as bars in a single row, and it holds just 13 digits. The last one is a check digit, calculated from the others. If the scanner misreads something, the sum no longer adds up, and it notices.',
          )}
          <Cite id="checkDigit" />
        </>
      }
      deep={
        <>
          {t(
            'Правило EAN-13: цифры умножают по очереди на 1 и 3, и сумма должна делиться на 10. Каждая цифра занимает 7 полосок, а первая своих не имеет: её задаёт выбор одного из двух наборов рисунков для шести левых цифр.',
            'The EAN-13 rule: multiply the digits by 1 and 3 in turn, and the sum must be divisible by 10. Each digit takes 7 bar widths, except the first one, which has no bars of its own: it is encoded by which of two pattern sets the six left-hand digits use.',
          )}
          <Cite id="ean" />
        </>
      }
    >
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div>
          <Barcode digits={digits} wrong={changed} height={20} />
          <div className="mt-2 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-[3px] sm:gap-1" role="group" aria-label={t('Цифры штрихкода', 'Barcode digits')}>
            {digits.map((d, i) => {
              const color = changed.has(i) ? DAMAGE : i === 12 ? EC : DATA;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => bump(i)}
                  aria-label={t(`Цифра ${i + 1}: ${d}. Изменить`, `Digit ${i + 1}: ${d}. Change it`)}
                  className="min-h-12 font-mono text-[20px] font-semibold text-white hover:outline-2 hover:outline-ink sm:text-[24px]"
                  style={{ background: color }}
                >
                  {d}
                </button>
              );
            })}
            {!valid && fixes.map((f, i) => (
              <span key={i} className="border border-dashed border-damage bg-white py-1 text-center font-mono text-[16px] text-damage">{f}</span>
            ))}
          </div>
          <p className="mt-1.5 min-h-[1lh] text-[14px] text-muted">
            {valid
              ? t('Синие цифры — данные, зелёная — контрольная.', 'Blue digits are data, the green one is the check digit.')
              : t('Нижний ряд: какой стала бы каждая цифра, если бы ошибка была именно в ней.', 'Lower row: what each digit would have to be if the mistake were in that one.')}
          </p>
        </div>
        <div className="text-[17px] leading-[1.55]">
          <p className={`border px-3.5 py-2 text-[18px] font-semibold text-white ${valid && changed.size === 0 ? 'border-ec bg-ec' : 'border-damage bg-damage'}`} role="status">
            {changed.size === 0
              ? t('Сумма сошлась', 'The sum adds up')
              : valid
                ? t('Сумма сошлась, но цифры неверны', 'The sum adds up, but the digits are wrong')
                : t('Ошибка замечена', 'Mistake noticed')}
          </p>
          <p className="mt-3 min-h-[6lh]">
            {changed.size === 0
              ? t('Представь, что сканер прочитал одну цифру неверно. Щёлкни по любой, чтобы её изменить.', 'Imagine the scanner misread one digit. Click any digit to change it.')
              : valid
                ? t('Несколько ошибок погасили друг друга, и контрольная цифра их пропустила.', 'Several mistakes cancelled each other out, and the check digit missed them.')
                : t(
                    'Но где она? Исправить можно любую из 13 цифр, и каждый раз сумма сойдётся. Одной контрольной цифры хватает, чтобы заметить ошибку, но не чтобы её найти. Сканер просто попросит провести товар ещё раз.',
                    'But where is it? You could fix any of the 13 digits, and the sum would add up every time. One check digit is enough to notice a mistake but not to locate it. The scanner simply asks you to try again.',
                  )}
          </p>
          <Button className="mt-2" onClick={() => setDigits(NUMBER)} disabled={changed.size === 0}>{t('Вернуть верные цифры', 'Restore the digits')}</Button>
        </div>
      </div>

      <div className="mt-8 border-t border-rule pt-5">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div>
            <h3 className="text-[22px] leading-tight font-semibold">{t('Одинаковая царапина на обоих', 'The same scratch on both')}</h3>
            <p className="mt-1 max-w-[62ch] text-[17px] leading-[1.55]">{t(`В обоих кодах записано одно и то же число ${text}.`, `Both codes hold the same number, ${text}.`)}</p>
          </div>
          <Segmented
            label={t('Царапина', 'Scratch')}
            className="w-full sm:w-[27rem]"
            value={scratch}
            onChange={setScratch}
            options={[{ value: 'none', label: t('Без царапины', 'No scratch') }, { value: 'across', label: t('По горизонтали', 'Horizontal') }, { value: 'along', label: t('По вертикали', 'Vertical') }]}
          />
        </div>
        <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <Barcode digits={NUMBER} scratch={scratch} />
            <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-[17px] font-semibold">{t('Штрихкод, в магазинах с 1974 года', 'Barcode, in shops since 1974')}<Cite id="firstScan" /></span><Verdict ok={barReads} /></p>
            <p className="mt-1 text-[16px] leading-relaxed">
              {t(
                'Высота полосок ничего не записывает, она и есть запас: лучу хватает одной целой строки. Но если полоска стёрта на всю высоту, взять её больше неоткуда.',
                'The height of the bars stores nothing. It is the safety margin: the beam needs just one intact row. But once a bar is gone from top to bottom, there is nowhere else to get it from.',
              )}
            </p>
          </div>
          <div>
            <Canvas draw={draw} label={t(`QR-код с числом ${text}`, `QR code holding ${text}`)} className="mx-auto block aspect-square w-full max-w-[22rem] border border-rule bg-white md:mx-0" />
            <p className="mt-2 flex max-w-[22rem] flex-wrap items-baseline justify-between gap-x-4"><span className="text-[17px] font-semibold">{t('QR-код, 1994 год', 'QR code, 1994')}</span><Verdict ok={qrReads} /></p>
            <p className="mt-1 text-[16px] leading-relaxed">
              {t(
                'QR-код пишет данные и вширь, и ввысь: до 7089 цифр вместо 13. А запас в нём отдельный, он находит ошибки и исправляет их.',
                'A QR code stores data both across and down: up to 7089 digits instead of 13. Its safety margin is separate, and it can locate mistakes and fix them.',
              )}<Cite id="capacity" />
            </p>
          </div>
        </div>
        <p className="mt-5 max-w-[80ch] text-[16px] leading-relaxed">
          {t(
            'QR-код придумали в японской компании DENSO, чтобы следить за автодеталями на заводе: в штрихкод влезало около 20 знаков, и этого не хватало. Подразделение, где его создали, теперь называется DENSO WAVE.',
            'The QR code was created at the Japanese company DENSO to track car parts in a factory: a barcode held about 20 characters, and that was not enough. The division behind it is now called DENSO WAVE.',
          )}<Cite id="history" />
        </p>
      </div>

      <CanCode text={text} />
    </Chapter>
  );
}
