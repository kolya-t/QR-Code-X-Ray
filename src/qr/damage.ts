/**
 * Повреждения живут на сетке модулей вместе с тихой зоной: сторона = size + 8.
 * Одна ячейка — одна операция. Сканер, счётчик кодовых слов и холст читают
 * одну и ту же сетку, поэтому показанное всегда равно проверенному.
 */
import type { Text } from '../lib/lang';
import { formatPositions, formatString, EC_LEVELS, QUIET_ZONE, type QrCode } from './encoder';

export const enum Op {
  None = 0,
  White = 1,
  Black = 2,
  Invert = 3,
}

export interface DamageLayer {
  side: number;
  cells: Uint8Array;
}

export const sideOf = (size: number) => size + QUIET_ZONE * 2;

export const emptyDamage = (size: number): DamageLayer => {
  const side = sideOf(size);
  return { side, cells: new Uint8Array(side * side) };
};

export const isClean = (d: DamageLayer) => d.cells.every((v) => v === 0);

/** Матрица символа в рамке тихой зоны. */
export function frameMatrix(matrix: Uint8Array, size: number): Uint8Array {
  const side = sideOf(size);
  const out = new Uint8Array(side * side);
  for (let r = 0; r < size; r++) {
    out.set(matrix.subarray(r * size, (r + 1) * size), (r + QUIET_ZONE) * side + QUIET_ZONE);
  }
  return out;
}

export function applyDamage(framed: Uint8Array, damage: DamageLayer): Uint8Array {
  const out = framed.slice();
  damage.cells.forEach((op, i) => {
    if (op === Op.White) out[i] = 0;
    else if (op === Op.Black) out[i] = 1;
    else if (op === Op.Invert) out[i] ^= 1;
  });
  return out;
}

/** Переносит повреждения на символ другого размера с сохранением относительных координат. */
export function resampleDamage(d: DamageLayer, size: number): DamageLayer {
  const side = sideOf(size);
  if (d.side === side) return d;
  const oldSize = d.side - QUIET_ZONE * 2;
  const back = (v: number) => {
    const m = v - QUIET_ZONE;
    if (m < 0) return v;
    if (m >= size) return m - size + oldSize + QUIET_ZONE;
    return Math.min(oldSize - 1, Math.floor(((m + 0.5) * oldSize) / size)) + QUIET_ZONE;
  };
  const cells = new Uint8Array(side * side);
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) cells[r * side + c] = d.cells[back(r) * d.side + back(c)];
  }
  return { side, cells };
}

/** Закрашивает круг кисти. Координаты в модулях, дробные, от угла тихой зоны. */
export function paintDisc(d: DamageLayer, x: number, y: number, diameter: number, op: Op, touched?: Set<number>) {
  const radius = diameter / 2;
  const { side, cells } = d;
  for (let r = Math.max(0, Math.floor(y - radius)); r <= Math.min(side - 1, Math.floor(y + radius)); r++) {
    for (let c = Math.max(0, Math.floor(x - radius)); c <= Math.min(side - 1, Math.floor(x + radius)); c++) {
      const under = Math.floor(x) === c && Math.floor(y) === r;
      if (!under && Math.hypot(c + 0.5 - x, r + 0.5 - y) > radius) continue;
      const i = r * side + c;
      if (op === Op.Invert) {
        // За один мазок модуль переворачивается один раз, иначе кисть мерцает.
        if (touched?.has(i)) continue;
        touched?.add(i);
        cells[i] = invertOp(cells[i]);
      } else cells[i] = op;
    }
  }
}

const invertOp = (op: number): Op =>
  op === Op.None ? Op.Invert : op === Op.Invert ? Op.None : op === Op.White ? Op.Black : Op.White;

function fillRect(d: DamageLayer, row: number, col: number, height: number, width: number, op: Op) {
  for (let r = row; r < row + height; r++) {
    for (let c = col; c < col + width; c++) d.cells[(r + QUIET_ZONE) * d.side + c + QUIET_ZONE] = op;
  }
}

/* ------------------------------------------------------------------ */
/* Готовые атаки                                                       */
/* ------------------------------------------------------------------ */

function centerRect(size: number, height: number, width: number, base = emptyDamage(size)): DamageLayer {
  const d: DamageLayer = { side: base.side, cells: base.cells.slice() };
  fillRect(d, (size - height) / 2, (size - width) / 2, height, width, Op.White);
  return d;
}

