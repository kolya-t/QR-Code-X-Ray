import { Overview } from '../components/Overview';
import { TextField } from '../components/TextField';
import type { HeroProps } from '.';

export function DrawingHero({ title, lead, ...field }: HeroProps) {
  return (
    <div className="mx-auto max-w-[1560px] px-4 [--w:22rem] sm:px-6 lg:px-8 xl:[--w:max(26rem,min(40rem,calc(100svh-16.5rem)))]">
      <header className="grid items-end gap-x-6 gap-y-3 py-4 md:grid-cols-2 xl:grid-cols-[var(--w)_minmax(0,1fr)] xl:gap-x-0">
        <div>
          <h1 className="text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)] leading-none font-bold tracking-[-0.01em] uppercase">{title}</h1>
          <p className="mt-2 text-[17px] leading-snug text-pretty">{lead}</p>
        </div>
        <div className="xl:ml-[calc(var(--w)*0.182)] xl:max-w-[36rem]">
          <TextField {...field} />
        </div>
      </header>
      <Overview qr={field.qr} />
    </div>
  );
}
