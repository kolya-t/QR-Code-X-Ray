import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { geometry } from '../../lib/drawQr';
import { contrast, drawCell, drawStyled, loadLogo, logoCells, logoLayer, photograph, SHAPES, type QrStyle, type Shape } from '../../lib/drawStyled';
import { pick, useT, type Text } from '../../lib/lang';
import { INK, WHITE } from '../../lib/palette';
import { useScanner } from '../../lib/scanner';
import { binarize, toGray } from '../../qr/binarize';
import { diagnose } from '../../qr/damage';
import { EC_LEVELS, encodeQr, pickVersion, QUIET_ZONE, utf8, type EcLevel, type QrCode } from '../../qr/encoder';
import { scanFrame } from '../../qr/scan';
import { Button, Segmented } from '../ui';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

type Design = Pick<QrStyle, 'shape' | 'solidEyes' | 'dark' | 'light' | 'more'> & {
  /** The side of the logo, percent of the side of the code. */
  share: number;
};

interface Look {
  id: string;
  name: Text;
  design: Design;
  /** Why it works. A look that fails explains itself with one of the REASONS. */
  why?: Text;
}

const LOOKS: Look[] = [
  {
    id: 'poster',
    name: { ru: 'Афиша', en: 'Poster' },
    design: { shape: 'blob', solidEyes: true, dark: '#B3261E', light: '#FFDFC2', share: 28 },
    why: { ru: 'Логотип закрыл середину, но запас вернул всё, что под ним.', en: 'The logo covers the middle, but the spare bytes brought back everything under it.' },
  },
  {
    id: 'classic',
    name: { ru: 'Классика', en: 'Classic' },
    design: { shape: 'square', solidEyes: true, dark: '#111111', light: '#FFFFFF', share: 0 },
    why: { ru: 'Самый надёжный вид: чёрное на белом даёт наибольшую разницу в яркости.', en: 'The most reliable look: black on white gives the biggest difference in brightness.' },
  },
  {
    id: 'confetti',
    name: { ru: 'Конфетти', en: 'Confetti' },
    design: { shape: 'round', solidEyes: true, dark: '#B0184A', more: ['#0B5D51', '#8A3B00', '#1F3F95'], light: '#FFF6D6', share: 0 },
    why: { ru: 'Цвета разные, но все тёмные. Сдвинь шторку: для сканера они одинаковые.', en: 'The colors differ, but all of them are dark. Move the curtain: to the scanner they are the same.' },
  },
  {
    id: 'lemon',
    name: { ru: 'Лимон', en: 'Lemon' },
    design: { shape: 'blob', solidEyes: true, dark: '#FFE45C', light: '#FFFFFF', share: 0 },
  },
  {
    id: 'rain',
    name: { ru: 'Ливень', en: 'Downpour' },
    design: { shape: 'bar', solidEyes: true, dark: '#0F3D4C', light: '#A9DCE3', share: 0 },
    why: { ru: 'Клетки слились в полосы, но середина каждой осталась на месте, а сканер смотрит именно туда.', en: 'The cells flow into stripes, but the middle of each one is still in place, and that is where the scanner looks.' },
  },
  {
    id: 'peas',
    name: { ru: 'Горошек', en: 'Peas' },
    design: { shape: 'dot', solidEyes: false, dark: '#1F5C2E', light: '#D3EBB8', share: 0 },
  },
  {
    id: 'night',
    name: { ru: 'Ночь', en: 'Night' },
    design: { shape: 'diamond', solidEyes: true, dark: '#FFFFFF', light: '#14161A', share: 0 },
  },
  {
    id: 'greedy',
    name: { ru: 'Большой логотип', en: 'Big logo' },
    design: { shape: 'blob', solidEyes: true, dark: '#5A2A0C', light: '#F6C667', share: 52 },
  },
];

