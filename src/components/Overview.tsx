import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../lib/Canvas';
import { pick, useT } from '../lib/lang';
import { DAMAGE, INK, mix, WHITE, xrayColor } from '../lib/palette';
import { QUIET_ZONE, type QrCode } from '../qr/encoder';
import { partColor, partOf, PARTS, partText } from './parts';

/** The gap between the card and the labels, as a share of the card. */
const LEAD = 0.182;

/** Seconds: the camera finds three eyes, straightens the picture, then goes over the four parts. */
const EYES = [0.7, 1.05, 1.4];
const STRAIGHTEN = 2.1;
const LIT = [3.1, 3.9, 4.6, 5.6];
const SWEEP = [0.4, 0.4, 0.9, 0.9];
const END = 6.6;
/** The stage after the last part is lit. */
const DONE = PARTS.length + 1;

interface Callout {
  /** The edge of the part and the middle of its number; one unit is a cell. */
  from: [number, number];
  mark: [number, number];
}

/** Where the lines to the four labels start, for a symbol of any size and level. */
export function callouts({ size, modules }: QrCode): Callout[] {
  const edge = QUIET_ZONE + size;
  const right = (row: number): Callout => ({ from: [edge, QUIET_ZONE + row + 0.5], mark: [edge + 2, QUIET_ZONE + row + 0.5] });
  const ec = Array.from({ length: size }, (_, col) => col).filter((col) => modules[(size - 1) * size + col].type === 'ec');
  const col = ec.sort((a, b) => Math.abs(a - size * 0.42) - Math.abs(b - size * 0.42))[0];
  return [
    right(3),
    right(8),
    right(Math.round(size * 0.65)),
    // With little spare the bottom row holds none of it, but the left edge always does.
    col === undefined
      ? { from: [QUIET_ZONE, edge - 10.5], mark: [QUIET_ZONE - 2, edge - 10.5] }
      : { from: [QUIET_ZONE + col + 0.5, edge], mark: [QUIET_ZONE + col + 0.5, edge + 2] },
  ];
}

