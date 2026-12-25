/** Английская версия не должна содержать кириллицы, а обе — пустых мест и undefined. */
import { diagnose, emptyDamage, Op, stampLogo, type DamageLayer } from '../src/qr/damage';
import { EC_LEVELS, encodeQr } from '../src/qr/encoder';
import { describeModule } from '../src/lib/describe';
import { TRANSLATE } from '../src/lib/lang';
import { bytes, cells, words } from '../src/lib/words';

let checks = 0;
const errors = new Set<string>();
function check(text: string, lang: 'ru' | 'en' | 'any', where: string) {
  checks++;
  if (!text || /undefined|NaN|\[object/.test(text)) errors.add(`${where}: пустой или сломанный текст «${text}»`);
  if (lang === 'en' && /[а-яё]/i.test(text)) errors.add(`${where}: кириллица в английском «${text}»`);
  if (lang === 'ru' && !/[а-яё]/i.test(text)) errors.add(`${where}: нет русского текста «${text}»`);
}

const texts = ['A', 'HELLO QR', 'https://example.com/demo', 'Crème brûlée', '☕ 5€', 'x'.repeat(40)];
for (const text of texts) {
  for (const level of EC_LEVELS) {
    const qr = encodeQr(text, level);
    for (const lang of ['ru', 'en'] as const) {
      qr.modules.forEach((m, i) => {
        const d = describeModule(qr, i, TRANSLATE[lang]);
        check(d.title, lang, `${text}/${level}/${m.type}/заголовок`);
        check(d.text, lang, `${text}/${level}/${m.type}/текст`);
        check(`${d.term}. ${d.deep}`, lang, `${text}/${level}/${m.type}/для инженера`);
        check(d.term, lang === 'en' ? 'en' : 'any', `${text}/${level}/${m.type}/термин`);
      });
      for (const n of [0, 1, 2, 5, 11, 21, 44]) {
        for (const f of [bytes, cells, words]) check(f(n, TRANSLATE[lang]), lang, f.name);
      }
    }
    // Закрашиваем каждый квадрат 5×5: так срабатывают все причины отказа.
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
    for (const layer of layers) {
      for (const cause of diagnose(qr, layer).causes) {
        for (const lang of ['ru', 'en'] as const) {
          check(cause.plain[lang], lang, 'причина');
          check(cause.deep[lang], lang, 'причина для инженера');
        }
      }
    }
  }
}

if (errors.size) {
  console.error([...errors].slice(0, 20).join('\n'));
  console.error(`Ошибок: ${errors.size}`);
  process.exit(1);
}
console.log(`Тексты на двух языках: ${checks} проверок, ошибок нет`);
