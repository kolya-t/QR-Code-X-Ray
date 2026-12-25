import type { ReactNode } from 'react';
import { useT } from '../lib/lang';

/**
 * Инженерные подробности видны всегда, но выглядят иначе, чем основной текст:
 * рамка чертёжной выноски с подписью или, где мало места, строка моноширинным
 * шрифтом. Их можно пропустить и всё равно понять раздел, поэтому здесь только
 * то, чего нет в основном тексте: термины, формулы, номера и значения.
 */
export function EngNote({ children, className = '' }: { children: ReactNode; className?: string }) {
  const t = useT();
  return (
    <aside className={`border border-ink ${className}`}>
      <p className="border-b border-rule px-3 py-1 font-mono text-[13px] leading-snug text-muted">{t('Инженерные подробности', 'Engineering details')}</p>
      <div className="px-3 py-2 text-[15px] leading-snug">{children}</div>
    </aside>
  );
}

/** Одна строка подробностей под абзацем. */
export function EngLine({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`border-l border-ink pl-2.5 font-mono text-[13px] leading-normal text-muted ${className}`}>{children}</p>;
}

/** Термин стандарта рядом с обычным названием. */
export function Term({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-[13px] text-muted ${className}`}>{children}</span>;
}
