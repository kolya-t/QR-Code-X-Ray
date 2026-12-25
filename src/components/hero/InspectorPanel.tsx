import type { Description } from '../../lib/describe';
import { hex } from '../../lib/describe';
import { DAMAGE } from '../../lib/palette';
import type { QrCode } from '../../qr/encoder';
import { useDetail } from '../../lib/detail';
import { useT } from '../../lib/lang';
import { Swatch } from '../ui';

interface Props {
  qr: QrCode;
  index: number;
  info: Description;
  /** Что сканер видит на этом месте после повреждений. */
  seen: 0 | 1;
}

export function InspectorPanel({ qr, index, info, seen }: Props) {
  const detail = useDetail();
  const t = useT();
  const color = (dark: number) => (dark ? t('чёрный', 'black') : t('белый', 'white'));
  const m = qr.modules[index];
  const cw = m.byteIndex >= 0 ? qr.codewords[m.byteIndex] : null;
  const maskValue = m.flipped ? 1 : 0;
  const owners = [...new Set(info.group.map((i) => qr.modules[i].byteIndex))].filter((i) => i >= 0).map((i) => i + 1);

  return (
    <div>
      <h3 className="flex items-start gap-2.5 text-[20px] leading-tight font-semibold">
        <span className="mt-1.5 flex"><Swatch color={info.color} /></span>
        {info.title}
      </h3>
      <p className="mt-2 text-[15px] leading-snug">{info.text}</p>

      {info.bits && (
        <div className="mt-4">
          <div
            className="grid border border-ink bg-white font-mono"
            style={{ gridTemplateColumns: `repeat(${info.bits.length}, minmax(0, 1fr))` }}
          >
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
            <p className="mt-1.5 font-mono text-[14px] text-muted">
              {detail ? `${hex(info.value)} = ${info.value}` : t(`это число ${info.value}`, `the number ${info.value}`)}
            </p>
          )}
        </div>
      )}

      {!detail && (
        <p className="mt-4 border-t border-rule pt-3 text-[15px] leading-snug">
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
      )}
      {detail && (
      <dl className="mt-4 border-t border-rule font-mono text-[14px] leading-snug [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:border-b [&>div]:border-rule [&>div]:py-1.5 [&_dt]:text-muted [&_dd]:text-right">
        <div>
          <dt>{t('строка, столбец', 'row, column')}</dt>
          <dd>{m.row}, {m.col}</dd>
        </div>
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
        {m.orderIndex >= 0 ? (
          <div>
            <dt>{t('бит ⊕ маска', 'bit ⊕ mask')}</dt>
            <dd>{m.raw} ⊕ {maskValue} = {m.value}, {color(m.value)}</dd>
          </div>
        ) : (
          <div>
            <dt>{t('цвет', 'color')}</dt>
            <dd>{color(m.value)}, {t('маска не действует', 'no mask here')}</dd>
          </div>
        )}
        {seen !== m.value && (
          <div style={{ color: DAMAGE }}>
            <dt className="!text-inherit">{t('повреждён', 'damaged')}</dt>
            <dd>{t('сканер видит', 'scanner sees')} {color(seen)}</dd>
          </div>
        )}
      </dl>
      )}
    </div>
  );
}
