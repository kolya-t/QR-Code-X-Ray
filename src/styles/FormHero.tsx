import { useState, type CSSProperties } from 'react';
import { partColor, PARTS, partText } from '../components/parts';
import { TextField } from '../components/TextField';
import { pick, useT } from '../lib/lang';
import type { HeroProps } from '.';
import { countCells, useLiveCode } from './live';

function Boxes({ text }: { text: string }) {
  return <span className="form-boxes">{[...text].map((c, i) => <span key={i}>{c}</span>)}</span>;
}

export function FormHero({ title, lead, ...field }: HeroProps) {
  const { qr } = field;
  const t = useT();
  const [marked, setMarked] = useState([true, false, true, false]);
  const { canvas, status, reads } = useLiveCode(qr, { colored: marked });
  const counts = countCells(qr);
  const two = (n: number, width = 2) => String(n).padStart(width, '0');
  const facts: [string, string][] = [
    [t('Байт в тексте', 'Bytes in the text'), two(qr.textBytes, 3)],
    [t('Клеток по стороне', 'Cells per side'), two(qr.size)],
    [t('Версия', 'Version'), two(qr.version)],
    [t('Уровень защиты', 'Protection level'), qr.level],
    [t('Маска', 'Mask'), String(qr.mask)],
  ];
  return (
    <header className="form">
      <div className="form-sheet">
        <i /><i /><i /><i />
        <div className="form-top">
          <div>
            <h1 aria-label={title}>{title.split(' ').reduce<string[]>((rows, w) => (rows.length && rows[rows.length - 1].length + w.length < 7 ? [...rows.slice(0, -1), `${rows[rows.length - 1]} ${w}`] : [...rows, w]), []).map((w) => <Boxes key={w} text={w.toUpperCase()} />)}</h1>
          </div>
          <div>
            <p className="form-lead">{lead}</p>
            <TextField {...field} />
          </div>
        </div>
        <div className="form-body">
          <figure>
            <figcaption>{t('Место для сканера', 'For the scanner')}</figcaption>
            {canvas}
            <p role="status"><span className="form-tick" aria-hidden>{reads ? '×' : ''}</span>{status}</p>
          </figure>
          <div>
            <h2>{t('1. Что получилось из текста', '1. What the text turned into')}</h2>
            <dl>
              {facts.map(([name, value]) => (
                <div key={name}><dt>{name}</dt><dd><Boxes text={value} /></dd></div>
              ))}
            </dl>
            <h2>{t('2. Отметь части, которые показать цветом', '2. Tick the parts to show in color')}</h2>
            <ol>
              {PARTS.map((p, i) => (
                <li key={p.title.en} style={{ '--c': partColor(p) } as CSSProperties}>
                  <button type="button" role="checkbox" aria-checked={marked[i]} onClick={() => setMarked(marked.map((v, k) => (k === i ? !v : v)))}>
                    <span className="form-tick" aria-hidden>{marked[i] ? '×' : ''}</span>
                    <span>
                      <b>{pick(t, p.title)}<small>{t(`${counts[i]} кл.`, `${counts[i]} cells`)}</small></b>
                      <span>{partText(p, t, qr)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </header>
  );
}