/**
 * Белый вырез по центру: прямоугольник (почти квадрат), который портит долю
 * кодовых слов, самую близкую к share. Запас уровня коррекции измеряется
 * именно в кодовых словах, а не в площади.
 *
 * Если уровень в сумме выдерживает share, вырез не должен переполнить и ни один
 * отдельный блок: пятно ложится на блоки неравномерно, а запас у каждого свой.
 */
export function cutCenter(qr: QrCode, share = 0.25): { damage: DamageLayer; width: number; height: number; bad: number } {
  const total = qr.codewords.length;
  const affordable = qr.blocks.reduce((a, b) => a + b.correctable, 0) >= share * total;
  const fits = (bad: Set<number>) => {
    if (!affordable) return true;
    const perBlock = qr.blocks.map(() => 0);
    bad.forEach((i) => perBlock[qr.codewords[i].block]++);
    return perBlock.every((n, i) => n <= qr.blocks[i].correctable);
  };
  let best = { damage: centerRect(qr.size, 1, 1), width: 1, height: 1, bad: 1 };
  // Дальше size − 14 вырез задел бы сами «глаза».
  for (let e = 3; e < qr.size - 14; e += 2) {
    for (const [height, width] of [[e - 2, e], [e, e]]) {
      const damage = centerRect(qr.size, height, width);
      const bad = damagedCodewords(qr, damage);
      const closer = Math.abs(bad.size - share * total) < Math.abs(best.bad - share * total);
      if (closer && fits(bad)) best = { damage, width, height, bad: bad.size };
    }
  }
  return best;
}

/** Штамп логотипа для главного стенда: одинаковая доля стороны при любом уровне. */
export const stampEdge = (size: number) => 2 * Math.round((size * 0.26 - 1) / 2) + 1;
export const stampLogo = (size: number, base?: DamageLayer) => centerRect(size, stampEdge(size), stampEdge(size), base);

export function paintFinder(size: number, finderId: 0 | 1 | 2, op = Op.Black): DamageLayer {
  const d = emptyDamage(size);
  fillRect(d, finderId === 2 ? size - 7 : 0, finderId === 1 ? size - 7 : 0, 7, 7, op);
  return d;
}

export function wipeFormat(size: number, copies: readonly (0 | 1)[]): DamageLayer {
  const d = emptyDamage(size);
  const positions = formatPositions(size);
  for (const copy of copies) for (const [r, c] of positions[copy]) fillRect(d, r, c, 1, 1, Op.White);
  return d;
}

export function fillQuietZone(size: number): DamageLayer {
  const d = emptyDamage(size);
  d.cells.fill(Op.Black);
  fillRect(d, 0, 0, size, size, Op.None);
  return d;
}

/* ------------------------------------------------------------------ */
/* Диагностика                                                         */
/* ------------------------------------------------------------------ */

/** Кодовые слова, в которых хотя бы один бит читается неверно. */
export function damagedCodewords(qr: QrCode, damage: DamageLayer): Set<number> {
  const framed = frameMatrix(qr.matrix, qr.size);
  const seen = applyDamage(framed, damage);
  return wrongCodewords(qr, framed, seen);
}

function wrongCodewords(qr: QrCode, framed: Uint8Array, seen: Uint8Array): Set<number> {
  const side = sideOf(qr.size);
  const bad = new Set<number>();
  for (const m of qr.modules) {
    if (m.byteIndex < 0) continue;
    const i = (m.row + QUIET_ZONE) * side + m.col + QUIET_ZONE;
    if (framed[i] !== seen[i]) bad.add(m.byteIndex);
  }
  return bad;
}

export interface Diagnosis {
  /** Модулей, цвет которых изменился. */
  flippedModules: number;
  /** Модулей, по которым прошла кисть, но цвет случайно совпал. */
  harmlessModules: number;
  badCodewords: Set<number>;
  badData: number;
  badEc: number;
  perBlock: { bad: number; limit: number }[];
  correctable: number;
  /** Причины отказа, самая вероятная — первой. */
  causes: Cause[];
}

/** Одна причина обычными словами и терминами стандарта, каждая по-русски и по-английски. */
export interface Cause {
  plain: Text;
  full: Text;
}

const FINDER_NAMES: Text[] = [
  { ru: 'левый верхний', en: 'top-left' },
  { ru: 'правый верхний', en: 'top-right' },
  { ru: 'левый нижний', en: 'bottom-left' },
];
const names = (ids: number[], lang: keyof Text) => ids.map((id) => FINDER_NAMES[id][lang]).join(', ');

const popcount = (x: number) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};

const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
};

