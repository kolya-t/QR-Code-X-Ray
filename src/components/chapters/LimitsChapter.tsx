import { useCallback, useMemo, useState } from 'react';
import { EVENT_QR, GAMES, gameGrid, storedGrid, type GameId } from '../../data/gameQr';
import { PHONE_TEXTS, phoneCode, WIFI_SAMPLE, wifiText } from '../../data/phoneCodes';
import { Canvas, type Draw } from '../../lib/Canvas';
import { drawPlain, geometry } from '../../lib/drawQr';
import { SOURCES, type SourceId } from '../../data/sources';
import { pick, useT, type Text, type Translate } from '../../lib/lang';
import { WHITE } from '../../lib/palette';
import { bytes, en, plural } from '../../lib/words';
import { frameMatrix, sideOf } from '../../qr/damage';
import { CAPACITY, EC_LEVELS, utf8, type EcLevel } from '../../qr/encoder';
import { useScanner } from '../../lib/scanner';
import { scanGrid } from '../../qr/scan';
import { Button, Segmented } from '../ui';
import { EngLine, Term } from '../Engineering';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';


/** Digits are grouped from five digits up: 2953, but 10 000 and 10,000. */
const grouped = (n: number, t: Translate) =>
  n < 10_000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, t('\u202f', ','));

const LINK = 'https://example.com/demo';

const ITEMS: { name: Text; note: Text; size: number; source?: SourceId }[] = [
  { name: { ru: 'Ссылка', en: 'A link' }, note: { ru: LINK, en: LINK }, size: utf8(LINK).length },
  {
    name: { ru: 'Доступ к Wi-Fi', en: 'Wi-Fi access' },
    note: { ru: 'название сети и пароль', en: 'network name and password' },
    size: utf8(wifiText(WIFI_SAMPLE.name, WIFI_SAMPLE.password)).length,
  },
  { name: { ru: 'Игра «Змейка»', en: 'A Snake game' }, note: { ru: 'она в конце этого раздела', en: 'it is at the end of this section' }, size: GAMES.snake.bytes },
  { name: { ru: 'Страница на английском', en: 'A page of English' }, note: { ru: '1800 знаков, по байту на каждый', en: '1800 characters, one byte each' }, size: 1800 },
  { name: { ru: 'Страница на русском', en: 'A page of Russian' }, note: { ru: '1800 знаков, но буква занимает два байта', en: '1800 characters, but a letter takes two bytes' }, size: 3300 },
  { name: { ru: '10 секунд MP3', en: '10 seconds of MP3' }, note: { ru: 'худшее качество, 8 кбит/с', en: 'the worst quality, 8 kbit/s' }, size: 10_000, source: 'mp3' },
  { name: { ru: 'Песня на 3 минуты', en: 'A 3-minute song' }, note: { ru: 'обычное качество, 128 кбит/с', en: 'ordinary quality, 128 kbit/s' }, size: 2_880_000, source: 'mp3' },
  { name: { ru: 'Фото с телефона', en: 'A phone photo' }, note: { ru: 'файл на 3 МБ', en: 'a 3 MB file' }, size: 3_000_000 },
];

const share = (size: number, capacity: number, t: Translate) => {
  const percent = (size * 100) / capacity;
  return percent < 1 ? t('меньше 1%', 'less than 1%') : `${Math.round(percent)}%`;
};

const H3 = 'text-[22px] leading-tight font-semibold';
const PART = 'mt-10 border-t border-rule pt-5';

