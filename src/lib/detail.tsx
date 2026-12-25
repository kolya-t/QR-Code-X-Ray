import { createContext, useContext, type ReactNode } from 'react';
import { useT } from './lang';
import { useSessionState } from './session';

/**
 * Инженерные подробности, свои у каждого раздела. По умолчанию страница говорит
 * обычными словами: клетка, байт, запас, служебная запись. С подробностями
 * появляются термины стандарта, шестнадцатеричные значения, номера шагов и блоков.
 */
const DetailContext = createContext<{ detail: boolean; set: (on: boolean) => void }>({ detail: false, set: () => {} });

export const useDetail = () => useContext(DetailContext).detail;

export function DetailScope({ id, children }: { id: string; children: ReactNode }) {
  const [flag, setFlag] = useSessionState<'on' | 'off'>(`qr-xray:detail:${id}`, 'off', (v) => v === 'on' || v === 'off');
  return <DetailContext value={{ detail: flag === 'on', set: (on) => setFlag(on ? 'on' : 'off') }}>{children}</DetailContext>;
}

export function DetailToggle({ className = '' }: { className?: string }) {
  const { detail, set } = useContext(DetailContext);
  const t = useT();
  return (
    <label className={`flex w-fit cursor-pointer items-center gap-2.5 text-[15px] ${className}`}>
      <input type="checkbox" className="size-4 accent-ink" checked={detail} onChange={(e) => set(e.target.checked)} />
      {t('Инженерные подробности', 'Engineering details')}
    </label>
  );
}
