import { Overview } from '../components/Overview';
import type { HeroProps } from '.';

export function DrawingHero({ title, lead }: HeroProps) {
  return (
    <div className="mx-auto max-w-[1560px] px-4 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1.5 py-3">
        <h1 className="text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)] leading-none font-bold tracking-[-0.01em] uppercase">{title}</h1>
        <p className="text-[17px] leading-snug">{lead}</p>
      </header>
      <Overview />
    </div>
  );
}
