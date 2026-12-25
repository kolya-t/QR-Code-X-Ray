import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { partColor, partOf, PARTS } from '../components/parts';
import { Canvas, useReducedMotion, type Draw } from '../lib/Canvas';
import { useT } from '../lib/lang';
import { INK, mix, WHITE } from '../lib/palette';
import { QUIET_ZONE, type QrCode, type QrModule } from '../qr/encoder';
import { useCanvasScan } from './useCanvasScan';

/** One cell on the canvas, in whole physical pixels. */
export interface Cell {
  module: QrModule;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}
type Ctx = CanvasRenderingContext2D;

interface Options {
  /** The part being pointed at: everything else fades. */
  active?: number | null;
  /** Single cells being pointed at. */
  lit?: ReadonlySet<number> | null;
  /** Which parts wear their color. The rest is in ink. */
  colored?: readonly boolean[];
  background?: (ctx: Ctx, unit: number, side: number) => void;
  dark?: (ctx: Ctx, cell: Cell) => void;
  /** How long the code takes to appear. */
  ms?: number;
}

const fill = (ctx: Ctx, { x, y, w, h, color }: Cell) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};
const ALL = [true, true, true, true];

/** The code of a first screen: it appears in the order it is read, and the scanner reads the canvas itself. */
export function useLiveCode(qr: QrCode, { active = null, lit = null, colored = ALL, background, dark = fill, ms = 1500 }: Options = {}) {
  const t = useT();
  const reduced = useReducedMotion();
  const start = useRef(0);
  const [done, setDone] = useState(false);
  const { ready, text, check } = useCanvasScan();

  const first = useRef(qr);
  useEffect(() => {
    // Typing must not replay the drawing: the new code shows up finished.
    if (first.current !== qr) start.current = -Infinity;
    first.current = qr;
  }, [qr]);

  const rank = useMemo(() => {
    const at = (m: QrModule) => partOf(m.type) * 1e5 + (m.orderIndex < 0 ? m.row * qr.size + m.col : m.orderIndex);
    const order = qr.modules.map((_, i) => i).sort((a, b) => at(qr.modules[a]) - at(qr.modules[b]));
    const out = new Float32Array(order.length);
    order.forEach((i, k) => (out[i] = k / order.length));
    return out;
  }, [qr]);

  const draw = useCallback<Draw>(
    (ctx, w, _h, dpr, now) => {
      start.current ||= now;
      const progress = reduced ? 1 : (now - start.current) / ms;
      if (progress >= 1 !== done) setDone(progress >= 1);
      const side = qr.size + QUIET_ZONE * 2;
      const u = w / side;
      const at = (v: number) => Math.round((v + QUIET_ZONE) * u * dpr) / dpr;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, w);
      background?.(ctx, u, side);
      qr.modules.forEach((m, i) => {
        if (rank[i] > progress) return;
        const part = partOf(m.type);
        const own = colored[part] ? partColor(PARTS[part]) : INK;
        const off = lit ? !lit.has(i) : active !== null && active !== part;
        const [x, y] = [at(m.col), at(m.row)];
        const cell = { module: m, x, y, w: at(m.col + 1) - x, h: at(m.row + 1) - y, color: off ? mix(own, WHITE, 0.8) : own };
        if (m.value) dark(ctx, cell);
        else if (colored[part] && !off) fill(ctx, { ...cell, color: mix(WHITE, own, lit ? 0.45 : active !== null ? 0.28 : 0.12) });
      });
      if (progress >= 1 && active === null && !lit) check(ctx.canvas);
    },
    [qr, rank, active, lit, colored, background, dark, ms, reduced, done, check],
  );

  const canvas = <Canvas draw={draw} animate={!done} label={t(`QR-код с текстом «${qr.text}»`, `QR code with the text “${qr.text}”`)} className="block aspect-square w-full" />;
  const reads = done && text === qr.text;
  const status = !ready
    ? t('Сканер загружается', 'The scanner is loading')
    : !done
      ? t('Код рисуется', 'Drawing the code')
      : reads
        ? t(`Сканер прочитал: «${text}»`, `The scanner read “${text}”`)
        : t('Сканер ещё не прочитал', 'Not scanned yet');
  const replay = () => {
    start.current = 0;
    setDone(false);
  };
  return { canvas, status, reads, replay };
}

/** The part under the pointer or the last one tapped. */
export function usePart() {
  const [active, setActive] = useState<number | null>(null);
  const bind = (i: number) => ({
    type: 'button' as const,
    'aria-pressed': active === i,
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setActive(i),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && setActive(null),
    onFocus: (e: React.FocusEvent) => e.currentTarget.matches(':focus-visible') && setActive(i),
    onBlur: () => setActive(null),
    onClick: () => setActive(active === i ? null : i),
  });
  return { active, bind };
}

export const countCells = (qr: QrCode) => PARTS.map((_, i) => qr.modules.filter((m) => partOf(m.type) === i).length);

/** A steady pseudo-random number from 0 to 1. */
export const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
