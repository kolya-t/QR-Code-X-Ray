import { useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { codewordModules } from '../../lib/describe';
import { drawSymbol, geometry } from '../../lib/drawQr';
import { useT } from '../../lib/lang';
import { WHITE } from '../../lib/palette';
import { usePainting } from '../../lib/usePainting';
import { useScan } from '../../lib/useScan';
import { bytes } from '../../lib/words';
import { applyDamage, diagnose, emptyDamage, frameMatrix, healCodewords, isNegative, negativeOf, readCodeword, sideOf, stampLogo, type DamageLayer } from '../../qr/damage';
import { EC_LEVELS, pickVersion, type EcLevel, type QrCode } from '../../qr/encoder';
import { ScanStatus } from '../ScanStatus';
import { Cite } from '../Sources';
import { Button, Segmented } from '../ui';
import { BRUSH_OP, BrushBar, DamageMeter, type Brush } from './Brush';
import { CodewordMap } from './CodewordMap';

const PERCENT: Record<EcLevel, number> = { L: 7, M: 15, Q: 25, H: 30 };
/** Milliseconds per rebuilt byte: slow enough to read at first, then faster. */
const pace = (k: number, all: number) => (k === 0 ? 1900 : k === 1 ? 1300 : Math.min(280, 4500 / all));

interface Props {
  qr: QrCode;
  level: EcLevel;
  onLevel: (level: EcLevel) => void;
}

/** The reader's own code under an eraser: how much of it can go, and how the spare brings it back. */
export function BreakStand({ qr, level, onLevel }: Props) {
  const t = useT();
  const reduced = useReducedMotion();
  const [brush, setBrush] = useState<Brush>('white');
  const [brushSize, setBrushSize] = useState(3);
  const [mapHover, setMapHover] = useState<number | null>(null);
  const paint = usePainting(qr.size, BRUSH_OP[brush], brushSize);

  /** Damaged bytes in the order they are rebuilt, and how many are done. */
  const [repair, setRepair] = useState<{ queue: number[]; done: number } | null>(null);
  useEffect(() => setRepair(null), [qr]);
  /** A negative is repaired as a negative: the layer is turned over, healed and turned back. */
  const negative = useMemo(() => isNegative(qr, paint.damage), [qr, paint.damage]);
  const turn = (d: DamageLayer) => (negative ? negativeOf(d) : d);
  const damage = useMemo(
    () => (repair ? turn(healCodewords(qr, turn(paint.damage), repair.queue.slice(0, repair.done))) : paint.damage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qr, paint.damage, repair, negative],
  );
  const { commit } = paint;
  useEffect(() => {
    if (!repair) return;
    const { queue, done } = repair;
    const timer = setTimeout(() => {
      if (done < queue.length) setRepair({ queue, done: done + 1 });
      else {
        setRepair(null);
        commit(turn(emptyDamage(qr.size)));
      }
    }, reduced ? 0 : done < queue.length ? pace(done, queue.length) : 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repair, qr, reduced]);
  const current = repair && repair.done < repair.queue.length ? repair.queue[repair.done] : null;

  const info = useMemo(() => diagnose(qr, damage), [qr, damage]);
  const seen = useMemo(() => applyDamage(frameMatrix(qr.matrix, qr.size), damage), [qr, damage]);
  const scan = useScan(seen, sideOf(qr.size));
  const fixable = scan?.text === qr.text && info.badCodewords.size > 0;

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      const lit = current ?? mapHover;
      drawSymbol(ctx, g, qr, { xray: false, damage, highlight: lit === null ? undefined : codewordModules(qr, lit), dim: current === null && mapHover !== null });
      if (!repair) paint.drawCursor(ctx, g);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qr, damage, current, mapHover, paint.cursor, brushSize, repair],
  );

  const size = qr.textBytes;
  const tight = EC_LEVELS.filter((l) => pickVersion(size, l) === null);
  const limit = qr.blocks.reduce((a, b) => a + b.correctable, 0);
  const parts = qr.blocks.length;
  const word = current === null ? null : qr.codewords[current];

  return (
    <div className="mt-10 border-t border-rule pt-5" data-stand="break">
      <h3 className="text-[22px] leading-tight font-semibold">{t('Теперь сотри часть своего кода', 'Now erase part of your own code')}</h3>
      <p className="mt-2 max-w-[78ch] text-[17px] leading-[1.55]">
        {t(
          'Проведи по коду мышью или пальцем. Сканер проверяет его после каждого движения. Пока испорчено не больше предела, код читается, и запас вернёт всё, что ты стёр. Не защищены только «глаза» в углах, о них следующий раздел.',
          'Drag across the code with the mouse or a finger. The scanner checks it after every move. As long as the damage stays within the limit, the code scans, and the spare bytes bring back everything you erased. Only the corner eyes have no protection: they are the next section.',
        )}
      </p>
      <div className="mt-5 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="min-w-0">
          <BrushBar brush={brush} onBrush={setBrush} size={brushSize} onSize={setBrushSize} />
          <Canvas
            draw={draw}
            label={t(`Код под ластиком: «${qr.text}», версия ${qr.version}, уровень ${qr.level}`, `The code under the eraser: “${qr.text}”, version ${qr.version}, level ${qr.level}`)}
            {...(repair ? {} : paint.handlers)}
            className={`mx-auto mt-3 block aspect-square w-full max-w-[max(20rem,min(42rem,calc(100svh-22rem)))] touch-pan-y border border-rule bg-white select-none ${repair ? '' : 'cursor-none'}`}
          />
          <div className="mt-3 flex min-h-10 flex-wrap items-center justify-center gap-2">
            {word ? (
              <p className="text-center text-[16px] leading-snug" aria-live="off">
                <b className="font-semibold">{t(`Байт ${word.index + 1}`, `Byte ${word.index + 1}`)}</b>
                {t(': на картинке ', ': the picture says ')}
                <span className="font-mono text-damage line-through">{readCodeword(qr, turn(paint.damage), word.index)}</span>
                {t(', по уцелевшим выходит ', ', the bytes that survived say ')}
                <b className="font-mono font-semibold text-ec">{word.value}</b>
              </p>
            ) : repair ? (
              <p className="text-[16px]">{t('Все байты на месте', 'Every byte is back')}</p>
            ) : (
              <>
                {paint.clean ? (
                  <Button strong onClick={() => commit(stampLogo(qr.size, paint.damage))}>{t('Стереть середину', 'Erase the middle')}</Button>
                ) : (
                  <>
                    <Button strong disabled={!fixable} onClick={() => setRepair({ queue: [...info.badCodewords].sort((a, b) => a - b), done: 0 })}>
                      {t('Починить запасом', 'Rebuild from the spare')}
                    </Button>
                    <Button onClick={() => commit(emptyDamage(qr.size))}>{t('Вернуть целый код', 'Restore the code')}</Button>
                  </>
                )}
                <Button onClick={paint.undo} disabled={!paint.canUndo}>{t('Отменить', 'Undo')}</Button>
              </>
            )}
          </div>
          <div className="mt-3">
            <ScanStatus scan={scan} expected={qr.text} info={info} />
          </div>
          <p className="mt-2 text-[14px] leading-snug text-muted">
            {info.negative ? (
              <>
                {t('Негатив читают не все сканеры, в ZXing это отдельная настройка', 'Not every scanner reads a negative: in ZXing it is a separate option')}
                <Cite id="inverted" />
                {t('. Наведи на экран камеру телефона и проверь свою.', '. Point your phone camera at the screen and see if yours does.')}
              </>
            ) : (
              t('Наведи камеру телефона прямо на экран: испорченный код прочитает и она.', 'Point your phone camera right at the screen: it reads the damaged code too.')
            )}
          </p>
        </div>

        <div className="text-[16px] leading-relaxed">
          <h4 className="text-[15px] font-semibold">{t('Уровень защиты', 'Protection level')}</h4>
          <Segmented
            label={t('Уровень защиты', 'Protection level')}
            className="mt-1.5"
            value={level}
            onChange={onLevel}
            options={EC_LEVELS.map((l) => ({
              value: l,
              label: <span className="block text-center"><b className="block text-[17px] font-semibold">{l}</b><span className="text-[13px]">({PERCENT[l]}%)</span></span>,
              disabled: tight.includes(l),
              title: tight.includes(l) ? t('Текст не помещается на этом уровне', 'The text does not fit at this level') : undefined,
            }))}
          />
          <p className="mt-1.5 text-[14px] leading-snug text-muted">
            {t('Сколько кода можно потерять. Чем выше уровень, тем больше запас и крупнее код.', 'How much of the code can be lost. A higher level means more spare bytes and a bigger code.')}
            {tight.length > 0 && t(` На уровне ${tight.join(', ')} твой текст уже не помещается.`, ` Your text does not fit at level ${tight.join(', ')}.`)}
            <Cite id="levels" />
          </p>
          <h4 className="mt-5 mb-2 text-[15px] font-semibold">{t('Все байты кода', 'All bytes of the code')}</h4>
          <CodewordMap qr={qr} bad={info.badCodewords} current={current} onHover={setMapHover} />
          <div className="mt-5"><DamageMeter qr={qr} info={info} /></div>
          <p className="mt-5">
            {t(
              `Запаса хватает на ${bytes(limit, t)}${parts > 1 ? `, по ${qr.blocks[0].correctable} в каждой из ${parts} частей` : ''}. Почему только на половину от числа запасных байт? На графике видно, какие точки стёрты. Сканер этого не знает: испорченный байт выглядит как обычный. Половина запаса уходит на то, чтобы найти ошибки, вторая — чтобы их исправить.`,
              `The spare covers ${bytes(limit, t)}${parts > 1 ? `, ${qr.blocks[0].correctable} in each of ${parts} parts` : ''}. Why only half as many as there are spare bytes? On the chart you can see which points are gone. The scanner cannot: a damaged byte looks like any other. Half of the spare goes into finding the errors, the other half into fixing them.`,
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
