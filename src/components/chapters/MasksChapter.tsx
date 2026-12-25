import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, type Draw } from '../../lib/Canvas';
import { drawPlain, fillCell, geometry } from '../../lib/drawQr';
import { DAMAGE, INK, PANEL, STEEL, WHITE, mix } from '../../lib/palette';
import { MASK_FORMULAS, maskBit, type PenaltyReport, type QrCode } from '../../qr/encoder';
import { pick, useT, type Text } from '../../lib/lang';
import { Button } from '../ui';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

type Rule = 1 | 2 | 3 | 4;
const RULES: { rule: Rule; title: Text; note: Text; score: (p: PenaltyReport) => number }[] = [
  {
    rule: 1,
    title: { ru: 'Длинные линии одного цвета', en: 'Long runs of one color' },
    note: { ru: '5 клеток подряд — 3 балла, дальше +1 за каждую', en: '5 cells in a row cost 3 points, each extra cell +1' },
    score: (p) => p.n1,
  },
  {
    rule: 2,
    title: { ru: 'Пятна 2×2', en: '2×2 blobs' },
    note: { ru: '3 балла за каждое, даже если они перекрываются', en: '3 points each, even when they overlap' },
    score: (p) => p.n2,
  },
  {
    rule: 3,
    title: { ru: 'Похоже на «глаз»', en: 'Looks like a corner eye' },
    note: { ru: '40 баллов за каждую такую полоску', en: '40 points for each such strip' },
    score: (p) => p.n3,
  },
  {
    rule: 4,
    title: { ru: 'Чёрного и белого не поровну', en: 'Black and white out of balance' },
    note: { ru: '10 баллов за каждые полные 5% отклонения от половины', en: '10 points for every full 5% away from half' },
    score: (p) => p.n4,
  },
];

/** The matrix in a pale tone with the penalized modules on top. */
function useDefectDraw(qr: QrCode, matrix: Uint8Array, penalty: PenaltyReport, rule: Rule): Draw {
  return useCallback(
    (ctx, w, h, dpr) => {
      const { size } = qr;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, size, dpr, 1);
      const bad = new Uint8Array(size * size);
      const { runs, squares, finderLike } = penalty.defects;
      const line = (row: number, col: number, length: number, vertical: boolean) => {
        for (let k = 0; k < length; k++) bad[(row + (vertical ? k : 0)) * size + col + (vertical ? 0 : k)] = 1;
      };
      if (rule === 1) runs.forEach((r) => line(r.row, r.col, r.length, r.vertical));
      if (rule === 2) squares.forEach((s) => { line(s.row, s.col, 2, false); line(s.row + 1, s.col, 2, false); });
      if (rule === 3) finderLike.forEach((f) => line(f.row, f.col, 11, f.vertical));

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const i = r * size + c;
          const dark = matrix[i] === 1;
          if (bad[i]) fillCell(ctx, g, r, c, dark ? DAMAGE : mix(WHITE, DAMAGE, 0.2));
          else if (dark) fillCell(ctx, g, r, c, rule === 4 ? INK : mix(WHITE, STEEL, 0.4));
        }
      }
      ctx.strokeStyle = DAMAGE;
      ctx.lineWidth = Math.max(1.25, g.cell * 0.12);
      if (rule === 3) {
        finderLike.forEach((f) => ctx.strokeRect(g.ox + f.col * g.cell, g.oy + f.row * g.cell, g.cell * (f.vertical ? 1 : 11), g.cell * (f.vertical ? 11 : 1)));
      }
      if (rule === 1) {
        ctx.beginPath();
        runs.forEach((r) => {
          const x = g.ox + (r.col + 0.5) * g.cell;
          const y = g.oy + (r.row + 0.5) * g.cell;
          const e = (r.length - 1) * g.cell;
          if (!matrix[r.row * size + r.col]) { ctx.moveTo(x, y); ctx.lineTo(x + (r.vertical ? 0 : e), y + (r.vertical ? e : 0)); }
        });
        ctx.stroke();
      }
    },
    [qr, matrix, penalty, rule],
  );
}

function Thumb({ qr, mask }: { qr: QrCode; mask: number }) {
  const t = useT();
  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      drawPlain(ctx, geometry(w, h, qr.size, dpr, 1), qr.masks[mask].matrix, qr.size);
    },
    [qr, mask],
  );
  return <Canvas draw={draw} label={t(`Код с маской ${mask}`, `Code with mask ${mask}`)} className="block aspect-square w-full bg-white" />;
}

