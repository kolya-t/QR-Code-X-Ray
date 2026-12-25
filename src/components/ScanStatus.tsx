import { useDetail } from '../lib/detail';
import { pick, useT, type Text } from '../lib/lang';
import { useScanner } from '../lib/scanner';
import type { ScanResult } from '../lib/useScan';
import type { Diagnosis } from '../qr/damage';

interface Props {
  scan: ScanResult | null;
  expected: string;
  info: Diagnosis;
  /** Символ ещё собирается: сканеру показывать нечего. */
  pending?: boolean;
  /** Причина, которой не видно по повреждениям: цвет или форма клеток. */
  reason?: Text;
  /** Оговорка к удачному чтению. */
  note?: Text;
}

const FALLBACK: Record<'plain' | 'full', Text> = {
  plain: { ru: 'Сканер не смог разобрать сетку клеток.', en: 'The scanner could not make out the grid of cells.' },
  full: {
    ru: 'Декодер не смог привязать сетку: повреждения исказили опорные точки символа.',
    en: 'The decoder could not fit the grid: the damage distorted the reference points of the symbol.',
  },
};

export function ScanStatus({ scan, expected, info, pending, reason, note }: Props) {
  const detail = useDetail();
  const t = useT();
  const scanner = useScanner();
  const reads = !pending && scan?.text === expected;
  const wrong = !pending && scan !== null && scan.text !== null && !reads;
  const tone = pending || !scan ? 'bg-panel text-ink border-rule' : reads ? 'bg-ec text-white border-ec' : 'bg-damage text-white border-damage';

  let cause: string;
  if (pending) cause = t('Сканер подключится, когда код будет готов.', 'The scanner kicks in once the code is finished.');
  else if (scanner === 'failed') cause = t('Сканер не загрузился. Обнови страницу или открой её в другом браузере.', 'The scanner did not load. Refresh the page or open it in another browser.');
  else if (!scan) cause = t('Сканер загружается.', 'The scanner is loading.');
  else if (reads && note) cause = pick(t, note);
  else if (reads && info.badCodewords.size > 0) {
    cause = detail
      ? t('Все испорченные слова восстановлены по байтам Рида — Соломона.', 'Every damaged codeword was restored from the Reed–Solomon bytes.')
      : t('Потерянное восстановлено по запасным байтам.', 'The lost part was rebuilt from the spare bytes.');
  } else if (reads) {
    cause = detail
      ? t('ZXing прочитал строку символ в символ.', 'ZXing returned the string character for character.')
      : t('Сканер прочитал текст без ошибок.', 'The scanner read the text without errors.');
  } else if (wrong) cause = t(`Сканер прочитал другой текст: «${scan.text}».`, `The scanner read a different text: “${scan.text}”.`);
  else if (reason) cause = pick(t, reason);
  else cause = pick(t, (info.causes[0] ?? FALLBACK)[detail ? 'full' : 'plain']);

  let verdict: string;
  if (pending) verdict = t('СОБИРАЕТСЯ', 'BUILDING');
  else if (scanner === 'failed') verdict = t('СКАНЕР НЕ РАБОТАЕТ', 'NO SCANNER');
  else if (!scan) verdict = t('ПРОВЕРЯЮ', 'CHECKING');
  else if (reads) verdict = t(`ЧИТАЕТСЯ — «${scan.text}»`, `IT SCANS: “${scan.text}”`);
  else verdict = t('НЕ ЧИТАЕТСЯ', 'DOES NOT SCAN');

  const counter = `${info.badCodewords.size} ${t('из', 'of')} ${info.correctable} ${t('допустимых', 'allowed')}`;
  return (
    <div className={`border ${tone}`} role="status">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-3.5 pt-2">
        <p className="min-w-0 text-[18px] leading-tight font-semibold [overflow-wrap:anywhere]">{verdict}</p>
        <p className="font-mono text-[14px]">
          {detail ? t('Повреждено кодовых слов', 'Damaged codewords') : t('Испорчено байт', 'Damaged bytes')}: {counter}
        </p>
      </div>
      <p className="min-h-[2.6em] px-3.5 pt-0.5 pb-2 text-[14px] leading-snug">{cause}</p>
    </div>
  );
}
