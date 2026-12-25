import { Op, type Diagnosis } from '../../qr/damage';
import type { QrCode } from '../../qr/encoder';
import { DAMAGE } from '../../lib/palette';
import { pick, useT, type Text } from '../../lib/lang';
import { bytes, cells, plural } from '../../lib/words';
import { EngNote } from '../Engineering';
import { Segmented } from '../ui';

export type Brush = 'white' | 'black' | 'invert' | 'restore';
export const BRUSH_OP: Record<Brush, Op> = { white: Op.White, black: Op.Black, invert: Op.Invert, restore: Op.None };

const BRUSHES: { value: Brush; label: Text }[] = [
  { value: 'white', label: { ru: 'Белый ластик', en: 'White eraser' } },
  { value: 'black', label: { ru: 'Чёрный маркер', en: 'Black marker' } },
  { value: 'invert', label: { ru: 'Инверсия битов', en: 'Flip bits' } },
  { value: 'restore', label: { ru: 'Вернуть клетки', en: 'Restore cells' } },
];

interface BrushProps {
  brush: Brush;
  onBrush: (b: Brush) => void;
  size: number;
  onSize: (n: number) => void;
}

export function BrushBar({ brush, onBrush, size, onSize }: BrushProps) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Segmented
        label={t('Кисть', 'Brush')}
        value={brush}
        onChange={onBrush}
        options={BRUSHES.map((b) => ({ value: b.value, label: pick(t, b.label) }))}
        className="flex-1 basis-80"
      />
      <label className="grid flex-1 basis-56 grid-cols-[auto_1fr_auto] items-center gap-3 text-[14px]">
        {t('Размер', 'Size')}
        <input type="range" className="slider" min={1} max={7} step={1} value={size} aria-label={t('Размер кисти', 'Brush size')} onChange={(e) => onSize(Number(e.target.value))} />
        <span className="w-[4.5rem] text-right font-mono">{cells(size, t)}</span>
      </label>
    </div>
  );
}

/** How many bytes are damaged and how many the spare can fix. */
export function DamageMeter({ qr, info }: { qr: QrCode; info: Diagnosis }) {
  const t = useT();
  const blocks = qr.blocks.length;
  const worst = Math.max(...info.perBlock.map((b) => b.limit * 1.6), ...info.perBlock.map((b) => b.bad));
  const { flippedModules: changed, harmlessModules: harmless } = info;
  const notes = [
    info.negative
      ? t(`Цвета поменялись местами целиком, поэтому испорчены только клетки, которые отличаются от негатива. Их ${changed}.`, `The colors are swapped as a whole, so only the cells that differ from the negative are damaged: ${changed}.`)
      : changed + harmless === 0
      ? t('Риска на шкале — предел.', 'The tick on the scale is the limit.')
      : t(`Сменили цвет: ${cells(changed, t)}`, `Cells that changed color: ${changed}`) +
        t(
          `. Ещё ${cells(harmless, t)} ${plural(harmless, 'закрашена', 'закрашены', 'закрашены')} в свой же цвет, вреда от этого нет.`,
          `. Painted in the color they already had: ${harmless}, and that does no harm.`,
        ),
    t('Байт — это 8 клеток, и одной неверной хватает, чтобы испортить его целиком.', 'A byte is 8 cells, and one wrong cell is enough to spoil it all.'),
  ];
  if (blocks > 1) {
    const each = bytes(qr.blocks[0].correctable, t);
    notes.push(t(`Длинный текст поделён на ${blocks} части, у каждой свой запас: ${each}.`, `Long text is split into ${blocks} parts, and each has its own margin: ${each}.`));
  }

  return (
    <div>
      <h4 className="text-[15px] font-semibold">{t('Сколько байт испорчено', 'How many bytes are damaged')}</h4>
      <div className="mt-2 grid gap-2.5">
        {info.perBlock.map((b, i) => (
          <div key={i}>
            <div className="flex justify-between font-mono text-[14px]">
              <span>{blocks > 1 ? t(`часть ${i + 1}`, `part ${i + 1}`) : t('весь код', 'whole code')}</span>
              <span style={b.bad > b.limit ? { color: DAMAGE, fontWeight: 600 } : undefined}>
                {b.bad} {t('из', 'of')} {b.limit}{blocks === 1 ? t(' допустимых', ' allowed') : ''}
              </span>
            </div>
            <div className="relative mt-1 h-3 border border-ink bg-white">
              <div className="h-full bg-damage" style={{ width: `${(b.bad / worst) * 100}%` }} />
              <div className="absolute -top-1 -bottom-1 w-[2px] bg-ink" style={{ left: `${(b.limit / worst) * 100}%` }} title={t('Предел коррекции', 'Correction limit')} />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[14px] leading-snug text-muted">{notes.join(' ')}</p>
      <EngNote className="mt-4">
        {t(
          `Испорчено кодовых слов: данных ${info.badData}, Рида — Соломона ${info.badEc}.`,
          `Damaged codewords: ${info.badData} data, ${info.badEc} Reed–Solomon.`,
        )}
        {blocks > 1 && t(
          ' Часть текста в стандарте называется блоком. Слова разных блоков чередуются, поэтому одно пятно задевает все понемногу.',
          ' The standard calls each part a block. Codewords of different blocks are interleaved, so one stain hits all of them a little.',
        )}
      </EngNote>
    </div>
  );
}
