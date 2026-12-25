import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { pick, useT, type Lang, type Text } from '../lib/lang';

/** An empty id is the top of the page. The overview and the sources have no number. */
export const SECTIONS: { id: string; title: Text }[] = [
  { id: '', title: { ru: 'Обзор', en: 'Overview' } },
  { id: 'barcode', title: { ru: 'Штрихкод', en: 'Barcode' } },
  { id: 'letters', title: { ru: 'Буквы', en: 'Letters' } },
  { id: 'snake', title: { ru: 'Змейка', en: 'Snake' } },
  { id: 'masks', title: { ru: 'Маски', en: 'Masks' } },
  { id: 'reed-solomon', title: { ru: 'Запас', en: 'Spare bytes' } },
  { id: 'sabotage', title: { ru: 'Слабые места', en: 'Weak spots' } },
  { id: 'style', title: { ru: 'Стиль', en: 'Style' } },
  { id: 'limits', title: { ru: 'Пределы', en: 'Limits' } },
  { id: 'sources', title: { ru: 'Источники', en: 'Sources' } },
];

/** The section being read: the last one whose top has risen into the upper third of the screen. */
function currentSection(): string {
  if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    return SECTIONS[SECTIONS.length - 1].id;
  }
  let id = '';
  for (const s of SECTIONS) {
    const top = s.id ? document.getElementById(s.id)?.getBoundingClientRect().top : undefined;
    if (top !== undefined && top <= window.innerHeight / 3) id = s.id;
  }
  return id;
}

interface Props {
  lang: Lang;
  /** The page style: a new one has other fonts and heights. */
  look: string;
  /** Switches of the page: its style and language. */
  children: ReactNode;
}

/** The bar that stays at the top while scrolling. On a phone the switches are a row above the sections, and that row scrolls away. */
export function SectionNav({ lang, look, children }: Props) {
  const t = useT();
  const [active, setActive] = useState('');
  const strip = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setActive(currentSection());
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [look]);

  // On a narrow screen the strip scrolls by itself to keep the current section visible.
  useEffect(() => {
    const box = strip.current;
    const link = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && link) box.scrollTo({ left: link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2, behavior: 'smooth' });
  }, [active, lang, look]);

  const go = (e: MouseEvent, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const target = id ? document.getElementById(id) : null;
    if (target) {
      target.scrollIntoView();
      target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    } else window.scrollTo({ top: 0 });
    try {
      window.history.replaceState(null, '', id ? `#${id}` : window.location.pathname + window.location.search);
    } catch {
      /* an embedded frame may not change the address: scrolling works anyway */
    }
  };

  return (
    <div className="nav sticky -top-10 z-20 sm:top-0 border-b border-ink bg-paper">
      <div className="mx-auto flex max-w-[1560px] flex-col-reverse sm:h-11 sm:flex-row sm:items-stretch sm:px-6 lg:px-8">
        <nav ref={strip} aria-label={t('Разделы', 'Sections')} className="relative flex h-11 min-w-0 overflow-x-auto sm:h-auto sm:flex-1 [scrollbar-width:none]">
          {SECTIONS.map((s, i) => {
            const on = s.id === active;
            return (
              <a
                key={s.id}
                href={s.id ? `#${s.id}` : '#'}
                aria-current={on ? 'location' : undefined}
                onClick={(e) => go(e, s.id)}
                className={`flex shrink-0 items-center gap-1.5 px-2.5 text-[15px] whitespace-nowrap -outline-offset-2 ${on ? 'bg-ink text-paper' : 'hover:bg-panel'}`}
              >
                {i > 0 && s.id !== 'sources' && <span className="font-mono text-[13px] opacity-70">0{i}</span>}
                {pick(t, s.title)}
              </a>
            );
          })}
        </nav>
        <div className="flex h-10 shrink-0 justify-end divide-x divide-rule border-b border-rule pr-1.5 sm:h-auto sm:border-b-0 sm:border-l sm:pr-0">{children}</div>
      </div>
    </div>
  );
}
