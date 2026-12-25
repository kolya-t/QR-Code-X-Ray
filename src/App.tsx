import { Fragment, useEffect, useMemo, useRef } from 'react';
import { BarcodeChapter } from './components/chapters/BarcodeChapter';
import { LettersChapter } from './components/chapters/LettersChapter';
import { LimitsChapter } from './components/chapters/LimitsChapter';
import { MasksChapter } from './components/chapters/MasksChapter';
import { ReedSolomonChapter } from './components/chapters/ReedSolomonChapter';
import { SabotageChapter } from './components/chapters/SabotageChapter';
import { SnakeChapter } from './components/chapters/SnakeChapter';
import { StyleChapter } from './components/chapters/StyleChapter';
import { SectionNav } from './components/SectionNav';
import { Cite, Sources } from './components/Sources';
import { Picker, Switch } from './components/ui';
import { LangContext, TRANSLATE, type Lang } from './lib/lang';
import { useSessionState } from './lib/session';
import { applyStyle, isStyle, STYLE_IDS, STYLES, type StyleId } from './styles';
import { EC_LEVELS, encodeQr, pickVersion, QrCapacityError, utf8, type EcLevel, type QrCode } from './qr/encoder';

const asked = new URLSearchParams(window.location.search).get('style') ?? import.meta.env.VITE_STYLE ?? '';

export function App() {
  const [style, setStyle] = useSessionState<StyleId>('qr-xray:style', isStyle(asked) ? asked : 'drawing', isStyle);
  // Before the children render: they read the colors while drawing.
  useMemo(() => applyStyle(style), [style]);
  const { Hero } = STYLES[style];

  const [lang, setLang] = useSessionState<Lang>('qr-xray:language', 'en', (v) => v === 'ru' || v === 'en');
  const t = TRANSLATE[lang];
  const title = t('Рентген QR-кода', 'QR Code X-Ray');
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = title;
  }, [lang, title]);

  const [draft, setDraft] = useSessionState<string>('qr-xray:text', 'HELLO QR', () => true);
  const [wanted, setWanted] = useSessionState<EcLevel>('qr-xray:level', 'H', (v) => (EC_LEVELS as readonly string[]).includes(v));

  // A long text takes the highest level it fits.
  const size = utf8(draft).length;
  const level = [wanted, ...[...EC_LEVELS].reverse()].find((l) => pickVersion(size, l) !== null) ?? 'L';

  const attempt = useMemo((): QrCode | QrCapacityError | null => {
    if (draft === '') return null;
    try {
      return encodeQr(draft, level);
    } catch (e) {
      if (e instanceof QrCapacityError) return e;
      throw e;
    }
  }, [draft, level]);

  let error: string | null = null;
  if (attempt === null) error = t('Введи хотя бы один знак. Пока показан прежний код.', 'Type at least one character. The previous code stays on screen for now.');
  else if (attempt instanceof QrCapacityError) {
    error = t(
      `Не помещается: в тексте ${attempt.bytes} байт, а сюда влезает ${attempt.capacity}. Пока показан прежний код.`,
      `Too long: the text takes ${attempt.bytes} bytes, and only ${attempt.capacity} fit here. The previous code stays on screen for now.`,
    );
  }

  // While the input is not valid, the page keeps the last code that worked.
  const last = useRef<QrCode | null>(null);
  last.current = attempt !== null && !(attempt instanceof QrCapacityError) ? attempt : (last.current ?? encodeQr('HELLO QR', level));
  const qr = last.current;

  const lead = t(
    'QR-код — это текст, записанный тёмными и светлыми клетками. Здесь он раскрашен по частям: видно, из чего он состоит и в каком порядке его читает сканер.',
    'A QR code is text written in dark and light cells. This one is colored by part to show what it is made of and the order a scanner reads it in.',
  );

  return (
    <LangContext value={lang}>
      <SectionNav lang={lang} look={style}>
        <Picker label={t('Стиль страницы', 'Page style')} value={style} onChange={setStyle} options={STYLE_IDS.map((id) => ({ value: id, label: t(STYLES[id].name.ru, STYLES[id].name.en) }))} />
        <Switch
          label={t('Язык', 'Language')}
          value={lang}
          onChange={setLang}
          options={[{ value: 'ru', label: 'RU', name: 'Русский', lang: 'ru' }, { value: 'en', label: 'EN', name: 'English', lang: 'en' }]}
        />
      </SectionNav>
      <Fragment key={style}>
      <Hero title={title} lead={lead} qr={qr} draft={draft} error={error} onText={setDraft} />
      <div className="sheet mx-auto max-w-[1560px] px-4 pb-24 sm:px-6 lg:px-8">
        <main>
          <BarcodeChapter />
          <LettersChapter qr={qr} />
          <SnakeChapter qr={qr} />
          <MasksChapter qr={qr} onText={setDraft} />
          <ReedSolomonChapter qr={qr} level={qr.level} onLevel={setWanted} />
          <SabotageChapter text={qr.text} />
          <StyleChapter text={qr.text} />
          <LimitsChapter />
          <Sources />
        </main>

        <footer className="mt-20 border-t border-ink pt-4 text-[14px] leading-snug text-muted">
          <p className="max-w-[75ch]">
            {t('Коды построены по стандарту ISO/IEC 18004', 'The codes follow the ISO/IEC 18004 standard')}<Cite id="standard" />
            {t('. Проверяет их настоящий сканер, библиотека ZXing', '. They are checked by a real scanner, the ZXing library')}<Cite id="zxing" />
            {t(
              ': она видит только картинку. Всё считается в браузере, текст никуда не отправляется.',
              ', which sees only the picture. Everything runs in your browser, and your text is never sent anywhere.',
            )}
          </p>
        </footer>
      </div>
      </Fragment>
    </LangContext>
  );
}
