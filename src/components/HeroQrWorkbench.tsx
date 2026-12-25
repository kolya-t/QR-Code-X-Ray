import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BuildClock, buildTimeline, drawBuild } from '../lib/buildTimeline';
import { Canvas, useReducedMotion, type Draw } from '../lib/Canvas';
import { codewordModules, describeModule, moduleAt, moduleOfDataBit } from '../lib/describe';
import { DetailToggle, useDetail } from '../lib/detail';
import { pick, useT, type Text } from '../lib/lang';
import { drawSymbol, geometry } from '../lib/drawQr';
import { DAMAGE, INK, WHITE } from '../lib/palette';
import { useScan } from '../lib/useScan';
import {
  applyDamage, diagnose, emptyDamage, frameMatrix, isClean, paintDisc, resampleDamage, sideOf, stampLogo,
  type DamageLayer,
} from '../qr/damage';
import {
  byteCapacity, EC_LEVELS, MAX_VERSION, pickVersion, QUIET_ZONE, utf8, type EcLevel, type QrCode,
} from '../qr/encoder';
import { BreakPanel, BRUSH_OP, type Brush } from './hero/BreakPanel';
import { BuildPanel } from './hero/BuildPanel';
import { CodewordMap } from './hero/CodewordMap';
import { LayerLegend } from './hero/LayerLegend';
import { InspectorPanel } from './hero/InspectorPanel';
import { ScanStatus } from './ScanStatus';
import { bytes, words } from '../lib/words';
import { Button, Segmented } from './ui';

type Mode = 'inspect' | 'build' | 'break';

const modeLabel = (title: string, note: string) => (
  <span className="block text-center text-[15px]">
    <span className="font-semibold">{title}</span>
    <span className="hidden text-[13px] opacity-75 sm:block">{note}</span>
  </span>
);
const MODES: { value: Mode; title: Text; note: Text }[] = [
  { value: 'break', title: { ru: 'Сломай QR\u2011код', en: 'Break it' }, note: { ru: 'сколько он выдержит', en: 'how much it can take' } },
  { value: 'inspect', title: { ru: 'Рентген', en: 'X-ray' }, note: { ru: 'что значит каждая клетка', en: 'what each cell means' } },
  { value: 'build', title: { ru: 'Собери по шагам', en: 'Build it' }, note: { ru: 'как он строится', en: 'step by step' } },
];

const PRESETS = ['HELLO QR', 'https://example.com/demo'];
const PERCENT: Record<EcLevel, number> = { L: 7, M: 15, Q: 25, H: 30 };

interface Props {
  qr: QrCode;
  draft: string;
  level: EcLevel;
  error: string | null;
  onText: (text: string) => void;
  onLevel: (level: EcLevel) => void;
}

/** Модуль, с которого начинается осмотр: первый бит первой буквы. */
const firstLetter = (qr: QrCode) => moduleOfDataBit(qr, 12);

