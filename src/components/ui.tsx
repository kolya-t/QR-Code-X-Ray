import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useT } from '../lib/lang';

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** A “one of several” switch. Arrow keys move the choice, as in a radio group. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  const move = (dir: number) => {
    const enabled = options.filter((o) => !o.disabled);
    const at = enabled.findIndex((o) => o.value === value);
    onChange(enabled[(at + dir + enabled.length) % enabled.length].value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`seg flex border border-ink ${className}`}
      onKeyDown={(e) => {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        move(dir);
        const group = e.currentTarget;
        requestAnimationFrame(() => group.querySelector<HTMLElement>('[aria-checked=true]')?.focus());
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`min-h-10 flex-1 border-l border-ink px-2 py-1.5 text-[14px] leading-tight first:border-l-0 disabled:text-muted disabled:opacity-50 ${
              on ? 'bg-ink text-paper' : 'bg-white/50 hover:bg-white'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** on makes it a toggle, strong marks the main action next to the code. */
export function Button({ on, strong, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; strong?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`btn min-h-10 border border-ink px-3 py-1.5 text-[14px] leading-tight disabled:opacity-40 ${strong ? 'text-center font-semibold' : 'text-left'} ${
        on || strong ? 'bg-ink text-paper' : 'bg-white/50 enabled:hover:bg-white'
      } ${className}`}
      {...rest}
    />
  );
}

export function Swatch({ color, hollow }: { color: string; hollow?: boolean }) {
  return (
    <span
      aria-hidden
      className="inline-block size-3 shrink-0"
      style={hollow ? { boxShadow: `inset 0 0 0 2px ${color}` } : { background: color }}
    />
  );
}

interface SwitchProps<T extends string> {
  label: string;
  value: T;
  /** name: the full name when the label is an abbreviation. */
  options: { value: T; label: string; name?: string; lang?: string }[];
  onChange: (value: T) => void;
}

/** A quiet switch of the top bar: the chosen word is underlined. */
export function Switch<T extends string>({ label, value, options, onChange }: SwitchProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex items-stretch px-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.lang}
          aria-pressed={o.value === value}
          aria-label={o.name}
          onClick={() => onChange(o.value)}
          className={`px-2.5 font-mono text-[14px] -outline-offset-2 ${o.value === value ? 'font-semibold underline decoration-2 underline-offset-4' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The same for a longer list: arrows on both sides go through it one by one. */
export function Picker<T extends string>({ label, value, options, onChange }: SwitchProps<T>) {
  const t = useT();
  const step = (dir: number) => onChange(options[(options.findIndex((o) => o.value === value) + dir + options.length) % options.length].value);
  return (
    <div role="group" aria-label={label} className="flex items-stretch px-1 font-mono text-[14px]">
      <button type="button" aria-label={t('Предыдущий стиль', 'Previous style')} onClick={() => step(-1)} className="px-2.5 text-[18px] -outline-offset-2">‹</button>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="cursor-pointer appearance-none bg-transparent text-center font-semibold underline decoration-2 underline-offset-4 -outline-offset-2 [text-align-last:center]">
        {options.map((o) => <option key={o.value} value={o.value} className="bg-white text-black">{o.label}</option>)}
      </select>
      <button type="button" aria-label={t('Следующий стиль', 'Next style')} onClick={() => step(1)} className="px-2.5 text-[18px] -outline-offset-2">›</button>
    </div>
  );
}
