import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BuildClock, buildTimeline, drawBuild } from '../../lib/buildTimeline';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { codewordModules, describeModule, moduleOfDataBit, segmentModules, showChar } from '../../lib/describe';
import { drawSymbol, fillCell, geometry, strokeGroup } from '../../lib/drawQr';
import { useT, type Translate } from '../../lib/lang';
import { DATA, EC, INK, mix, MUTED, TYPE_COLOR, WHITE } from '../../lib/palette';
import { useScan } from '../../lib/useScan';
import { bytes } from '../../lib/words';
import { diagnose, emptyDamage, frameMatrix, sideOf } from '../../qr/damage';
import type { QrCode } from '../../qr/encoder';
import { ScanStatus } from '../ScanStatus';
import { Cite } from '../Sources';
import { BuildPanel } from '../stands/BuildPanel';
import { InspectorPanel } from '../stands/InspectorPanel';
import { Segmented } from '../ui';
import { Chapter } from './Chapter';

interface Token {
  key: string;
  face: string;
  sub: string;
  color: string;
  title: string;
  /** Groups of 8 modules (4 in the header), most significant bit first. */
  parts: number[][];
  wide?: boolean;
}

function tokenize(qr: QrCode, t: Translate): Token[] {
  const out: Token[] = [];
  const pads: number[][] = [];
  const service = (key: string, face: string, title: string, sub: string, parts: number[][], color = DATA) =>
    out.push({ key, face, sub, title, parts, color, wide: true });
  for (const s of qr.segments) {
    const part = segmentModules(qr, s);
    if (s.kind === 'mode') {
      service('mode', t('тип', 'type'), t('Тип записи: текст', 'Type of content: text'), s.bits, [part]);
    } else if (s.kind === 'length') {
      service('len', t('длина', 'length'), t(`Длина текста: ${bytes(qr.textBytes, t)}`, `Text length: ${bytes(qr.textBytes, t)}`), String(qr.textBytes), [part]);
    } else if (s.kind === 'char') {
      const face = showChar(s.char!);
      if (s.byteInChar === 0) out.push({ key: `c${s.charIndex}`, face, sub: '', color: DATA, title: t(`Знак «${face}»`, `Character “${face}”`), parts: [part] });
      else out[out.length - 1].parts.push(part);
    } else if (s.kind === 'terminator') {
      service('end', t('конец', 'end'), t('Конец текста', 'End of text'), s.bits, [part]);
    } else pads.push(part);
  }
  if (pads.length) {
    const n = bytes(pads.length, t);
    service('pad', t('пусто', 'empty'), t(`Свободное место: ${n}`, `Free space: ${n}`), `×${pads.length}`, pads);
  }
  const ec = qr.codewords.filter((c) => c.kind === 'ec').map((c) => codewordModules(qr, c.index));
  service('ec', t('запас', 'spare'), t(`Запас: ${bytes(ec.length, t)}`, `Spare: ${bytes(ec.length, t)}`), `×${ec.length}`, ec, EC);
  return out;
}

const byteOf = (qr: QrCode, part: number[]) => part.reduce((v, i) => (v << 1) | qr.modules[i].raw, 0);

type Mode = 'xray' | 'build';
const STAGE = 'mx-auto mt-3 block aspect-square w-full max-w-[max(20rem,min(48rem,calc(100svh-14.5rem)))] border border-rule bg-white';
const modeLabel = (title: string, note: string) => (
  <span className="block text-center text-[15px]">
    <span className="font-semibold">{title}</span>
    <span className="hidden text-[13px] opacity-75 sm:block">{note}</span>
  </span>
);
/** The quiet zone is narrower here: only the arrows of the route live in it. */
const MARGIN = 2.5;

