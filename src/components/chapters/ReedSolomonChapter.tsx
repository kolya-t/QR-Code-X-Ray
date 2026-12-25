import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { DAMAGE, DATA, EC, INK, MUTED, PANEL, RULE, WHITE } from '../../lib/palette';
import type { EcLevel, QrCode } from '../../qr/encoder';
import { useT } from '../../lib/lang';
import { Button } from '../ui';
import { Cite } from '../Sources';
import { BreakStand } from '../stands/BreakStand';
import { Chapter } from './Chapter';
import { SpareSum } from './SpareSum';

/** y = −½x² + 4½x − 2: whole values at all seven points, 2, 5, 7, 8, 8, 7, 5. */
const P = (x: number) => -0.5 * x * x + 4.5 * x - 2;
const XS = [1, 2, 3, 4, 5, 6, 7];
const NEED = 3;
const PAD = { left: 34, right: 12, top: 14, bottom: 30 };
const Y_MIN = -1;
const Y_MAX = 11;
const CURVES = 11;
/** Milliseconds: a found point waits for the curve, then shows where its value comes from. */
const WAIT = 500;
const FIND = 900;

/**
 * How far a possible curve strays from the true one: a polynomial of degree ≤ 2
 * that is zero at every surviving point. Three points leave no freedom, only zero.
 */
function wobble(x: number, kept: number[], phase: number, time: number): number {
  const a = Math.sin(time * 1.1 + phase * 2.4);
  const b = Math.cos(time * 0.8 + phase * 1.7);
  if (kept.length >= NEED) return 0;
  if (kept.length === 2) return a * 0.62 * (x - kept[0]) * (x - kept[1]);
  if (kept.length === 1) return (x - kept[0]) * (a * 1.1 + b * 0.32 * (x - 4));
  return a * 3.2 + b * 1.1 * (x - 4) + Math.sin(phase * 3.1 + time * 0.6) * 0.3 * (x - 4) ** 2;
}

interface Props {
  qr: QrCode;
  level: EcLevel;
  onLevel: (level: EcLevel) => void;
}

