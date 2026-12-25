import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { partColor, PARTS, partText } from '../components/parts';
import { TextField } from '../components/TextField';
import { moduleOfDataBit, showChar } from '../lib/describe';
import { pick, useT } from '../lib/lang';
import { utf8, type QrCode } from '../qr/encoder';
import type { HeroProps } from '.';
import { useLiveCode, usePart } from './live';

const BITS = [128, 64, 32, 16, 8, 4, 2, 1];
/** The text starts after 4 bits of the mode and 8 bits of the length. */
const HEADER = 12;
const STEP = 10;
const ROW = 15;

interface Punched {
  value: number;
  /** The letter over the first of its bytes. */
  letter: string;
  char: string;
}

const punch = (text: string): Punched[] =>
  [...text].flatMap((char) => [...utf8(char)].map((value, i) => ({ value, char, letter: i ? '' : showChar(char) })));

/** Columns on one card: few enough for a finger, and up to the classic 80 when the text is long. */
function useColumns(bytes: number) {
  const query = '(min-width: 720px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return (wide ? 40 : 20) * (bytes > 40 ? 2 : 1);
}

function Card({ bytes, first, columns, intro, at, onAt }: { bytes: Punched[]; first: number; columns: number; intro: boolean; at: number | null; onAt: (k: number | null) => void }) {
  const [w, h] = [columns * STEP + 34, BITS.length * ROW + 36];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="punch-card" aria-hidden onPointerLeave={(e) => e.pointerType === 'mouse' && onAt(null)}>
      <path d={`M14 1H${w - 5}a4 4 0 0 1 4 4V${h - 5}a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V18Z`} className="punch-paper" />
      {BITS.map((b, r) => <text key={b} x={23} y={29 + r * ROW + 5.6} className="punch-weight">{b}</text>)}
      {Array.from({ length: columns }, (_, c) => {
        const byte = bytes[c];
        const x = 28 + c * STEP;
        const k = first + c;
        return (
          <g key={c} onPointerEnter={(e) => e.pointerType === 'mouse' && onAt(byte ? k : null)} onClick={() => onAt(byte && at !== k ? k : null)}>
            <rect x={x} y={8} width={STEP} height={h - 14} className={at === k ? 'punch-at' : 'punch-hit'} />
            <text x={x + STEP / 2} y={20} className="punch-letter">{byte?.letter}</text>
            {BITS.map((b, r) =>
              byte && byte.value & b ? (
                <rect key={b} x={x + 2.1} y={26 + r * ROW} width={5.8} height={11.4} className="punch-hole" style={{ animationDelay: `${intro ? (c / columns) * 1200 + r * 4 : 0}ms` }} />
              ) : (
                <text key={b} x={x + STEP / 2} y={29 + r * ROW + 5.6} className="punch-zero">0</text>
              ),
            )}
          </g>
        );
      })}
    </svg>
  );
}

const cellsOf = (qr: QrCode, k: number) => new Set(Array.from({ length: 8 }, (_, b) => moduleOfDataBit(qr, HEADER + k * 8 + b)));

export function PunchHero({ title, lead, ...field }: HeroProps) {
  const { qr } = field;
  const t = useT();
  const { active, bind } = usePart();
  const bytes = useMemo(() => punch(qr.text), [qr]);
  const columns = useColumns(bytes.length);
  /** Only the first card is punched column by column: while typing, a hole appears at once. */
  const first = useRef<QrCode | null>(qr);
  if (first.current !== qr) first.current = null;
  const [at, setAt] = useState<number | null>(null);
  const chosen = at !== null && at < bytes.length ? at : null;
  const lit = useMemo(() => (chosen === null ? null : cellsOf(qr, chosen)), [qr, chosen]);
  const { canvas, status } = useLiveCode(qr, { active, lit });
  const byte = chosen === null ? null : bytes[chosen];
  return (
    <header className="punch">
      <div className="punch-top">
        <div className="punch-left">
          <h1>{title}</h1>
          <p className="punch-lead">{lead}</p>
          <TextField {...field} />
          <div className="punch-deck">
            {Array.from({ length: Math.ceil(bytes.length / columns) }, (_, i) => (
              <Card key={i} bytes={bytes.slice(i * columns, (i + 1) * columns)} first={i * columns} columns={columns} intro={first.current === qr} at={chosen} onAt={setAt} />
            ))}
          </div>
          <p className="punch-note">
            {byte
              ? t(
                  `«${showChar(byte.char)}» → ${byte.value} → ${byte.value.toString(2).padStart(8, '0')}. В коде это восемь цветных клеток, часть из них перевёрнута маской.`,
                  `“${showChar(byte.char)}” → ${byte.value} → ${byte.value.toString(2).padStart(8, '0')}. In the code it is the eight colored cells, some of them flipped by the mask.`,
                )
              : t(
                  'Тот же текст на перфокарте. Столбец — один байт, дырка — единица. Выбери столбец, и в коде загорятся те же восемь бит.',
                  'The same text on a punched card. A column is one byte, a hole is a one. Pick a column, and the same eight bits light up in the code.',
                )}
          </p>
        </div>
        <div className="punch-code">
          {canvas}
          <p role="status">{status}</p>
        </div>
      </div>
      <ol className="punch-parts">
        {PARTS.map((p, i) => (
          <li key={p.title.en} style={{ '--c': partColor(p) } as CSSProperties}>
            <button {...bind(i)}>
              <b>{pick(t, p.title)}</b>
              <span>{partText(p, t, qr)}</span>
            </button>
          </li>
        ))}
      </ol>
    </header>
  );
}