const REASONS = {
  negative: {
    ru: 'Клетки светлее фона, и сканер прочитал код как негатив. Так умеют не все, поэтому для печати лучше тёмное на светлом.',
    en: 'The cells are lighter than the background, so the scanner read the code as a negative. Not every scanner can, so dark on light is safer in print.',
  },
  faint: {
    ru: 'Клетки почти сливаются с фоном: разница в яркости слишком мала.',
    en: 'The cells almost blend into the background: the difference in brightness is too small.',
  },
  eyes: {
    ru: '«Глаза» рассыпались на отдельные точки, и сканер не нашёл их в кадре.',
    en: 'The corner eyes fell apart into separate dots, and the scanner could not find them.',
  },
  dots: {
    ru: 'Точки слишком мелкие: на размытом снимке они теряются.',
    en: 'The dots are too small: they get lost in a blurry shot.',
  },
} satisfies Record<string, Text>;

const SHAPE_NAMES: Record<Shape, Text> = {
  square: { ru: 'Квадраты', en: 'Squares' },
  blob: { ru: 'Капли', en: 'Drops' },
  bar: { ru: 'Полосы', en: 'Stripes' },
  round: { ru: 'Круги', en: 'Circles' },
  diamond: { ru: 'Ромбы', en: 'Diamonds' },
  dot: { ru: 'Мелкие точки', en: 'Small dots' },
};

const GROUPS: Text[] = [
  { ru: 'Клетки', en: 'Cells' },
  { ru: 'Цвета', en: 'Colors' },
  { ru: 'Логотип', en: 'Logo' },
  { ru: 'Защита', en: 'Protection' },
];

/** How long one look turns into another, ms. */
const MORPH = 700;

const styleOf = (d: Design, size: number, image: HTMLCanvasElement | null): QrStyle => ({ ...d, logo: logoCells(size, d.share / 100), image });
/** The text color that is readable on a background. */
const readable = (background: string) => (contrast(INK, background) > contrast(background, WHITE) ? INK : WHITE);

/** What the scanner gets: the shot of the code split into dark and light. */
function scannerView(frame: ImageData): HTMLCanvasElement {
  const dark = binarize(toGray(frame.data), frame.width);
  const out = new ImageData(frame.width, frame.height);
  dark.forEach((d, i) => out.data.set([d ? 0 : 255, d ? 0 : 255, d ? 0 : 255, 255], i * 4));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = frame.width;
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  return canvas;
}

