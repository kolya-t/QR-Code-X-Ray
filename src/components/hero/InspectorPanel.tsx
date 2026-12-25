import { useMemo, type ReactNode } from 'react';
import type { Description } from '../../lib/describe';
import { describeModule, hex } from '../../lib/describe';
import { DAMAGE } from '../../lib/palette';
import { segmentIndexOf, type QrCode } from '../../qr/encoder';
import { useT, type Translate } from '../../lib/lang';
import { EngNote } from '../Engineering';
import { Swatch } from '../ui';

interface Cell {
  qr: QrCode;
  index: number;
  info: Description;
}

interface Props extends Cell {
  /** What the scanner sees here after the damage. */
  seen: 0 | 1;
  /** Any cell of the code is damaged. */
  damaged: boolean;
}

/** One cell per kind of content, with the longest text of its kind. */
function longestOfEachKind(qr: QrCode, t: Translate): Cell[] {
  const kinds = new Map<string, Cell & { length: number }>();
  const covered = new Set<number>();
  qr.modules.forEach((m, index) => {
    if (covered.has(index)) return;
    const info = describeModule(qr, index, t);
    info.group.forEach((i) => covered.add(i));
    const s = m.type === 'data' ? qr.segments[segmentIndexOf(qr, m)] : null;
    const kind = [m.type, s?.kind, (s?.bytesInChar ?? 1) > 1].join();
    const length = info.title.length + info.text.length + info.deep.length;
    if (length > (kinds.get(kind)?.length ?? 0)) kinds.set(kind, { qr, index, info, length });
  });
  return [...kinds.values()];
}

/** Every phrase about the color of a cell. */
function everyColorCase(qr: QrCode): number[] {
  const cases = new Map<string, number>();
  qr.modules.forEach((m, i) => cases.set(m.orderIndex < 0 ? `f${m.value}` : `d${m.flipped}${m.raw}`, i));
  return [...cases.values()];
}

/** Takes the height of the tallest option, so the blocks below stay put from cell to cell. */
function Slot({ children, options, className = '' }: { children: ReactNode; options: ReactNode[]; className?: string }) {
  return (
    <div className={`grid *:[grid-area:1/1] *:min-w-0 ${className}`}>
      <div>{children}</div>
      {options.map((o, i) => <div key={i} aria-hidden className="invisible">{o}</div>)}
    </div>
  );
}

function About({ info }: Cell) {
  return (
    <>
      <h3 className="flex items-start gap-2.5 text-[20px] leading-tight font-semibold">
        <span className="mt-1.5 flex"><Swatch color={info.color} /></span>
        {info.title}
      </h3>
      <p className="mt-2 text-[15px] leading-snug">{info.text}</p>
    </>
  );
}

function Bits({ info, index }: Cell) {
  const t = useT();
  if (!info.bits) {
    return <p className="border border-rule py-2 text-center text-[14px] leading-snug text-muted">{t('Текста и чисел здесь нет', 'No text or numbers here')}</p>;
  }
  return (
    <>
      <div className="grid border border-ink bg-white font-mono" style={{ gridTemplateColumns: `repeat(${info.bits.length}, minmax(0, 1fr))` }}>
        {info.bits.map((b, k) => (
          <span
            key={k}
            className={`border-l border-rule py-1.5 text-center first:border-l-0 ${info.bits!.length > 8 ? 'text-[13px]' : 'text-[18px]'}`}
            style={b.index === index ? { background: info.color, color: '#fff' } : undefined}
          >
            {b.value}
          </span>
        ))}
      </div>
      {info.value !== undefined && (
        <p className="mt-1.5 font-mono text-[14px] text-muted">{t(`это число ${info.value}`, `the number ${info.value}`)}</p>
      )}
    </>
  );
}

