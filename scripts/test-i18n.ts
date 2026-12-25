/** The English version must not contain Cyrillic, and neither may have empty strings or undefined. */
import { diagnose, emptyDamage, Op, stampLogo, type DamageLayer } from '../src/qr/damage';
import { SOURCE_LIST, sourceTitle, sourceUrl } from '../src/data/sources';
import { EC_LEVELS, encodeQr } from '../src/qr/encoder';
import { describeModule } from '../src/lib/describe';
import { TRANSLATE } from '../src/lib/lang';
import { bytes, cells, words } from '../src/lib/words';

let checks = 0;
const errors = new Set<string>();
function check(text: string, lang: 'ru' | 'en' | 'any', where: string) {
  checks++;
  if (!text || /undefined|NaN|\[object/.test(text)) errors.add(`${where}: empty or broken text “${text}”`);
  if (lang === 'en' && /[а-яё]/i.test(text)) errors.add(`${where}: Cyrillic in English “${text}”`);
  if (lang === 'ru' && !/[а-яё]/i.test(text)) errors.add(`${where}: no Russian text in “${text}”`);
}

// The list of sources: texts in both languages and one https address for each.
const addresses = new Set<string>();
for (const [id, s] of SOURCE_LIST) {
  check(s.proves.ru, 'ru', `source ${id}`);
  for (const text of [s.proves.en, s.by.en, sourceTitle(id).en]) check(text, 'en', `source ${id}`);
  const { ru, en } = sourceUrl(id);
  for (const url of [ru, en]) if (!url.startsWith('https://')) errors.add(`source ${id}: bad address ${url}`);
  if (addresses.has(en)) errors.add(`source ${id}: the address is already in the list`);
  addresses.add(en);
}

const texts = ['A', 'HELLO QR', 'https://example.com/demo', 'Crème brûlée', '☕ 5€', 'x'.repeat(40)];
for (const text of texts) {
  for (const level of EC_LEVELS) {
    const qr = encodeQr(text, level);
    for (const lang of ['ru', 'en'] as const) {
      qr.modules.forEach((m, i) => {
        const d = describeModule(qr, i, TRANSLATE[lang]);
        check(d.title, lang, `${text}/${level}/${m.type}/title`);
        check(d.text, lang, `${text}/${level}/${m.type}/text`);
        check(`${d.term}. ${d.deep}`, lang, `${text}/${level}/${m.type}/deep`);
        check(d.term, lang === 'en' ? 'en' : 'any', `${text}/${level}/${m.type}/term`);
      });
      for (const n of [0, 1, 2, 5, 11, 21, 44]) {
        for (const f of [bytes, cells, words]) check(f(n, TRANSLATE[lang]), lang, f.name);
      }
    }
    // Painting every 5×5 square triggers all the failure reasons.
    const layers: DamageLayer[] = [stampLogo(qr.size)];
    const side = emptyDamage(qr.size).side;
    for (const op of [Op.White, Op.Black, Op.Invert]) {
      for (let r = 0; r < side; r += 5) {
        for (let c = 0; c < side; c += 5) {
          const layer = emptyDamage(qr.size);
          for (let y = r; y < Math.min(side, r + 5); y++) for (let x = c; x < Math.min(side, c + 5); x++) layer.cells[y * side + x] = op;
          layers.push(layer);
        }
      }
    }
    const flipped = emptyDamage(qr.size);
    for (const m of qr.modules) flipped.cells[(m.row + 4) * side + m.col + 4] = Op.Invert;
    layers.push(flipped);
    for (const layer of layers) {
      for (const cause of diagnose(qr, layer).causes) {
        for (const lang of ['ru', 'en'] as const) {
          check(cause.plain[lang], lang, 'cause');
          check(cause.deep[lang], lang, 'cause, deep');
        }
      }
    }
  }
}

if (errors.size) {
  console.error([...errors].slice(0, 20).join('\n'));
  console.error(`Errors: ${errors.size}`);
  process.exit(1);
}
console.log(`Texts in two languages: ${checks} checks, no errors`);