/** The same formulas in words. */
const MASK_WORDS: Text[] = [
  { ru: 'в шахматном порядке', en: 'checkerboard' },
  { ru: 'каждая вторая строка', en: 'every other row' },
  { ru: 'каждый третий столбец', en: 'every third column' },
  { ru: 'каждая третья диагональ', en: 'every third diagonal' },
  { ru: 'шахматы из блоков 2×3', en: 'checkerboard of 2×3 blocks' },
  { ru: 'узор 6×6, редкий', en: '6×6 pattern, sparse' },
  { ru: 'узор 6×6, плотный', en: '6×6 pattern, dense' },
  { ru: 'узор 6×6, косой', en: '6×6 pattern, slanted' },
];

const TRAP = '@'.repeat(24);

export function MasksChapter({ qr, onText }: { qr: QrCode; onText: (t: string) => void }) {
  const [selected, setSelected] = useState(qr.mask);
  const t = useT();
  const [rule, setRule] = useState<Rule>(2);
  // What the field held before the bad case, so that it can be brought back.
  const before = useRef('HELLO QR');
  useEffect(() => setSelected(qr.mask), [qr]);

  const after = qr.masks[selected];
  const drawBefore = useDefectDraw(qr, qr.rawMatrix, qr.rawPenalty, rule);
  const drawAfter = useDefectDraw(qr, after.matrix, after.penalty, rule);
  const drawMask = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr, 1);
      for (const m of qr.modules) {
        if (m.orderIndex < 0) fillCell(ctx, g, m.row, m.col, PANEL);
        else if (maskBit(selected, m.row, m.col)) fillCell(ctx, g, m.row, m.col, INK);
      }
    },
    [qr, selected],
  );

  const rank = useMemo(() => [...qr.masks].sort((a, b) => a.penalty.total - b.penalty.total).findIndex((m) => m.mask === selected) + 1, [qr, selected]);
  const dark = (p: PenaltyReport) => `${(p.defects.darkRatio * 100).toFixed(1).replace('.', t(',', '.'))}%`;

  return (
    <Chapter
      id="masks"
      number="04"
      title={t('Битва восьми масок', 'The battle of eight masks')}
      note={t('Зачем код переворачивает собственные клетки', 'Why the code flips its own cells')}
      lead={
        <>
          {t(
            'Если уложить байты как есть, местами получаются сплошные пятна и узоры, похожие на «глаза», и камера на них сбивается. Поэтому часть клеток переворачивают по одному из восьми правил, их называют масками. Код строят со всеми, за плохие места начисляют штраф и берут вариант с наименьшей суммой. Номер маски записан в коде, и сканер переворачивает те же клетки обратно.',
            'If the bytes are laid down as they are, solid blobs and shapes that look like corner eyes appear here and there, and they confuse the camera. So some of the cells are flipped following one of eight rules, called masks. The code is built with all eight, bad spots earn penalty points, and the lowest total wins. The mask number is stored in the code, and the scanner flips the same cells back.',
          )}
          <Cite id="masking" />
        </>
      }
      deep={
        <>
          {t(
            'Переворот — это XOR с битом маски: повторный XOR с той же маской возвращает данные без потерь. Служебные узлы маска не трогает, а формат сам накрыт постоянной маской 0x5412, чтобы не получилось 15 нулей подряд.',
            'Flipping is XOR with the mask bit: applying XOR with the same mask again returns the data unchanged. Function patterns are left alone, and the format string has a fixed mask of its own, 0x5412, so that it never turns into 15 zeros.',
          )}
          <Cite id="format" />
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {qr.masks.map((m) => {
          const win = m.mask === qr.mask;
          const on = m.mask === selected;
          return (
            <button
              key={m.mask}
              type="button"
              aria-pressed={on}
              onClick={() => setSelected(m.mask)}
              className={`flex flex-col border p-2 text-left ${win ? 'border-ink outline-2 outline-ink' : 'border-rule'} ${on ? 'bg-ink text-paper' : 'bg-panel hover:border-ink'}`}
            >
              <Thumb qr={qr} mask={m.mask} />
              <span className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-[14px]">{t('Маска', 'Mask')} {m.mask}</span>
                <span className="font-mono text-[20px] leading-none font-semibold">{m.penalty.total}</span>
              </span>
              <span className="mt-1.5 text-[14px] leading-snug xl:min-h-[2lh]">{pick(t, MASK_WORDS[m.mask])}</span>
              <span className="mt-1 font-mono text-[13px] leading-snug opacity-70">{MASK_FORMULAS[m.mask]}</span>
              <span className={`mt-auto pt-1 text-[14px] ${win ? 'font-semibold' : 'opacity-70'}`}>{win ? t('Победитель', 'Winner') : t(`хуже на ${m.penalty.total - qr.masks[qr.mask].penalty.total}`, `worse by ${m.penalty.total - qr.masks[qr.mask].penalty.total}`)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid items-start gap-x-6 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,21rem)]">
        <figure>
          <Canvas draw={drawBefore} label={t('Матрица до маски, дефекты выделены красным', 'Grid before the mask, defects in red')} className="block aspect-square w-full border border-rule bg-white" />
          <figcaption className="mt-2 flex items-baseline justify-between gap-3 text-[16px]">
            <span className="font-semibold">{t('До маски', 'Before the mask')}</span>
            <span className="font-mono">{t('штраф', 'penalty')} {qr.rawPenalty.total}</span>
          </figcaption>
        </figure>
        <div className="hidden w-28 self-center text-center xl:block">
          <span className="block text-[14px] leading-snug">{t('перевернуть чёрные места узора', 'flip where the pattern is black')}</span>
          <span className="font-mono text-[28px] leading-none" aria-hidden>⊕</span>
          <Canvas draw={drawMask} label={t(`Узор маски ${selected}`, `Pattern of mask ${selected}`)} className="my-2 block aspect-square w-full border border-rule bg-white" />
          <span className="block text-[14px]">{t('маска', 'mask')} {selected}</span>
          <span className="font-mono text-[28px] leading-none" aria-hidden>=</span>
        </div>
        <figure>
          <Canvas draw={drawAfter} label={t(`Матрица после маски ${selected}, дефекты выделены красным`, `Grid after mask ${selected}, defects in red`)} className="block aspect-square w-full border border-rule bg-white" />
          <figcaption className="mt-2 flex items-baseline justify-between gap-3 text-[16px]">
            <span className="font-semibold">{t('После маски', 'After mask')} {selected}{selected === qr.mask ? '' : t(`, ${rank}-е место`, `, rank ${rank}`)}</span>
            <span className="font-mono">{t('штраф', 'penalty')} {after.penalty.total}</span>
          </figcaption>
        </figure>

        <div className="lg:col-span-2 xl:col-span-1">
          <h3 className="text-[16px] font-semibold">{t('За что начислен штраф', 'What the penalty is for')}</h3>
          <div className="mt-2 border-t border-ink" role="radiogroup" aria-label={t('Показать дефекты по правилу', 'Show defects by rule')}>
            <div className="flex justify-end gap-3 px-2 py-1 text-[13px] text-muted"><span className="w-14 text-right">{t('до', 'before')}</span><span className="w-12 text-right">{t('после', 'after')}</span></div>
            {RULES.map((r) => (
              <button
                key={r.rule}
                type="button"
                role="radio"
                aria-checked={rule === r.rule}
                onClick={() => setRule(r.rule)}
                className={`grid w-full grid-cols-[1fr_2.5rem_3rem] gap-3 border-t border-rule px-2 py-2 text-left ${rule === r.rule ? 'bg-ink text-paper' : 'hover:bg-panel'}`}
              >
                <span>
                  <span className="block text-[15px] leading-tight font-medium">{pick(t, r.title)}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug opacity-75">{pick(t, r.note)}</span>
                </span>
                <span className="text-right font-mono text-[16px]">{r.score(qr.rawPenalty)}</span>
                <span className="text-right font-mono text-[16px] font-semibold">{r.score(after.penalty)}</span>
              </button>
            ))}
            <div className="grid grid-cols-[1fr_2.5rem_3rem] gap-3 border-t border-ink px-2 py-2 font-mono text-[16px]">
              <span className="font-sans font-semibold">{t('Сумма', 'Total')}</span>
              <span className="text-right">{qr.rawPenalty.total}</span>
              <span className="text-right font-semibold">{after.penalty.total}</span>
            </div>
          </div>
          <p className="mt-2 text-[14px] leading-snug text-muted">
            {rule === 4
              ? t(`Чёрных клеток до маски ${dark(qr.rawPenalty)}, после ${dark(after.penalty)}. До 5% отклонения от половины штрафа нет.`, `Black cells: ${dark(qr.rawPenalty)} before the mask, ${dark(after.penalty)} after. Up to 5% away from half costs nothing.`)
              : t('Красным отмечены места, за которые выбранное правило даёт штраф. Сами «глаза» маска не трогает, поэтому часть штрафа есть всегда.', 'Red marks the spots penalized by the selected rule. The mask never touches the corner eyes, so some of the penalty is always there.')}
          </p>
          {qr.text === TRAP ? (
            <Button strong className="mt-3 w-full" onClick={() => onText(before.current)}>{t('Вернуть прежний текст', 'Bring back the previous text')}</Button>
          ) : (
            <Button className="mt-3 w-full" onClick={() => { before.current = qr.text; onText(TRAP); }}>
              {t('Показать плохой случай: текст из 24 знаков @', 'Show a bad case: a text of 24 @ signs')}
            </Button>
          )}
        </div>
      </div>
    </Chapter>
  );
}