export function StyleChapter({ text }: { text: string }) {
  const t = useT();
  const reduced = useReducedMotion();
  const bytes = utf8(text).length;
  const best = [...EC_LEVELS].reverse().find((l) => pickVersion(bytes, l) !== null)!;
  const [wanted, setWanted] = useState<EcLevel>('H');
  const level = pickVersion(bytes, wanted) !== null ? wanted : best;
  const qr = useMemo(() => encodeQr(text, level), [text, level]);

  const [look, setLook] = useState<Look | null>(LOOKS[0]);
  const [design, setDesign] = useState(LOOKS[0].design);
  const [image, setImage] = useState<HTMLCanvasElement | null>(null);
  const [badFile, setBadFile] = useState(false);
  const [group, setGroup] = useState(0);
  const file = useRef<HTMLInputElement>(null);

  const style = useMemo(() => styleOf(design, qr.size, image), [design, qr, image]);
  const info = useMemo(() => diagnose(qr, logoLayer(qr.size, style.logo)), [qr, style.logo]);
  const ratio = contrast(design.dark, design.light);
  const negative = ratio < 1;

  // The verdict and the scanner’s view come from the same shot.
  const ready = useScanner() === 'ready';
  const [scan, setScan] = useState<{ reads: boolean; view: HTMLCanvasElement } | null>(null);
  /** Verdicts of the looks already tried on this very code. */
  const [tried, setTried] = useState<{ qr: QrCode; reads: Record<string, boolean> }>({ qr, reads: {} });
  useEffect(() => {
    if (!ready) return;
    // The frame is built at most once per repaint, so that the slider does not stutter.
    const id = requestAnimationFrame(() => {
      const frames = photograph(qr, style);
      const reads = frames.some((f) => scanFrame(f.data, f.width, negative) === qr.text);
      setScan({ reads, view: scannerView(frames[0]) });
      if (look && !image) setTried((old) => ({ qr, reads: { ...(old.qr === qr ? old.reads : {}), [look.id]: reads } }));
    });
    return () => cancelAnimationFrame(id);
  }, [qr, style, ready, negative, look, image]);

  // The curtain: the design to the left of it, the scanner’s view to the right. Percent of the width.
  const [curtain, setCurtain] = useState(58);
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const follow = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setCurtain(Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4, Home: -100, End: 100 }[e.key];
    if (!step) return;
    e.preventDefault();
    setCurtain((v) => Math.min(100, Math.max(0, v + step)));
  };

  const morph = useRef<{ from: QrStyle; at: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const wear = (next: Look) => {
    morph.current = reduced ? null : { from: style, at: 0 };
    setMoving(!reduced);
    setLook(next);
    setDesign(next.design);
  };
  const change = (part: Partial<Design>) => {
    setLook(null);
    setDesign({ ...design, ...part });
  };

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      const g = geometry(w, h, qr.size, dpr);
      const m = morph.current;
      if (m) {
        m.at ||= now;
        const k = (now - m.at) / MORPH;
        // A diagonal wave: a cell of the old look shrinks, a cell of the new one grows in its place.
        const phase = (r: number, c: number) => Math.min(1, Math.max(0, k * 1.7 - ((r + c) / (qr.size * 2)) * 0.7));
        drawStyled(ctx, qr, m.from, g.ox, g.oy, g.cell, (r, c) => 1 - phase(r, c) * 2);
        drawStyled(ctx, qr, style, g.ox, g.oy, g.cell, (r, c) => phase(r, c) * 2 - 1);
        if (k >= 1) {
          morph.current = null;
          setMoving(false);
        }
      } else drawStyled(ctx, qr, style, g.ox, g.oy, g.cell);
      const x = (w * curtain) / 100;
      if (scan && x < w) {
        const side = g.cell * (qr.size + QUIET_ZONE * 2);
        const left = g.ox - QUIET_ZONE * g.cell;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, 0, w - x, h);
        ctx.clip();
        ctx.fillStyle = negative ? '#000' : '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(scan.view, left, g.oy - QUIET_ZONE * g.cell, side, side);
        ctx.restore();
      }
    },
    [qr, style, curtain, scan, negative],
  );

  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    try {
      setImage(await loadLogo(picked));
      setBadFile(false);
      change({ share: design.share < 8 ? 28 : design.share });
    } catch {
      setBadFile(true);
    }
  };

  const save = () => {
    const cell = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (qr.size + QUIET_ZONE * 2) * cell;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = design.light;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawStyled(ctx, qr, style, QUIET_ZONE * cell, QUIET_ZONE * cell, cell);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'qr-code.png';
    a.click();
  };

  const over = info.perBlock.some((b) => b.bad > b.limit);
  const strength = Math.max(ratio, 1 / ratio);
  let why: string;
  if (!scan) why = t('Сканер загружается.', 'The scanner is loading.');
  else if (scan.reads) {
    if (negative) why = pick(t, REASONS.negative);
    else if (look?.why) why = pick(t, look.why);
    else if (info.badCodewords.size) why = pick(t, LOOKS[0].why!);
    else why = t('Клетки темнее фона, «глаза» целые, логотип не мешает.', 'The cells are darker than the background, the corner eyes are whole, and no logo gets in the way.');
  } else if (over) {
    why = t(
      `Логотип закрыл слишком много: испорчено ${info.badCodewords.size} байт, а запас вернёт ${info.correctable}.`,
      `The logo covers too much: ${info.badCodewords.size} bytes are damaged, and the spare can bring back ${info.correctable}.`,
    );
  } else why = pick(t, strength < 2 ? REASONS.faint : !design.solidEyes && design.shape !== 'square' ? REASONS.eyes : design.shape === 'dot' ? REASONS.dots : { ru: 'Сканер не смог разобрать сетку клеток.', en: 'The scanner could not make out the grid of cells.' });

  const area = Math.round((style.logo * style.logo * 100) / qr.size ** 2);
  const ink = readable(design.light);
  const decimal = (v: number) => v.toFixed(1).replace('.', t(',', '.'));

  return (
    <Chapter
      id="style"
      number="07"
      title={t('Стиль и логотип', 'Style and logo')}
      note={t('Где красота ломает код', 'Where good looks break the code')}
      lead={t(
        'Код можно перекрасить, скруглить и закрыть середину логотипом. Но сканер не видит ни цвета, ни красоты: он делит картинку на тёмное и светлое. Примерь готовые образы и потяни красную шторку, чтобы посмотреть его глазами.',
        'You can recolor a code, round it off and cover the middle with a logo. But the scanner sees neither color nor beauty: it splits the picture into dark and light. Try on the looks and drag the red curtain to see through its eyes.',
      )}
      deep={t(
        <>
          Сканер ZXing получает яркость (0,30 R + 0,59 G + 0,11 B)<Cite id="brightness" />, считает порог отдельно для каждого небольшого участка<Cite id="threshold" /> и смотрит на
          центр каждого модуля<Cite id="sampling" />. Поэтому круги почти не мешают, а оттенок сам по себе ничего не значит. Негатив, светлое на тёмном, умеют читать не все
          сканеры<Cite id="inverted" />. Сканеры DENSO WAVE светят на код красным и поэтому не видят красного на белом<Cite id="redLight" />, а камере телефона он не мешает. Перед проверкой картинка здесь размывается, получает шум и неровный свет, как снимок камеры.
        </>,
        <>
          The ZXing scanner receives brightness (0.30 R + 0.59 G + 0.11 B)<Cite id="brightness" />, sets a separate threshold for each small region<Cite id="threshold" /> and samples
          the center of every module<Cite id="sampling" />. That is why circles hardly matter and hue alone means nothing. Not every scanner reads a negative, light on
          dark<Cite id="inverted" />. DENSO WAVE scanners light the code in red, so they cannot see red on white<Cite id="redLight" />, while a phone camera has no trouble with it. Before the check, the picture here is blurred and given noise and uneven light, like a camera shot.
        </>,
      )}
    >
      <div className="-mx-4 transition-colors duration-500 sm:-mx-6 lg:-mx-8" style={{ background: design.light, color: ink }}>
        <div className="grid items-center gap-x-[clamp(1.5rem,5vw,5rem)] gap-y-4 px-4 py-5 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:px-8 lg:py-7">
          <div className="mx-auto w-[min(100%,48svh)] lg:w-[min(46vw,60svh,40rem)]">
            <div
              ref={box}
              className="relative cursor-ew-resize touch-pan-y select-none"
              onPointerDown={(e) => {
                held.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                follow(e);
              }}
              onPointerMove={(e) => held.current && follow(e)}
              onPointerUp={() => { held.current = false; }}
              onPointerCancel={() => { held.current = false; }}
            >
              <Canvas draw={draw} animate={moving} label={t('Оформленный QR-код: слева как видишь ты, справа как видит сканер', 'Styled QR code: on the left as you see it, on the right as the scanner does')} className="block aspect-square w-full" />
              <div
                role="slider"
                tabIndex={0}
                aria-label={t('Шторка: сколько кода показать как есть', 'Curtain: how much of the code is shown as it is')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={curtain}
                onKeyDown={onKey}
                className="absolute inset-y-0 -ml-6 w-12 outline-offset-0"
                style={{ left: `${curtain}%` }}
              >
                <span className="absolute inset-y-0 left-1/2 -ml-[1.5px] w-[3px] bg-[#C62828]" />
                <svg viewBox="0 0 44 44" className="absolute top-1/2 left-1/2 size-11 -translate-1/2" aria-hidden>
                  <rect width="44" height="44" fill="#C62828" />
                  <path d="M17 14 9 22l8 8M27 14l8 8-8 8" fill="none" stroke="#fff" strokeWidth="3" />
                </svg>
              </div>
            </div>
            <div className="mt-2 flex justify-between gap-4 text-[14px] leading-tight" aria-hidden>
              <span className={curtain < 12 ? 'opacity-40' : ''}>{t('Как видишь ты', 'What you see')}</span>
              <span className={curtain > 88 ? 'opacity-40' : ''}>{t('Как видит сканер', 'What the scanner sees')}</span>
            </div>
          </div>

          <div>
            <h3 className="hidden text-[clamp(2.4rem,5.2vw,5rem)] leading-[0.98] font-semibold tracking-[-0.03em] text-balance lg:block">{look ? pick(t, look.name) : t('Твой вариант', 'Your own')}</h3>
            <div role="status" className="lg:mt-5">
              <p className={`inline-block max-w-full px-3 py-1.5 text-[19px] leading-tight font-semibold text-white [overflow-wrap:anywhere] ${!scan ? 'bg-muted' : scan.reads ? 'bg-ec' : 'bg-damage'}`}>
                {!scan ? t('ПРОВЕРЯЮ', 'CHECKING') : scan.reads ? t(`ЧИТАЕТСЯ — «${text}»`, `IT SCANS: “${text}”`) : t('НЕ ЧИТАЕТСЯ', 'DOES NOT SCAN')}
              </p>
              <p className="mt-2.5 min-h-[4.1em] max-w-[32em] text-[17px] leading-[1.4] lg:text-[19px]">{why}</p>
            </div>
            <p className="hidden max-w-[34em] text-[15px] leading-snug lg:mt-3 lg:block">
              {t('В каждом телефоне свой сканер. Сдвинь шторку до конца вправо, наведи камеру и сравни.', 'Every phone has its own scanner. Drag the curtain all the way to the right, point the camera and compare.')}
            </p>
          </div>
        </div>

        <div role="group" aria-label={t('Готовые образы', 'Ready looks')} className="flex snap-x overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-8">
          {LOOKS.map((l) => {
            const on = l === look;
            const verdict = tried.qr === qr ? tried.reads[l.id] : undefined;
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => wear(l)}
                className="group flex w-[7.2rem] shrink-0 snap-start flex-col -outline-offset-4 lg:w-auto"
                style={{ background: l.design.light, color: readable(l.design.light) }}
              >
                <Thumbnail qr={qr} design={l.design} />
                <span className={`mt-auto flex w-full flex-1 items-center justify-between gap-2 px-2.5 py-2 text-left text-[14px] leading-tight font-semibold lg:text-[15px] ${on ? '' : 'group-hover:underline'}`} style={on ? { background: readable(l.design.light), color: l.design.light } : undefined}>
                  {pick(t, l.name)}
                  {verdict !== undefined && (
                    <svg viewBox="0 0 20 20" className={`size-5 shrink-0 ${verdict ? 'text-ec' : 'text-damage'}`} role="img" aria-label={verdict ? t('читается', 'scans') : t('не читается', 'does not scan')}>
                      <rect width="20" height="20" fill="currentColor" />
                      <path d={verdict ? 'M4.5 10.5 8.5 14.5 15.5 6' : 'M5.5 5.5l9 9m0-9-9 9'} fill="none" stroke="#fff" strokeWidth="2.6" />
                    </svg>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h3 className="text-[22px] leading-tight font-semibold">{t('Подкрути сам', 'Tweak it yourself')}</h3>
          <Button strong onClick={save}>{t('Скачать PNG', 'Download PNG')}</Button>
        </div>
        <Segmented
          label={t('Что настроить', 'What to tweak')}
          className="mt-3 lg:hidden"
          value={group}
          onChange={setGroup}
          options={GROUPS.map((g, i) => ({ value: i, label: pick(t, g) }))}
        />
        <div className="mt-3 grid gap-x-9 gap-y-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
          <Group title={pick(t, GROUPS[0])} open={group === 0}>
            <div role="radiogroup" aria-label={t('Форма клеток', 'Cell shape')} className="grid max-w-[24rem] grid-cols-6 gap-1.5">
              {SHAPES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={design.shape === s}
                  aria-label={pick(t, SHAPE_NAMES[s])}
                  title={pick(t, SHAPE_NAMES[s])}
                  onClick={() => change({ shape: s })}
                  className={`grid aspect-square place-items-center border border-ink ${design.shape === s ? 'bg-ink text-paper' : 'bg-white/50 hover:bg-white'}`}
                >
                  <ShapeIcon shape={s} on={design.shape === s} />
                </button>
              ))}
            </div>
            <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[15px]">
              <input type="checkbox" checked={!design.solidEyes} onChange={(e) => change({ solidEyes: !e.target.checked })} className="size-4.5 accent-ink" />
              {t('«Глаза» тоже из отдельных клеток', 'Build the corner eyes from cells too')}
            </label>
          </Group>
          <Group title={pick(t, GROUPS[1])} side={`${t('контраст', 'contrast')} ${decimal(strength)} : 1`} open={group === 1}>
            <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-[15px]">
              <ColorField label={t('Клетки', 'Cells')} value={design.dark} onChange={(dark) => change({ dark, more: undefined })} />
              <ColorField label={t('Фон', 'Background')} value={design.light} onChange={(light) => change({ light })} />
            </div>
            <Button className="mt-3" onClick={() => change({ dark: design.light, light: design.dark, more: undefined })}>{t('Поменять местами', 'Swap them')}</Button>
          </Group>
          <Group title={pick(t, GROUPS[2])} side={style.logo === 0 ? t('нет', 'none') : t(`${area}% площади`, `${area}% of the area`)} open={group === 2}>
            <input type="range" className="slider" min={0} max={56} step={1} value={design.share} aria-label={t('Размер логотипа', 'Logo size')} onChange={(e) => change({ share: Number(e.target.value) })} />
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Button onClick={() => file.current?.click()}>{t('Своя картинка', 'Your own picture')}</Button>
              {image && <Button onClick={() => setImage(null)}>{t('Убрать картинку', 'Remove the picture')}</Button>}
              <input ref={file} type="file" accept="image/*" hidden onChange={load} />
            </div>
            {badFile && <p className="mt-1.5 text-[14px] text-damage">{t('Этот файл не открылся как картинка. Попробуй PNG или JPEG.', 'This file did not open as a picture. Try PNG or JPEG.')}</p>}
          </Group>
          <Group title={pick(t, GROUPS[3])} side={t(`запас ${info.correctable} байт`, `${info.correctable} bytes to spare`)} open={group === 3}>
            <Segmented
              label={t('Уровень защиты для стиля', 'Protection level for the styled code')}
              value={level}
              onChange={setWanted}
              options={EC_LEVELS.map((l) => ({ value: l, label: l, disabled: pickVersion(bytes, l) === null }))}
            />
            <p className="mt-1.5 text-[14px] leading-snug text-muted">{t('С логотипом бери H: у него самый большой запас.', 'With a logo, take H: it has the most spare bytes.')}</p>
          </Group>
        </div>
      </div>
    </Chapter>
  );
}

/** Settings of one kind. On a narrow screen only the chosen group is visible. */
function Group({ title, side, open, children }: { title: string; side?: string; open: boolean; children: ReactNode }) {
  return (
    <div className={open ? '' : 'hidden lg:block'}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 border-t border-ink pt-2">
        <h4 className="hidden text-[16px] font-semibold lg:block">{title}</h4>
        {side && <span className="font-mono text-[14px] text-muted">{side}</span>}
      </div>
      {children}
    </div>
  );
}

function Thumbnail({ qr, design }: { qr: QrCode; design: Design }) {
  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      const g = geometry(w, h, qr.size, dpr, 2);
      drawStyled(ctx, qr, styleOf(design, qr.size, null), g.ox, g.oy, g.cell);
    },
    [qr, design],
  );
  return <Canvas draw={draw} label="" aria-hidden className="block h-[6.6rem] w-full lg:h-[clamp(5.4rem,15svh,9.5rem)]" />;
}

/** A corner of a code drawn with this shape. */
const PATTERN = ['1101', '0110', '1010', '1011'];
function ShapeIcon({ shape, on }: { shape: Shape; on: boolean }) {
  const draw = useCallback<Draw>(
    (ctx, w, _h, dpr) => {
      const cell = Math.floor((w * dpr) / 4) / dpr;
      const dark = (r: number, c: number) => PATTERN[r]?.[c] === '1';
      ctx.fillStyle = on ? WHITE : INK;
      PATTERN.forEach((line, r) => [...line].forEach((_, c) => {
        if (dark(r, c)) drawCell(ctx, shape, c * cell, r * cell, cell, [dark(r - 1, c), dark(r, c + 1), dark(r + 1, c), dark(r, c - 1)]);
      }));
    },
    [shape, on],
  );
  return <Canvas draw={draw} label="" aria-hidden className="block aspect-square w-3/5 max-w-9" />;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="color" value={value.toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer border border-ink bg-white p-0.5" />
      {label}
    </label>
  );
}