function CellColor({ qr, index, seen }: { qr: QrCode; index: number; seen: 0 | 1 }) {
  const t = useT();
  const color = (dark: number) => (dark ? t('чёрный', 'black') : t('белый', 'white'));
  const m = qr.modules[index];
  return (
    <p className="text-[15px] leading-snug">
      {m.orderIndex < 0
        ? t(
            `Эта клетка ${m.value ? 'чёрная' : 'белая'}. На ориентиры и служебную запись маска не действует.`,
            `This cell is ${color(m.value)}. The mask does not affect landmarks or the format note.`,
          )
        : m.flipped
          ? t(
              `В этой клетке записан бит ${m.raw}, то есть ${m.raw ? 'чёрный' : 'белый'} цвет. Маска ${qr.mask} его перевернула, и клетка стала ${m.value ? 'чёрной' : 'белой'}.`,
              `This cell stores bit ${m.raw}, which means ${color(m.raw)}. Mask ${qr.mask} flipped it, so the cell turned ${color(m.value)}.`,
            )
          : t(
              `В этой клетке записан бит ${m.raw}, она ${m.raw ? 'чёрная' : 'белая'}. Маска ${qr.mask} её не тронула.`,
              `This cell stores bit ${m.raw}, so it is ${color(m.raw)}. Mask ${qr.mask} left it alone.`,
            )}
      {seen !== m.value && (
        <span className="mt-1.5 block font-semibold" style={{ color: DAMAGE }}>
          {t(`Клетка испорчена: сканер видит ${seen ? 'чёрную' : 'белую'}.`, `The cell is damaged: the scanner sees ${seen ? 'black' : 'white'}.`)}
        </span>
      )}
    </p>
  );
}

function Details({ qr, index, info }: Cell) {
  const t = useT();
  const m = qr.modules[index];
  const cw = m.byteIndex >= 0 ? qr.codewords[m.byteIndex] : null;
  const owners = [...new Set(info.group.map((i) => qr.modules[i].byteIndex))].filter((i) => i >= 0).map((i) => i + 1);
  return (
    <>
      <p><b className="font-semibold">{info.term}.</b> {info.deep}</p>
      <dl className="mt-2 border-t border-rule font-mono text-[13px] leading-snug [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:pt-1.5 [&_dt]:text-muted [&_dd]:text-right">
        <div>
          <dt>{t('строка, столбец', 'row, column')}</dt>
          <dd>{m.row}, {m.col}</dd>
        </div>
        {info.value !== undefined && (
          <div>
            <dt>{t('значение', 'value')}</dt>
            <dd>{hex(info.value)}</dd>
          </div>
        )}
        {cw && (
          <>
            <div>
              <dt>{t('кодовое слово', 'codeword')}</dt>
              <dd>
                {owners.length > 1 ? owners.join(t(' и ', ' and ')) : cw.index + 1} {t('из', 'of')} {qr.codewords.length}
                {qr.blocks.length > 1 && t(`, блок ${cw.block + 1}`, `, block ${cw.block + 1}`)}
              </dd>
            </div>
            <div>
              <dt>{t('шаг змейки', 'snake step')}</dt>
              <dd>{m.orderIndex + 1} {t('из', 'of')} {qr.path.length}</dd>
            </div>
          </>
        )}
        {m.orderIndex >= 0 && (
          <div>
            <dt>{t('бит ⊕ маска', 'bit ⊕ mask')}</dt>
            <dd>{m.raw} ⊕ {m.flipped ? 1 : 0} = {m.value}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

export function InspectorPanel({ qr, index, info, seen, damaged }: Props) {
  const t = useT();
  const longest = useMemo(() => longestOfEachKind(qr, t), [qr, t]);
  const colors = useMemo(() => everyColorCase(qr), [qr]);
  const cell = { qr, index, info };
  return (
    <div>
      <Slot options={longest.map((c) => <About {...c} />)}><About {...cell} /></Slot>
      <Slot className="mt-4" options={longest.map((c) => <Bits {...c} />)}><Bits {...cell} /></Slot>
      <Slot
        className="mt-4 border-t border-rule pt-3"
        options={colors.map((i) => <CellColor qr={qr} index={i} seen={(damaged ? 1 - qr.modules[i].value : qr.modules[i].value) as 0 | 1} />)}
      >
        <CellColor qr={qr} index={index} seen={seen} />
      </Slot>
      <EngNote className="mt-4">
        <Slot options={longest.map((c) => <Details {...c} />)}><Details {...cell} /></Slot>
      </EngNote>
    </div>
  );
}
