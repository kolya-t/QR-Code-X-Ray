import type { ReactNode } from 'react';
import { useT } from '../lib/lang';

/**
 * Engineering details are always visible but look different from the main text:
 * a framed callout with a label or, where space is tight, a monospaced line.
 * A section makes sense without them, so they hold only what the main text
 * does not say: terms, formulas, numbers and exact values.
 */
export function EngNote({ children, className = '' }: { children: ReactNode; className?: string }) {
  const t = useT();
  return (
    <aside className={`eng border border-ink ${className}`}>
      <p className="border-b border-rule px-3 py-1 font-mono text-[13px] leading-snug text-muted">{t('Инженерные подробности', 'Engineering details')}</p>
      <div className="px-3 py-2 text-[15px] leading-snug">{children}</div>
    </aside>
  );
}

/** One line of details under a paragraph. */
export function EngLine({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`eng-line border-l border-ink pl-2.5 font-mono text-[13px] leading-normal text-muted ${className}`}>{children}</p>;
}

/** A term of the standard next to the plain name. */
export function Term({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-[13px] text-muted ${className}`}>{children}</span>;
}
