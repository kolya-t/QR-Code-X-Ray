import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { moduleOfDataBit } from '../../lib/describe';
import { fillCell, geometry, strokeGroup } from '../../lib/drawQr';
import { useT } from '../../lib/lang';
import { BCH, DATA, INK, mix, TYPE_COLOR, WHITE } from '../../lib/palette';
import { useScan } from '../../lib/useScan';
import { frameMatrix, sideOf } from '../../qr/damage';
import { encodeQr, utf8 } from '../../qr/encoder';
import { Button } from '../ui';
import { Chapter } from './Chapter';

/** None of these gets mask 0: “take off mask 0” sounds like there is nothing to take off. */
const WORDS = ['PIXEL', 'COMET', 'LASER', 'OCEAN', 'TIGER', 'ROCKET', 'MANGO', 'PIANO'];
const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];
const LETTERS = Array.from({ length: 26 }, (_, i) => 65 + i);
/** The mode and the length come before the text. */
const HEADER = 12;
const FLIP = 900;
/** Milliseconds per letter when the page reads the rest. */
const AUTO = 900;

type Step = 'mask' | 'bits' | 'table' | 'choice' | 'auto' | 'done';

/** The final task: take the mask off, follow the snake and read a letter without a phone. */
export function DecodeChapter() {
  const t = useT();
  const reduced = useReducedMotion();
  const [round, setRound] = useState(0);
  const word = WORDS[round % WORDS.length];
  const qr = useMemo(() => encodeQr(word, 'M'), [word]);
  const values = useMemo(() => [...utf8(word)], [word]);
  const cellsOf = useCallback((letter: number) => Array.from({ length: 8 }, (_, k) => moduleOfDataBit(qr, HEADER + letter * 8 + k)), [qr]);

  const [step, setStep] = useState<Step>('mask');
  const [letter, setLetter] = useState(0);
  const [bit, setBit] = useState(0);
  const [slip, setSlip] = useState<string | null>(null);
  const flip = useRef({ on: false, t: 0, last: 0 });
  const [masked, setMasked] = useState(true);

  const group = useMemo(() => cellsOf(letter), [cellsOf, letter]);
  const read = step === 'choice' || step === 'done' ? letter + 1 : letter;
  const grid = useMemo(() => frameMatrix(qr.matrix, qr.size), [qr]);
  const scan = useScan(grid, sideOf(qr.size));

  const start = (next: number) => {
    setRound(next);
    setStep('mask');
    setLetter(0);
    setBit(0);
    setSlip(null);
    setMasked(true);
    flip.current = { on: false, t: 0, last: 0 };
  };
  const peel = () => {
    flip.current = { on: true, t: reduced ? FLIP : 0, last: 0 };
    setStep('bits');
  };
  const answer = (v: 0 | 1) => {
    const m = qr.modules[group[bit]];
    if (v !== m.raw) {
      setSlip(m.raw ? t('Посмотри ещё раз: эта клетка тёмная.', 'Look again: this cell is dark.') : t('Посмотри ещё раз: эта клетка светлая.', 'Look again: this cell is light.'));
      return;
    }
    setSlip(null);
    setBit(bit + 1);
    if (bit === 7) setStep('table');
  };
  const name = (code: number) => {
    if (code !== values[letter]) {
      const face = String.fromCharCode(code);
      setSlip(t(`У «${face}» номер ${code}, а тебе нужен ${values[letter]}.`, `“${face}” is number ${code}, and you need ${values[letter]}.`));
      return;
    }
    setSlip(null);
    setStep(letter === word.length - 1 ? 'done' : 'choice');
  };
  const next = (how: 'bits' | 'auto') => {
    setLetter(letter + 1);
    setBit(how === 'auto' ? 8 : 0);
    setStep(how);
  };
  useEffect(() => {
    if (step !== 'auto') return;
    const timer = setTimeout(() => {
      if (letter === word.length - 1) setStep('done');
      else setLetter(letter + 1);
    }, reduced ? 0 : AUTO);
    return () => clearTimeout(timer);
  }, [step, letter, word, reduced]);

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      const { size, modules, path } = qr;
      const g = geometry(w, h, size, dpr);
      const f = flip.current;
      if (f.on && f.t < FLIP) {
        f.t = Math.min(FLIP, f.t + (f.last ? Math.min(50, now - f.last) : 0));
        f.last = now;
      }
      if (f.on && f.t >= FLIP && masked) setMasked(false);
      const turn = f.on ? Math.min(1, f.t / FLIP) : 0;
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);

      const done = new Set(Array.from({ length: read }, (_, k) => cellsOf(k)).flat());
      const here = new Set(group);
      const reading = turn === 1;
      for (const [i, m] of modules.entries()) {
        const dark = (m.flipped && turn > 0.5 ? m.raw : m.value) === 1;
        let color = dark ? INK : WHITE;
        if (reading && step !== 'done') {
          // Only the cells being read keep their full contrast.
          if (done.has(i)) color = dark ? mix(WHITE, DATA, 0.55) : mix(WHITE, DATA, 0.14);
          else if (!here.has(i)) color = mix(WHITE, TYPE_COLOR[m.type], dark ? 0.32 : 0.05);
        } else if (reading && m.type === 'data') color = dark ? DATA : mix(WHITE, DATA, 0.13);
        else if (step === 'mask' && m.type === 'format') color = dark ? BCH : mix(WHITE, BCH, 0.2);
        const width = m.flipped && turn > 0 && turn < 1 ? Math.abs(Math.cos(turn * Math.PI)) : 1;
        ctx.fillStyle = color;
        ctx.fillRect(g.ox + (m.col + (1 - width) / 2) * g.cell, g.oy + m.row * g.cell, g.cell * width, g.cell);
      }
      if (!reading) return;

      // The way walked so far.
      const center = (i: number): [number, number] => [g.ox + (modules[i].col + 0.5) * g.cell, g.oy + (modules[i].row + 0.5) * g.cell];
      const until = step === 'done' ? HEADER + word.length * 8 : HEADER + letter * 8 + (step === 'bits' ? bit : 7);
      ctx.strokeStyle = DATA;
      ctx.lineWidth = Math.max(1.5, g.cell * 0.12);
      ctx.beginPath();
      for (let k = 0; k <= Math.min(until, path.length - 1); k++) ctx[k ? 'lineTo' : 'moveTo'](...center(moduleOfDataBit(qr, k)));
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 0; k < read; k++) {
        // A letter that is already read sits on top of its cells.
        const at = cellsOf(k).map(center);
        const x = at.reduce((a, p) => a + p[0], 0) / 8;
        const y = at.reduce((a, p) => a + p[1], 0) / 8;
        ctx.fillStyle = DATA;
        ctx.fillRect(x - g.cell * 0.85, y - g.cell * 0.85, g.cell * 1.7, g.cell * 1.7);
        ctx.fillStyle = WHITE;
        ctx.font = `600 ${Math.round(g.cell * 1.4)}px "IBM Plex Mono", monospace`;
        ctx.fillText(word[k], x, y + g.cell * 0.08);
      }
      if (step === 'bits' || step === 'table' || step === 'auto') {
        strokeGroup(ctx, g, size, group, DATA, Math.max(2, g.cell * 0.18));
        ctx.font = `600 ${Math.round(g.cell * 0.62)}px "IBM Plex Mono", monospace`;
        group.slice(0, step === 'bits' ? bit : 8).forEach((i) => {
          const m = modules[i];
          fillCell(ctx, g, m.row, m.col, m.raw ? DATA : mix(WHITE, DATA, 0.14), 1);
          ctx.fillStyle = m.raw ? WHITE : INK;
          ctx.fillText(String(m.raw), ...center(i));
        });
        if (step === 'bits') strokeGroup(ctx, g, size, [group[bit]], INK, Math.max(3, g.cell * 0.26));
      }
    },
    [qr, step, letter, bit, group, read, cellsOf, word, masked],
  );

  const known = WEIGHTS.filter((_, k) => k < bit && qr.modules[group[k]].raw);
  const sum = known.reduce((a, b) => a + b, 0);
  const stepNo = step === 'mask' ? 0 : step === 'bits' ? 1 : step === 'table' ? 2 : 3;
  const titles = [t('Сними маску', 'Take off the mask'), t('Пройди змейкой', 'Follow the snake'), t('Найди букву', 'Find the letter')];

  return (
    <Chapter
      id="read"
      number="09"
      title={t('Прочитай код сам', 'Read a code yourself')}
      note={t('Без телефона', 'No phone needed')}
      lead={t(
        'Теперь ты знаешь всё, что нужно для чтения. В этом коде спрятано слово. Сними маску, пройди змейкой по клеткам и найди первую букву сам, а остальные можно оставить сайту.',
        'You now know everything it takes to read a code. This one hides a word. Take off the mask, follow the snake from cell to cell and find the first letter yourself. The rest you can leave to the page.',
      )}
      deep={t(
        `Версия 1-M: 21×21 модуль, 16 кодовых слов данных и 10 проверочных. Номер маски — это три бита строки формата после XOR с 101010000010010. Перед чтением декодер ещё исправил бы ошибки, но этот код цел.`,
        `Version 1-M: 21×21 modules, 16 data codewords and 10 check codewords. The mask number is three bits of the format string after XOR with 101010000010010. A decoder would also fix errors before reading, but this code is intact.`,
      )}
    >
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
        <Canvas
          draw={draw}
          animate={step === 'bits' && masked}
          label={masked ? t('QR-код с загаданным словом', 'QR code with a hidden word') : t(`Код без маски, прочитано букв: ${read}`, `The code without its mask, letters read: ${read}`)}
          className="mx-auto block aspect-square w-full max-w-[min(34rem,calc(100svh-6rem))] border border-rule bg-white"
        />

        <div className="min-w-0">
          <ol className="grid grid-cols-3 border border-ink">
            {titles.map((title, i) => (
              <li key={i} aria-current={i === stepNo ? 'step' : undefined} className={`border-l border-ink px-2.5 py-2 text-[15px] leading-tight first:border-l-0 ${i === stepNo ? 'bg-ink font-semibold text-paper' : i < stepNo ? 'bg-white' : 'text-muted'}`}>
                <span className="mr-1.5 font-mono">{i + 1}</span>{title}
              </li>
            ))}
          </ol>

          <div className="mt-5 flex gap-1.5" role="img" aria-label={t(`Прочитано: ${word.slice(0, read) || 'пока ничего'}`, `Read so far: ${word.slice(0, read) || 'nothing yet'}`)}>
            {[...word].map((c, i) => (
              <span key={i} className={`grid size-14 place-items-center border-2 font-mono text-[32px] font-semibold ${i < read ? 'border-data bg-data text-white' : i === letter && step !== 'mask' ? 'border-ink bg-white' : 'border-rule bg-white/50'}`}>
                {i < read ? c : ''}
              </span>
            ))}
          </div>

          <div className="mt-5 min-h-[21rem] max-w-[40rem] text-[17px] leading-[1.55]">
            {step === 'mask' && (
              <>
                <p>
                  {t(
                    <>Янтарные клетки — служебная запись. Из неё сканер узнаёт номер маски, здесь это <b className="font-semibold">{qr.mask}</b>. Маска перевернула часть клеток, и пока она на месте, читать бесполезно.</>,
                    <>The amber cells are the format note. It tells the scanner the number of the mask, which is <b className="font-semibold">{qr.mask}</b> here. The mask flipped some of the cells, so there is no point in reading until it is gone.</>,
                  )}
                </p>
                <Button strong className="mt-4 min-h-12 px-5 text-[17px]" onClick={peel}>{t(`Снять маску ${qr.mask}`, `Take off mask ${qr.mask}`)}</Button>
              </>
            )}

            {(step === 'bits' || step === 'table' || step === 'auto') && (
              <>
                <div className="grid max-w-[30rem] grid-cols-8 gap-1">
                  {WEIGHTS.map((v, k) => {
                    const known = k < bit;
                    const on = known && qr.modules[group[k]].raw === 1;
                    return (
                      <div key={v} className="text-center">
                        <span className={`block font-mono text-[14px] ${on ? 'font-semibold' : 'text-muted'}`}>{v}</span>
                        <span className={`mt-0.5 grid aspect-square w-full place-items-center border font-mono text-[20px] ${k === bit ? 'border-ink outline-2 outline-ink' : 'border-ink'}`} style={on ? { background: DATA, color: WHITE } : { background: WHITE }}>
                          {known ? (on ? 1 : 0) : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 min-h-[1.6em] font-mono text-[17px]">{known.length > 1 ? `${known.join(' + ')} = ` : ''}{known.length > 0 && <b className="font-semibold">{sum}</b>}</p>
              </>
            )}
            {step === 'bits' && (
              <>
                <p className="mt-2">
                  {letter === 0 && bit === 0
                    ? t('Змейка выходит из правого нижнего угла. Первые 12 клеток служебные: тип записи и длина. Дальше первая буква, её 8 клеток обведены. Какая клетка в чёрной рамке?', 'The snake starts from the bottom right corner. The first 12 cells are service ones: the type and the length. Then comes the first letter, with its 8 cells outlined. What is the cell in the black frame?')
                    : t(`Клетка ${bit + 1} из 8. Какая она?`, `Cell ${bit + 1} of 8. What is it?`)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button className="min-h-12 px-5 text-[17px]" onClick={() => answer(1)}>{t('Тёмная: 1', 'Dark: 1')}</Button>
                  <Button className="min-h-12 px-5 text-[17px]" onClick={() => answer(0)}>{t('Светлая: 0', 'Light: 0')}</Button>
                </div>
              </>
            )}
            {step === 'table' && (
              <>
                <p className="mt-2">{t(`Вышло ${sum}. Найди букву с этим номером:`, `That makes ${sum}. Find the letter with this number:`)}</p>
                <div className="mt-3 grid max-w-[34rem] grid-cols-7 gap-1 sm:grid-cols-9">
                  {LETTERS.map((code) => (
                    <button key={code} type="button" onClick={() => name(code)} className="min-h-11 border border-ink bg-white py-1 text-center leading-tight hover:bg-panel">
                      <b className="font-mono text-[19px] font-semibold">{String.fromCharCode(code)}</b>
                      <span className="block font-mono text-[13px] text-muted">{code}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 'choice' && (
              <>
                <p>
                  {t(
                    <>Это «{word[letter]}». Точно так же читается каждая следующая буква: ещё 8 клеток, ещё одно число.</>,
                    <>It is “{word[letter]}”. Every other letter is read in exactly the same way: 8 more cells, one more number.</>,
                  )}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button strong className="min-h-12 px-5 text-[17px]" onClick={() => next('auto')}>{t('Дочитать за меня', 'Read the rest for me')}</Button>
                  <Button className="min-h-12 px-5 text-[17px]" onClick={() => next('bits')}>{t('Следующую тоже сам', 'I will do the next one too')}</Button>
                </div>
              </>
            )}
            {step === 'done' && (
              <>
                <p>
                  {scan?.text === word
                    ? t(`В коде было слово «${word}». Сканер прочитал то же самое.`, `The code said “${word}”. The scanner read the same.`)
                    : t(`В коде было слово «${word}».`, `The code said “${word}”.`)}{' '}
                  {t(
                    'Телефон делает ровно это, только сначала находит «глаза» и чинит испорченные байты.',
                    'A phone does exactly this, except that it first finds the eyes and repairs damaged bytes.',
                  )}
                </p>
                <Button strong className="mt-4 min-h-12 px-5 text-[17px]" onClick={() => start(round + 1)}>{t('Ещё один код', 'Another code')}</Button>
              </>
            )}
            <p role="status" className="mt-3 min-h-[1.6em] font-semibold text-damage">{slip}</p>
          </div>
        </div>
      </div>
    </Chapter>
  );
}
