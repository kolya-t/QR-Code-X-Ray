import { pick, useT, type Text } from '../lib/lang';
import { useScanner } from '../lib/scanner';
import { words } from '../lib/words';
import type { ScanResult } from '../lib/useScan';
import type { Cause, Diagnosis } from '../qr/damage';

interface Props {
  scan: ScanResult | null;
  expected: string;
  info: Diagnosis;
  /** The symbol is still being built: there is nothing to scan yet. */
  pending?: boolean;
  /** A reason the damage does not show: the color or the shape of the cells. */
  reason?: Text;
  /** A caveat to a successful scan. */
  note?: Text;
}

const FALLBACK: Cause = {
  plain: { ru: 'Сканер не смог разобрать сетку клеток.', en: 'The scanner could not make out the grid of cells.' },
  deep: { ru: 'Повреждения исказили опорные точки символа.', en: 'The damage distorted the reference points of the symbol.' },
};

export function ScanStatus({ scan, expected, info, pending, reason, note }: Props) {
  const t = useT();
  const scanner = useScanner();
  const reads = !pending && scan?.text === expected;
  const wrong = !pending && scan !== null && scan.text !== null && !reads;
  const tone = pending || !scan ? 'bg-panel text-ink border-rule' : reads ? 'bg-ec text-white border-ec' : 'bg-damage text-white border-damage';

  let cause: string;
  /** The line for engineers: what the decoder reported or fixed. */
  let deep = t('Сканер: ZXing, собранный в WebAssembly.', 'Scanner: ZXing compiled to WebAssembly.');
  const fixed = info.badCodewords.size;
  if (pending) cause = t('Сканер подключится, когда код будет готов.', 'The scanner kicks in once the code is finished.');
  else if (scanner === 'failed') cause = t('Сканер не загрузился. Обнови страницу или открой её в другом браузере.', 'The scanner did not load. Refresh the page or open it in another browser.');
  else if (!scan) cause = t('Сканер загружается.', 'The scanner is loading.');
  else if (reads) {
    if (note) cause = pick(t, note);
    else if (info.negative) cause = t('Все цвета поменялись местами, это негатив. Сканер перевернул их обратно и прочитал текст.', 'All the colors are swapped: this is a negative. The scanner swapped them back and read the text.');
    else if (fixed > 0) cause = t('Потерянное восстановлено по запасным байтам.', 'The lost part was rebuilt from the spare bytes.');
    else cause = t('Сканер прочитал текст без ошибок.', 'The scanner read the text without errors.');
    if (fixed > 0) deep = t(`Рид — Соломон исправил ${words(fixed, t)}.`, `Reed–Solomon corrected ${words(fixed, t)}.`);
  } else if (wrong) cause = t(`Сканер прочитал другой текст: «${scan.text}».`, `The scanner read a different text: “${scan.text}”.`);
  else if (reason) {
    cause = pick(t, reason);
    deep = t('ZXing не нашёл в кадре ни одного кода.', 'ZXing found no code in the frame.');
  } else {
    const why = info.causes[0] ?? FALLBACK;
    cause = pick(t, why.plain);
    deep = pick(t, why.deep);
  }

  let verdict: string;
  if (pending) verdict = t('СОБИРАЕТСЯ', 'BUILDING');
  else if (scanner === 'failed') verdict = t('СКАНЕР НЕ РАБОТАЕТ', 'NO SCANNER');
  else if (!scan) verdict = t('ПРОВЕРЯЮ', 'CHECKING');
  else if (reads) verdict = t(`ЧИТАЕТСЯ — «${scan.text}»`, `IT SCANS: “${scan.text}”`);
  else verdict = t('НЕ ЧИТАЕТСЯ', 'DOES NOT SCAN');

  const counter = `${info.badCodewords.size} ${t('из', 'of')} ${info.correctable} ${t('допустимых', 'allowed')}`;
  return (
    <div className={`verdict border ${tone}`} role="status">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-3.5 pt-2">
        <p className="min-w-0 text-[18px] leading-tight font-semibold [overflow-wrap:anywhere]">{verdict}</p>
        <p className="font-mono text-[14px]">
          {t('Испорчено байт', 'Damaged bytes')}: {counter}
        </p>
      </div>
      <p className="min-h-[2.6em] px-3.5 pt-0.5 pb-2 text-[14px] leading-snug">{cause}</p>
      <p className="border-t border-current/30 px-3.5 py-1.5 font-mono text-[13px] leading-snug">{deep}</p>
    </div>
  );
}
