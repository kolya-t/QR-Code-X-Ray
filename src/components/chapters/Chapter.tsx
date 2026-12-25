import type { ReactNode } from 'react';
import { DetailToggle, useDetail } from '../../lib/detail';

interface Props {
  id: string;
  number: string;
  title: string;
  note: string;
  children: ReactNode;
  /** Вводный текст раздела: две-три фразы. */
  lead: ReactNode;
  /** Абзац для тех, кто включил в разделе инженерные подробности. */
  deep: ReactNode;
  /** Если задан, раздел идёт в две колонки: слева children, справа заголовок, текст и aside. */
  aside?: ReactNode;
}

export function Chapter({ id, number, title, note, lead, deep, aside, children }: Props) {
  const detail = useDetail();
  const heading = (
    <div>
      <h2 id={`${id}-title`} tabIndex={-1} className="text-[clamp(1.6rem,1.2rem+1.5vw,2.3rem)] leading-[1.1] font-semibold tracking-[-0.01em] text-balance outline-none">
        <span className="font-mono font-medium">{number}.</span> {title}
        <span className="mt-1 block text-[0.6em] leading-snug font-normal tracking-normal text-muted">{note}</span>
      </h2>
      <DetailToggle className="mt-2" />
    </div>
  );
  const text = (
    <div className="max-w-[68ch] text-[17px] leading-[1.55]">
      <p>{lead}</p>
      {detail && <p className="mt-3 border-l-2 border-ink pl-3.5 text-[16px]">{deep}</p>}
    </div>
  );
  if (aside) {
    return (
      <section id={id} aria-labelledby={`${id}-title`} className="mt-16 border-t-2 border-ink pt-4 lg:mt-24">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,min(48rem,58%))_minmax(0,1fr)]">
          <div className="lg:order-2">
            {heading}
            <div className="mt-4">{text}</div>
            <div className="mt-6 border-t border-rule pt-5">{aside}</div>
          </div>
          <div>{children}</div>
        </div>
      </section>
    );
  }
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-16 border-t-2 border-ink pt-4 lg:mt-24">
      <div className="grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {heading}
        {text}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
