import { useEffect, useRef, useState, type CanvasHTMLAttributes } from 'react';

export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number, now: number) => void;

interface Props extends Omit<CanvasHTMLAttributes<HTMLCanvasElement>, 'width' | 'height'> {
  draw: Draw;
  /** Repaint every frame while the canvas is on screen. */
  animate?: boolean;
  label: string;
}

/**
 * A canvas that keeps track of its own size and pixel density.
 * Without animate it paints once for every change of the draw function.
 */
export function Canvas({ draw, animate = false, label, ...rest }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  const invalidate = useRef<() => void>(() => {});
  drawRef.current = draw;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let width = 0;
    let height = 0;
    let visible = false;
    let raf = 0;

    const frame = (now: number) => {
      raf = 0;
      if (width === 0) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(width * dpr);
      const h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      drawRef.current(ctx, width, height, dpr, now);
      if (animate && visible) schedule();
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    invalidate.current = schedule;

    const size = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      schedule();
    });
    size.observe(canvas);
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    });
    view.observe(canvas);
    // Labels on the canvas have to be repainted once IBM Plex has loaded.
    document.fonts?.ready.then(schedule);

    return () => {
      size.disconnect();
      view.disconnect();
      cancelAnimationFrame(raf);
      invalidate.current = () => {};
    };
  }, [animate]);

  useEffect(() => invalidate.current(), [draw]);

  return <canvas ref={ref} role="img" aria-label={label} {...rest} />;
}

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}
