import { useT } from '../lib/lang';
import { byteCapacity, MAX_VERSION, utf8, type QrCode } from '../qr/encoder';

export interface TextFieldProps {
  qr: QrCode;
  draft: string;
  error: string | null;
  onText: (text: string) => void;
}

/** The text of the code. Every section of the page takes apart the code made from it. */
export function TextField({ qr, draft, error, onText }: TextFieldProps) {
  const t = useT();
  const most = byteCapacity(MAX_VERSION, 'L');
  return (
    <div className="text-field">
      <label htmlFor="message" className="block text-[17px] leading-tight font-semibold">
        {t('Впиши свой текст', 'Type your own text')}
      </label>
      <input
        id="message"
        type="text"
        value={draft}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onText(e.target.value)}
        aria-invalid={error !== null}
        aria-describedby="message-note"
        className={`mt-1.5 block h-12 w-full border-2 bg-white px-3 font-mono text-[20px] ${error ? 'border-damage' : 'border-ink'}`}
      />
      <p id="message-note" className={`mt-1 min-h-[1.5em] text-[14px] leading-snug ${error ? 'text-damage' : 'text-muted'}`}>
        {error ?? (
          <span className="flex flex-wrap justify-between gap-x-4">
            <span>{t('Весь сайт ниже разбирает именно этот код', 'The whole page below takes this very code apart')}</span>
            <span className="font-mono text-[13px]">
              {t(`${utf8(draft).length} из ${most} байт, ${qr.size}×${qr.size} клеток`, `${utf8(draft).length} of ${most} bytes, ${qr.size}×${qr.size} cells`)}
            </span>
          </span>
        )}
      </p>
    </div>
  );
}
