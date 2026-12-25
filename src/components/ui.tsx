import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Переключатель «один из нескольких». Стрелки двигают выбор, как в радиогруппе. */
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
      className={`flex border border-ink ${className}`}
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
            className={`min-h-10 min-w-0 flex-1 border-l border-ink px-2 py-1.5 text-[14px] leading-tight first:border-l-0 disabled:text-muted disabled:opacity-50 ${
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

/** on — кнопка-переключатель, strong — главное действие рядом с кодом. */
export function Button({ on, strong, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; strong?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`min-h-10 border border-ink px-3 py-1.5 text-[14px] leading-tight disabled:opacity-40 ${strong ? 'text-center font-semibold' : 'text-left'} ${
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
