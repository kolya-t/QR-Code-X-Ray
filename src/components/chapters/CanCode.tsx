import { useMemo } from 'react';
import { useT } from '../../lib/lang';
import { DATA, EC, STEEL, TYPE_COLOR } from '../../lib/palette';
import { DM_SIZE, encodeDataMatrix } from '../../qr/dataMatrix';
import { encodeQr, QUIET_ZONE } from '../../qr/encoder';
import { EngNote } from '../Engineering';
import { Cite } from '../Sources';

const dmColor = () => ({ frame: STEEL, ticks: STEEL, data: DATA, ec: EC, fill: STEEL });
const DM_QUIET = 1;

function Cells({ size, quiet, color, label }: { size: number; quiet: number; color: (i: number) => string | null; label: string }) {
  const side = size + quiet * 2;
  return (
    <svg viewBox={`0 0 ${side} ${side}`} className="block w-full border border-rule bg-white" role="img" aria-label={label} shapeRendering="crispEdges">
      {Array.from({ length: size * size }, (_, i) => {
        const fill = color(i);
        return fill && <rect key={i} x={quiet + (i % size)} y={quiet + Math.floor(i / size)} width={1} height={1} fill={fill} />;
      })}
    </svg>
  );
}

/** Data Matrix next to the smallest QR code: one number, cells of the same size. */
export function CanCode({ text }: { text: string }) {
  const t = useT();
  const dm = useMemo(() => encodeDataMatrix(text), [text]);
  const qr = useMemo(() => encodeQr(text, 'M'), [text]);
  const dmSide = DM_SIZE + DM_QUIET * 2;
  const qrSide = qr.size + QUIET_ZONE * 2;
  return (
    <div className="mt-8 grid items-start gap-x-10 gap-y-5 border-t border-rule pt-5 md:grid-cols-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="text-[17px] leading-[1.55]">
        <h3 className="text-[22px] leading-tight font-semibold">{t('А что за код на банках и лекарствах?', 'What about the code on cans and medicine?')}</h3>
        <p className="mt-2">
          {t(
            'Это Data Matrix, ещё один двумерный код. Клетки и запас устроены почти как в QR, но вместо трёх «глаз» у него сплошная рамка с двух сторон и пунктирная с двух других. Она занимает меньше места, поэтому такой код удобен для мелких вещей.',
            'That is Data Matrix, another two-dimensional code. Its cells and spare bytes work in much the same way as in a QR code, but instead of three corner eyes it has a solid border on two sides and a dashed one on the other two. The border takes up less room, which suits small items.',
          )}<Cite id="dataMatrix" />
        </p>
        <p className="mt-3">
          {t(
            'Штрихкод одинаков у всех банок одного напитка, а в Data Matrix помещается ещё и личный номер банки. В России по нему отслеживают товары в системе «Честный знак».',
            'Every can of the same drink carries the same barcode, while Data Matrix has room for a serial number of that one can. Russia uses it this way to track goods such as medicine, shoes and tyres.',
          )}<Cite id="tracking" />
        </p>
        <EngNote className="mt-4">
          {t(
            `Здесь ECC 200, 14×14: 8 байт данных и 10 байт Рида — Соломона, чинит до 5 слов. Поле GF(256) задано полиномом 0x12D, а не 0x11D, как у QR. Маски нет. QR рядом: версия 1-M, ${qr.blocks[0].data.length} + ${qr.blocks[0].ec.length} байт.`,
            `This is ECC 200, 14×14: 8 data bytes and 10 Reed–Solomon bytes, up to 5 codewords fixed. GF(256) is built on the polynomial 0x12D rather than the 0x11D used by QR. There is no mask. The QR code next to it is version 1-M, ${qr.blocks[0].data.length} + ${qr.blocks[0].ec.length} bytes.`,
          )}<Cite id="dmSizes" /><Cite id="fields" />
        </EngNote>
      </div>
      <div className="grid max-w-[34rem] items-end gap-x-6" style={{ gridTemplateColumns: `${dmSide}fr ${qrSide}fr` }}>
        <Cells size={DM_SIZE} quiet={DM_QUIET} label={t(`Data Matrix с числом ${text}`, `Data Matrix holding ${text}`)} color={(i) => (dm[i].dark ? dmColor()[dm[i].kind] : null)} />
        <Cells size={qr.size} quiet={QUIET_ZONE} label={t(`QR-код с числом ${text}`, `QR code holding ${text}`)} color={(i) => (qr.modules[i].value ? TYPE_COLOR[qr.modules[i].type] : null)} />
        <p className="mt-2 self-start text-[16px] leading-snug"><b className="font-semibold">Data Matrix</b><br />{DM_SIZE}×{DM_SIZE}</p>
        <p className="mt-2 self-start text-[16px] leading-snug"><b className="font-semibold">{t('QR-код', 'QR code')}</b><br />{t(`${qr.size}×${qr.size}, меньше не бывает`, `${qr.size}×${qr.size}, the smallest there is`)}</p>
        <p className="col-span-2 mt-2 text-[14px] leading-snug text-muted">{t('В обоих записано то же число, клетки одного размера.', 'Both hold the same number, and the cells are the same size.')}</p>
      </div>
    </div>
  );
}
