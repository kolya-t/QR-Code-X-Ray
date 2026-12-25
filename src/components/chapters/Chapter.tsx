import type { ReactNode } from 'react';
import { EngNote } from '../Engineering';

interface Props {
  id: string;
  number: string;
  title: string;
  note: string;
  children: ReactNode;
  /** The intro of the section: two or three sentences. */
  lead: ReactNode;
  /** Engineering details of the section: terms and formulas the intro does not mention. */
  deep: ReactNode;
  /** If set, the section has two columns: children on the left, heading, text and aside on the right. */
  aside?: ReactNode;
}

export function Chapter({ id, number, title, note, lead, deep, aside, children }: Props) {
  const heading = (
      <h2 id={`${id}-title`} tabIndex={-1} className="text-[clamp(1.6rem,1.2rem+1.5vw,2.3rem)] leading-[1.1] font-semibold tracking-[-0.01em] text-balance outline-none">
        <span className="chapter-no font-mono font-medium">{number}.</span> {title}
        <span className="chapter-note mt-1 block text-[0.6em] leading-snug font-normal tracking-normal text-muted">{note}</span>
      </h2>
  );
  const text = (
    <div className="max-w-[68ch] text-[17px] leading-[1.55]">
      <p>{lead}</p>
      <EngNote className="mt-4">{deep}</EngNote>
    </div>
  );
  if (aside) {
    return (
      <section id={id} aria-labelledby={`${id}-title`} className="chapter mt-16 border-t-2 border-ink pt-4 lg:mt-24">
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,min(48rem,58%))_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          <div className="lg:col-start-2">
            {heading}
            <div className="mt-4">{text}</div>
          </div>
          <div className="lg:sticky lg:top-15 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">{children}</div>
          <div className="border-t border-rule pt-5 lg:col-start-2">{aside}</div>
        </div>
      </section>
    );
  }
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="chapter mt-16 border-t-2 border-ink pt-4 lg:mt-24">
      <div className="grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {heading}
        {text}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
