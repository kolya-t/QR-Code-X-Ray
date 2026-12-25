import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { pick, useT, type Lang, type Text } from '../lib/lang';

/** An empty id is the top of the page. The overview, the workbench and the sources have no number. */
export const SECTIONS: { id: string; title: Text }[] = [
  { id: '', title: { ru: 'Обзор', en: 'Overview' } },
  { id: 'stand', title: { ru: 'Стенд', en: 'Try it' } },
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
  onLang: (lang: Lang) => void;
}

/** The bar that stays at the top while scrolling: sections and language. */
export function SectionNav({ lang, onLang }: Props) {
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
  }, []);

  // On a narrow screen the strip scrolls by itself to keep the current section visible.
  useEffect(() => {
    const box = strip.current;
    const link = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && link) box.scrollTo({ left: link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2, behavior: 'smooth' });
  }, [active, lang]);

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
    <div className="nav sticky top-0 z-20 border-b border-ink bg-paper">
      <div className="mx-auto flex h-11 max-w-[1560px] items-stretch pr-4 sm:px-6 lg:px-8">
        <nav ref={strip} aria-label={t('Разделы', 'Sections')} className="relative flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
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
                {i > 1 && s.id !== 'sources' && <span className="font-mono text-[13px] opacity-70">0{i - 1}</span>}
                {pick(t, s.title)}
              </a>
            );
          })}
        </nav>
        <div role="group" aria-label={t('Язык', 'Language')} className="flex shrink-0 items-stretch border-l border-rule pl-1">
          {(['ru', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              aria-pressed={lang === l}
              aria-label={l === 'ru' ? 'Русский' : 'English'}
              onClick={() => onLang(l)}
              className={`px-2.5 font-mono text-[14px] uppercase -outline-offset-2 ${lang === l ? 'font-semibold underline decoration-2 underline-offset-4' : 'text-muted hover:text-ink'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
