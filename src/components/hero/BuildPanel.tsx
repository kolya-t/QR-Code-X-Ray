import { useEffect, useReducer } from 'react';
import { flowPosition, type BuildClock } from '../../lib/buildTimeline';
import { hex, showChar } from '../../lib/describe';
import { MASK_FORMULAS, segmentIndexOf, type QrCode } from '../../qr/encoder';
import { useT, type Translate } from '../../lib/lang';
import { EngNote } from '../Engineering';
import { Button, Segmented } from '../ui';

const SPEEDS = [
  { value: 0.25, label: '¼×' },
  { value: 0.5, label: '½×' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
];

const TITLES = (qr: QrCode, t: Translate): Record<string, string> => ({
  finder: t('Три «глаза» в углах', 'Three corner eyes'),
  timing: t('Линейка из чёрных и белых клеток', 'A ruler of black and white cells'),
  reserve: qr.version > 1
    ? t('Малый квадрат и место под служебную запись', 'The small square and room for the format note')
    : t('Место под служебную запись', 'Room for the format note'),
  data: t('Текст ложится змейкой', 'The text snakes in'),
  ec: t('Следом идут запасные байты', 'Then come the spare bytes'),
  mask: t(`Маска ${qr.mask} переворачивает часть клеток`, `Mask ${qr.mask} flips some of the cells`),
  format: t('Служебная запись в двух местах', 'The format note, in two places'),
});

/** A note for each step: in plain words and for engineers. */
const NOTES = (qr: QrCode, t: Translate): Record<string, { plain: string; deep: string }> => ({
  finder: {
    plain: t('Они одинаковы у всех QR-кодов. По ним камера находит код в кадре.', 'They are the same in every QR code. The camera finds the code by them.'),
    deep: t('Поисковые узоры, 7×7 модулей. Любая прямая через центр даёт полосы 1:1:3:1:1.', 'Finder patterns, 7×7 modules. Any line through the center gives stripes 1:1:3:1:1.'),
  },
  timing: {
    plain: t('По этим полоскам сканер считает, сколько клеток в строке.', 'These strips tell the scanner how many cells there are in a row.'),
    deep: t('Полосы синхронизации 1010… в строке 6 и столбце 6.', 'Timing patterns 1010… in row 6 and column 6.'),
  },
  reserve: {
    plain: t('Янтарные клетки пока пусты: туда впишут номер маски, а она ещё не выбрана.', 'The amber cells are empty for now: the mask number goes there, and no mask has been chosen yet.'),
    deep: qr.version > 1
      ? t('Выравнивающий узор, тёмный модуль и место под две строки формата.', 'Alignment pattern, dark module and room for two format strings.')
      : t('Тёмный модуль и место под две строки формата.', 'Dark module and room for two format strings.'),
  },
  mask: {
    plain: t('Клетки с точкой сейчас сменят цвет. Так код избавляется от больших пятен.', 'Cells with a dot are about to change color. This is how the code gets rid of large blobs.'),
    deep: t(`XOR с маской ${qr.mask}: бит меняется, где ${MASK_FORMULAS[qr.mask]}.`, `XOR with mask ${qr.mask}: a bit flips where ${MASK_FORMULAS[qr.mask]}.`),
  },
  format: {
    plain: t('Здесь указано, какая маска наложена: сканер перевернёт те же клетки обратно.', 'This says which mask was applied, so the scanner can flip the same cells back.'),
    deep: t('Строка формата: уровень коррекции и номер маски под защитой BCH(15, 5).', 'Format string: correction level and mask number, protected by BCH(15, 5).'),
  },
});

export function BuildPanel({ qr, clock }: { qr: QrCode; clock: BuildClock }) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => clock.subscribe(refresh), [clock]);

  const t = useT();
  const titles = TITLES(qr, t);
  const { t: time, timeline } = clock;
  const current = clock.done ? null : timeline.stages.find((s) => time >= s.start && time < s.end)!;

  let { plain, deep } = current && NOTES(qr, t)[current.key] || {
    plain: t('Код готов, его можно сканировать.', 'The code is ready to scan.'),
    deep: t(
      `Версия ${qr.version}-${qr.level}, маска ${qr.mask}, кодовых слов ${qr.codewords.length}.`,
      `Version ${qr.version}-${qr.level}, mask ${qr.mask}, ${qr.codewords.length} codewords.`,
    ),
  };
  if (current?.key === 'data' || current?.key === 'ec') {
    const order = Math.min(qr.path.length - 1, Math.floor(flowPosition(qr, timeline, time)));
    const m = qr.modules[qr.path[order]];
    if (m.byteIndex < 0) {
      plain = t('Последние 7 клеток лишние: на байт их не хватает.', 'The last 7 cells are left over: not enough for a byte.');
      deep = t('Остаточные биты, в них нули.', 'Remainder bits, set to zero.');
    } else {
      const cw = qr.codewords[m.byteIndex];
      const s = m.type === 'data' ? qr.segments[segmentIndexOf(qr, m)] : null;
      const all = qr.codewords.length;
      const dataBytes = timeline.dataBits / 8;
      const face = s?.kind === 'char' ? showChar(s.char!) : '';
      plain = !s
        ? t(
            `Запасной байт ${cw.index - dataBytes + 1} из ${all - dataBytes}. Он вычислен из текста и поможет вернуть стёртое.`,
            `Spare byte ${cw.index - dataBytes + 1} of ${all - dataBytes}. It is calculated from the text and helps bring back what gets erased.`,
          )
        : s.kind === 'char' ? t(`Сейчас ложится «${face}».`, `Now laying down “${face}”.`)
        : s.kind === 'mode' ? t('Сначала пометка: дальше идёт текст.', 'First a note: text comes next.')
        : s.kind === 'length' ? t(`Затем длина текста: ${qr.textBytes}.`, `Then the length of the text: ${qr.textBytes}.`)
        : s.kind === 'terminator' ? t('Четыре нуля: текст закончился.', 'Four zeros: the text is over.')
        : t('Свободное место заполняют байтами без смысла.', 'Free space is filled with meaningless bytes.');
      const what = !s
        ? qr.blocks.length > 1 ? t(`Рид — Соломон, блок ${cw.block + 1}`, `Reed–Solomon, block ${cw.block + 1}`) : t('Рид — Соломон', 'Reed–Solomon')
        : s.kind === 'char' ? 'UTF-8'
        : s.kind === 'mode' ? t('индикатор режима', 'mode indicator')
        : s.kind === 'length' ? t('счётчик символов', 'character count')
        : s.kind === 'terminator' ? t('терминатор', 'terminator') : t('заполнитель', 'padding');
      deep = t(`Кодовое слово ${cw.index + 1} из ${all}, ${hex(cw.value)}: ${what}.`, `Codeword ${cw.index + 1} of ${all}, ${hex(cw.value)}: ${what}.`);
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
                {titles[s.key]}
                <span className="absolute -bottom-px left-0 h-[2px] bg-ink" style={{ width: `${p * 100}%` }} />
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 min-h-[3lh] text-[15px] leading-snug" aria-live="off">{plain}</p>
      <EngNote className="mt-2 mb-3"><p className="min-h-[3lh]">{deep}</p></EngNote>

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