/** Overview: the whole code, its four parts and the order the scanner reads them in. */
export function Overview({ qr }: { qr: QrCode }) {
  const t = useT();
  const reduced = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const clock = useRef({ t: reduced ? END : 0, last: 0 });
  /** How many parts are lit; −1 while the code still lies at an angle. */
  const [stage, setStage] = useState(reduced ? DONE : -1);
  const done = stage === DONE;

  const first = useRef(qr);
  useEffect(() => {
    // Typing must not replay the intro: the new code shows up finished.
    if (first.current !== qr) clock.current.t = END;
    first.current = qr;
  }, [qr]);

  const draw = useCallback<Draw>(
    (ctx, w, _h, dpr, now) => {
      const c = clock.current;
      c.t = Math.min(END, c.t + (c.last ? Math.min(0.05, (now - c.last) / 1000) : 0));
      c.last = c.t < END ? now : 0;
      setStage(c.t >= END ? DONE : c.t < STRAIGHTEN ? -1 : LIT.filter((s) => c.t >= s).length);

      const { size, modules, path } = qr;
      const u = w / (size + QUIET_ZONE * 2);
      // The card has no spare pixels around the grid, so that the lines of the callouts meet the cells.
      const at = (v: number) => Math.round((v + QUIET_ZONE) * u * dpr) / dpr;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, w);
      modules.forEach((m, i) => {
        const part = partOf(m.type);
        const order = m.orderIndex < 0 ? m.col / size : m.orderIndex / path.length;
        const lit = c.t >= END || c.t >= LIT[part] + order * SWEEP[part];
        const dark = m.value === 1;
        if (!lit && !dark) return;
        let color = lit ? xrayColor(m.type, dark) : INK;
        if (active !== null && active !== part) color = mix(color, WHITE, 0.78);
        ctx.fillStyle = color;
        const [x, y] = [at(m.col), at(m.row)];
        ctx.fillRect(x, y, at((i % size) + 1) - x, at(m.row + 1) - y);
      });

      // What the camera has found so far.
      if (c.t < LIT[0]) {
        const fade = Math.min(1, Math.max(0, (LIT[0] - c.t) / 0.3));
        const mid = [[3.5, 3.5], [size - 3.5, 3.5], [3.5, size - 3.5]];
        ctx.strokeStyle = DAMAGE;
        ctx.globalAlpha = fade;
        const joined = Math.min(1, Math.max(0, (c.t - EYES[2] - 0.2) / 0.35));
        if (joined > 0) {
          ctx.lineWidth = u * 0.4;
          for (const [x, y] of [mid[1], mid[2]]) {
            ctx.beginPath();
            ctx.moveTo((mid[0][0] + QUIET_ZONE) * u, (mid[0][1] + QUIET_ZONE) * u);
            ctx.lineTo((mid[0][0] + (x - mid[0][0]) * joined + QUIET_ZONE) * u, (mid[0][1] + (y - mid[0][1]) * joined + QUIET_ZONE) * u);
            ctx.stroke();
          }
        }
        ctx.lineWidth = u * 0.7;
        EYES.forEach((start, k) => {
          const p = Math.min(1, (c.t - start) / 0.3);
          if (p <= 0) return;
          const half = (4.2 + 4 * (1 - p) ** 3) * u;
          ctx.globalAlpha = fade * p;
          ctx.strokeRect((mid[k][0] + QUIET_ZONE) * u - half, (mid[k][1] + QUIET_ZONE) * u - half, half * 2, half * 2);
        });
        ctx.globalAlpha = 1;
      }
    },
    [qr, active],
  );

  const side = qr.size + QUIET_ZONE * 2;
  const marks = useMemo(() => callouts(qr), [qr]);
  return (
    <div className="grid gap-x-6 gap-y-5 md:grid-cols-[var(--w)_minmax(0,1fr)] xl:gap-x-0">
      <div className="mx-auto w-full max-w-(--w)">
        <div className="relative aspect-square">
          <div className="absolute inset-0 overflow-hidden border border-rule bg-panel [perspective:900px]">
            <div className="absolute inset-0 transition-transform duration-900 ease-in-out" style={{ transform: stage < 0 ? 'translate(-5%, -1%) rotateX(38deg) rotateZ(-21deg) scale(0.68)' : undefined }}>
              <Canvas
                draw={draw}
                animate={!done}
                className="block size-full"
                label={t(`QR-код с текстом «${qr.text}», на котором отмечены четыре части`, `QR code with the text “${qr.text}”, its four parts marked`)}
              />
            </div>
          </div>
          <svg viewBox={`0 0 ${side} ${side}`} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
            {/* The corners of the viewfinder. */}
            <path
              d={[[1, 1, 1, 1], [side - 1, 1, -1, 1], [1, side - 1, 1, -1], [side - 1, side - 1, -1, -1]].map(([x, y, dx, dy]) => `M${x + dx * side * 0.09} ${y}H${x}V${y + dy * side * 0.09}`).join('')}
              fill="none"
              stroke={INK}
              strokeWidth={side / 120}
              className="transition-opacity duration-500"
              opacity={stage < 1 ? 1 : 0}
            />
            {PARTS.map((p, i) => {
              const { from: [x0, y0], mark: [mx, my] } = marks[i];
              const row = (side * (i + 0.5)) / PARTS.length;
              // A step smaller than a cell looks like a mistake, so such a callout goes straight.
              const y = Math.abs(row - my) < 1 ? my : row;
              const elbow = side * (1 + LEAD * 0.4);
              const around = mx < QUIET_ZONE ? `V${side - 2}` : '';
              const width = side / 236;
              return (
                <g key={p.title.en} className="transition-opacity duration-500" opacity={stage <= i ? 0 : active !== null && active !== i ? 0.25 : 1}>
                  <path d={`M${x0} ${y0}L${mx} ${my}`} stroke={INK} strokeWidth={width} fill="none" />
                  <path d={`M${mx} ${my}${around}H${elbow}V${y}H${side * (1 + LEAD)}`} stroke={INK} strokeWidth={width} fill="none" className="hidden xl:block" />
                  <rect x={mx - 1} y={my - 1} width={2} height={2} fill={partColor(p)} />
                  <text x={mx} y={my + 0.08} fontSize={1.4} fontWeight={600} textAnchor="middle" dominantBaseline="middle" fontFamily="IBM Plex Mono, monospace" fill={WHITE}>
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-4 text-[14px] leading-snug text-muted">
          <p>{t('Наведи камеру телефона: код читается прямо с экрана.', 'Point your phone camera at it: the code scans right off the screen.')}</p>
          <button
            type="button"
            disabled={!done || reduced}
            onClick={() => {
              clock.current = { t: 0, last: 0 };
              setStage(-1);
            }}
            className="shrink-0 text-ink underline underline-offset-4 disabled:invisible"
          >
            {t('Показать ещё раз', 'Play again')}
          </button>
        </div>
      </div>
      <ol className="grid content-start gap-4 xl:mb-7 xl:ml-[calc(var(--w)*0.182)] xl:grid-rows-4 xl:content-stretch xl:gap-0" onPointerLeave={() => setActive(null)}>
        {PARTS.map((p, i) => (
          <li key={p.title.en} className={`flex items-center transition-opacity duration-500 ${i === 0 || stage > i ? '' : 'opacity-35'}`}>
            <button
              type="button"
              aria-pressed={active === i}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(active === i ? null : i)}
              className="grid w-full cursor-default grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-3 text-left xl:items-center"
            >
              <span className="grid size-8 place-items-center font-mono text-[16px] font-semibold text-white" style={{ background: partColor(p) }}>{i + 1}</span>
              <span className="max-w-[56ch]">
                <span className="block text-[21px] leading-tight font-semibold">{pick(t, p.title)}</span>
                <span className="mt-1 block text-[17px] leading-snug [overflow-wrap:anywhere]">{partText(p, t, qr)}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
