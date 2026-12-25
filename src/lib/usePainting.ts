import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { emptyDamage, isClean, paintDisc, resampleDamage, Op, type DamageLayer } from '../qr/damage';
import { QUIET_ZONE } from '../qr/encoder';
import { geometry, type Ctx, type Geometry } from './drawQr';
import { DAMAGE, INK, WHITE } from './palette';

interface Point {
  x: number;
  y: number;
}

/**
 * A brush over a code. Strokes are kept as painted and resampled for the new size
 * of the symbol: one can paint at level H and switch to L to compare.
 */
export function usePainting(size: number, op: Op, diameter: number) {
  const [source, setSource] = useState<DamageLayer>(() => emptyDamage(size));
  const [history, setHistory] = useState<DamageLayer[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const damage = useMemo(() => resampleDamage(source, size), [source, size]);
  const clean = useMemo(() => isClean(damage), [damage]);
  /** The stroke in progress. A finger may turn out to be scrolling the page, so its first dot waits for a move. */
  const stroke = useRef<(Point & { before: DamageLayer; layer: DamageLayer; painted: boolean }) | null>(null);

  const locate = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    const g = geometry(box.width, box.height, size, window.devicePixelRatio || 1);
    return { x: (e.clientX - box.left - g.ox) / g.cell + QUIET_ZONE, y: (e.clientY - box.top - g.oy) / g.cell + QUIET_ZONE };
  };
  const extend = ({ x, y }: Point) => {
    const s = stroke.current!;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - s.x, y - s.y) * 2));
    const layer = { side: s.layer.side, cells: s.layer.cells.slice() };
    for (let k = 1; k <= steps; k++) paintDisc(layer, s.x + ((x - s.x) * k) / steps, s.y + ((y - s.y) * k) / steps, diameter, op);
    stroke.current = { ...s, x, y, layer, painted: true };
    setSource(layer);
  };
  const finish = () => {
    const s = stroke.current;
    stroke.current = null;
    // A stroke that changed nothing is not worth an undo step.
    if (s?.layer.cells.some((op, i) => op !== s.before.cells[i])) setHistory((h) => [...h.slice(-49), s.before]);
  };

  return {
    damage,
    clean,
    canUndo: history.length > 0,
    undo: () => {
      setSource(history[history.length - 1]);
      setHistory(history.slice(0, -1));
    },
    /** Replaces the damage in one step that can be undone. */
    commit: (next: DamageLayer) => {
      setHistory((h) => [...h.slice(-49), damage]);
      setSource(next);
    },
    /** Forgets the strokes together with their history. */
    clear: () => {
      setHistory([]);
      setSource(emptyDamage(size));
    },
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
        if (e.button !== 0) return;
        const p = locate(e);
        e.currentTarget.setPointerCapture(e.pointerId);
        stroke.current = { ...p, before: damage, layer: damage, painted: false };
        setCursor(p);
        if (e.pointerType !== 'touch') extend(p);
      },
      onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
        const p = locate(e);
        setCursor(p);
        if (stroke.current) extend(p);
      },
      onPointerUp: () => {
        const s = stroke.current;
        if (s && !s.painted) extend(s);
        finish();
      },
      onPointerCancel: () => {
        if (stroke.current) setSource(stroke.current.before);
        stroke.current = null;
        setCursor(null);
      },
      onPointerLeave: () => setCursor(null),
    },
    /** The outline of the brush under the pointer. */
    drawCursor: (ctx: Ctx, g: Geometry) => {
      if (!cursor) return;
      ctx.beginPath();
      ctx.arc(g.ox + (cursor.x - QUIET_ZONE) * g.cell, g.oy + (cursor.y - QUIET_ZONE) * g.cell, Math.max(diameter / 2, 0.5) * g.cell, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = WHITE;
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = op === Op.None ? INK : DAMAGE;
      ctx.stroke();
    },
    cursor,
  };
}
