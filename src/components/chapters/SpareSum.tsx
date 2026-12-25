import { useState } from 'react';
import { useT } from '../../lib/lang';
import { DAMAGE, DATA, EC, INK, WHITE } from '../../lib/palette';

const DATA_VALUES = [5, 3, 7];
const SUM = 15;
const ALL = [...DATA_VALUES, SUM];

/** The simplest spare: a sum. It brings back one loss and is helpless against two. */
export function SpareSum() {
  const t = useT();
  const [erased, setErased] = useState<ReadonlySet<number>>(new Set([1]));
  const toggle = (i: number) => {
    const next = new Set(erased);
    if (!next.delete(i)) next.add(i);
    setErased(next);
  };
  const solved = erased.size <= 1;
  const lost = [...erased];

  let line: string;
  if (erased.size === 0) line = t('5 + 3 + 7 = 15. Сотри любое число.', '5 + 3 + 7 = 15. Erase any number.');
  else if (solved) {
    line = lost[0] === 3
      ? t('5 + 3 + 7 = 15: запас посчитали заново.', '5 + 3 + 7 = 15: the spare was worked out again.')
      : `15 − ${DATA_VALUES.filter((_, i) => i !== lost[0]).join(' − ')} = ${ALL[lost[0]]}: ${t('число нашлось.', 'the number is back.')}`;
  } else if (erased.has(3)) line = t('Без суммы пропавшее число может быть любым.', 'Without the sum, the missing number could be anything.');
  else {
    const missing = lost.reduce((a, i) => a + ALL[i], 0);
    line = erased.size === 2
      ? t(
          `Вместе пропавшие дают ${missing}, но это и 1 + ${missing - 1}, и 2 + ${missing - 2}, и другие пары. Какие были, не узнать.`,
          `Together the missing ones make ${missing}, but that could be 1 + ${missing - 1}, 2 + ${missing - 2} or some other pair. There is no way to tell which.`,
        )
      : t('Известна только сумма. Троек с такой суммой много, какие были — не узнать.', 'Only the sum is known. Many triples add up to it, and there is no way to tell which one it was.');
  }

  return (
    <div>
      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_auto_minmax(0,1fr)] items-stretch gap-1.5">
        {ALL.map((v, i) => {
          const gone = erased.has(i);
          const color = i === 3 ? EC : DATA;
          const cell = (
            <button
              key={i}
              type="button"
              aria-pressed={gone}
              aria-label={`${i === 3 ? t('Запасное число', 'Spare number') : t('Число', 'Number')} ${v}: ${gone ? t('стёрто, вернуть', 'erased, restore') : t('стереть', 'erase')}`}
              onClick={() => toggle(i)}
              className="min-h-20 border-2 py-2 text-center leading-tight"
              style={gone
                ? { borderColor: solved ? color : DAMAGE, borderStyle: 'dashed', background: WHITE, color: solved ? INK : DAMAGE }
                : { borderColor: color, background: color, color: WHITE }}
            >
              <span className="block font-mono text-[30px] leading-none font-semibold">{gone && !solved ? '?' : v}</span>
              <span className="mt-1.5 block text-[14px]">{gone ? (solved ? t('нашлось', 'found') : t('потеряно', 'lost')) : i === 3 ? t('запас', 'spare') : t('данные', 'data')}</span>
            </button>
          );
          return i === 3 ? [<span key="eq" className="self-center px-1 font-mono text-[24px]" aria-hidden>→</span>, cell] : cell;
        })}
      </div>
      <p className="mt-3 min-h-[3lh] text-[17px] leading-snug" role="status">{line}</p>
    </div>
  );
}
