import type { CSSProperties } from 'react';
import { callouts } from '../components/Overview';
import { partColor, PARTS, partText } from '../components/parts';
import { TextField } from '../components/TextField';
import { pick, useT } from '../lib/lang';
import { QUIET_ZONE } from '../qr/encoder';
import type { HeroProps } from '.';
import { noise, useLiveCode, usePart, type Cell } from './live';

const squares = (ctx: CanvasRenderingContext2D, u: number, side: number) => {
  ctx.strokeStyle = '#CFE0EE';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= side; i++) {
    ctx.moveTo(i * u, 0);
    ctx.lineTo(i * u, side * u);
    ctx.moveTo(0, i * u);
    ctx.lineTo(side * u, i * u);
  }
  ctx.stroke();
};

/** A cell shaded with a pen: a dense wash, or a scanner takes the gaps for light cells, and four strokes that miss the edges a little. */
const shade = (ctx: CanvasRenderingContext2D, { module: m, x, y, w, h, color }: Cell) => {
  const seed = m.row * 61 + m.col * 7;
  ctx.save();
  if (m.type === 'finder') {
    // The eyes keep straight edges: the camera finds the code by their proportions.
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = w * 0.17;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const at = (k + 0.5) / 4;
    const slip = (n: number) => (noise(seed + k * 13 + n) - 0.5) * 0.16;
    ctx.moveTo(x + w * (at - 0.1 + slip(1)), y + h * (0.98 + slip(2)));
    ctx.lineTo(x + w * (at + 0.1 + slip(3)), y + h * (0.02 + slip(4)));
  }
  ctx.stroke();
  ctx.restore();
};

export function NotesHero({ title, lead, ...field }: HeroProps) {
  const { qr } = field;
  const t = useT();
  const { active, bind } = usePart();
  const { canvas, status, reads, replay } = useLiveCode(qr, { active, background: squares, dark: shade, ms: 2600 });
  const side = qr.size + QUIET_ZONE * 2;
  const marks = callouts(qr);
  return (
    <header className="notes">
      <div className="notes-top">
        <div>
          <h1>{title}</h1>
          <svg viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden><path d="M2 5C60 2 140 8 210 4S290 3 298 5M14 10C90 7 170 11 262 8" /></svg>
          <p className="notes-lead">{lead}</p>
        </div>
        <TextField {...field} />
      </div>
      <div className="notes-body">
        <div className="notes-code">
          <div className="notes-card">
            {canvas}
            <svg viewBox={`0 0 ${side} ${side}`} aria-hidden>
              {PARTS.map((p, i) => {
                const [x, y] = marks[i].from;
                const row = side * (i + 0.42) * 0.25;
                const below = y >= side - QUIET_ZONE;
                const [ex, ey] = below ? [x, y + 0.4] : [x + 0.4, y];
                const d = below
                  ? `M${side * 1.15} ${row}C${side * 1.02} ${side * 1.03} ${ex + 2} ${side * 1.07} ${ex} ${ey}M${ex - 0.9} ${ey + 1.3}L${ex} ${ey}L${ex + 1.1} ${ey + 1}`
                  : `M${side * 1.15} ${row}C${side * 1.09} ${row - 1.5} ${side * 1.0} ${y + 2.4} ${ex} ${ey}M${ex + 1.5} ${ey - 0.7}L${ex} ${ey}L${ex + 1.1} ${ey + 1.2}`;
                return <path key={p.title.en} d={d} stroke={partColor(p)} opacity={active !== null && active !== i ? 0.15 : 1} />;
              })}
            </svg>
          </div>
          <div className="notes-foot">
            <p role="status" className={reads ? 'notes-ok' : ''}>{status}</p>
            <button type="button" onClick={replay}>{t('Нарисовать ещё раз', 'Draw it again')}</button>
          </div>
        </div>
        <ol>
          {PARTS.map((p, i) => (
            <li key={p.title.en} style={{ '--c': partColor(p) } as CSSProperties}>
              <button {...bind(i)}>
                <b>{i + 1}) <mark>{pick(t, p.title)}</mark></b>
                <span>{partText(p, t, qr)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}
