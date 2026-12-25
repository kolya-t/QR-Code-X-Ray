import { useT } from '../../lib/lang';
import { INK, WHITE } from '../../lib/palette';
import type { QrCode } from '../../qr/encoder';

interface Props {
  qr: QrCode;
  /** Module indexes of the selected byte; without them the note takes the place of the figures. */
  cells?: number[];
  color?: string;
  note?: string;
}

/** The byte up close: bits before the mask ⊕ mask pattern = what is printed in the code. */
export function BlockXor({ qr, cells = [], color = INK, note }: Props) {
  const t = useT();
  const mods = cells.map((i) => qr.modules[i]);
  // Empty rows and columns between parts of the shape are squeezed so that it stays large.
  const squeeze = (values: number[]) => {
    const map = new Map<number, number>();
    let at = 0;
    let prev: number | null = null;
    for (const v of [...new Set(values)].sort((a, b) => a - b)) {
      if (prev !== null) at += v - prev > 1 ? 1.6 : 1;
      map.set(v, at);
      prev = v;
    }
    return { map, length: at + 1 };
  };
  const rows = squeeze(mods.map((m) => m.row));
  const cols = squeeze(mods.map((m) => m.col));

  const figure = (title: string, fill: (k: number) => string, text: (k: number) => string) => (
    <figure className="min-w-0 flex-1">
      <svg viewBox={`-0.1 -0.1 ${cols.length + 0.2} ${rows.length + 0.2}`} className="mx-auto block h-36 max-w-full" role="img" aria-label={title}>
        {mods.map((m, k) => {
          const bg = fill(k);
          return (
            <g key={cells[k]} transform={`translate(${cols.map.get(m.col)} ${rows.map.get(m.row)})`}>
              <rect width={1} height={1} fill={bg} stroke={INK} strokeWidth={0.05} />
              <text x={0.5} y={0.54} fontSize={0.58} fontWeight={600} textAnchor="middle" dominantBaseline="middle" fontFamily="IBM Plex Mono, monospace" fill={bg === WHITE ? INK : WHITE}>
                {text(k)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-center text-[14px] leading-snug">{title}</figcaption>
    </figure>
  );
  const sign = (s: string) => <span className="h-36 content-center font-mono text-[24px]" aria-hidden>{s}</span>;

  return (
    <div className="mt-4 grid max-w-[30rem] border border-rule bg-panel px-3 py-3 *:[grid-area:1/1]">
      {note && <p className="m-auto max-w-[26ch] text-center text-[15px] leading-snug text-muted">{note}</p>}
      <div className={`flex items-start gap-2 ${note ? 'invisible' : ''}`} aria-hidden={note !== undefined}>
        {figure(t('биты', 'bits'), (k) => (mods[k].raw ? color : WHITE), (k) => String(mods[k].raw))}
        {sign('⊕')}
        {figure(t(`маска ${qr.mask}`, `mask ${qr.mask}`), (k) => (mods[k].flipped ? '#5F5B52' : WHITE), (k) => (mods[k].flipped ? '1' : '0'))}
        {sign('=')}
        {figure(t('клетки в коде', 'cells in the code'), (k) => (mods[k].value ? INK : WHITE), (k) => String(mods[k].value))}
      </div>
      <p className={`mt-2 self-end text-[14px] leading-snug text-muted ![grid-area:2/1] ${note ? 'invisible' : ''}`} aria-hidden={note !== undefined}>
        {t('Где в маске стоит 1, клетка переворачивается. О масках следующий раздел.', 'Wherever the mask has a 1, the cell flips. Masks are the next section.')}
      </p>
    </div>
  );
}
