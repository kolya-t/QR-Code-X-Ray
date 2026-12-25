import type { CSSProperties } from 'react';
import { partColor, PARTS, partText } from '../components/parts';
import { TextField } from '../components/TextField';
import { pick, useT } from '../lib/lang';
import { cells } from '../lib/words';
import type { HeroProps } from '.';
import { countCells, useLiveCode, usePart } from './live';

export function TicketHero({ title, lead, ...field }: HeroProps) {
  const { qr } = field;
  const t = useT();
  const { active, bind } = usePart();
  const { canvas, status } = useLiveCode(qr, { active });
  const counts = countCells(qr);
  const fields: [string, string, string][] = [
    [t('Рейс', 'Flight'), `QR ${qr.version}`, t('версия кода', 'code version')],
    [t('Класс', 'Class'), qr.level, t('уровень защиты', 'protection level')],
    [t('Место', 'Seat'), `${qr.size}×${qr.size}`, t('размер в клетках', 'size in cells')],
    [t('Выход', 'Gate'), String(qr.mask), t('номер маски', 'mask number')],
    [t('Багаж', 'Bags'), String(qr.textBytes), t('байт текста', 'bytes of text')],
  ];
  return (
    <header className="ticket">
      <div className="ticket-pass">
        <div className="ticket-main">
          <div className="ticket-band"><h1>{title}</h1></div>
          <div className="ticket-in">
            <div className="ticket-route">
              <p><b>TXT</b>{t('Текст', 'Text')}</p>
              <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden><path d="M2 20H198" /></svg>
              <svg className="ticket-plane" viewBox="0 0 24 24" aria-hidden><path d="M22 12c0-1-1-1.600-2.200-1.600H14.500L9.400 2.500H7.300L9.800 10.400H5.200L3.500 8.200H2l1 3.800-1 3.800h1.500l1.700-2.200h4.600L7.300 21.500h2.100l5.100-7.900h5.300C21 13.600 22 13 22 12Z" /></svg>
              <p><b>CAM</b>{t('Камера', 'Camera')}</p>
            </div>
            <p className="ticket-lead">{lead}</p>
            <TextField {...field} />
            <dl>
              {fields.map(([name, value, what]) => (
                <div key={name}><dt>{name}</dt><dd><b>{value}</b>{what}</dd></div>
              ))}
            </dl>
          </div>
        </div>
        <div className="ticket-stub">
          <div className="ticket-band"><p>{qr.text}</p></div>
          <div className="ticket-in">
            {canvas}
            <p role="status">{status}</p>
          </div>
        </div>
      </div>
      <div className="ticket-stops">
        <h2>{t('Маршрут сканера', 'The route of the scanner')}</h2>
        <ol>
          {PARTS.map((p, i) => (
            <li key={p.title.en} style={{ '--c': partColor(p) } as CSSProperties}>
              <button {...bind(i)}>
                <b>{pick(t, p.title)}</b>
                <small>{cells(counts[i], t)}</small>
                <span>{partText(p, t, qr)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}
