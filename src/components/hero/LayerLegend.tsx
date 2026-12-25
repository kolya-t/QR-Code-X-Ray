import { memo } from 'react';
import { BCH, DATA, EC, STEEL } from '../../lib/palette';
import type { ModuleType, QrCode } from '../../qr/encoder';
import { useDetail } from '../../lib/detail';
import { pick, useT, type Text } from '../../lib/lang';
import { Swatch } from '../ui';

const LAYERS: { title: Text; plain: Text; color: string; types: ModuleType[] }[] = [
  { title: { ru: 'Опорные узлы', en: 'Function patterns' }, plain: { ru: 'Ориентиры для камеры', en: 'Landmarks for the camera' }, color: STEEL, types: ['finder', 'separator', 'timing', 'alignment', 'dark'] },
  { title: { ru: 'Строка формата, BCH', en: 'Format string, BCH' }, plain: { ru: 'Служебная запись', en: 'Format note' }, color: BCH, types: ['format'] },
  { title: { ru: 'Данные', en: 'Data' }, plain: { ru: 'Текст', en: 'Text' }, color: DATA, types: ['data'] },
  { title: { ru: 'Рид — Соломон', en: 'Reed–Solomon' }, plain: { ru: 'Запас на случай потерь', en: 'Spare, in case of loss' }, color: EC, types: ['ec'] },
];

/** Легенда слоёв: цвет и сколько модулей он занимает в текущем символе. */
export const LayerLegend = memo(function LayerLegend({ qr }: { qr: QrCode }) {
  const detail = useDetail();
  const t = useT();
  const total = qr.modules.length;
  return (
    <div className="mt-auto pt-6">
      <h3 className="mb-1.5 text-[15px] font-semibold">{detail ? t(`Слои, модулей из ${total}`, `Layers, modules out of ${total}`) : t(`Что означают цвета, клеток из ${total}`, `What the colors mean, cells out of ${total}`)}</h3>
      <dl className="grid gap-1 text-[15px] leading-snug">
        {LAYERS.map((l) => {
          const count = qr.modules.filter((m) => l.types.includes(m.type)).length;
          return (
            <div key={l.title.en} className="flex items-center gap-2">
              <Swatch color={l.color} />
              <dt className="flex-1">{pick(t, detail ? l.title : l.plain)}</dt>
              <dd className="font-mono text-[14px]">{count}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
});
