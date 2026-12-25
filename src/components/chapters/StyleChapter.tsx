import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Canvas, type Draw } from '../../lib/Canvas';
import { geometry } from '../../lib/drawQr';
import { contrast, drawStyled, loadLogo, logoCells, logoLayer, photograph, type QrStyle, type Shape } from '../../lib/drawStyled';
import { pick, useT, type Text } from '../../lib/lang';
import { useScanner } from '../../lib/scanner';
import type { ScanResult } from '../../lib/useScan';
import { diagnose } from '../../qr/damage';
import { EC_LEVELS, encodeQr, pickVersion, utf8, type EcLevel } from '../../qr/encoder';
import { scanFrame } from '../../qr/scan';
import { ScanStatus } from '../ScanStatus';
import { Button, Segmented } from '../ui';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

const COLORS: { name: Text; dark: string; light: string }[] = [
  { name: { ru: 'Чёрный на белом', en: 'Black on white' }, dark: '#1B1A17', light: '#FFFFFF' },
  { name: { ru: 'Синий на бумаге', en: 'Blue on paper' }, dark: '#1D5B9B', light: '#F5F2EB' },
  { name: { ru: 'Красный на розовом', en: 'Red on pink' }, dark: '#A61B2B', light: '#FBE3E1' },
  { name: { ru: 'Жёлтый на белом', en: 'Yellow on white' }, dark: '#F5DE6B', light: '#FFFFFF' },
  { name: { ru: 'Белый на чёрном', en: 'White on black' }, dark: '#FFFFFF', light: '#1B1A17' },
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

export function StyleChapter({ text }: { text: string }) {
  const t = useT();
  const bytes = utf8(text).length;
  const best = [...EC_LEVELS].reverse().find((l) => pickVersion(bytes, l) !== null)!;
  const [wanted, setWanted] = useState<EcLevel>('H');
  const level = pickVersion(bytes, wanted) !== null ? wanted : best;
  const qr = useMemo(() => encodeQr(text, level), [text, level]);

  const [shape, setShape] = useState<Shape>('round');
  const [solidEyes, setSolidEyes] = useState(true);
  const [dark, setDark] = useState(COLORS[1].dark);
  const [light, setLight] = useState(COLORS[1].light);
  const [share, setShare] = useState(28);
  const [image, setImage] = useState<HTMLCanvasElement | null>(null);
  const [badFile, setBadFile] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const logo = logoCells(qr.size, share / 100);
  const style = useMemo<QrStyle>(() => ({ shape, solidEyes, dark, light, logo, image }), [shape, solidEyes, dark, light, logo, image]);
  const info = useMemo(() => diagnose(qr, logoLayer(qr.size, logo)), [qr, logo]);

  const ratio = contrast(dark, light);
  const negative = ratio < 1;
  const ready = useScanner() === 'ready';
  const [scan, setScan] = useState<ScanResult | null>(null);
  useEffect(() => {
    if (!ready) return;
    // The frame is built at most once per repaint, so that the slider does not stutter.
    const id = requestAnimationFrame(() => {
      const start = performance.now();
      let found: string | null = null;
      for (const frame of photograph(qr, style)) {
        found = scanFrame(frame.data, frame.width, negative);
        if (found === qr.text) break;
      }
      setScan({ text: found, ms: performance.now() - start });
    });
    return () => cancelAnimationFrame(id);
  }, [qr, style, ready, negative]);

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = style.light;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      drawStyled(ctx, qr, style, g.ox, g.oy, g.cell);
    },
    [qr, style],
  );

  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    try {
      setImage(await loadLogo(picked));
      setBadFile(false);
      if (logo === 0) setShare(28);
    } catch {
      setBadFile(true);
    }
  };

  const shown = Math.max(ratio, 1 / ratio).toFixed(1);
  const over = info.perBlock.some((b) => b.bad > b.limit);
  const reason = over ? undefined : Math.max(ratio, 1 / ratio) < 2 ? REASONS.faint : !solidEyes && shape !== 'square' ? REASONS.eyes : shape === 'dot' ? REASONS.dots : undefined;
  const area = Math.round((logo * logo * 100) / qr.size ** 2);

  return (
    <Chapter
      id="style"
      number="07"
      title={t('Стиль и логотип', 'Style and logo')}
      note={t('Где красота ломает код', 'Where good looks break the code')}
      lead={t(
        'Код можно перекрасить, скруглить и поставить в центр логотип. Сканеру важны три вещи: клетки заметно темнее фона, «глаза» целые, а под логотипом скрыто не больше, чем вернёт запас. Подбери вид сам и посмотри, прочитает ли его сканер.',
        'You can recolor a code, round it off and put a logo in the middle. The scanner cares about three things: the cells are clearly darker than the background, the corner eyes are whole, and the logo hides no more than the spare bytes can bring back. Pick a look and see whether it still scans.',
      )}
      deep={t(
        <>
          Сканер ZXing получает яркость (0,30 R + 0,59 G + 0,11 B)<Cite id="brightness" />, считает порог отдельно для каждого небольшого участка<Cite id="threshold" /> и смотрит на
          центр каждого модуля<Cite id="sampling" />. Поэтому круги почти не мешают, а оттенок сам по себе ничего не значит. Негатив, светлое на тёмном, умеют читать не все
          сканеры<Cite id="inverted" />. Перед проверкой картинка здесь размывается, получает шум и неровный свет, как снимок камеры.
        </>,
        <>
          The ZXing scanner receives brightness (0.30 R + 0.59 G + 0.11 B)<Cite id="brightness" />, sets a separate threshold for each small region<Cite id="threshold" /> and samples
          the center of every module<Cite id="sampling" />. That is why circles hardly matter and hue alone means nothing. Not every scanner reads a negative, light on
          dark<Cite id="inverted" />. Before the check, the picture here is blurred and given noise and uneven light, like a camera shot.
        </>,
      )}
    >
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        {/* On a narrow screen the code and the verdict stick to the top to stay next to every setting. */}
        <div className="sticky top-11 z-10 grid grid-cols-[8.5rem_minmax(0,1fr)] items-start gap-3 self-start bg-paper py-2 sm:grid-cols-[15rem_minmax(0,1fr)] lg:top-15 lg:grid-cols-1 lg:py-0">
          <Canvas
            draw={draw}
            label={t('Оформленный QR-код', 'Styled QR code')}
            className="mx-auto block aspect-square w-full border border-rule lg:max-w-[max(20rem,min(40rem,calc(100svh-18rem)))]"
          />
          <ScanStatus scan={scan} expected={text} info={info} reason={reason} note={negative ? REASONS.negative : undefined} />
        </div>
        <div className="grid content-start gap-5">
          <Row title={t('Форма клеток', 'Cell shape')}>
            <Segmented
              label={t('Форма клеток', 'Cell shape')}
              value={shape}
              onChange={setShape}
              options={[
                { value: 'square', label: t('Квадраты', 'Squares') },
                { value: 'round', label: t('Круги', 'Circles') },
                { value: 'dot', label: t('Мелкие точки', 'Small dots') },
              ]}
            />
          </Row>
          <Row title={t('«Глаза»', 'Corner eyes')}>
            <Segmented
              label={t('«Глаза»', 'Corner eyes')}
              value={solidEyes || shape === 'square' ? 'solid' : 'cells'}
              onChange={(v) => setSolidEyes(v === 'solid')}
              options={[
                { value: 'solid', label: t('Цельные', 'Whole') },
                { value: 'cells', label: t('Из отдельных точек', 'Made of dots'), disabled: shape === 'square' },
              ]}
            />
          </Row>
          <Row title={t('Цвета', 'Colors')} side={`${t('контраст', 'contrast')} ${shown.replace('.', t(',', '.'))} : 1`}>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => {
                const on = c.dark === dark && c.light === light;
                return (
                  <button
                    key={c.name.en}
                    type="button"
                    aria-pressed={on}
                    aria-label={pick(t, c.name)}
                    title={pick(t, c.name)}
                    onClick={() => { setDark(c.dark); setLight(c.light); }}
                    className={`grid size-11 place-items-center border border-ink ${on ? 'outline-2 outline-offset-2 outline-ink' : ''}`}
                    style={{ background: c.light }}
                  >
                    <span className="size-5 rounded-full" style={{ background: c.dark }} />
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
              <ColorField label={t('Свой цвет клеток', 'Your cell color')} value={dark} onChange={setDark} />
              <ColorField label={t('Свой цвет фона', 'Your background')} value={light} onChange={setLight} />
            </div>
          </Row>
          <Row title={t('Логотип', 'Logo')} side={logo === 0 ? t('нет', 'none') : t(`${logo}×${logo} клеток, ${area}% площади`, `${logo}×${logo} cells, ${area}% of the area`)}>
            <input type="range" className="slider" min={0} max={48} step={1} value={share} aria-label={t('Размер логотипа', 'Logo size')} onChange={(e) => setShare(Number(e.target.value))} />
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Button onClick={() => file.current?.click()}>{t('Поставить свою картинку', 'Use your own picture')}</Button>
              {image && <Button onClick={() => setImage(null)}>{t('Убрать картинку', 'Remove the picture')}</Button>}
              <input ref={file} type="file" accept="image/*" hidden onChange={load} />
            </div>
            {badFile && <p className="mt-1.5 text-[14px] text-damage">{t('Этот файл не открылся как картинка. Попробуй PNG или JPEG.', 'This file did not open as a picture. Try PNG or JPEG.')}</p>}
          </Row>
          <Row title={t('Уровень защиты', 'Protection level')}>
            <Segmented
              label={t('Уровень защиты для стиля', 'Protection level for the styled code')}
              value={level}
              onChange={setWanted}
              options={EC_LEVELS.map((l) => ({ value: l, label: l, disabled: pickVersion(bytes, l) === null }))}
            />
            <p className="mt-1.5 text-[14px] leading-snug text-muted">{t('Для логотипа обычно берут H: у него самый большой запас.', 'Codes with a logo usually use H: it has the most spare bytes.')}</p>
          </Row>
          <p className="max-w-[62ch] text-[14px] leading-snug text-muted">
            {t(
              'В каждом телефоне свой сканер, и твой может ответить иначе. Наведи камеру и сравни.',
              'Every phone has its own scanner, and yours may disagree. Point the camera at the code and compare.',
            )}
          </p>
        </div>
      </div>
    </Chapter>
  );
}

function Row({ title, side, children }: { title: string; side?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-[16px] font-semibold">{title}</h3>
        {side && <span className="font-mono text-[14px] text-muted">{side}</span>}
      </div>
      {children}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="color" value={value.toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer border border-ink bg-white p-0.5" />
      {label}
    </label>
  );
}
