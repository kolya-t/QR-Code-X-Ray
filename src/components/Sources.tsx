import { SOURCE_LIST, SOURCES, sourceNumber, sourceTitle, sourceUrl, type SourceId } from '../data/sources';
import { pick, useT } from '../lib/lang';

/** The number of a source right after a fact. The word joiner keeps it on the line of the last word. */
export function Cite({ id }: { id: SourceId }) {
  const t = useT();
  const name = `${pick(t, sourceTitle(id))}, ${pick(t, SOURCES[id].by)}`;
  return (
    <>
      {'\u2060'}
      <a
        href={pick(t, sourceUrl(id))}
        target="_blank"
        rel="noreferrer"
        title={name}
        aria-label={t(`Источник ${sourceNumber(id)}: ${name}`, `Source ${sourceNumber(id)}: ${name}`)}
        className="cite ml-0.5 align-[0.35em] font-mono text-[max(11px,0.68em)] leading-none font-medium whitespace-nowrap underline decoration-1 underline-offset-2 opacity-80 hover:bg-ink hover:text-paper hover:opacity-100"
      >
        {sourceNumber(id)}
      </a>
    </>
  );
}

/** The full list at the end of the page. */
export function Sources() {
  const t = useT();
  return (
    <section id="sources" aria-labelledby="sources-title" className="chapter mt-16 border-t-2 border-ink pt-4 lg:mt-24">
      <h2 id="sources-title" tabIndex={-1} className="text-[clamp(1.6rem,1.2rem+1.5vw,2.3rem)] leading-[1.1] font-semibold tracking-[-0.01em] outline-none">
        {t('Источники', 'Sources')}
        <span className="chapter-note mt-1 block text-[0.6em] leading-snug font-normal tracking-normal text-muted">
          {t('Откуда взяты факты на этой странице', 'Where the facts on this page come from')}
        </span>
      </h2>
      <ol className="mt-6 gap-x-10 md:columns-2 xl:columns-3">
        {SOURCE_LIST.map(([id, s], i) => (
          <li key={id} className="grid break-inside-avoid grid-cols-[2rem_minmax(0,1fr)] pb-3.5 text-[15px] leading-snug">
            <span className="font-mono text-[14px] text-muted">{i + 1}</span>
            <div>
              <a href={pick(t, sourceUrl(id))} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4 [overflow-wrap:anywhere] hover:no-underline">{pick(t, sourceTitle(id))}</a>
              <span className="text-muted">, {pick(t, s.by)}</span>
              <p>{pick(t, s.proves)}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
