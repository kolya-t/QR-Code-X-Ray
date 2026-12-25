import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { PARTS, partColor, partOf, SAMPLE } from '../components/parts';
import { Canvas, useReducedMotion, type Draw } from '../lib/Canvas';
import { pick, useT } from '../lib/lang';
import { mix } from '../lib/palette';
import { encodeQr, QUIET_ZONE } from '../qr/encoder';
import type { HeroProps } from '.';
import { useCanvasScan } from './useCanvasScan';

/** From the bottom floor up: spare, text, format note, landmarks. */
const FLOORS = [3, 2, 1, 0];

export function BlocksHero({ title, lead }: HeroProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const qr = useMemo(() => encodeQr(SAMPLE, 'H'), []);
  const side = qr.size + QUIET_ZONE * 2;
  /** 0 is a view from the side with the floors apart, 1 is a view from straight above. */
  const [view, setView] = useState(0.06);
  const { ready, text, check } = useCanvasScan();
  const floors = useMemo(
    () => FLOORS.map((part) => qr.modules.filter((m) => m.value && partOf(m.type) === part)),
    [qr],
  );

  const draw = useCallback<Draw>(
    (ctx, w, h) => {
      const p = view;
      const yaw = (Math.PI / 4) * (1 - p);
      const pitch = ((31 + 59 * p) * Math.PI) / 180;
      const gap = 8.6 * (1 - p) ** 1.3;
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      // From above the plate fills the whole canvas, so that the scanner gets a straight picture.
      const spread = side * (cy + sy);
      const tall = spread * sp + (gap * 3 + 2) * cp;
      const u = Math.min(w / spread, h / tall) * (p > 0.995 ? 1 : 0.985);
      const midY = h / 2 + ((gap * 3) / 2) * cp * u;
      const at = (x: number, y: number, z: number): [number, number] => {
        const a = x - side / 2;
        const b = y - side / 2;
        return [w / 2 + (a * cy - b * sy) * u, midY + ((a * sy + b * cy) * sp - z * cp) * u];
      };
      const face = (color: string, ...pts: [number, number][]) => {
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      const box = (x: number, y: number, z: number, s: number, d: number, top: string, left: string, right: string) => {
        if (cp > 0.02) {
          face(left, at(x, y + s, z), at(x + s, y + s, z), at(x + s, y + s, z + d), at(x, y + s, z + d));
          if (sy > 0.02) face(right, at(x + s, y, z), at(x + s, y + s, z), at(x + s, y + s, z + d), at(x + s, y, z + d));
        }
        face(top, at(x, y, z + d), at(x + s, y, z + d), at(x + s, y + s, z + d), at(x, y + s, z + d));
      };
      ctx.clearRect(0, 0, w, h);
      box(0, 0, -1, side, 1, '#FFFFFF', '#E9DDBD', '#D9CBA4');
      floors.forEach((cells, f) => {
        const z = f * gap;
        const color = partColor(PARTS[FLOORS[f]]);
        // A flat shadow on the plate below keeps the floors readable.
        if (gap > 0.4) {
          ctx.globalAlpha = 0.08;
          for (const m of cells) {
            const [x, y] = [m.col + QUIET_ZONE, m.row + QUIET_ZONE];
            face('#22242B', at(x, y, 0), at(x + 1, y, 0), at(x + 1, y + 1, 0), at(x, y + 1, 0));
          }
          ctx.globalAlpha = 1;
        }
        const top = mix(color, '#FFFFFF', 0.16 * (1 - p));
        const right = mix(color, '#000000', 0.34);
        const left = mix(color, '#000000', 0.14);
        const sorted = [...cells].sort((a, b) => a.col * sy + a.row * cy - (b.col * sy + b.row * cy));
        for (const m of sorted) {
          const [x, y] = [m.col + QUIET_ZONE, m.row + QUIET_ZONE];
          box(x, y, z, 1, 1, top, left, right);
          const [sx, syy] = at(x + 0.5, y + 0.5, z + 1);
          ctx.fillStyle = mix(top, '#FFFFFF', 0.2);
          ctx.beginPath();
          ctx.ellipse(sx, syy - 0.1 * cp * u, 0.3 * u, 0.3 * u * sp, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      check(ctx.canvas);
    },
    [floors, side, view, check],
  );

  const glide = useRef(0);
  const go = useCallback((from: number, to: number, ms: number) => {
    cancelAnimationFrame(glide.current);
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      setView(from + (to - from) * e);
      if (k < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(glide.current), []);

  const grab = useRef<{ y: number; view: number } | null>(null);
  const drag = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!grab.current) return;
    setView(Math.min(1, Math.max(0, grab.current.view + (e.clientY - grab.current.y) / 320)));
  };
  const above = view > 0.97;
  const reads = above && text === SAMPLE;

  return (
    <header className="blocks">
      <div className="blocks-top">
        <div className="hero-in blocks-grid">
          <div className="blocks-words">
            <h1>{title}</h1>
            <p className="blocks-lead">{lead}</p>
            <div className="blocks-tool">
              <button type="button" onClick={() => (reduced ? setView(above ? 0.06 : 1) : go(view, above ? 0.06 : 1, 1500))}>{above ? t('Разобрать по этажам', 'Take it apart') : t('Посмотреть сверху', 'Look from above')}</button>
              <label>
                <span>{t('сбоку', 'side')}</span>
                <input type="range" className="slider" aria-label={t('Наклон', 'Tilt')} min={0} max={1} step={0.01} value={view} onChange={(e) => { cancelAnimationFrame(glide.current); setView(Number(e.target.value)); }} />
                <span>{t('сверху', 'above')}</span>
              </label>
              <p role="status">{!ready ? t('Сканер загружается', 'The scanner is loading') : reads ? t(`Сверху это обычный код. Сканер прочитал «${SAMPLE}».`, `From above it is an ordinary code. The scanner read “${SAMPLE}”.`) : t('Сбоку это город из кубиков, и сканеру тут нечего читать.', 'From the side it is a city of blocks, and there is nothing to scan.')}</p>
            </div>
          </div>
          <Canvas
            draw={draw}
            label={t('QR-код из кубиков: четыре части стоят этажами друг над другом', 'A QR code made of blocks: its four parts are floors above one another')}
            className="blocks-canvas"
            onPointerDown={(e) => { cancelAnimationFrame(glide.current); e.currentTarget.setPointerCapture(e.pointerId); grab.current = { y: e.clientY, view }; }}
            onPointerMove={drag}
            onPointerUp={() => (grab.current = null)}
            onPointerCancel={() => (grab.current = null)}
          />
        </div>
      </div>
      <ol className="hero-in blocks-parts">
        {PARTS.map((p) => (
          <li key={p.title.en} style={{ background: partColor(p) }}>
            <h3>{pick(t, p.title)}</h3>
            <p>{pick(t, p.text)}</p>
          </li>
        ))}
      </ol>
    </header>
  );
}
