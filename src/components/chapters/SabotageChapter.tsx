import { useCallback, useMemo, useState } from 'react';
import { Canvas, type Draw } from '../../lib/Canvas';
import { drawSymbol, geometry } from '../../lib/drawQr';
import { WHITE } from '../../lib/palette';
import { usePainting } from '../../lib/usePainting';
import { useScan } from '../../lib/useScan';
import {
  applyDamage, cutCenter, diagnose, emptyDamage, fillQuietZone, frameMatrix, Op, paintFinder, sideOf, stackDamage, wipeFormat,
  type DamageLayer,
} from '../../qr/damage';
import { EC_LEVELS, encodeQr, pickVersion, utf8, type EcLevel, type QrCode } from '../../qr/encoder';
import type { SourceId } from '../../data/sources';
import { useScanner } from '../../lib/scanner';
import { scanGrid } from '../../qr/scan';
import { ScanStatus } from '../ScanStatus';
import { pick, useT, type Text, type Translate } from '../../lib/lang';
import { bytes } from '../../lib/words';
import { Button, Segmented } from '../ui';
import { EngLine } from '../Engineering';
import { Cite } from '../Sources';
import { Chapter } from './Chapter';

type AttackId = 'logo' | 'eye' | 'format1' | 'format2' | 'quiet';

interface Attack {
  id: AttackId;
  label: Text;
  apply: (qr: QrCode) => DamageLayer;
}

interface Scenario {
  title: Text;
  attacks: Attack[];
  text: (qr: QrCode, t: Translate) => string;
  /** What the main text does not say: terms and figures for engineers. */
  deep: (qr: QrCode, t: Translate) => string;
  sources?: SourceId[];
}

const SCENARIOS: Scenario[] = [
  {
    title: { ru: 'Логотип вместо центра', en: 'A logo in place of the center' },
    attacks: [{ id: 'logo', label: { ru: 'Вырезать 25% в центре (как логотип)', en: 'Cut 25% out of the center (like a logo)' }, apply: (qr) => cutCenter(qr).damage }],
    text: (qr, t) => {
      const { width, height, bad } = cutCenter(qr);
      const all = qr.codewords.length;
      const share = Math.round((bad / all) * 100);
      const limit = qr.blocks.reduce((a, b) => a + b.correctable, 0);
      const fits = bad <= limit;
      return t(
        `Вырез ${width}×${height} клеток испортил ${bytes(bad, t)} из ${all}, это ${share}%. Запаса уровня ${qr.level} хватает на ${limit}, поэтому код ${fits ? 'читается. Так внутрь кодов и ставят логотипы.' : 'не читается. Для логотипа нужен уровень повыше.'}`,
        `The ${width}×${height} cut-out damaged ${bad} of ${all} bytes, or ${share}%. Level ${qr.level} covers ${limit}, so the code ${fits ? 'still scans. This is how logos get inside codes.' : 'no longer scans. A logo needs a higher level.'}`,
      );
    },
    deep: (qr, t) => {
      const { width, height, bad } = cutCenter(qr);
      const area = Math.round((width * height * 100) / qr.size ** 2);
      const share = Math.round((bad / qr.codewords.length) * 100);
      return t(
        `Вырез занимает ${area}% площади, а кодовых слов портит ${share}%: чтобы потерять слово, хватает одного неверного бита.`,
        `The cut-out covers ${area}% of the area but damages ${share}% of the codewords: one wrong bit is enough to lose a codeword.`,
      );
    },
  },
  {
    title: { ru: '«Глаз»', en: 'A corner eye' },
    attacks: [{ id: 'eye', label: { ru: 'Закрасить один из трёх «глаз»', en: 'Paint over one of the three eyes' }, apply: (qr) => paintFinder(qr.size, 0) }],
    text: (_, t) =>
      t(
        'Ни один байт не тронут, но прочитать их нельзя: без третьего «глаза» камера не понимает, где код и как он повёрнут. Запасные байты защищают текст, а не ориентиры.',
        'Not a single byte is touched, yet none can be read: without the third eye the camera cannot tell where the code is or which way it is turned. Spare bytes protect the text, not the landmarks.',
      ),
    deep: (_, t) =>
      t(
        'По трём поисковым узорам декодер строит систему координат. Коррекция ошибок начинается только после этого.',
        'The decoder builds its coordinate system from the three finder patterns. Error correction starts only after that.',
      ),
    sources: ['placement'],
  },
  {
    title: { ru: 'Служебная запись (полоса формата)', en: 'The format note' },
    attacks: [
      { id: 'format1', label: { ru: 'Испортить 1 полосу формата', en: 'Ruin 1 format strip' }, apply: (qr) => wipeFormat(qr.size, [0]) },
      { id: 'format2', label: { ru: 'Сломать обе полосы', en: 'Break both strips' }, apply: (qr) => wipeFormat(qr.size, [0, 1]) },
    ],
    text: (_, t) =>
      t(
        'В ней указано, какая маска наложена на код. Запись хранится в двух местах, поэтому одной копии хватает. Без обеих сканер не знает, какие клетки перевернуть обратно.',
        'It says which mask was applied to the code. It is stored in two places, so one copy is enough. Without both, the scanner does not know which cells to flip back.',
      ),
    deep: (_, t) =>
      t(
        'Каждая копия — 15 бит: уровень коррекции, номер маски и проверочные биты BCH(15, 5), которые исправляют до 3 ошибок.',
        'Each copy is 15 bits: the correction level, the mask number and BCH(15, 5) check bits that fix up to 3 errors.',
      ),
    sources: ['format', 'bch'],
  },
  {
    title: { ru: 'Белая рамка («тихая зона»)', en: 'The white margin (“quiet zone”)' },
    attacks: [{ id: 'quiet', label: { ru: 'Убрать белую «тихую зону»', en: 'Remove the white quiet zone' }, apply: (qr) => fillQuietZone(qr.size) }],
    text: (_, t) =>
      t(
        'Внутри кода не тронута ни одна клетка. Но «глаза» слились с тёмным фоном, и камера не видит их границ. Поэтому вокруг кода всегда оставляют белое поле шириной в 4 клетки.',
        'Not one cell inside the code is touched. But the eyes merged with the dark background, and the camera cannot see where they end. That is why a white margin 4 cells wide is always left around the code.',
      ),
    deep: (_, t) =>
      t(
        'Пропорция 1:1:3:1:1 находится, только если снаружи «глаза» есть белый край. Стандарт требует поля в 4 модуля.',
        'The 1:1:3:1:1 ratio can only be found when there is white outside the eye. The standard requires a margin of 4 modules.',
      ),
    sources: ['placement', 'margin'],
  },
];