function WhatFits() {
  const t = useT();
  const [level, setLevel] = useState<EcLevel>('L');
  const capacity = CAPACITY[level];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="text-[15px]">{t('Уровень защиты', 'Protection level')}</span>
        <Segmented
          label={t('Уровень защиты самого большого кода', 'Protection level of the largest code')}
          className="w-44"
          value={level}
          onChange={setLevel}
          options={EC_LEVELS.map((l) => ({ value: l, label: l }))}
        />
        <p className="text-[16px] leading-snug" aria-live="polite">
          {t('В самый большой код влезает ', 'The largest code holds ')}
          <b className="font-semibold">{bytes(capacity, t)}</b>
          {t('. Чем больше запаса, тем меньше места.', '. More spare bytes mean less room.')}
        </p>
      </div>
      <ul className="mt-4 border-t border-ink">
        {ITEMS.map(({ name, note, size, source }) => {
          const fits = size <= capacity;
          const codes = Math.ceil(size / capacity);
          return (
            <li
              key={name.en}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 border-b border-rule py-2.5 md:grid-cols-[minmax(0,20rem)_8.5rem_minmax(0,1fr)_10rem]"
            >
              <div>
                <p className="text-[17px] leading-tight">{pick(t, name)}</p>
                <p className="mt-0.5 text-[14px] leading-snug text-muted">{pick(t, note)}{source && <Cite id={source} />}</p>
              </div>
              <p className="self-start text-right text-[16px] leading-tight tabular-nums md:self-center">
                {t(`${grouped(size, t)} ${plural(size, 'байт', 'байта', 'байт')}`, `${grouped(size, t)} bytes`)}
              </p>
              <div className="col-span-2 h-2.5 border border-rule bg-white md:col-span-1" aria-hidden>
                <div className={`h-full ${fits ? 'bg-data' : 'bg-damage'}`} style={{ width: fits ? `max(2px, ${(size * 100) / capacity}%)` : '100%' }} />
              </div>
              <p className={`col-span-2 text-[16px] leading-tight md:col-span-1 ${fits ? '' : 'font-semibold text-damage'}`}>
                {fits
                  ? t(`${share(size, capacity, t)} кода`, `${share(size, capacity, t)} of the code`)
                  : t(`${grouped(codes, t)} ${plural(codes, 'код', 'кода', 'кодов')}`, `${grouped(codes, t)} codes`)}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[14px] leading-snug text-muted">
        {t('Красным показано то, что в один код не поместится, и сколько таких кодов понадобилось бы.', 'Red marks what does not fit in one code, and how many such codes it would take.')}
      </p>
    </div>
  );
}

type PhoneId = 'wifi' | keyof typeof PHONE_TEXTS;

const PHONE_CODES: { id: PhoneId; label: Text; offer: Text }[] = [
  {
    id: 'wifi',
    label: { ru: 'Wi-Fi', en: 'Wi-Fi' },
    offer: {
      ru: 'Предложит подключиться к сети. Набирать пароль не придётся. Впиши свою сеть, и получится код для гостей.',
      en: 'It will offer to join the network, with no password to type. Enter your own network to get a code for guests.',
    },
  },
  {
    id: 'contact',
    label: { ru: 'Контакт', en: 'Contact' },
    offer: {
      ru: 'Предложит сохранить контакт: Вера Орлова, +1 202 555 0143. Имя и номер вымышленные.',
      en: 'It will offer to save a contact: Anna Lee, +1 202 555 0143. The name and number are made up.',
    },
  },
  {
    id: 'event',
    label: { ru: 'Событие', en: 'Event' },
    offer: {
      ru: 'Предложит добавить событие в календарь: 2 августа 2027 года, полное солнечное затмение у Луксора в Египте. Время телефон пересчитает в твой часовой пояс.',
      en: 'It will offer to add an event to the calendar: 2 August 2027, the total solar eclipse near Luxor, Egypt. The phone converts the time to your time zone.',
    },
  },
  {
    id: 'place',
    label: { ru: 'Точка на карте', en: 'Map point' },
    offer: {
      ru: 'Предложит открыть карту с Эйфелевой башней. Это обычная ссылка, но телефон может открыть её не на сайте, а в приложении с картами.',
      en: 'It will offer to open a map at the Eiffel Tower. This is an ordinary link, but the phone may open it in a maps app instead of on a website.',
    },
  },
  {
    id: 'sms',
    label: { ru: 'Сообщение', en: 'Text message' },
    offer: {
      ru: 'Предложит написать сообщение: номер и текст уже вписаны. Оно не уйдёт, пока ты его не отправишь. Номер вымышленный.',
      en: 'It will offer to write a message with the number and text filled in. Nothing is sent until you send it yourself. The number is made up.',
    },
  },
];

function WhatPhoneDoes() {
  const t = useT();
  const [id, setId] = useState<PhoneId>('wifi');
  const [draft, setDraft] = useState(WIFI_SAMPLE);
  // The last network that fitted into a code: it stays on screen while the input is not valid.
  const [network, setNetwork] = useState(WIFI_SAMPLE);

  const edit = (next: typeof WIFI_SAMPLE) => {
    setDraft(next);
    if (next.name !== '' && phoneCode(wifiText(next.name, next.password))) setNetwork(next);
  };
  const error =
    draft === network
      ? null
      : draft.name === ''
        ? t('Впиши название сети. Пока показан прежний код.', 'Enter a network name. The previous code stays on screen for now.')
        : t('Слишком длинно для этого кода. Пока показан прежний.', 'Too long for this code. The previous one stays on screen for now.');

  const text = id === 'wifi' ? wifiText(network.name, network.password) : pick(t, PHONE_TEXTS[id]);
  // The event does not fit into versions 1–6, so its matrix is prepared in advance.
  const { version, level, size, grid } = useMemo(() => {
    if (id === 'event') {
      const stored = EVENT_QR[t<'ru' | 'en'>('ru', 'en')];
      return { ...stored, grid: storedGrid(stored) };
    }
    const qr = phoneCode(text)!;
    return { ...qr, grid: frameMatrix(qr.matrix, qr.size) };
  }, [id, text, t]);
  const { label, offer } = PHONE_CODES.find((c) => c.id === id)!;

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const side = sideOf(size);
      drawPlain(ctx, geometry(w, h, side, dpr, 0), grid, side, '#000000');
    },
    [grid, size],
  );

  const field = (key: 'name' | 'password', caption: string) => (
    <label className="block min-w-0 text-[15px]">
      {caption}
      <input
        value={draft[key]}
        onChange={(e) => edit({ ...draft, [key]: e.target.value })}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        aria-invalid={error !== null}
        aria-describedby="limits-wifi-note"
        className={`mt-1 block w-full border bg-white px-2.5 py-2 text-[16px] leading-snug ${error ? 'border-damage' : 'border-ink'}`}
      />
    </label>
  );

  return (
    <div className={PART}>
      <h3 className={H3}>{t('Что телефон сделает с прочитанным', 'What a phone does with what it reads')}</h3>
      <div className="mt-2 grid gap-x-10 gap-y-3 text-[17px] leading-[1.55] lg:grid-cols-2">
        <p className="max-w-[68ch]">
          {t(
            'Сам код ничего не запускает, в нём лежит только текст. Телефон смотрит, на что этот текст похож, и предлагает действие: ссылку открыть, контакт сохранить. Всё незнакомое он покажет просто как текст. Поэтому игры ниже на телефоне не запустятся, и картинка из кода сама не выскочит.',
            'The code itself runs nothing; it only holds text. The phone looks at what that text resembles and offers an action: open a link, save a contact. Anything it does not recognize is shown as plain text. That is why the games below will not start on a phone, and why a picture cannot simply pop out of a code.',
          )}<Cite id="contents" />
        </p>
        <p className="max-w-[68ch]">
          {t(
            'Обычно телефон сначала показывает, что записано в коде, и ждёт твоего решения. Сайт, на который ведёт ссылка, может оказаться опасным, поэтому прочитай адрес, прежде чем открыть.',
            'A phone usually shows what the code holds first and waits for you to decide. The site behind a link may be dangerous, so read the address before you open it.',
          )}<Cite id="scam" />
        </p>
      </div>

      <p className="mt-5 text-[16px]">{t('Эти коды настоящие. Выбери любой и наведи на него телефон.', 'These codes are real. Pick one and point your phone at it.')}</p>
      <div role="group" aria-label={t('Что записано в коде', 'What the code holds')} className="mt-2 flex flex-wrap gap-2">
        {PHONE_CODES.map((c) => (
          <Button key={c.id} on={c.id === id} onClick={() => setId(c.id)}>{pick(t, c.label)}</Button>
        ))}
      </div>

      <div className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-[22rem_minmax(0,1fr)]">
        <Canvas
          draw={draw}
          label={t(`QR-код: ${pick(t, label)}`, `QR code: ${pick(t, label)}`)}
          className="block aspect-square w-full max-w-[22rem] border border-rule bg-white"
        />
        <div className="max-w-[40rem]">
          <h4 className="text-[14px] text-muted">{t('Что сделает телефон', 'What the phone will do')}</h4>
          <p className="mt-0.5 text-[17px] leading-snug" aria-live="polite">{pick(t, offer)}{id === 'event' && <Cite id="eclipse" />}</p>
          {id === 'wifi' && (
            <div className="mt-4">
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {field('name', t('Название сети', 'Network name'))}
                {field('password', t('Пароль', 'Password'))}
              </div>
              <p id="limits-wifi-note" className={`mt-1.5 text-[14px] leading-snug ${error ? 'text-damage' : 'text-muted'}`}>
                {error ?? t('Код строится в браузере, пароль никуда не отправляется.', 'The code is built in your browser, and the password is not sent anywhere.')}
              </p>
            </div>
          )}
          <h4 className="mt-4 text-[14px] text-muted">
            {t('Что записано в коде, слово в слово', 'What is stored in the code, word for word')}
          </h4>
          <pre className="mt-1 border-l border-ink pl-3 font-mono text-[14px] leading-normal whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</pre>
          <p className="mt-1.5"><Term>{t(`Версия ${version}-${level}, ${bytes(utf8(text).length, t)}.`, `Version ${version}-${level}, ${bytes(utf8(text).length, t)}.`)}</Term></p>
          <p className="mt-4 text-[14px] leading-snug text-muted">
            {t('На iPhone', 'The built-in camera on an iPhone')}<Cite id="iphone" />{t(' и на Android', ' or Android')}<Cite id="android" />
            {t(' обычно хватает встроенной камеры, но многое зависит от телефона.', ' is usually enough, but it depends on the phone.')}
          </p>
        </div>
      </div>
    </div>
  );
}

const GAME_TEXT: Record<GameId, { label: Text; code: Text; frame: Text; rules: Text }> = {
  snake: {
    label: { ru: 'Змейка', en: 'Snake' },
    code: { ru: 'QR-код с игрой «Змейка»', en: 'QR code holding the Snake game' },
    frame: { ru: 'Игра «Змейка», прочитанная из QR-кода', en: 'The Snake game read from the QR code' },
    rules: {
      ru: 'На телефоне проведи пальцем туда, куда змейке ползти, или нажми на стрелку у края поля. На компьютере работают клавиши со стрелками. Сквозь края змейка проходит, а кусать себя ей нельзя.',
      en: 'On a phone, swipe the way the snake should go, or tap an arrow at the edge of the field. On a computer, use the arrow keys. The snake passes through the edges but must not bite itself.',
    },
  },
  breakout: {
    label: { ru: 'Арканоид', en: 'Breakout' },
    code: { ru: 'QR-код с игрой «Арканоид»', en: 'QR code holding the Breakout game' },
    frame: { ru: 'Игра «Арканоид», прочитанная из QR-кода', en: 'The Breakout game read from the QR code' },
    rules: {
      ru: 'Веди площадку пальцем, мышью или стрелками. Касание, щелчок или стрелка запускают мяч. Нужно выбить все 40 кирпичей и не уронить его.',
      en: 'Move the paddle with a finger, the mouse or the arrow keys. A tap, a click or an arrow key launches the ball. Clear all 40 bricks without dropping it.',
    },
  },
  tetris: {
    label: { ru: 'Тетрис', en: 'Tetris' },
    code: { ru: 'QR-код с игрой «Тетрис»', en: 'QR code holding the Tetris game' },
    frame: { ru: 'Игра «Тетрис», прочитанная из QR-кода', en: 'The Tetris game read from the QR code' },
    rules: {
      ru: 'На телефоне веди фигуру пальцем вбок, поворачивай касанием, а резким движением вниз роняй. То же делают кнопки по бокам. На компьютере работают стрелки и пробел. Заполненный ряд исчезает и даёт очко.',
      en: 'On a phone, drag the piece sideways, tap to turn it and flick down to drop it. The buttons on the sides do the same. On a computer, use the arrow keys and the space bar. A full row disappears and scores a point.',
    },
  },
};

const GAME_IDS = Object.keys(GAME_TEXT) as GameId[];

function WholeGame() {
  const t = useT();
  const [id, setId] = useState<GameId>('snake');
  // The program read from the cells; false means the scanner failed.
  const [program, setProgram] = useState<string | false | null>(null);
  const { version, size, bytes: length } = GAMES[id];
  const words = GAME_TEXT[id];
  const grid = useMemo(() => gameGrid(id), [id]);
  const side = sideOf(size);

  const ready = useScanner() === 'ready';
  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      drawPlain(ctx, geometry(w, h, side, dpr, 0), grid, side, '#000000');
    },
    [grid, side],
  );

  return (
    <div className={PART}>
      <h3 className={H3}>{t('Целая игра в одном коде', 'A whole game in one code')}</h3>
      <div className="mt-3 grid items-start gap-x-10 gap-y-5 lg:grid-cols-[32rem_minmax(0,1fr)]">
        <div className="max-w-[32rem]">
          <Segmented
            label={t('Какая игра в коде', 'Which game the code holds')}
            className="w-full max-w-80"
            value={id}
            onChange={(next) => {
              setId(next);
              setProgram(null);
            }}
            options={GAME_IDS.map((g) => ({ value: g, label: pick(t, GAME_TEXT[g].label) }))}
          />
          <Canvas draw={draw} label={pick(t, words.code)} className="mt-3 block aspect-square w-full border border-rule bg-white" />
          <p className="mt-2 text-[14px] leading-snug text-muted">
            {t(
              `${size}×${size} клеток, ${bytes(length, t)}: ${share(length, CAPACITY.L, t)} от того, что вмещает самый большой код.`,
              `${size}×${size} cells, ${bytes(length, t)}: ${share(length, CAPACITY.L, t)} of what the largest code can hold.`,
            )}
          </p>
          <EngLine className="mt-1.5">{t(`Версия ${version}-L, байтовый режим.`, `Version ${version}-L, byte mode.`)}</EngLine>
        </div>

        <div>
          <p className="max-w-[62ch] text-[17px] leading-[1.55]">
            {t(
              'В этих клетках записана вся программа целиком. По кнопке страница прочитает рисунок тем же сканером, что и раньше, и запустит то, что получилось.',
              'These cells hold the entire program. Press the button and the page reads the picture with the same scanner as before, then runs whatever comes out.',
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button strong disabled={!ready} onClick={() => setProgram(program ? null : (scanGrid(grid, side) ?? false))}>
              {program ? t('Закрыть игру', 'Close the game') : t('Прочитать код и запустить', 'Read the code and play')}
            </Button>
            <p role="status" className={`min-h-[1.4em] text-[15px] leading-snug ${program === false ? 'text-damage' : ''}`}>
              {program && t(`Из клеток прочитано ${bytes(utf8(program).length, t)}`, `${en(utf8(program).length, 'byte')} read from the cells`)}
              {program === false && t('Сканер не смог прочитать код', 'The scanner could not read the code')}
            </p>
          </div>
          <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <div className="aspect-square w-full max-w-[22rem] border border-ink">
              {program ? (
                <iframe
                  title={pick(t, words.frame)}
                  sandbox="allow-scripts"
                  srcDoc={program}
                  // Without focus the arrow keys would go to the page and scroll it.
                  onLoad={(e) => e.currentTarget.focus({ preventScroll: true })}
                  className="block size-full"
                />
              ) : (
                <p className="grid size-full place-items-center text-[15px] text-muted">{t('Здесь появится игра', 'The game will appear here')}</p>
              )}
            </div>
            <div className="max-w-[40rem] space-y-3 text-[16px] leading-relaxed">
              <p>
                {pick(t, words.rules)}{' '}
                {t('Число показывает счёт. После проигрыша коснись поля или нажми стрелку.', 'The number is your score. After losing, tap the field or press an arrow key.')}
              </p>
              <p>
                {t(
                  'Для телефона программа в коде — просто текст, запускать её он не станет. Здесь игру запускает сама страница.',
                  'To a phone, a program in a code is just text, so it will not run it. Here the page itself runs the game.',
                )}
              </p>
              <p>
                {t('В 2020 году программист MattKC уместил в один QR-код ', 'In 2020 the programmer MattKC fitted ')}
                <a href={SOURCES.mattkc.url} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4 hover:no-underline">
                  {t('«Змейку» для Windows', 'a Snake game for Windows')}
                </a>
                <Cite id="mattkc" />
                {t('.', ' into a single QR code.')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LimitsChapter() {
  const t = useT();
  return (
    <Chapter
      id="limits"
      number="08"
      title={t('Сколько влезает в QR-код', 'How much fits in a QR code')}
      note={t('От ссылки до целой игры', 'From a link to a whole game')}
      lead={
        <>
          {t(
            'Самый большой QR-код состоит из 177×177 клеток и вмещает не больше 2953 байт. Это примерно полторы страницы английского текста или три секунды музыки в худшем качестве. Поэтому внутри почти всегда лежит ссылка, а сама музыка или видео хранятся в интернете.',
            'The largest QR code is 177×177 cells and holds at most 2953 bytes. That is about a page and a half of English text, or three seconds of the worst-quality music. That is why there is almost always a link inside, and the music or video itself lives on the internet.',
          )}
          <Cite id="capacity" />
        </>
      }
      deep={
        <>
          {t(
            '2953 байта дают версия 40, байтовый режим и уровень L, на уровне H остаётся 1273. Стандарт разрешает разделить сообщение между несколькими кодами, не больше 16 (Structured Append). Вместе это около 47 КБ.',
            'The figure of 2953 bytes is for version 40, byte mode, level L; at level H it drops to 1273. The standard lets a message be split across up to 16 codes (Structured Append), about 47 KB in total.',
          )}
          <Cite id="capacity" /><Cite id="split" />
        </>
      }
    >
      <WhatFits />
      <WhatPhoneDoes />
      <WholeGame />
    </Chapter>
  );
}