/** Держит ли поисковый квадрат пропорцию 1:1:3:1:1 на трёх строках и трёх столбцах ядра. */
function finderIntact(at: (r: number, c: number) => number, size: number, id: number): boolean {
  const r0 = id === 2 ? size - 7 : 0;
  const c0 = id === 1 ? size - 7 : 0;
  const pattern = [0, 1, 0, 1, 1, 1, 0, 1, 0];
  let good = 0;
  for (let k = 2; k <= 4; k++) {
    if (pattern.every((v, i) => at(r0 + k, c0 - 1 + i) === v)) good++;
    if (pattern.every((v, i) => at(r0 - 1 + i, c0 + k) === v)) good++;
  }
  return good >= 4;
}

export function diagnose(qr: QrCode, damage: DamageLayer): Diagnosis {
  const { size } = qr;
  const side = sideOf(size);
  const framed = frameMatrix(qr.matrix, size);
  const seen = applyDamage(framed, damage);
  const at = (r: number, c: number) => seen[(r + QUIET_ZONE) * side + c + QUIET_ZONE];

  let flippedModules = 0;
  let harmlessModules = 0;
  damage.cells.forEach((op, i) => {
    if (!op) return;
    if (framed[i] !== seen[i]) flippedModules++;
    else harmlessModules++;
  });

  const badCodewords = wrongCodewords(qr, framed, seen);
  const perBlock = qr.blocks.map((b) => ({ bad: 0, limit: b.correctable }));
  let badData = 0;
  let badEc = 0;
  for (const i of badCodewords) {
    const cw = qr.codewords[i];
    perBlock[cw.block].bad++;
    if (cw.kind === 'data') badData++;
    else badEc++;
  }

  const causes: Cause[] = [];
  /** Порядок: обычными словами (ru, en), затем терминами стандарта (ru, en). */
  const add = (ru: string, en: string, fullRu: string, fullEn: string) => causes.push({ plain: { ru, en }, full: { ru: fullRu, en: fullEn } });

  // Тихая зона: насколько залито кольцо шириной 4 модуля.
  let quietDark = 0;
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const inside = r >= QUIET_ZONE && c >= QUIET_ZONE && r < side - QUIET_ZONE && c < side - QUIET_ZONE;
      if (!inside && seen[r * side + c]) quietDark++;
    }
  }
  const quietShare = quietDark / (side * side - size * size);
  if (quietShare > 0.5) {
    add(
      'Вокруг кода нет белой рамки: «глаза» слились с фоном, и камера их не находит.',
      'There is no white margin around the code: the corner eyes blend into the background, and the camera cannot find them.',
      'Нет тихой зоны: рамки глаз слились с фоном, и пропорция 1:1:3:1:1 нигде не находится.',
      'No quiet zone: the finder frames merge with the background, so the 1:1:3:1:1 ratio is nowhere to be found.',
    );
  }

  const broken = [0, 1, 2].filter((id) => !finderIntact(at, size, id));
  if (broken.length > 0 && quietShare <= 0.5) {
    const one = broken.length === 1;
    const ru = names(broken, 'ru');
    const en = names(broken, 'en');
    add(
      one
        ? `Испорчен ${ru} «глаз»: без него камера не понимает, где код и как он повёрнут.`
        : `Испорчены «глаза» (${ru}): камера не понимает, где код и как он повёрнут.`,
      one
        ? `The ${en} corner eye is ruined: without it the camera cannot tell where the code is or which way it is turned.`
        : `Corner eyes are ruined (${en}): the camera cannot tell where the code is or which way it is turned.`,
      one
        ? `Сломан ${ru} поисковый квадрат: камера не находит третью опорную точку и не может восстановить геометрию.`
        : `Сломаны поисковые квадраты (${ru}): у камеры нет опорных точек.`,
      one
        ? `The ${en} finder pattern is broken: the camera is missing its third reference point and cannot recover the geometry.`
        : `Finder patterns are broken (${en}): the camera has no reference points.`,
    );
  }

  // Формат: каждая копия читается, если ближайшая из 32 строк не дальше 3 бит и верна.
  const copies = formatPositions(size).map((copy) =>
    copy.reduce((acc, [r, c], bit) => acc | (at(r, c) << bit), 0),
  );
  const distances = copies.map((bits) => popcount(bits ^ qr.formatBits));
  if (distances.every((d) => d > 3)) {
    add(
      'Стёрты обе копии служебной записи: сканер не знает, какая маска наложена на код.',
      'Both copies of the format note are gone: the scanner does not know which mask was applied.',
      `Уничтожены обе копии строки формата (${distances.join(' и ')} неверных бит из 15, BCH чинит 3): неизвестны ни маска, ни уровень коррекции.`,
      `Both copies of the format string are destroyed (${distances.join(' and ')} wrong bits out of 15, BCH fixes 3): neither the mask nor the correction level is known.`,
    );
  } else if (distances.some((d) => d > 3)) {
    const other = copies.find((_, i) => distances[i] > 3)!;
    const clash = EC_LEVELS.some((l) =>
      [0, 1, 2, 3, 4, 5, 6, 7].some((m) => popcount(formatString(l, m) ^ other) === 0),
    );
    if (clash) {
      add(
        'Служебная запись исказилась и указывает на другую маску.',
        'The format note got garbled and now points to a different mask.',
        'Одна копия формата превратилась в другую допустимую строку: декодер берёт неверную маску.',
        'One copy of the format string turned into another valid string: the decoder picks the wrong mask.',
      );
    }
  }

  const over = perBlock.map((b, i) => ({ ...b, i })).filter((b) => b.bad > b.limit);
  if (over.length > 0) {
    const worst = over.reduce((a, b) => (b.bad - b.limit > a.bad - a.limit ? b : a));
    const single = qr.blocks.length === 1;
    const { bad, limit } = worst;
    const part = `${worst.i + 1}`;
    const total = qr.blocks.length;
    const lost = `испорчено ${bad} ${plural(bad, 'байт', 'байта', 'байт')}, а запаса хватает на ${limit}`;
    const lostWords = `испорчено ${bad} ${plural(bad, 'слово', 'слова', 'слов')}, починить можно ${limit}`;
    add(
      single ? `Потеряно слишком много: ${lost}.` : `Потеряно слишком много: в части ${part} из ${total} ${lost}. Соседние части помочь не могут.`,
      single
        ? `Too much is lost: ${bad} bytes are damaged, and the spare bytes cover ${limit}.`
        : `Too much is lost: ${bad} bytes are damaged in part ${part} of ${total}, and its spare bytes cover ${limit}. The other parts cannot help.`,
      single ? `Превышен запас Рида — Соломона: ${lostWords}.` : `Переполнен блок ${part} из ${total}: ${lostWords}. Запас соседних блоков ему не поможет.`,
      single
        ? `Beyond Reed–Solomon capacity: ${bad} codewords are damaged, ${limit} can be fixed.`
        : `Block ${part} of ${total} is over its limit: ${bad} codewords are damaged, ${limit} can be fixed. Spare capacity in other blocks does not help.`,
    );
  }

  // Задетые, но не уничтоженные узлы. Сами по себе отказа не гарантируют,
  // поэтому стоят последними и показываются, только если декодер не справился.
  let alignment = 0;
  const edges = [0, 0, 0];
  for (const m of qr.modules) {
    if (at(m.row, m.col) === m.value) continue;
    if (m.type === 'alignment') alignment++;
    else if (m.finderId >= 0) edges[m.finderId]++;
  }
  if (alignment > 0) {
    add(
      'Задет малый квадрат внизу справа: по нему сканер выравнивает сетку, и теперь она съезжает.',
      'The small square at the bottom right is damaged: the scanner aligns the grid by it, and now the grid slips.',
      `Повреждён выравнивающий узел (${alignment} ${plural(alignment, 'модуль', 'модуля', 'модулей')} из 25): декодер принимает за него соседний узор, и сетка перекашивается.`,
      `The alignment pattern is damaged (${alignment} of 25 modules): the decoder mistakes a nearby pattern for it, and the grid skews.`,
    );
  }
  const worn = [0, 1, 2].filter((id) => edges[id] > 0 && !broken.includes(id));
  if (worn.length > 0) {
    add(
      `Задет край «глаза» (${names(worn, 'ru')}): камера определяет его место неточно.`,
      `The edge of a corner eye is damaged (${names(worn, 'en')}): the camera misjudges its position.`,
      `Задета рамка или белый разделитель «глаза» (${names(worn, 'ru')}): пропорция 1:1:3:1:1 местами сбита, и декодер теряет опорную точку.`,
      `The frame or the separator of a finder pattern is damaged (${names(worn, 'en')}): the 1:1:3:1:1 ratio is off in places, and the decoder loses a reference point.`,
    );
  }

  return {
    flippedModules,
    harmlessModules,
    badCodewords,
    badData,
    badEc,
    perBlock,
    correctable: perBlock.reduce((a, b) => a + b.limit, 0),
    causes,
  };
}
