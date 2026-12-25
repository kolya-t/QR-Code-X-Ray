import { useMemo, useState } from 'react';
import { pick, useT, type Text } from '../lib/lang';
import { BCH, DATA, EC, INK, mix, STEEL, WHITE, xrayColor } from '../lib/palette';
import { encodeQr, QUIET_ZONE, type ModuleType } from '../qr/encoder';

const SAMPLE = 'HELLO QR';
/** Non-breaking space: the example must not be split between lines. */
const SHOWN = SAMPLE.replace(' ', '\u00a0');

interface Part {
  title: Text;
  text: Text;
  color: string;
  types: ModuleType[];
  /** A polyline from the edge of the part to its number and on to the label; one unit is a cell. */
  from: [number, number];
  mark: [number, number];
}

/** In the order the scanner reads the parts. */
const PARTS: Part[] = [
  {
    title: { ru: 'Ориентиры', en: 'Landmarks' },
    text: {
      ru: 'Сначала камера ищет три больших квадрата в углах, их называют «глазами». По ним понятно, где код и как он повёрнут.',
      en: 'First the camera looks for the three big squares in the corners, known as eyes. They show where the code is and which way it is turned.',
    },
    color: STEEL,
    types: ['finder', 'separator', 'timing', 'alignment', 'dark'],
    from: [29, 7.5],
    mark: [31, 7.5],
  },
  {
    title: { ru: 'Служебная запись', en: 'Format note' },
    text: {
      ru: 'Затем сканер читает короткую инструкцию: как расшифровать остальные клетки.',
      en: 'Then the scanner reads a short instruction on how to decode the rest of the cells.',
    },
    color: BCH,
    types: ['format'],
    from: [29, 12.5],
    mark: [31, 12.5],
  },
  {
    title: { ru: 'Текст', en: 'Text' },
    text: {
      ru: `Дальше само сообщение, клетка за клеткой. Здесь это «${SHOWN}».`,
      en: `Next comes the message itself, cell by cell. Here it is “${SHOWN}”.`,
    },
    color: DATA,
    types: ['data'],
    from: [29, 20.6],
    mark: [31, 20.6],
  },
  {
    title: { ru: 'Запас', en: 'Spare' },
    text: {
      ru: 'И наконец числа, вычисленные из текста. По ним сканер восстанавливает то, что стёрто, испачкано или закрыто логотипом.',
      en: 'And finally, numbers calculated from the text. With them the scanner rebuilds whatever is erased, stained or covered by a logo.',
    },
    color: EC,
    types: ['ec', 'remainder'],
    from: [15, 29],
    mark: [15, 31],
  },
];

const LEAD = 6;

/** Overview: a whole code, its four parts and the order the scanner reads them in. */
export function Overview() {
  const t = useT();
  const qr = useMemo(() => encodeQr(SAMPLE, 'H'), []);
  const [active, setActive] = useState<number | null>(null);
  const side = qr.size + QUIET_ZONE * 2;

  return (
    <div className="grid gap-x-6 gap-y-5 [--w:22rem] md:grid-cols-[var(--w)_minmax(0,1fr)] xl:gap-x-0 xl:[--w:max(28rem,min(40rem,calc(100svh-12.5rem)))]">
      <svg
        viewBox={`0 0 ${side} ${side}`}
        className="mx-auto block aspect-square w-full max-w-(--w) overflow-visible"
        role="img"
        aria-label={t('QR-код, на котором отмечены четыре части', 'A QR code with its four parts marked')}
      >
        <rect x={0.05} y={0.05} width={side - 0.1} height={side - 0.1} fill={WHITE} stroke="#D6D0C4" strokeWidth={0.1} />
        <g shapeRendering="crispEdges">
          {qr.modules.map((m, i) => {
            const own = PARTS.findIndex((p) => p.types.includes(m.type));
            const color = xrayColor(m.type, m.value === 1);
            return (
              <rect
                key={i}
                x={QUIET_ZONE + m.col}
                y={QUIET_ZONE + m.row}
                width={1}
                height={1}
                fill={active === null || active === own ? color : mix(color, WHITE, 0.78)}
              />
            );
          })}
        </g>
        {PARTS.map((p, i) => {
          const [x0, y0] = p.from;
          const [mx, my] = p.mark;
          const row = (side * (i + 0.5)) / PARTS.length;
          // A step smaller than a cell looks like a mistake, so such a callout goes straight.
          const y = Math.abs(row - my) < 1 ? my : row;
          const dim = active !== null && active !== i;
          const elbow = side + LEAD * 0.4;
          return (
            <g key={p.title.en} opacity={dim ? 0.25 : 1}>
              <path d={`M${x0} ${y0} L${mx} ${my}`} stroke={INK} strokeWidth={0.14} fill="none" />
              <path d={`M${mx} ${my} H${elbow} V${y} H${side + LEAD}`} stroke={INK} strokeWidth={0.14} fill="none" className="hidden xl:block" />
              <rect x={mx - 1} y={my - 1} width={2} height={2} fill={p.color} />
              <text x={mx} y={my + 0.08} fontSize={1.4} fontWeight={600} textAnchor="middle" dominantBaseline="middle" fontFamily="IBM Plex Mono, monospace" fill={WHITE}>
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <ol className="grid content-start gap-4 xl:ml-[calc(var(--w)*0.182)] xl:grid-rows-4 xl:content-stretch xl:gap-0" onPointerLeave={() => setActive(null)}>
        {PARTS.map((p, i) => (
          <li key={p.title.en} className="flex items-center">
            <button
              type="button"
              aria-pressed={active === i}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(active === i ? null : i)}
              className="grid w-full cursor-default grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-3 text-left xl:items-center"
            >
              <span className="grid size-8 place-items-center font-mono text-[16px] font-semibold text-white" style={{ background: p.color }}>{i + 1}</span>
              <span className="max-w-[56ch]">
                <span className="block text-[21px] leading-tight font-semibold">{pick(t, p.title)}</span>
                <span className="mt-1 block text-[17px] leading-snug">{pick(t, p.text)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