export function SnakeChapter({ qr }: { qr: QrCode }) {
  const reduced = useReducedMotion();
  const t = useT();
  const [mode, setMode] = useState<Mode>('xray');
  const tokens = useMemo(() => tokenize(qr, t), [qr, t]);

  /** A cell under the X-ray. If it was picked with a button below, the whole piece is outlined. */
  type Pick = { cell: number; token?: string };
  const [pinned, setPinned] = useState<Pick | null>(null);
  const [hover, setHover] = useState<Pick | null>(null);
  useEffect(() => {
    setPinned(null);
    setHover(null);
  }, [qr.size, qr.text]);
  // The X-ray starts from the first letter.
  const picked = hover ?? pinned ?? { cell: moduleOfDataBit(qr, 12), token: 'c0' };
  const index = Math.min(picked.cell, qr.modules.length - 1);
  const info = useMemo(() => describeModule(qr, index, t), [qr, index, t]);
  const active = tokens.find((x) => (picked.token ? x.key === picked.token : x.parts.some((p) => p.includes(index))));
  const others = useMemo(() => (picked.token && active ? active.parts.filter((p) => !p.includes(index)) : info.related.length ? [info.related] : []), [picked.token, active, info, index]);

  /* --- build --- */
  const clock = useMemo(() => new BuildClock(buildTimeline(qr)), [qr]);
  const [built, setBuilt] = useState(false);
  const lastNow = useRef(0);
  useEffect(() => {
    if (mode !== 'build') return;
    if (reduced) clock.seek(clock.timeline.duration);
    else clock.play();
    const sync = () => setBuilt(clock.done);
    sync();
    return clock.subscribe(sync);
  }, [mode, clock, reduced]);
  const grid = useMemo(() => frameMatrix(qr.matrix, qr.size), [qr]);
  const intact = useMemo(() => diagnose(qr, emptyDamage(qr.size)), [qr]);
  const scan = useScan(grid, sideOf(qr.size));
  const drawAssembly = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      clock.tick(Math.min(0.05, Math.max(0, (now - lastNow.current) / 1000)));
      lastNow.current = now;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      if (clock.done) drawSymbol(ctx, g, qr, { xray: true, damage: emptyDamage(qr.size) });
      else drawBuild(ctx, g, qr, clock.timeline, clock.t, true);
    },
    [qr, clock],
  );

  /* --- X-ray --- */
  const draw = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      const { size, modules, path } = qr;
      const g = geometry(w, h, size, dpr, MARGIN);
      const center = (i: number): [number, number] => [g.ox + (modules[i].col + 0.5) * g.cell, g.oy + (modules[i].row + 0.5) * g.cell];
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);

      modules.forEach((m) => {
        const base = TYPE_COLOR[m.type];
        const onPath = m.orderIndex >= 0;
        // A gap of one pixel between cells: the modules can be counted by eye.
        ctx.fillStyle = mix(WHITE, base, onPath ? (m.value ? 0.26 : 0.09) : m.value ? 0.5 : 0.1);
        ctx.fillRect(g.ox + m.col * g.cell, g.oy + m.row * g.cell, g.cell - 1, g.cell - 1);
      });

      // The route. Neighbors are joined by a solid line, jumps over function patterns by a dashed one.
      ctx.lineWidth = Math.max(1, g.cell * 0.09);
      for (const [from, to, color] of [
        [0, path.findIndex((i) => modules[i].type !== 'data'), DATA],
        [path.findIndex((i) => modules[i].type !== 'data'), path.length, EC],
      ] as const) {
        const solid = new Path2D();
        const jump = new Path2D();
        for (let k = Math.max(1, from); k < to; k++) {
          const a = modules[path[k - 1]];
          const b = modules[path[k]];
          const near = Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1;
          const p = near ? solid : jump;
          p.moveTo(...center(path[k - 1]));
          p.lineTo(...center(path[k]));
        }
        ctx.strokeStyle = color;
        ctx.stroke(solid);
        ctx.setLineDash([g.cell * 0.22, g.cell * 0.22]);
        ctx.stroke(jump);
        ctx.setLineDash([]);
      }

      // The direction of each pair of columns: up or down.
      ctx.font = `500 ${Math.max(11, g.cell * 0.85)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let up = true;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) {
          ctx.fillStyle = MUTED;
          ctx.fillText('×', g.ox + 6.5 * g.cell, g.oy + (size + 1.1) * g.cell);
          right = 5;
        }
        const x = g.ox + right * g.cell;
        const y = up ? g.oy + (size + 1.1) * g.cell : g.oy - 1.1 * g.cell;
        const a = g.cell * 0.55;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const d = up ? -1 : 1;
        ctx.moveTo(x, y - d * a); ctx.lineTo(x, y + d * a);
        ctx.moveTo(x - a * 0.6, y + d * a * 0.35); ctx.lineTo(x, y + d * a); ctx.lineTo(x + a * 0.6, y + d * a * 0.35);
        ctx.stroke();
        up = !up;
      }

      // Running arrows.
      const gap = 13;
      const shift = reduced ? 4 : (now / 1000) * 9;
      for (let k = shift % gap; k < path.length - 1; k += gap) {
        const i = Math.floor(k);
        const f = k - i;
        const [x0, y0] = center(path[i]);
        const [x1, y1] = center(path[i + 1]);
        // The direction is taken along the column, not along the zigzag inside a pair.
        const ahead = center(path[Math.min(path.length - 1, i + 2)]);
        const behind = center(path[Math.max(0, i - 1)]);
        const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);
        ctx.save();
        ctx.translate(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
        ctx.rotate(angle);
        const s = Math.max(3.5, g.cell * 0.42);
        ctx.beginPath();
        ctx.moveTo(s, 0); ctx.lineTo(-s * 0.8, -s * 0.8); ctx.lineTo(-s * 0.8, s * 0.8);
        ctx.closePath();
        ctx.fillStyle = modules[path[i]].type === 'data' ? DATA : EC;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = WHITE;
        ctx.stroke();
        ctx.restore();
      }

      // The selected piece: the cells of one byte with their bits, its other bytes in outline.
      for (const part of others) {
        for (const i of part) fillCell(ctx, g, modules[i].row, modules[i].col, mix(WHITE, info.color, modules[i].raw ? 0.6 : 0.18));
        strokeGroup(ctx, g, size, part, INK, 1);
      }
      ctx.font = `600 ${Math.round(g.cell * 0.66)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const i of info.group) {
        const m = modules[i];
        const bit = info.bits ? m.raw : m.value;
        fillCell(ctx, g, m.row, m.col, bit ? info.color : mix(WHITE, info.color, 0.18));
        if (info.bits && g.cell >= 9) {
          ctx.fillStyle = bit ? WHITE : INK;
          ctx.fillText(String(bit), g.ox + (m.col + 0.5) * g.cell, g.oy + (m.row + 0.54) * g.cell);
        }
      }
      strokeGroup(ctx, g, size, info.group, INK, Math.max(1.5, g.cell * 0.12));
      strokeGroup(ctx, g, size, [index], INK, Math.max(2.5, g.cell * 0.2));
    },
    [qr, info, others, index, reduced],
  );

  const cellAt = (e: PointerEvent<HTMLCanvasElement>): number | null => {
    const box = e.currentTarget.getBoundingClientRect();
    const g = geometry(box.width, box.height, qr.size, window.devicePixelRatio || 1, MARGIN);
    const col = Math.floor((e.clientX - box.left - g.ox) / g.cell);
    const row = Math.floor((e.clientY - box.top - g.oy) / g.cell);
    return row >= 0 && col >= 0 && row < qr.size && col < qr.size ? row * qr.size + col : null;
  };
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const cell = cellAt(e);
    setHover(cell === null ? null : { cell });
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const clamp = (v: number) => Math.min(qr.size - 1, Math.max(0, v));
    setHover(null);
    setPinned({ cell: clamp(Math.floor(index / qr.size) + step[0]) * qr.size + clamp((index % qr.size) + step[1]) });
  };

  return (
    <Chapter
      id="snake"
      number="03"
      title={t('Как биты текут змейкой', 'How the bits snake through the code')}
      note={t('Укладка данных', 'Laying out the data')}
      lead={
        <>
          {t(
            'Байты укладывают клетка за клеткой, начиная с правого нижнего угла: полосой в две клетки вверх, следующей полосой вниз, и так до левого края. «Глаза» и другие ориентиры змейка обходит. Сканер знает этот маршрут и читает клетки в том же порядке.',
            'The bytes are laid down cell by cell from the bottom right corner: up in a strip two cells wide, down in the next strip, and so on to the left edge. The snake goes around the corner eyes and the other landmarks. The scanner knows this route and reads the cells in the same order.',
          )}
          <Cite id="route" />
        </>
      }
      deep={
        <>
          {t(
            'Внутри полосы бит ложится сначала вправо, потом влево, а вертикальную синхронизацию в столбце 6 змейка перешагивает целиком. Байт обычно занимает 2×4 модуля, а на поворотах и у ориентиров его форма меняется. Перед текстом идёт заголовок: 4 бита режима и 8 бит длины.',
            'Within a strip a bit goes to the right cell first, then to the left one, and the snake skips the vertical timing pattern in column 6 entirely. A byte usually takes 2×4 modules; its shape changes at the turns and by the landmarks. A header comes before the text: 4 mode bits and 8 length bits.',
          )}
          <Cite id="placement" /><Cite id="encoding" />
        </>
      }
      aside={mode === 'build' ? <BuildPanel qr={qr} clock={clock} /> : <InspectorPanel qr={qr} index={index} info={info} />}
    >
      <Segmented
        label={t('Режим', 'Mode')}
        value={mode}
        onChange={(m) => { setMode(m); setHover(null); }}
        options={[
          { value: 'xray', label: modeLabel(t('Рентген', 'X-ray'), t('что значит каждая клетка', 'what each cell means')) },
          { value: 'build', label: modeLabel(t('Собери по шагам', 'Build it'), t('как код появляется на свет', 'how the code comes together')) },
        ]}
      />
      {/* Two canvases: each mode has its own size of the margin and its own keyboard. */}
      {mode === 'build' ? (
        <Canvas
          key="build"
          draw={drawAssembly}
          animate
          label={t(`Сборка QR-кода с текстом «${qr.text}»`, `Building a QR code with the text “${qr.text}”`)}
          className={STAGE}
        />
      ) : (
        <Canvas
          key="xray"
          draw={draw}
          animate
          tabIndex={0}
          onKeyDown={onKey}
          onPointerMove={(e) => e.pointerType === 'mouse' && point(e)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          onClick={(e) => {
            const cell = cellAt(e as unknown as PointerEvent<HTMLCanvasElement>);
            if (cell !== null) { setPinned({ cell }); setHover(null); }
          }}
          label={t(`Маршрут змейки по матрице ${qr.size}×${qr.size}, выделено: ${info.title}`, `Route of the snake across the ${qr.size}×${qr.size} grid, highlighted: ${info.title}`)}
          className={`${STAGE} cursor-crosshair`}
        />
      )}

      {mode === 'build' ? (
        <div className="mt-3"><ScanStatus scan={scan} expected={qr.text} info={intact} pending={!built} /></div>
      ) : (
        <>
          <p className="mt-3 text-[14px] leading-snug text-muted">{t('Выбери любую клетку в коде или кусок сообщения:', 'Pick any cell in the code or a piece of the message:')}</p>
          <div className="mt-2 flex max-h-52 flex-wrap gap-1 overflow-y-auto" onPointerLeave={() => setHover(null)} role="group" aria-label={t('Закодированные символы', 'Encoded characters')}>
            {tokens.map((x) => {
              const on = x === active;
              const pick = { cell: x.parts[0][0], token: x.key };
              return (
                <button
                  key={x.key}
                  type="button"
                  aria-pressed={on}
                  title={x.title}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(pick)}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(pick)}
                  onBlur={() => setHover(null)}
                  onClick={() => { setPinned(pick); setHover(null); }}
                  className="grid min-h-14 min-w-10 content-center justify-items-center border px-2 py-1 leading-tight"
                  style={{ borderColor: x.color, background: on ? x.color : WHITE, color: on ? WHITE : INK }}
                >
                  <span className={x.wide ? 'text-[15px]' : 'font-mono text-[20px] font-medium'}>{x.face}</span>
                  <span className="font-mono text-[13px] opacity-80">{x.sub || x.parts.map((p) => byteOf(qr, p)).join(' ')}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Chapter>
  );
}
