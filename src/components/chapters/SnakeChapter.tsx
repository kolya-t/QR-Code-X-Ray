import { useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas, useReducedMotion, type Draw } from '../../lib/Canvas';
import { codewordModules, hex, segmentModules, showChar } from '../../lib/describe';
import { fillCell, geometry, strokeGroup } from '../../lib/drawQr';
import { DATA, EC, INK, mix, MUTED, TYPE_COLOR, WHITE } from '../../lib/palette';
import type { QrCode } from '../../qr/encoder';
import { useDetail } from '../../lib/detail';
import { useT, type Translate } from '../../lib/lang';
import { bytes } from '../../lib/words';
import { BlockXor } from './BlockXor';
import { Chapter } from './Chapter';

interface Token {
  key: string;
  face: string;
  sub: string;
  color: string;
  title: string;
  /** Группы по 8 модулей (у заголовка 4), в порядке старшинства разрядов. */
  parts: number[][];
  wide?: boolean;
}

function tokenize(qr: QrCode, detail: boolean, t: Translate): Token[] {
  const out: Token[] = [];
  const pads: number[][] = [];
  /** face и title: сначала обычными словами, затем терминами. */
  const service = (key: string, face: [string, string], title: [string, string], sub: string, parts: number[][], color = DATA) =>
    out.push({ key, face: face[Number(detail)], sub, title: title[Number(detail)], parts, color, wide: true });
  for (const s of qr.segments) {
    const part = segmentModules(qr, s);
    if (s.kind === 'mode') {
      service('mode', t(['тип', 'режим'], ['type', 'mode']), t(['Тип записи: текст', 'Заголовок: байтовый режим'], ['Type of content: text', 'Header: byte mode']), s.bits, [part]);
    } else if (s.kind === 'length') {
      service(
        'len', t(['длина', 'длина'], ['length', 'length']),
        t([`Длина текста: ${bytes(qr.textBytes, t)}`, `Заголовок: длина, ${qr.textBytes}`], [`Text length: ${bytes(qr.textBytes, t)}`, `Header: length, ${qr.textBytes}`]),
        String(qr.textBytes), [part],
      );
    } else if (s.kind === 'char') {
      const face = showChar(s.char!);
      if (s.byteInChar === 0) out.push({ key: `c${s.charIndex}`, face, sub: '', color: DATA, title: t(`Знак «${face}»`, `Character “${face}”`), parts: [part] });
      else out[out.length - 1].parts.push(part);
    } else if (s.kind === 'terminator') {
      service('end', t(['конец', 'конец'], ['end', 'end']), t(['Конец текста', 'Конец сообщения'], ['End of text', 'Terminator']), s.bits, [part]);
    } else pads.push(part);
  }
  if (pads.length) {
    const n = bytes(pads.length, t);
    service('pad', t(['пусто', 'заполнитель'], ['empty', 'padding']), t([`Свободное место: ${n}`, `Заполнитель: ${n} 0xEC, 0x11…`], [`Free space: ${n}`, `Padding: ${n}, 0xEC, 0x11…`]), `×${pads.length}`, pads);
  }
  const ec = qr.codewords.filter((c) => c.kind === 'ec').map((c) => codewordModules(qr, c.index));
  service(
    'ec', t(['запас', 'Рид — Соломон'], ['spare', 'Reed–Solomon']),
    t([`Запас: ${bytes(ec.length, t)}`, `Байты Рида — Соломона: ${ec.length}`], [`Spare: ${bytes(ec.length, t)}`, `Reed–Solomon bytes: ${ec.length}`]),
    `×${ec.length}`, ec, EC,
  );
  return out;
}

/** Номера шагов змейки, свёрнутые в непрерывные отрезки: «37–40 и 65–68». */
function steps(qr: QrCode, part: number[], t: Translate): string {
  const orders = part.map((i) => qr.modules[i].orderIndex + 1);
  const ranges: [number, number][] = [];
  for (const o of orders) {
    const last = ranges[ranges.length - 1];
    if (last && o === last[1] + 1) last[1] = o;
    else ranges.push([o, o]);
  }
  return ranges.map(([a, b]) => `${a}–${b}`).join(t(' и ', ' and '));
}

const byteOf = (qr: QrCode, part: number[]) => part.reduce((v, i) => (v << 1) | qr.modules[i].raw, 0);

