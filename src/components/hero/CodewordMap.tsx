import { memo } from 'react';
import { segmentIndexOf, type QrCode } from '../../qr/encoder';
import { DAMAGE, DATA, EC } from '../../lib/palette';
import { useDetail } from '../../lib/detail';
import { useT } from '../../lib/lang';
import { Swatch } from '../ui';

interface Props {
  qr: QrCode;
  bad: ReadonlySet<number>;
  onHover: (index: number | null) => void;
}

/** Все кодовые слова символа в порядке укладки: синие — данные, зелёные — Рид — Соломон. */
export const CodewordMap = memo(function CodewordMap({ qr, bad, onHover }: Props) {
  const detail = useDetail();
  const t = useT();
  const data = qr.codewords.filter((c) => c.kind === 'data').length;
  const ec = qr.codewords.length - data;
  const isPad = (i: number) => {
    const m = qr.modules[qr.path[i * 8 + 4]];
    return m.type === 'data' && qr.segments[segmentIndexOf(qr, m)].kind === 'pad';
  };
  const cell = qr.codewords.length <= 44 ? 19 : qr.codewords.length <= 100 ? 14 : 11;
  return (
    <div>
      <div
        className="grid gap-[2px]"
        style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cell}px, 1fr))` }}
        onPointerOver={(e) => {
          const i = (e.target as HTMLElement).dataset.i;
          if (i !== undefined) onHover(Number(i));
        }}
        onPointerLeave={() => onHover(null)}
        aria-hidden
      >
        {qr.codewords.map((c) => {
          const color = bad.has(c.index) ? DAMAGE : c.kind === 'ec' ? EC : DATA;
          const hollow = c.kind === 'data' && !bad.has(c.index) && isPad(c.index);
          return (
            <span
              key={c.index}
              data-i={c.index}
              className="aspect-square"
              style={hollow ? { boxShadow: `inset 0 0 0 1.5px ${color}` } : { background: color }}
            />
          );
        })}
      </div>
      <dl className="mt-2.5 grid gap-1 text-[14px] leading-snug">
        <div className="flex items-baseline gap-2">
          <Swatch color={DATA} />
          <dt className="flex-1">{detail ? t('Данные', 'Data') : t('Текст', 'Text')} <span className="text-muted">({detail ? t('контур — заполнитель', 'outline: padding') : t('контур — пусто', 'outline: empty')})</span></dt>
          <dd className="font-mono">{data}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <Swatch color={EC} />
          <dt className="flex-1">{detail ? t('Байты Рида — Соломона', 'Reed–Solomon bytes') : t('Запас', 'Spare')}</dt>
          <dd className="font-mono">{ec} · {Math.round((ec / qr.codewords.length) * 100)}%</dd>
        </div>
      </dl>
    </div>
  );
});