export function HeroQrWorkbench({ qr, draft, level, error, onText, onLevel }: Props) {
  const reduced = useReducedMotion();
  const detail = useDetail();
  const t = useT();
  const [mode, setMode] = useState<Mode>('break');
  const [camera, setCamera] = useState(false);
  const [xray, setXray] = useState<Record<Mode, boolean>>({ inspect: true, build: true, break: false });

  /* --- инспектор --- */
  const [picked, setPicked] = useState<number | null>(null);
  const [hovering, setHovering] = useState(false);
  const [mapHover, setMapHover] = useState<number | null>(null);
  const index = picked !== null && picked < qr.modules.length ? picked : firstLetter(qr);
  const described = useMemo(() => describeModule(qr, index, detail, t), [qr, index, detail, t]);
  useEffect(() => setPicked(null), [qr.size, qr.text]);

  /* --- повреждения --- */
  const [source, setSource] = useState<DamageLayer>(() => emptyDamage(qr.size));
  const [history, setHistory] = useState<DamageLayer[]>([]);
  const [brush, setBrush] = useState<Brush>('white');
  const [brushSize, setBrushSize] = useState(3);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  // Мазки сохраняются в исходном виде и пересчитываются под новый размер символа:
  // можно закрасить код на уровне H и переключиться на L, чтобы сравнить.
  const damage = useMemo(() => resampleDamage(source, qr.size), [source, qr.size]);
  const clean = useMemo(() => isClean(damage), [damage]);
  const info = useMemo(() => diagnose(qr, damage), [qr, damage]);

  const commit = (next: DamageLayer) => {
    setHistory((h) => [...h.slice(-49), damage]);
    setSource(next);
  };

  /* --- сборка --- */
  const clock = useMemo(() => new BuildClock(buildTimeline(qr)), [qr]);
  const [built, setBuilt] = useState(false);
  const lastNow = useRef(0);
  useEffect(() => {
    if (mode !== 'build') return;
    setBuilt(false);
    if (reduced) clock.seek(clock.timeline.duration);
    else clock.play();
    const sync = () => setBuilt(clock.done);
    sync();
    return clock.subscribe(sync);
  }, [mode, clock, reduced]);

  /* --- сканер --- */
  const side = sideOf(qr.size);
  const showingBuild = mode === 'build' && !camera;
  const seen = useMemo(
    () => (showingBuild ? frameMatrix(qr.matrix, qr.size) : applyDamage(frameMatrix(qr.matrix, qr.size), damage)),
    [showingBuild, qr, damage],
  );
  const cleanInfo = useMemo(() => diagnose(qr, emptyDamage(qr.size)), [qr]);
  const scan = useScan(seen, side);

  /* --- холст --- */
  const drawStill = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      const inspecting = mode === 'inspect' && !camera;
      const fromMap = mapHover !== null && !camera ? codewordModules(qr, mapHover) : null;
      drawSymbol(ctx, g, qr, {
        xray: xray[mode],
        camera,
        damage,
        highlight: fromMap ?? (inspecting ? described.group : undefined),
        secondary: inspecting && !fromMap ? described.related : undefined,
        dim: fromMap !== null || (inspecting && hovering),
      });
      if (mode === 'break' && cursor) {
        ctx.beginPath();
        ctx.arc(g.ox + (cursor.x - QUIET_ZONE) * g.cell, g.oy + (cursor.y - QUIET_ZONE) * g.cell, Math.max(brushSize / 2, 0.5) * g.cell, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = WHITE;
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = camera ? INK : DAMAGE;
        ctx.stroke();
      }
    },
    [qr, mode, camera, xray, damage, described, hovering, mapHover, cursor, brushSize],
  );
  const drawAssembly = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow.current) / 1000));
      lastNow.current = now;
      clock.tick(dt);
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      if (clock.done) {
        drawSymbol(ctx, g, qr, { xray: xray.build, camera: false, damage: emptyDamage(qr.size) });
      } else drawBuild(ctx, g, qr, clock.timeline, clock.t, xray.build);
    },
    [qr, clock, xray.build],
  );

  /* --- указатель --- */
  const locate = (e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const g = geometry(box.width, box.height, qr.size, dpr);
    return {
      x: (e.clientX - box.left - g.ox) / g.cell + QUIET_ZONE,
      y: (e.clientY - box.top - g.oy) / g.cell + QUIET_ZONE,
    };
  };
  const stroke = useRef<{ x: number; y: number; layer: DamageLayer; touched: Set<number> } | null>(null);

  const extend = (x: number, y: number) => {
    const s = stroke.current!;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - s.x, y - s.y) * 2));
    const layer = { side: s.layer.side, cells: s.layer.cells.slice() };
    for (let k = 1; k <= steps; k++) {
      paintDisc(layer, s.x + ((x - s.x) * k) / steps, s.y + ((y - s.y) * k) / steps, brushSize, BRUSH_OP[brush], s.touched);
    }
    stroke.current = { x, y, layer, touched: s.touched };
    setSource(layer);
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = locate(e);
    if (mode === 'inspect') {
      const i = moduleAt(qr.size, p.x, p.y);
      if (i !== null && !camera) { setPicked(i); setHovering(true); }
      return;
    }
    if (mode !== 'break' || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setHistory((h) => [...h.slice(-49), damage]);
    stroke.current = { ...p, layer: damage, touched: new Set() };
    setCursor(p);
    extend(p.x, p.y);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = locate(e);
    if (mode === 'inspect' && !camera) {
      const i = moduleAt(qr.size, p.x, p.y);
      setHovering(i !== null);
      if (i !== null) setPicked(i);
    } else if (mode === 'break') {
      setCursor(p);
      if (stroke.current) extend(p.x, p.y);
    }
  };
  const onUp = () => { stroke.current = null; };
  const onLeave = () => { setHovering(false); setCursor(null); };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (mode !== 'inspect' || camera) return;
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const r = Math.min(qr.size - 1, Math.max(0, Math.floor(index / qr.size) + step[0]));
    const c = Math.min(qr.size - 1, Math.max(0, (index % qr.size) + step[1]));
    setPicked(r * qr.size + c);
    setHovering(true);
  };

  const changeMode = (m: Mode) => {
    setMode(m);
    setCursor(null);
    setHovering(false);
    if (m !== 'break') setCamera(false);
  };

  const seenValue = seen[((Math.floor(index / qr.size) + QUIET_ZONE) * side) + (index % qr.size) + QUIET_ZONE] as 0 | 1;
  const draftBytes = utf8(draft).length;

  return (
    <section id="stand" aria-labelledby="stand-title" className="mt-12 border-t-2 border-ink pt-4">
      <header className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h2 id="stand-title" tabIndex={-1} className="text-[clamp(1.4rem,1.1rem+1vw,1.9rem)] leading-tight font-semibold tracking-[-0.01em] outline-none">
          {t('Проверь его на прочность', 'Put it to the test')}
        </h2>
        <p className="text-[17px] leading-snug">
          {t('Впиши свой текст, сотри часть кода и посмотри, прочитает ли его сканер.', 'Type your own text, erase part of the code and see whether the scanner still reads it.')}
        </p>
      </header>
    <div
      className="grid gap-x-6 gap-y-5 md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,20rem)] 2xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_minmax(0,23rem)]"
    >
      {/* Управление */}
      <div className="order-3 flex flex-col border border-rule bg-panel p-4 md:order-none md:col-start-1 md:row-start-1">
        <label htmlFor="message" className="text-[15px] font-semibold">{t('Сообщение', 'Message')}</label>
        <textarea
          id="message"
          rows={2}
          value={draft}
          spellCheck={false}
          onChange={(e) => onText(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby="message-note"
          className={`mt-1.5 block w-full resize-none border bg-white px-2.5 py-2 text-[16px] leading-snug ${error ? 'border-damage' : 'border-ink'}`}
        />
        <p id="message-note" className={`mt-1 text-[14px] leading-snug ${error ? 'text-damage' : 'text-muted'}`}>
          {error ?? (
            <span className="flex flex-wrap justify-between gap-x-3 font-mono text-[13px]">
              <span>{t(`${draftBytes} из ${byteCapacity(MAX_VERSION, level)} байт`, `${draftBytes} of ${byteCapacity(MAX_VERSION, level)} bytes`)}</span>
              <span>{detail ? t(`версия ${qr.version}, ${qr.size}×${qr.size}`, `version ${qr.version}, ${qr.size}×${qr.size}`) : t(`${qr.size}×${qr.size} клеток`, `${qr.size}×${qr.size} cells`)}</span>
            </span>
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[...PRESETS, t('Сотри меня', 'Crème brûlée')].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onText(p)}
              className={`min-h-9 border px-2 py-1 text-[14px] leading-tight ${draft === p ? 'border-ink bg-ink text-paper' : 'border-rule bg-white/50 hover:border-ink'}`}
            >
              {p}
            </button>
          ))}
        </div>

        <h3 className="mt-5 text-[15px] font-semibold">{t('Уровень защиты', 'Protection level')}</h3>
        <Segmented
          label={t('Уровень защиты', 'Protection level')}
          className="mt-1.5"
          value={level}
          onChange={onLevel}
          options={EC_LEVELS.map((l) => ({
            value: l,
            label: <span className="block text-center"><b className="block text-[17px] font-semibold">{l}</b><span className="text-[13px]">({PERCENT[l]}%)</span></span>,
            disabled: l !== level && pickVersion(draftBytes, l) === null,
            title: pickVersion(draftBytes, l) === null ? t('Текст не помещается на этом уровне', 'The text does not fit at this level') : undefined,
          }))}
        />
        <p className="mt-1.5 text-[14px] leading-snug text-muted">{t('Сколько кода можно потерять. Чем выше уровень, тем больше запас и крупнее код.', 'How much of the code can be lost. A higher level means more spare bytes and a bigger code.')}</p>
        <h3 className="mt-5 mb-2 text-[15px] font-semibold">
          {detail ? t('Состав кода:', 'Inside the code:') : t('Из чего состоит код:', 'What the code is made of:')} {detail ? words(qr.codewords.length, t) : bytes(qr.codewords.length, t)}
        </h3>
        <CodewordMap qr={qr} bad={showingBuild ? cleanInfo.badCodewords : info.badCodewords} onHover={setMapHover} />
      </div>

      {/* Холст */}
      <div className="order-1 md:order-none md:sticky md:top-15 md:col-start-2 md:row-span-2 md:row-start-1 md:self-start xl:static xl:row-span-1">
        <Segmented label={t('Режим работы', 'Mode')} value={mode} options={MODES.map((m) => ({ value: m.value, label: modeLabel(pick(t, m.title), pick(t, m.note)) }))} onChange={changeMode} />
        <div className="mt-3 flex justify-center">
          <Canvas
            draw={showingBuild ? drawAssembly : drawStill}
            animate={showingBuild}
            label={t(`QR-код с текстом «${qr.text}», версия ${qr.version}, уровень ${qr.level}, маска ${qr.mask}`, `QR code with the text “${qr.text}”, version ${qr.version}, level ${qr.level}, mask ${qr.mask}`)}
            tabIndex={mode === 'inspect' ? 0 : -1}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={onLeave}
            onKeyDown={onKey}
            onContextMenu={(e) => e.preventDefault()}
            className={`block aspect-square w-full max-w-[max(20rem,min(46rem,calc(100svh-21.5rem)))] border border-rule bg-white ${
              mode === 'break' ? 'cursor-none touch-none' : mode === 'inspect' && !camera ? 'cursor-crosshair' : ''
            }`}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
          {/* Главное действие: стереть середину, а как только код повреждён — вернуть его целым. */}
          {!showingBuild && !clean && (
            <Button strong onClick={() => commit(emptyDamage(qr.size))} className="min-w-44">{t('Вернуть целый код', 'Restore the code')}</Button>
          )}
          {mode === 'break' && clean && (
            <Button strong onClick={() => commit(stampLogo(qr.size, damage))} className="min-w-44">{t('Стереть середину', 'Erase the middle')}</Button>
          )}
          <Button on={camera} onClick={() => setCamera(!camera)} className="whitespace-nowrap">{t('Режим для камеры телефона (Ч/Б)', 'Phone camera mode (B/W)')}</Button>
          <p className="basis-full text-center text-[14px] leading-snug text-muted">
            {t('Закрась часть кода и наведи камеру своего телефона прямо на экран', 'Paint over part of the code and point your phone camera right at the screen')}
          </p>
        </div>
        <div className="mt-2">
          <ScanStatus scan={scan} expected={qr.text} info={showingBuild ? cleanInfo : info} pending={showingBuild && !built} />
        </div>
      </div>

      {/* Панель режима */}
      <div className="order-2 flex flex-col border border-rule bg-panel p-4 md:order-none md:col-start-1 md:row-start-2 xl:col-start-3 xl:row-start-1">
        <div className="mb-4 grid gap-1.5 border-b border-rule pb-3">
        <label className={`flex w-fit cursor-pointer items-center gap-2.5 text-[15px] ${camera ? 'opacity-40' : ''}`}>
          <input
            type="checkbox"
            className="size-4 accent-ink"
            disabled={camera}
            checked={xray[mode] && !camera}
            onChange={(e) => setXray({ ...xray, [mode]: e.target.checked })}
          />
          {t('Раскрасить по назначению', 'Color by purpose')}
        </label>
        <DetailToggle />
        </div>
        {mode === 'inspect' && (
          <>
            <InspectorPanel qr={qr} index={index} info={described} seen={seenValue} />
            <LayerLegend qr={qr} />
          </>
        )}
        {mode === 'build' && <BuildPanel qr={qr} clock={clock} />}
        {mode === 'break' && (
          <BreakPanel
            qr={qr}
            brush={brush}
            onBrush={setBrush}
            brushSize={brushSize}
            onBrushSize={setBrushSize}
            onUndo={() => {
              setSource(history[history.length - 1]);
              setHistory(history.slice(0, -1));
            }}
            canUndo={history.length > 0}
            info={info}
          />
        )}
      </div>
    </div>
    </section>
  );
}

