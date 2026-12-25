import { memo } from 'react';
import { BCH, DATA, EC, STEEL } from '../../lib/palette';
import type { ModuleType, QrCode } from '../../qr/encoder';
import { pick, useT, type Text } from '../../lib/lang';
import { Term } from '../Engineering';
import { Swatch } from '../ui';

const LAYERS: { term: Text; title: Text; color: string; types: ModuleType[] }[] = [
  { term: { ru: 'служебные узоры', en: 'function patterns' }, title: { ru: 'Ориентиры для камеры', en: 'Landmarks for the camera' }, color: STEEL, types: ['finder', 'separator', 'timing', 'alignment', 'dark'] },
  { term: { ru: 'строка формата, BCH', en: 'format string, BCH' }, title: { ru: 'Служебная запись', en: 'Format note' }, color: BCH, types: ['format'] },
  { term: { ru: 'слова данных', en: 'data codewords' }, title: { ru: 'Текст', en: 'Text' }, color: DATA, types: ['data'] },
  { term: { ru: 'слова Рида — Соломона', en: 'Reed–Solomon codewords' }, title: { ru: 'Запас на случай потерь', en: 'Spare, in case of loss' }, color: EC, types: ['ec'] },
];

/** The legend: a color and how many modules it takes in the current symbol. */
export const LayerLegend = memo(function LayerLegend({ qr }: { qr: QrCode }) {
  const t = useT();
  const total = qr.modules.length;
  return (
    <div className="mt-auto pt-6">
      <h3 className="mb-1.5 text-[15px] font-semibold">{t(`Что означают цвета, клеток из ${total}`, `What the colors mean, cells out of ${total}`)}</h3>
      <dl className="grid gap-1 text-[15px] leading-snug">
        {LAYERS.map((l) => {
          const count = qr.modules.filter((m) => l.types.includes(m.type)).length;
          return (
            <div key={l.title.en} className="flex items-baseline gap-2">
              <Swatch color={l.color} />
              <dt className="flex-1">{pick(t, l.title)}<Term className="block">{pick(t, l.term)}</Term></dt>
              <dd className="font-mono text-[14px]">{count}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
});
