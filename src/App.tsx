import { useEffect, useMemo, useRef } from 'react';
import { BarcodeChapter } from './components/chapters/BarcodeChapter';
import { LettersChapter } from './components/chapters/LettersChapter';
import { LimitsChapter } from './components/chapters/LimitsChapter';
import { MasksChapter } from './components/chapters/MasksChapter';
import { ReedSolomonChapter } from './components/chapters/ReedSolomonChapter';
import { SabotageChapter } from './components/chapters/SabotageChapter';
import { SnakeChapter } from './components/chapters/SnakeChapter';
import { StyleChapter } from './components/chapters/StyleChapter';
import { HeroQrWorkbench } from './components/HeroQrWorkbench';
import { Overview } from './components/Overview';
import { SectionNav } from './components/SectionNav';
import { DetailScope } from './lib/detail';
import { LangContext, TRANSLATE, type Lang } from './lib/lang';
import { useSessionState } from './lib/session';
import { EC_LEVELS, encodeQr, QrCapacityError, type EcLevel, type QrCode } from './qr/encoder';

export function App() {
  const [lang, setLang] = useSessionState<Lang>('qr-xray:language', 'en', (v) => v === 'ru' || v === 'en');
  const t = TRANSLATE[lang];
  const title = t('Рентген QR-кода', 'QR Code X-Ray');
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = title;
  }, [lang, title]);

  const [draft, setDraft] = useSessionState<string>('qr-xray:text', 'HELLO QR', () => true);
  const [level, setLevel] = useSessionState<EcLevel>('qr-xray:level', 'H', (v) => (EC_LEVELS as readonly string[]).includes(v));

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
      `Не помещается: в тексте ${attempt.bytes} байт, а на уровне ${attempt.level} здесь влезает ${attempt.capacity}. Сократи текст или снизь уровень защиты.`,
      `Too long: the text takes ${attempt.bytes} bytes, and level ${attempt.level} fits ${attempt.capacity} here. Shorten the text or lower the protection level.`,
    );
  }

  // Пока ввод недопустим, стенд продолжает работать с последним удачным кодом.
  const last = useRef<QrCode | null>(null);
  last.current = attempt !== null && !(attempt instanceof QrCapacityError) ? attempt : (last.current ?? encodeQr('HELLO QR', level));
  const qr = last.current;

  return (
    <LangContext value={lang}>
      <SectionNav lang={lang} onLang={setLang} />
      <div className="mx-auto max-w-[1560px] px-4 pb-16 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1.5 py-3">
          <h1 className="text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)] leading-none font-bold tracking-[-0.01em] uppercase">{title}</h1>
          <p className="text-[17px] leading-snug">
            {t(
              'QR-код — это текст, записанный тёмными и светлыми клетками. Здесь он раскрашен по частям: видно, из чего он состоит и в каком порядке его читает сканер.',
              'A QR code is text written in dark and light cells. This one is colored by part to show what it is made of and the order a scanner reads it in.',
            )}
          </p>
        </header>

        <main>
          <Overview />
          <DetailScope id="stand">
            <HeroQrWorkbench qr={qr} draft={draft} level={level} error={error} onText={setDraft} onLevel={setLevel} />
          </DetailScope>
          <DetailScope id="barcode"><BarcodeChapter /></DetailScope>
          <DetailScope id="letters"><LettersChapter qr={qr} /></DetailScope>
          <DetailScope id="snake"><SnakeChapter qr={qr} /></DetailScope>
          <DetailScope id="masks"><MasksChapter qr={qr} onText={setDraft} /></DetailScope>
          <DetailScope id="reed-solomon"><ReedSolomonChapter qr={qr} /></DetailScope>
          <DetailScope id="sabotage"><SabotageChapter text={qr.text} /></DetailScope>
          <DetailScope id="style"><StyleChapter text={qr.text} /></DetailScope>
          <DetailScope id="limits"><LimitsChapter /></DetailScope>
        </main>

        <footer className="mt-20 border-t border-ink pt-4 text-[14px] leading-snug text-muted">
          <p className="max-w-[75ch]">
            {t(
              'Коды построены по стандарту ISO/IEC 18004. Проверяет их настоящий сканер, библиотека ZXing: она видит только картинку. Всё считается в браузере, текст никуда не отправляется.',
              'The codes follow the ISO/IEC 18004 standard. They are checked by a real scanner, the ZXing library, which sees only the picture. Everything runs in your browser, and your text is never sent anywhere.',
            )}
          </p>
        </footer>
      </div>
    </LangContext>
  );
}
