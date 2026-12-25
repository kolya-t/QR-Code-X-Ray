import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PARTS, partColor, partOf, partText } from '../components/parts';
import { SECTIONS } from '../components/SectionNav';
import { TextField } from '../components/TextField';
import { Canvas, useReducedMotion, type Draw } from '../lib/Canvas';
import { pick, useT } from '../lib/lang';
import { INK, mix, WHITE } from '../lib/palette';
import { QUIET_ZONE } from '../qr/encoder';
import type { HeroProps } from '.';
import { useCanvasScan } from './useCanvasScan';

/** Milliseconds: the head prints the code, then a marker goes over each part. */
const PRINT = 1300;
const MARK = 420;

export function ReceiptHero({ title, lead: _, ...field }: HeroProps) {
  const { qr } = field;
  const phrase = qr.text;
  const t = useT();
  const reduced = useReducedMotion();
  const counts = useMemo(() => PARTS.map((_, i) => qr.modules.filter((m) => partOf(m.type) === i).length), [qr]);
  const [marked, setMarked] = useState([true, true, true, true]);
  const [printed, setPrinted] = useState(false);
  const sweep = useRef([0, 0, 0, 0]);
  const clock = useRef({ start: 0, last: 0, frame: '' });
  const { ready, text, check } = useCanvasScan();

  const print = () => {
    clock.current = { start: 0, last: 0, frame: '' };
    sweep.current = [0, 0, 0, 0];
    setPrinted(false);
  };
  const first = useRef(qr);
  useEffect(() => {
    // Typing must not start the printer on every letter: the new code shows up finished.
    if (first.current !== qr) clock.current.start = -PRINT;
    first.current = qr;
  }, [qr]);

  const draw = useCallback<Draw>(
    (ctx, w, _h, _dpr, now) => {
      const c = clock.current;
      c.start ||= now;
      const dt = c.last ? now - c.last : 0;
      c.last = now;
      const side = qr.size + QUIET_ZONE * 2;
      const u = w / side;
      const rows = reduced ? side : Math.floor(((now - c.start) / PRINT) * side);
      if (rows >= side && !printed) setPrinted(true);
      sweep.current.forEach((v, i) => {
        const waits = i > 0 && marked[i - 1] && sweep.current[i - 1] < 1 && v === 0;
        if (reduced) sweep.current[i] = Number(marked[i]);
        else if (rows >= side && !(marked[i] && waits)) sweep.current[i] = Math.min(1, Math.max(0, v + (marked[i] ? dt : -dt) / MARK));
      });
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, w);
      for (const m of qr.modules) {
        const [col, row] = [m.col + QUIET_ZONE, m.row + QUIET_ZONE];
        if (row >= rows) break;
        const part = partOf(m.type);
        const lit = m.col < sweep.current[part] * qr.size;
        if (!m.value && !lit) continue;
        const color = partColor(PARTS[part]);
        ctx.fillStyle = m.value ? (lit ? color : INK) : mix(WHITE, color, 0.2);
        const [x, y] = [Math.round(col * u), Math.round(row * u)];
        ctx.fillRect(x, y, Math.round((col + 1) * u) - x, Math.round((row + 1) * u) - y);
      }
      // The print head.
      if (rows < side) {
        ctx.fillStyle = INK;
        ctx.fillRect(0, rows * u, w, 2);
      }
      const frame = [w, rows >= side, phrase, ...sweep.current].join();
      if (frame !== c.frame) {
        c.frame = frame;
        check(ctx.canvas);
      }
    },
    [qr, phrase, marked, printed, reduced, check],
  );

  const total = qr.modules.length;
  return (
    <header className="receipt">
      <div className="receipt-table">
        <div className="receipt-paper">
          <h1>{title}</h1>
          <p className="receipt-lead">
            {t(
              'QR-код — это текст, записанный тёмными и светлыми клетками. Здесь посчитано, на что уходит каждая из них. Строчки идут в том порядке, в каком код читает сканер.',
              'A QR code is text written in dark and light cells. This is the bill for every one of them. The lines go in the order a scanner reads the code.',
            )}
          </p>
          <TextField {...field} />
          <div className="receipt-body">
            <div>
              <Canvas draw={draw} animate label={t(`Напечатанный QR-код: ${phrase}`, `A printed QR code: ${phrase}`)} className="block aspect-square w-full" />
              <p role="status">
                {!ready ? t('Сканер загружается', 'The scanner is loading') : !printed ? t('Печатается', 'Printing') : text === phrase ? t(`Сканер прочитал «${phrase}»`, `The scanner read “${phrase}”`) : t('Сканер ещё не прочитал', 'Not scanned yet')}
              </p>
              <button type="button" className="receipt-again" onClick={print}>{t('Напечатать ещё', 'Print another')}</button>
            </div>
            <ol>
              {PARTS.map((p, i) => (
                <li key={p.title.en}>
                  <button type="button" aria-pressed={marked[i]} onClick={() => setMarked(marked.map((v, k) => (k === i ? !v : v)))}>
                    <span style={marked[i] ? { background: partColor(p), color: WHITE } : undefined}>{pick(t, p.title)}</span>
                    <i aria-hidden />
                    <b>{counts[i]}</b>
                  </button>
                  <p>{partText(p, t, qr)}</p>
                </li>
              ))}
              <li className="receipt-total">
                <span>{t('Итого клеток', 'Total cells')}</span>
                <i aria-hidden />
                <b>{total}</b>
              </li>
            </ol>
          </div>
        </div>
        <nav className="receipt-paper receipt-contents" aria-label={t('Содержание', 'Contents')}>
          <h2>{t('На этой странице', 'On this page')}</h2>
          <ol>
            {SECTIONS.slice(1, -1).map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView(); }}>
                  <span>{pick(t, s.title)}</span>
                  <i aria-hidden />
                  <b>{String(i + 1).padStart(2, '0')}</b>
                </a>
              </li>
            ))}
          </ol>
          <p>{t('Возврат стёртых байтов — в разделе 05', 'Refunds on erased bytes: see section 05')}</p>
        </nav>
      </div>
    </header>
  );
}
