import { Fragment, useCallback, useMemo, useRef, type CSSProperties } from 'react';
import { partColor, PARTS, partText } from '../components/parts';
import { TextField } from '../components/TextField';
import { Canvas, type Draw } from '../lib/Canvas';
import { pick, useT } from '../lib/lang';
import { plural } from '../lib/words';
import { utf8 } from '../qr/encoder';
import type { HeroProps } from '.';
import { useLiveCode, usePart } from './live';

/** FNV-1a: one letter changes the whole number. */
const hash = (text: string) => utf8(text).reduce((h, b) => Math.imul(h ^ b, 0x01000193) >>> 0, 0x811c9dc5);

const GREEN = '#2B6B4F';
const ROSE = '#B4566A';
const OCHRE = '#B98A2E';

export function BanknoteHero({ title, lead, ...field }: HeroProps) {
  const { qr } = field;
  const t = useT();
  const { active, bind } = usePart();
  const { canvas, status } = useLiveCode(qr, { active });
  const id = useMemo(() => hash(qr.text), [qr]);
  const frame = useRef<HTMLDivElement>(null);

  /** Guilloche: families of thin curves. Their numbers of waves come from the text. */
  const pattern = useCallback<Draw>(
    (ctx, w, h) => {
      const pickOf = (shift: number, from: number, to: number) => from + ((id >>> shift) % (to - from + 1));
      const wash = ctx.createLinearGradient(0, 0, w, 0);
      [GREEN, OCHRE, ROSE, GREEN].forEach((c, i) => wash.addColorStop(i / 3, c));
      ctx.lineWidth = 0.7;

      ctx.strokeStyle = wash;
      ctx.globalAlpha = 0.3;
      const [n1, n2, amp] = [pickOf(0, 2, 5), pickOf(3, 5, 11), pickOf(7, 14, 30)];
      const lines = Math.round(h / 9);
      for (let k = -4; k < lines + 4; k++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const a = (x / w) * Math.PI * 2;
          const y = (k + 0.5) * 9 + Math.sin(a * n1 + k * 0.14) * amp + Math.sin(a * n2 - k * 0.21) * amp * 0.35;
          if (x) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }

      // The rosette sits behind the code, wherever the layout has put it.
      const box = frame.current?.getBoundingClientRect();
      const base = ctx.canvas.getBoundingClientRect();
      if (box?.width) {
        const [cx, cy, r] = [box.left - base.left + box.width / 2, box.top - base.top + box.width / 2, box.width * (w < 700 ? 0.64 : 0.72)];
        const petals = pickOf(11, 7, 17);
        const twist = pickOf(16, 2, 5);
        ctx.globalAlpha = 0.85;
        for (const [color, scale, depth, turns] of [[ROSE, 1, 0.13, 14], [GREEN, 0.93, 0.17, 18], [OCHRE, 0.82, 0.1, 10]] as const) {
          ctx.strokeStyle = color;
          for (let k = 0; k < turns; k++) {
            ctx.beginPath();
            for (let s = 0; s <= 720; s++) {
              const a = (s / 720) * Math.PI * 2;
              const rr = r * scale * (1 + depth * Math.sin(a * petals + (k / turns) * Math.PI * 2) + depth * 0.4 * Math.sin(a * petals * twist - (k / turns) * Math.PI * 2));
              ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
            }
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = GREEN;
      const inset = 15;
      const waves = (from: [number, number], to: [number, number]) => {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
        const periods = Math.round(length / 26);
        for (let k = 0; k < 6; k++) {
          ctx.beginPath();
          for (let s = 0; s <= length; s += 2) {
            const off = Math.sin((s / length) * Math.PI * 2 * periods + (k / 6) * Math.PI * 2) * 7;
            ctx.lineTo(from[0] + dx * s - dy * off, from[1] + dy * s + dx * off);
          }
          ctx.stroke();
        }
      };
      waves([inset, inset], [w - inset, inset]);
      waves([inset, h - inset], [w - inset, h - inset]);
      waves([inset, inset], [inset, h - inset]);
      waves([w - inset, inset], [w - inset, h - inset]);
      ctx.globalAlpha = 1;
    },
    [id],
  );

  const serial = `QR${qr.version}${qr.level} ${id.toString(16).toUpperCase().padStart(8, '0')}`;
  const worth = qr.textBytes;
  const micro = `${qr.text} · `.repeat(Math.ceil(600 / (qr.text.length + 3)));
  return (
    <header className="bill">
      <div className="bill-note">
        <Canvas draw={pattern} label={t('Защитный узор, вычисленный из текста', 'A guilloche pattern calculated from the text')} className="bill-pattern" />
        <div className="bill-text">
          <p className="bill-serial">{serial}</p>
          <h1>{title.split(' ').map((word) => <Fragment key={word}><span>{word}</span> </Fragment>)}</h1>
          <p className="bill-lead">{lead}</p>
          <TextField {...field} />
          <div className="bill-worth">
            <b>{worth}</b>
            <p>
              <span>{t(plural(worth, 'байт', 'байта', 'байт'), worth === 1 ? 'byte' : 'bytes')}</span>
              {t('Номинал, номер и узор вычислены из текста. Поменяй одну букву, и всё станет другим.', 'The value, the number and the pattern are calculated from the text. Change one letter, and everything changes.')}
            </p>
          </div>
        </div>
        <div className="bill-window">
          <div ref={frame}>{canvas}</div>
          <p role="status">{status}</p>
          <p className="bill-serial">{serial}</p>
        </div>
        <p className="bill-micro" aria-hidden>{micro}</p>
      </div>
      <div className="bill-marks">
        <h2>{t('Признаки подлинности', 'Security features')}</h2>
        <ol>
          {PARTS.map((p, i) => (
            <li key={p.title.en} style={{ '--c': partColor(p) } as CSSProperties}>
              <button {...bind(i)}>
                <b>{pick(t, p.title)}</b>
                <span>{partText(p, t, qr)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}
