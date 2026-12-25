import { useEffect, useReducer } from 'react';
import { flowPosition, type BuildClock } from '../../lib/buildTimeline';
import { hex, showChar } from '../../lib/describe';
import { segmentIndexOf, type QrCode } from '../../qr/encoder';
import { useDetail } from '../../lib/detail';
import { useT, type Translate } from '../../lib/lang';
import { Button, Segmented } from '../ui';

const SPEEDS = [
  { value: 0.25, label: '¼×' },
  { value: 0.5, label: '½×' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
];

type Lines = Record<string, { plain: string; full: string }>;

const TITLES = (qr: QrCode, t: Translate): Lines => ({
  finder: { plain: t('Три «глаза» в углах', 'Three corner eyes'), full: t('Три поисковых «глаза»', 'Three finder patterns') },
  timing: { plain: t('Линейка из чёрных и белых клеток', 'A ruler of black and white cells'), full: t('Зебра синхронизации', 'Timing patterns') },
  reserve: qr.version > 1
    ? {
        plain: t('Малый квадрат и место под служебную запись', 'The small square and room for the format note'),
        full: t('Выравнивающий узел и место под формат', 'Alignment pattern and room for the format'),
      }
    : { plain: t('Место под служебную запись', 'Room for the format note'), full: t('Тёмный модуль и место под формат', 'Dark module and room for the format') },
  data: { plain: t('Текст ложится змейкой', 'The text snakes in'), full: t('Поток байтов данных', 'Data byte stream') },
  ec: { plain: t('Следом идут запасные байты', 'Then come the spare bytes'), full: t('Байты Рида — Соломона', 'Reed–Solomon bytes') },
  mask: { plain: t(`Маска ${qr.mask} переворачивает часть клеток`, `Mask ${qr.mask} flips some of the cells`), full: t(`XOR с маской ${qr.mask}`, `XOR with mask ${qr.mask}`) },
  format: { plain: t('Служебная запись в двух местах', 'The format note, in two places'), full: t('Строка формата в двух местах', 'Format string, in two places') },
});

const NOTES = (t: Translate): Lines => ({
  finder: {
    plain: t('Они одинаковы у всех QR-кодов. По ним камера находит код в кадре.', 'They are the same in every QR code. The camera finds the code by them.'),
    full: t('Углы заняты всегда одинаково: по ним камера находит код в кадре.', 'The corners are always the same: the camera locates the symbol by them.'),
  },
  timing: {
    plain: t('По этим полоскам сканер считает, сколько клеток в строке.', 'These strips tell the scanner how many cells there are in a row.'),
    full: t('Полосы 1010… в строке 6 и столбце 6 задают шаг сетки.', 'The 1010… strips in row 6 and column 6 set the pitch of the grid.'),
  },
  reserve: {
    plain: t('Янтарные клетки пока пусты: туда впишут номер маски, а она ещё не выбрана.', 'The amber cells are empty for now: the mask number goes there, and no mask has been chosen yet.'),
    full: t('Янтарные клетки пока пусты. Формат нельзя записать, пока не выбрана маска.', 'The amber modules are empty for now. The format cannot be written until a mask is chosen.'),
  },
  mask: {
    plain: t('Клетки с точкой сейчас сменят цвет. Так код избавляется от больших пятен.', 'Cells with a dot are about to change color. This is how the code gets rid of large blobs.'),
    full: t('Модули с точкой перевернутся одновременно. Служебные узлы маска не трогает.', 'Modules with a dot flip all at once. The mask leaves function patterns alone.'),
  },
  format: {
    plain: t('Здесь указано, какая маска наложена: сканер перевернёт те же клетки обратно.', 'This says which mask was applied, so the scanner can flip the same cells back.'),
    full: t('Уровень коррекции и номер маски записываются дважды, с защитой BCH.', 'The correction level and the mask number are written twice, protected by a BCH code.'),
  },
});

export function BuildPanel({ qr, clock }: { qr: QrCode; clock: BuildClock }) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => clock.subscribe(refresh), [clock]);

  const lang = useDetail() ? 'full' : 'plain';
  const t = useT();
  const titles = TITLES(qr, t);
  const { t: time, timeline } = clock;
  const current = clock.done ? null : timeline.stages.find((s) => time >= s.start && time < s.end)!;

  let note = current ? NOTES(t)[current.key]?.[lang] : t('Код готов, его можно сканировать.', 'The code is ready to scan.');
  if (current?.key === 'data' || current?.key === 'ec') {
    const order = Math.min(qr.path.length - 1, Math.floor(flowPosition(qr, timeline, time)));
    const m = qr.modules[qr.path[order]];
    if (m.byteIndex < 0) {
      note = lang === 'full'
        ? t('Последние 7 модулей остаточные, в них нули.', 'The last 7 modules are remainder bits, set to zero.')
        : t('Последние 7 клеток лишние: на байт их не хватает.', 'The last 7 cells are left over: not enough for a byte.');
    } else {
      const cw = qr.codewords[m.byteIndex];
      const s = m.type === 'data' ? qr.segments[segmentIndexOf(qr, m)] : null;
      const face = s?.kind === 'char' ? showChar(s.char!) : '';
      const all = qr.codewords.length;
      const dataBytes = timeline.dataBits / 8;
      if (lang === 'full') {
        const what = !s
          ? qr.blocks.length > 1 ? t(`коррекция блока ${cw.block + 1}`, `correction for block ${cw.block + 1}`) : t('байт коррекции', 'correction byte')
          : s.kind === 'char' ? t(`символ «${face}»`, `character “${face}”`)
          : s.kind === 'mode' ? t('заголовок, режим', 'header, mode')
          : s.kind === 'length' ? t('заголовок, длина', 'header, length')
          : s.kind === 'terminator' ? t('конец сообщения', 'terminator') : t('заполнитель', 'padding');
        note = t(`Слово ${cw.index + 1} из ${all}, ${hex(cw.value)}: ${what}.`, `Codeword ${cw.index + 1} of ${all}, ${hex(cw.value)}: ${what}.`);
      } else {
        note = !s
          ? t(
              `Запасной байт ${cw.index - dataBytes + 1} из ${all - dataBytes}. Он вычислен из текста и поможет вернуть стёртое.`,
              `Spare byte ${cw.index - dataBytes + 1} of ${all - dataBytes}. It is calculated from the text and helps bring back what gets erased.`,
            )
          : s.kind === 'char' ? t(`Сейчас ложится «${face}».`, `Now laying down “${face}”.`)
          : s.kind === 'mode' ? t('Сначала пометка: дальше идёт текст.', 'First a note: text comes next.')
          : s.kind === 'length' ? t(`Затем длина текста: ${qr.textBytes}.`, `Then the length of the text: ${qr.textBytes}.`)
          : s.kind === 'terminator' ? t('Четыре нуля: текст закончился.', 'Four zeros: the text is over.')
          : t('Свободное место заполняют байтами без смысла.', 'Free space is filled with meaningless bytes.');
      }
    }
  }

  return (
    <div>
      <ol className="-mt-1.5">
        {timeline.stages.map((s, i) => {
          const p = Math.min(1, Math.max(0, (time - s.start) / (s.end - s.start)));
          const on = s === current;
          return (
            <li key={s.key} className="border-b border-rule">
              <button
                type="button"
                onClick={() => { clock.seek(s.start + 0.001); clock.play(); }}
                className={`relative grid min-h-9 w-full grid-cols-[1.5rem_1fr] items-center py-1.5 text-left text-[15px] leading-tight hover:bg-white/60 ${on ? 'font-semibold' : p === 1 ? '' : 'text-muted'}`}
              >
                <span className="font-mono text-[14px]">{i + 1}</span>
                {titles[s.key][lang]}
                <span className="absolute -bottom-px left-0 h-[2px] bg-ink" style={{ width: `${p * 100}%` }} />
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 min-h-[3lh] text-[15px] leading-snug" aria-live="off">{note}</p>

      <input
        type="range"
        className="slider"
        aria-label={t('Момент сборки', 'Point in the build')}
        min={0}
        max={timeline.duration}
        step={0.01}
        value={time}
        onChange={(e) => { clock.pause(); clock.seek(Number(e.target.value)); }}
      />
      <div className="mt-2 grid grid-cols-[1fr_1.2fr] gap-2">
        <Button onClick={() => (clock.playing ? clock.pause() : clock.play())} className="text-center">
          {clock.playing ? t('Пауза', 'Pause') : clock.done ? t('Собрать снова', 'Build again') : t('Продолжить', 'Resume')}
        </Button>
        <Segmented label={t('Скорость', 'Speed')} value={clock.speed} options={SPEEDS} onChange={(v) => clock.setSpeed(v)} />
      </div>
    </div>
  );
}