export function SnakeChapter({ qr }: { qr: QrCode }) {
  const reduced = useReducedMotion();
  const detail = useDetail();
  const t = useT();
  const tokens = useMemo(() => tokenize(qr, detail, t), [qr, detail, t]);
  const [pinned, setPinned] = useState('c0');
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => setHover(null), [qr]);
  const active = tokens.find((t) => t.key === (hover ?? pinned)) ?? tokens[2];

  const draw = useCallback<Draw>(
    (ctx, w, h, dpr, now) => {
      const { size, modules, path } = qr;
      const g = geometry(w, h, size, dpr, 2.5);
      const center = (i: number): [number, number] => [g.ox + (modules[i].col + 0.5) * g.cell, g.oy + (modules[i].row + 0.5) * g.cell];
      ctx.fillStyle = WHITE;
      ctx.fillRect(0, 0, w, h);

      modules.forEach((m) => {
        const base = TYPE_COLOR[m.type];
        const onPath = m.orderIndex >= 0;
        // Зазор в один пиксель между клетками: модули можно считать глазами.
        ctx.fillStyle = mix(WHITE, base, onPath ? (m.value ? 0.26 : 0.09) : m.value ? 0.5 : 0.1);
        ctx.fillRect(g.ox + m.col * g.cell, g.oy + m.row * g.cell, g.cell - 1, g.cell - 1);
      });

      // Маршрут. Соседние модули соединены сплошной линией, прыжок через служебный узел — пунктиром.
      ctx.lineWidth = Math.max(1, g.cell * 0.09);
      for (const [from, to, color] of [
        [0, path.findIndex((i) => modules[i].type !== 'data'), DATA],
        [path.findIndex((i) => modules[i].type !== 'data'), path.length, EC],
      ] as const) {
        const solid = new Path2D();
        const jump = new Path2D();
        for (let k = Math.max(1, from); k < to; k++) {
          const a = modules[path[k - 1]];
          const b = modules[path[k]];
          const near = Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1;
          const p = near ? solid : jump;
          p.moveTo(...center(path[k - 1]));
          p.lineTo(...center(path[k]));
        }
        ctx.strokeStyle = color;
        ctx.stroke(solid);
        ctx.setLineDash([g.cell * 0.22, g.cell * 0.22]);
        ctx.stroke(jump);
        ctx.setLineDash([]);
      }

      // Направление каждой пары столбцов: вверх или вниз.
      ctx.font = `500 ${Math.max(11, g.cell * 0.85)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let up = true;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) {
          ctx.fillStyle = MUTED;
          ctx.fillText('×', g.ox + 6.5 * g.cell, g.oy + (size + 1.1) * g.cell);
          right = 5;
        }
        const x = g.ox + right * g.cell;
        const y = up ? g.oy + (size + 1.1) * g.cell : g.oy - 1.1 * g.cell;
        const a = g.cell * 0.55;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const d = up ? -1 : 1;
        ctx.moveTo(x, y - d * a); ctx.lineTo(x, y + d * a);
        ctx.moveTo(x - a * 0.6, y + d * a * 0.35); ctx.lineTo(x, y + d * a); ctx.lineTo(x + a * 0.6, y + d * a * 0.35);
        ctx.stroke();
        up = !up;
      }

      // Бегущие стрелки.
      const gap = 13;
      const shift = reduced ? 4 : (now / 1000) * 9;
      for (let k = shift % gap; k < path.length - 1; k += gap) {
        const i = Math.floor(k);
        const f = k - i;
        const [x0, y0] = center(path[i]);
        const [x1, y1] = center(path[i + 1]);
        // Общее направление берём по столбцу, а не по зигзагу внутри пары.
        const ahead = center(path[Math.min(path.length - 1, i + 2)]);
        const behind = center(path[Math.max(0, i - 1)]);
        const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);
        ctx.save();
        ctx.translate(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
        ctx.rotate(angle);
        const s = Math.max(3.5, g.cell * 0.42);
        ctx.beginPath();
        ctx.moveTo(s, 0); ctx.lineTo(-s * 0.8, -s * 0.8); ctx.lineTo(-s * 0.8, s * 0.8);
        ctx.closePath();
        ctx.fillStyle = modules[path[i]].type === 'data' ? DATA : EC;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = WHITE;
        ctx.stroke();
        ctx.restore();
      }

      // Выбранный символ.
      ctx.font = `600 ${Math.round(g.cell * 0.66)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const part of active.parts) {
        for (const i of part) {
          const m = modules[i];
          fillCell(ctx, g, m.row, m.col, m.raw ? active.color : mix(WHITE, active.color, 0.18));
          if (g.cell >= 9) {
            ctx.fillStyle = m.raw ? WHITE : INK;
            ctx.fillText(String(m.raw), g.ox + (m.col + 0.5) * g.cell, g.oy + (m.row + 0.54) * g.cell);
          }
        }
        strokeGroup(ctx, g, size, part, INK, Math.max(1.5, g.cell * 0.12));
      }
    },
    [qr, active, reduced],
  );

  const isChar = active.key.startsWith('c');
  const owners = [...new Set(active.parts.flat().map((i) => qr.modules[i].byteIndex + 1))];

  const n = qr.blocks.length;
  let explain: string;
  if (!detail) {
    if (isChar && n > 1) {
      explain = t(
        `Длинный текст поделён на ${n} части, и их байты уложены вперемешку. Так одно пятно не съедает целое слово. Поэтому знак может оказаться разорван на куски.`,
        `Long text is split into ${n} parts, and their bytes are shuffled together. That way one stain does not swallow a whole word. It also means a character can end up in pieces.`,
      );
    } else if (isChar) {
      explain = t(
        'Обычно знак занимает прямоугольник 2×4 клетки. Форма меняется там, где змейка разворачивается или обходит ориентир.',
        'A character usually takes a 2×4 block of cells. The shape changes where the snake turns around or goes past a landmark.',
      );
    } else if (active.key === 'ec') {
      explain = t(
        'Запас занимает зелёную часть маршрута, сразу после текста. Букв в нём нет, только вычисленные числа. Зачем они нужны, показано в разделе 05.',
        'The spare bytes take the green part of the route, right after the text. There are no letters in them, only calculated numbers. Section 05 shows what they are for.',
      );
    } else if (active.key === 'pad') {
      explain = t(
        'Текст короче, чем место под него. Остаток заполняют двумя чередующимися байтами, смысла в них нет.',
        'The text is shorter than the space set aside for it. The rest is filled with two alternating bytes that mean nothing.',
      );
    } else {
      explain = t(
        'Служебная пометка: по ней сканер понимает, что именно он читает и где остановиться.',
        'A service note: it tells the scanner what it is reading and where to stop.',
      );
    }
  } else if (isChar) {
    const where = owners.join(', ');
    explain =
      t(
        `Заголовок занял 12 бит, поэтому каждая буква сдвинута на полбайта и лежит на стыке кодовых слов (${where}). `,
        `The header took 12 bits, so every letter is shifted by half a byte and straddles two codewords (${where}). `,
      ) +
      (n > 1
        ? t(`Слова ${n} блоков чередуются, и половины буквы могут оказаться в разных концах кода.`, `The codewords of ${n} blocks are interleaved, so the halves of a letter can land at opposite ends of the code.`)
        : t('Её фигура из 8 модулей меняется там, где змейка разворачивается или обходит служебный узел.', 'Its 8-module shape changes where the snake turns around or goes past a function pattern.'));
  } else if (active.key === 'ec') {
    explain = t(
      'Зелёная часть маршрута начинается сразу после данных. Исходных букв в ней нет: только числа, вычисленные из них.',
      'The green part of the route starts right after the data. It holds none of the original letters, only numbers calculated from them.',
    );
  } else if (active.key === 'pad') {
    explain = t(
      'Свободное место нельзя оставить пустым: байты 0xEC и 0x11 чередуются, пока данные не заполнят отведённый объём.',
      'Free space cannot be left empty: bytes 0xEC and 0x11 alternate until the data capacity is full.',
    );
  } else {
    explain = t(
      'Служебная запись, без которой сканер не узнает, как читать биты и где остановиться.',
      'Service data the scanner needs in order to know how to read the bits and where to stop.',
    );
  }

  return (
    <Chapter
      id="snake"
      number="03"
      title={t('Как биты текут змейкой', 'How the bits snake through the code')}
      note={t('Укладка данных', 'Laying out the data')}
      lead={t(
        'Байты укладывают клетка за клеткой, начиная с правого нижнего угла: полосой в две клетки вверх, следующей полосой вниз, и так до левого края. «Глаза» и другие ориентиры змейка обходит. Сканер знает этот маршрут и читает клетки в том же порядке.',
        'The bytes are laid down cell by cell from the bottom right corner: up in a strip two cells wide, down in the next strip, and so on to the left edge. The snake goes around the corner eyes and the other landmarks. The scanner knows this route and reads the cells in the same order.',
      )}
      deep={t(
        'Внутри полосы бит ложится сначала вправо, потом влево, а вертикальную синхронизацию в столбце 6 змейка перешагивает целиком. Перед текстом идёт заголовок: 4 бита режима и 8 бит длины.',
        'Within a strip a bit goes to the right cell first, then to the left one, and the snake skips the vertical timing pattern in column 6 entirely. A header comes before the text: 4 mode bits and 8 length bits.',
      )}
      aside={
        <div>
          <h3 className="text-[20px] leading-tight font-semibold">{active.title}</h3>
          <div className="mt-3 grid gap-3">
            {active.parts.slice(0, 4).map((part, k) => (
              <div key={k}>
                <div className="grid border border-ink bg-white font-mono text-[18px]" style={{ gridTemplateColumns: `repeat(${part.length}, minmax(0, 1fr))`, maxWidth: part.length * 48 }}>
                  {part.map((i, b) => (
                    <span
                      key={i}
                      className="border-l border-rule py-1.5 text-center first:border-l-0"
                      style={qr.modules[i].raw ? { background: active.color, color: WHITE } : undefined}
                      title={t(`разряд ${part.length - 1 - b}`, `bit ${part.length - 1 - b}`)}
                    >
                      {qr.modules[i].raw}
                    </span>
                  ))}
                </div>
                <p className="mt-1 font-mono text-[14px] text-muted">
                  {!detail && part.length === 8 && t(`это число ${byteOf(qr, part)}`, `the number ${byteOf(qr, part)}`)}
                  {detail && `${part.length === 8 ? `${hex(byteOf(qr, part))} = ${byteOf(qr, part)}, ` : t('4 бита, ', '4 bits, ')}${t('шаги', 'steps')} ${steps(qr, part, t)}`}
                </p>
              </div>
            ))}
            {active.parts.length > 4 && <p className="font-mono text-[14px] text-muted">{t('и ещё', 'and')} {bytes(active.parts.length - 4, t)}{t('', ' more')}</p>}
          </div>
          <p className="mt-4 text-[16px] leading-relaxed">
            {explain}
          </p>
          <BlockXor qr={qr} cells={active.parts.length > 2 ? active.parts[0] : active.parts.flat()} color={active.color} />
        </div>
      }
    >
      <Canvas
        draw={draw}
        animate
        label={t(`Маршрут змейки по матрице ${qr.size}×${qr.size}, выделено: ${active.title}`, `Route of the snake across the ${qr.size}×${qr.size} grid, highlighted: ${active.title}`)}
        className="mx-auto block aspect-square w-full max-w-[max(20rem,min(48rem,calc(100svh-13.5rem)))] border border-rule bg-white"
      />

      <div className="mt-4 flex max-h-52 flex-wrap gap-1 overflow-y-auto" onPointerLeave={() => setHover(null)} role="group" aria-label={t('Закодированные символы', 'Encoded characters')}>
        {tokens.map((t) => {
          const on = t === active;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={t.key === pinned}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(t.key)}
              onFocus={() => setHover(t.key)}
              onBlur={() => setHover(null)}
              onClick={() => { setPinned(t.key); setHover(null); }}
              className="grid min-h-14 min-w-10 content-center justify-items-center border px-2 py-1 leading-tight"
              style={{ borderColor: t.color, background: on ? t.color : WHITE, color: on ? WHITE : INK }}
            >
              <span className={t.wide ? 'text-[15px]' : 'font-mono text-[20px] font-medium'}>{t.face}</span>
              <span className="font-mono text-[13px] opacity-80">{t.sub || t.parts.map((p) => (detail ? byteOf(qr, p).toString(16).toUpperCase().padStart(2, '0') : byteOf(qr, p))).join(' ')}</span>
            </button>
          );
        })}
      </div>
    </Chapter>
  );
}