export function ReedSolomonChapter({ qr, level, onLevel }: Props) {
  const reduced = useReducedMotion();
  const t = useT();
  const [erased, setErased] = useState<ReadonlySet<number>>(new Set([2, 5]));
  const [hover, setHover] = useState<number | null>(null);
  const spread = useRef(0);
  const lastKept = useRef<number[]>(XS);
  /** When the search for each erased point starts. The clock runs only while the chart is on screen. */
  const plan = useRef(new Map<number, number>());
  const clock = useRef({ t: 0, last: 0 });
  const [found, setFound] = useState('');

  const kept = XS.filter((x) => !erased.has(x));
  const solved = kept.length >= NEED;
  const toggle = (x: number) => {
    const next = new Set(erased);
    if (!next.delete(x)) next.add(x);
    setErased(next);
  };

  const draw = useCallback<Draw>(
    (ctx, w, h, _dpr, now) => {
      const time = reduced ? 3 : now / 1000;
      const keptNow = XS.filter((x) => !erased.has(x));
      const ok = keptNow.length >= NEED;
      if (!ok) lastKept.current = keptNow;
      const target = ok ? 0 : 1;
      spread.current = reduced ? target : spread.current + (target - spread.current) * 0.14;
      if (Math.abs(target - spread.current) < 0.002) spread.current = target;
      const s = spread.current;

      const c = clock.current;
      c.t += Math.min(50, now - c.last);
      c.last = now;
      for (const x of plan.current.keys()) if (!ok || !erased.has(x)) plan.current.delete(x);
      if (ok) for (const x of erased) if (!plan.current.has(x)) plan.current.set(x, Math.max(c.t + WAIT, ...[...plan.current.values()].map((v) => v + FIND * 0.8)));
      /** 0 — not looked for yet, 1 — found. */
      const progress = (x: number) => (reduced ? Number(ok) : ok ? Math.min(1, Math.max(0, (c.t - plan.current.get(x)!) / FIND)) : 0);
      setFound([...erased].filter((x) => progress(x) === 1).join());

      const iw = w - PAD.left - PAD.right;
      const ih = h - PAD.top - PAD.bottom;
      const X = (x: number) => PAD.left + ((x - 0.5) / 7) * iw;
      const Y = (y: number) => PAD.top + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * ih;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);

      if (hover !== null) {
        ctx.fillStyle = PANEL;
        ctx.fillRect(X(hover - 0.5), PAD.top, iw / 7, ih);
      }
      ctx.strokeStyle = RULE;
      ctx.lineWidth = 1;
      ctx.fillStyle = MUTED;
      ctx.font = '13px "IBM Plex Mono", monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      for (let y = 0; y <= 10; y += 2) {
        ctx.beginPath();
        ctx.moveTo(PAD.left, Math.round(Y(y)) + 0.5);
        ctx.lineTo(w - PAD.right, Math.round(Y(y)) + 0.5);
        ctx.stroke();
        ctx.fillText(String(y), PAD.left - 8, Y(y));
      }
      ctx.textAlign = 'center';
      for (const x of XS) ctx.fillText(iw < 440 ? String(x) : `x = ${x}`, X(x), h - PAD.bottom / 2 + 1);

      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD.left, PAD.top, iw, ih);
      ctx.clip();
      const curve = (offset: (x: number) => number) => {
        ctx.beginPath();
        for (let k = 0; k <= 90; k++) {
          const x = 0.5 + (k / 90) * 7;
          const y = Y(P(x) + offset(x));
          if (k) ctx.lineTo(X(x), y);
          else ctx.moveTo(X(x), y);
        }
      };
      if (s > 0) {
        for (let k = 0; k < CURVES; k++) {
          curve((x) => s * wobble(x, lastKept.current, k, time));
          ctx.strokeStyle = DAMAGE;
          ctx.globalAlpha = 0.2 + 0.45 * s;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        // Where an erased point could be: the curves of the bundle crossing its vertical.
        ctx.fillStyle = DAMAGE;
        ctx.globalAlpha = 0.7 * s;
        for (const x of erased) {
          for (let k = 0; k < CURVES; k++) ctx.fillRect(X(x) - 7, Y(P(x) + s * wobble(x, lastKept.current, k, time)) - 1, 14, 2);
        }
        ctx.globalAlpha = 1;
      }
      if (s < 1) {
        ctx.globalAlpha = 1 - s;
        curve(() => 0);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const r = Math.max(8, Math.min(12, iw / 60));
      for (const x of XS) {
        const color = x <= NEED ? DATA : EC;
        const px = X(x);
        const py = Y(P(x));
        const shape = () => {
          ctx.beginPath();
          if (x <= NEED) ctx.arc(px, py, r, 0, Math.PI * 2);
          else ctx.rect(px - r * 0.9, py - r * 0.9, r * 1.8, r * 1.8);
        };
        ctx.lineWidth = 2;
        if (!erased.has(x)) {
          shape();
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = WHITE;
          ctx.stroke();
          ctx.fillStyle = INK;
          ctx.font = '600 16px "IBM Plex Mono", monospace';
          ctx.fillText(String(P(x)), px, py - r - 13);
        } else if (progress(x) > 0) {
          // Up from the axis to the curve, then left to the scale: that is where the value comes from.
          const p = progress(x);
          const up = Math.min(1, p / 0.45);
          const left = Math.min(1, Math.max(0, (p - 0.45) / 0.35));
          const foot = Y(Y_MIN);
          ctx.strokeStyle = color;
          ctx.globalAlpha = p < 0.8 ? 1 : (1 - p) / 0.2;
          ctx.beginPath();
          ctx.moveTo(px, foot);
          ctx.lineTo(px, foot + (py - foot) * up);
          if (left) ctx.lineTo(px + (PAD.left - px) * left, py);
          ctx.stroke();
          ctx.globalAlpha = 1;
          if (up === 1) {
            shape();
            ctx.fillStyle = WHITE;
            ctx.fill();
            ctx.setLineDash([4, 3]);
            ctx.strokeStyle = color;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = INK;
            ctx.font = '600 16px "IBM Plex Mono", monospace';
            ctx.fillText(String(P(x)), px, py - r - 13);
          }
        }
        if (erased.has(x)) {
          const by = Y(Y_MIN) - 14;
          ctx.strokeStyle = DAMAGE;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px - 5, by - 5); ctx.lineTo(px + 5, by + 5);
          ctx.moveTo(px + 5, by - 5); ctx.lineTo(px - 5, by + 5);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
    [erased, hover, reduced],
  );

  const pointX = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.round(0.5 + ((e.clientX - box.left - PAD.left) / (box.width - PAD.left - PAD.right)) * 7);
    return x >= 1 && x <= 7 ? x : null;
  };

  const isFound = (x: number) => solved && found.split(',').includes(String(x));

  const b = qr.blocks[0];
  // In three small codes the standard keeps a few check bytes back, so it promises less than the math gives.
  const promised = b.correctable - (['1-L', '1-M', '2-L'].includes(`${qr.version}-${qr.level}`) ? 1 : 0);
  return (
    <Chapter
      id="reed-solomon"
      number="05"
      title={t('Как вернуть то, что стёрли', 'Bringing back what was erased')}
      note={t('Коды Рида — Соломона', 'Reed–Solomon codes')}
      lead={t(
        'К тексту добавляют запасные числа, вычисленные из него. Самый простой запас — сумма: если одно число пропало, его находят вычитанием. Но две пропажи сумма уже не вернёт. Чтобы пережить больше потерь, нужны запасные числа поумнее.',
        'Spare numbers, calculated from the text, are added to it. The simplest spare is a sum: if one number goes missing, subtraction brings it back. But a sum cannot bring back two. To survive bigger losses, the spare numbers have to be smarter.',
      )}
      deep={
        <>
          {t(
            `Коды Рида — Соломона работают в поле GF(256) с полиномом 0x11D: сложение там — XOR, а результат любой операции снова помещается в байт. В твоём коде блок из ${b.data.length} байт данных задаёт полином степени ${b.data.length - 1}, а ${b.ec.length} проверочных байт позволяют исправить ⌊${b.ec.length} / 2⌋ = ${b.correctable} ошибок в неизвестных местах.${promised < b.correctable ? ` Стандарт для такого маленького кода обещает ${promised}: так меньше риск прочитать его неверно.` : ''}`,
            `Reed–Solomon codes work in the field GF(256) with the polynomial 0x11D: addition there is XOR, and the result of any operation fits in a byte again. In your code, a block of ${b.data.length} data bytes defines a polynomial of degree ${b.data.length - 1}, and ${b.ec.length} check bytes can fix ⌊${b.ec.length} / 2⌋ = ${b.correctable} errors at unknown positions.${promised < b.correctable ? ` For a code this small the standard promises ${promised}, which lowers the risk of a wrong reading.` : ''}`,
          )}
          <Cite id="parity" />
        </>
      }
    >
      <div className="grid gap-x-10 gap-y-3 border-t border-rule pt-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <h3 className="text-[22px] leading-tight font-semibold">{t('Один запас спасает от одной потери', 'One spare covers one loss')}</h3>
          <p className="mt-2 max-w-[52ch] text-[17px] leading-[1.55]">
            {t(
              'Щёлкни по числу, чтобы стереть его, а потом сотри второе. Повторный щелчок возвращает число. Контрольная цифра штрихкода — такая же сумма: стёртую цифру она вернула бы, но неверную без посторонней помощи не найдёт.',
              'Click a number to erase it, then erase another one. Click again to put it back. The check digit of a barcode is the same kind of sum: it could bring back an erased digit, but it cannot find a wrong one on its own.',
            )}
          </p>
        </div>
        <SpareSum />
      </div>

      <div className="mt-8 border-t border-rule pt-5">
        <h3 className="text-[22px] leading-tight font-semibold">{t('Четыре запаса спасают от четырёх', 'Four spares cover four losses')}</h3>
        <p className="mt-2 max-w-[78ch] text-[17px] leading-[1.55]">
          {t(
            'Через три точки проходит только одна парабола. Три синие точки — данные, четыре зелёные поставлены на ту же кривую про запас. Сотри любые четыре из семи: оставшиеся три всё равно укажут на ту же параболу, а она — на пропавшие точки. Сотри пятую, и подойдёт бесконечно много кривых.',
            'Only one parabola passes through three given points. The three blue points are data; the four green ones sit on the same curve as spares. Erase any four of the seven: the three that remain still point to the same parabola, and it points to the missing ones. Erase a fifth, and infinitely many curves fit.',
          )}<Cite id="curve" />
        </p>
      </div>
      <div className="mt-5 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div>
          <p className={`flex flex-wrap items-baseline justify-between gap-x-6 border px-3.5 py-2 text-[17px] leading-snug ${solved ? 'border-ec bg-ec text-white' : 'border-damage bg-damage text-white'}`} role="status">
            <span className="font-semibold">
              {solved ? (erased.size ? t('Парабола восстановлена', 'Parabola recovered') : t('Все точки на месте', 'All points in place')) : t('Парабола потеряна', 'Parabola lost')}
            </span>
            <span className="font-mono text-[14px]">
              {t(`уцелело ${kept.length} из 7, нужно ${NEED}`, `${kept.length} of 7 left, ${NEED} needed`)}{solved ? ', y = −½x² + 4½x − 2' : t(', подходит бесконечно много кривых', ', infinitely many curves fit')}
            </span>
          </p>
          <Canvas
            draw={draw}
            animate={!reduced}
            label={t(`График параболы: уцелело ${kept.length} точек из 7`, `Parabola chart: ${kept.length} of 7 points left`)}
            className="block h-[clamp(20rem,46vh,32rem)] w-full cursor-pointer border-x border-rule bg-white"
            onPointerMove={(e) => e.pointerType === 'mouse' && setHover(pointX(e))}
            onPointerLeave={() => setHover(null)}
            onClick={(e) => {
              const x = pointX(e as unknown as PointerEvent<HTMLCanvasElement>);
              if (x !== null) toggle(x);
            }}
          />
          <div className="grid grid-cols-7 border border-ink bg-white" style={{ paddingLeft: PAD.left - 1, paddingRight: PAD.right - 1 }}>
            {XS.map((x) => {
              const gone = erased.has(x);
              const color = x <= NEED ? DATA : EC;
              return (
                <button
                  key={x}
                  type="button"
                  aria-pressed={gone}
                  aria-label={t(`Точка x = ${x}: ${gone ? 'стёрта, вернуть' : 'стереть'}`, `Point x = ${x}: ${gone ? 'erased, restore' : 'erase'}`)}
                  onClick={() => toggle(x)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(x)}
                  onPointerLeave={() => setHover(null)}
                  className="min-h-14 border-l border-rule px-0.5 py-1 text-center leading-tight first:border-l-0 last:border-r"
                  style={gone ? { color: solved ? INK : DAMAGE } : { background: color, color: WHITE }}
                >
                  <span className="block font-mono text-[20px] font-semibold">{gone && !isFound(x) ? '?' : P(x)}</span>
                  <span className="hidden text-[13px] sm:block">{gone ? (isFound(x) ? t('найдена', 'found') : solved ? t('ищем', 'looking') : t('потеряна', 'lost')) : x <= NEED ? t('данные', 'data') : t('запас', 'spare')}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex-1 basis-56 text-[14px] text-muted">{t('Клик по точке, её столбцу или числу стирает точку. Повторный клик возвращает.', 'Click a point, its column or its number to erase it. Click again to put it back.')}</p>
            <Button onClick={() => setErased(new Set([1, 2, 3, 4, 6]))}>{t('Стереть пять', 'Erase five')}</Button>
            <Button onClick={() => setErased(new Set())} disabled={erased.size === 0}>{t('Вернуть все', 'Restore all')}</Button>
          </div>
        </div>

        <div className="text-[16px] leading-relaxed">
          <div className="bg-ink p-4 text-[16px] leading-relaxed text-paper">
            <p>
              {t(
                <>
                  В настоящем коде кривая сложнее параболы, а числа считаются по особым правилам, чтобы каждое помещалось в байт. Та же идея защищает
                  диски RAID-6<Cite id="raid" /> и помогала передавать данные с «Вояджера»<Cite id="voyager" />. На ней построена и{' '}
                  <b className="font-semibold">схема Шамира</b> (Shamir’s Secret Sharing)<Cite id="shamir" />, которую используют некоторые
                  криптокошельки<Cite id="wallets" />: ключ прячут в кривой, а точки раздают разным людям. Например, любые трое вместе его восстановят, а двое не узнают ничего.
                </>,
                <>
                  In a real code the curve is more complex than a parabola, and the arithmetic follows special rules so that every number fits in a byte. The
                  same idea protects RAID-6 disks<Cite id="raid" /> and helped carry data back from Voyager<Cite id="voyager" />.{' '}
                  <b className="font-semibold">Shamir’s Secret Sharing</b><Cite id="shamir" />, used by some crypto wallets<Cite id="wallets" />, is built on it too: a key is
                  hidden in the curve, and the points are handed to different people. For example, any three of them together can recover it, while two learn nothing.
                </>,
              )}
            </p>
          </div>
        </div>
      </div>

      <BreakStand qr={qr} level={level} onLevel={onLevel} />
    </Chapter>
  );
}