const ATTACKS = SCENARIOS.flatMap((s) => s.attacks);

export function SabotageChapter({ text }: { text: string }) {
  const t = useT();
  const size = utf8(text).length;
  const best = [...EC_LEVELS].reverse().find((l) => pickVersion(size, l) !== null)!;
  const [wanted, setWanted] = useState<EcLevel>('H');
  const level = pickVersion(size, wanted) !== null ? wanted : best;
  const qr = useMemo(() => encodeQr(text, level), [text, level]);

  const [current, setCurrent] = useState<AttackId | null>(null);
  const [tried, setTried] = useState<ReadonlySet<AttackId>>(new Set());

  const paint = usePainting(qr.size, Op.White, 3);
  const layer = useMemo(() => {
    const attack = ATTACKS.find((a) => a.id === current);
    return stackDamage(attack ? attack.apply(qr) : emptyDamage(qr.size), paint.damage);
  }, [current, qr, paint.damage]);
  const grid = useMemo(() => applyDamage(frameMatrix(qr.matrix, qr.size), layer), [qr, layer]);
  const info = useMemo(() => diagnose(qr, layer), [qr, layer]);
  const scan = useScan(grid, sideOf(qr.size));

  const ready = useScanner() === 'ready';
  // The log: the result of every attack tried on the current sample.
  const verdicts = useMemo(() => {
    const out = new Map<AttackId, boolean>();
    for (const a of ATTACKS) {
      if (!ready || !tried.has(a.id)) continue;
      const d = a.apply(qr);
      out.set(a.id, scanGrid(applyDamage(frameMatrix(qr.matrix, qr.size), d), d.side) === text);
    }
    return out;
  }, [qr, tried, text, ready]);

  /** The same button breaks the copy and brings it back. */
  const toggle = (id: AttackId) => {
    setCurrent(id === current ? null : id);
    paint.clear();
    setTried(new Set([...tried, id]));
  };

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr) => {
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);
      const g = geometry(w, h, qr.size, dpr);
      drawSymbol(ctx, g, qr, { xray: false, unmarked: current === 'quiet', damage: layer });
      paint.drawCursor(ctx, g);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qr, layer, current, paint.cursor],
  );

  return (
    <Chapter
      id="sabotage"
      number="06"
      title={t('Ахиллесова пята', 'The Achilles heel')}
      note={t('Четыре способа сломать код', 'Four ways to break a code')}
      lead={t(
        'Запасные байты защищают текст, но не ориентиры, по которым камера его находит. Поэтому большой вырез в середине код переживёт, а маленькое пятно в углу его убьёт. Каждая кнопка портит копию твоего кода, а повторное нажатие её чинит. Приговор выносит настоящий сканер.',
        'Spare bytes protect the text but not the landmarks the camera finds it by. So a code survives a big hole in the middle, while a small stain in a corner kills it. Each button damages a copy of your code, and a second press repairs it. A real scanner gives the verdict.',
      )}
      deep={t(
        `Рид — Соломон покрывает только кодовые слова. У строки формата своя защита, BCH(15, 5), а у «глаз», полос синхронизации и тихой зоны защиты нет вовсе. Сейчас это версия ${qr.version}-${qr.level}, кодовых слов ${qr.codewords.length}.`,
        `Reed–Solomon covers only the codewords. The format string has its own protection, BCH(15, 5), while the finder patterns, the timing patterns and the quiet zone have none at all. The code here is version ${qr.version}-${qr.level} with ${qr.codewords.length} codewords.`,
      )}
    >
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        <ol className="border-t border-ink">
          {SCENARIOS.map((s) => {
            const open = s.attacks.some((a) => a.id === current);
            return (
              <li key={s.title.en} className={`border-b border-rule py-4 ${open ? '-mx-3 bg-panel px-3' : ''}`}>
                <h3 className="text-[19px] leading-tight font-semibold">{pick(t, s.title)}</h3>
                <div className="mt-2 grid gap-2">
                  {s.attacks.map((a) => {
                    const v = verdicts.get(a.id);
                    return (
                      <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <Button strong={current === a.id} data-attack={a.id} onClick={() => toggle(a.id)} className="w-full sm:w-80">
                          {current === a.id ? t('Вернуть как было', 'Undo the damage') : pick(t, a.label)}
                        </Button>
                        <span className={v === undefined ? 'text-[15px] text-muted' : `text-[19px] font-semibold ${v ? 'text-ec' : 'text-damage'}`}>
                          {v === undefined ? t('не проверено', 'not tried yet') : v ? t('Выжил!', 'Survived!') : t('Сломан!', 'Broken!')}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2.5 max-w-[62ch] text-[16px] leading-relaxed">{s.text(qr, t)}</p>
                <EngLine className="mt-2 max-w-[62ch]">{s.deep(qr, t)}{s.sources?.map((id) => <Cite key={id} id={id} />)}</EngLine>
              </li>
            );
          })}
        </ol>

        <div className="lg:sticky lg:top-15 lg:self-start">
          <Canvas
            draw={draw}
            label={t('Копия QR-кода под атакой', 'Copy of the QR code under attack')}
            {...paint.handlers}
            className="mx-auto block aspect-square w-full max-w-[min(32rem,calc(100svh-18.75rem))] cursor-none touch-pan-y border border-rule bg-white select-none"
          />
          <div className="mt-3">
            <ScanStatus scan={scan} expected={text} info={info} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-[15px]">{t('Уровень копии', 'Copy level')}</span>
            <Segmented
              label={t('Уровень защиты копии', 'Protection level of the copy')}
              className="w-44"
              value={level}
              onChange={setWanted}
              options={EC_LEVELS.map((l) => ({ value: l, label: l, disabled: pickVersion(size, l) === null }))}
            />
            <Button strong={current !== null || !paint.clean} onClick={() => { setCurrent(null); paint.clear(); }} disabled={current === null && paint.clean}>{t('Вернуть целый код', 'Restore the code')}</Button>
          </div>
          <p className="mt-2 text-[14px] leading-snug text-muted">
            {t('Можно стирать и самому: проведи по коду. А логотип попробуй на уровне L, там запаса уже не хватит.', 'You can erase by hand too: drag across the code. And try the logo at level L, where the spare bytes will no longer be enough.')}
          </p>
        </div>
      </div>
    </Chapter>
  );
}
