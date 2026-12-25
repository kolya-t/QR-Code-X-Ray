import type { Text } from '../lib/lang';

/** Where the facts on the page come from, in the order they appear on it. The number of a source is its place here. */
interface Source {
  title: string | Text;
  by: Text;
  /** A page may exist in both languages. */
  url: string | Text;
  /** What it confirms. */
  proves: Text;
}

const ZXING = 'https://github.com/zxing-cpp/zxing-cpp/blob/16f1d281f280700abb73ea14b16f6af197a98a09/core/src';
const THONKY = 'https://www.thonky.com/qr-code-tutorial';
const both = (name: string): Text => ({ ru: name, en: name });

export const SOURCES = {
  levels: {
    title: 'Error correction feature', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/about/error_correction.html',
    proves: { ru: 'уровни защиты и сколько кода они вернут', en: 'the levels and how much of the code they restore' },
  },
  checkDigit: {
    title: 'How to calculate a check digit manually', by: both('GS1'),
    url: 'https://www.gs1.org/services/how-calculate-check-digit-manually',
    proves: { ru: 'контрольная цифра штрихкода', en: 'the check digit of a barcode' },
  },
  ean: {
    title: 'International Article Number', by: { ru: 'Википедия', en: 'Wikipedia' },
    url: 'https://en.wikipedia.org/wiki/International_Article_Number',
    proves: { ru: 'как цифры превращаются в полоски', en: 'how digits turn into bars' },
  },
  firstScan: {
    title: 'GS1 historical timeline', by: both('GS1'),
    url: 'https://support.gs1.org/support/solutions/articles/43000734073-gs1-historical-timeline',
    proves: { ru: 'первая покупка по штрихкоду, 1974 год', en: 'the first purchase with a barcode, 1974' },
  },
  capacity: {
    title: 'Information capacity: versions 31–40', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/about/versionPage/versionPage31_40.html',
    proves: { ru: 'размеры кодов и сколько в них влезает', en: 'code sizes and how much they hold' },
  },
  history: {
    title: 'History of QR Code', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/history/',
    proves: { ru: 'кто, когда и зачем придумал QR-код', en: 'who created the QR code, when and why' },
  },
  dataMatrix: {
    title: 'Data Matrix', by: { ru: 'Википедия', en: 'Wikipedia' },
    url: 'https://en.wikipedia.org/wiki/Data_Matrix',
    proves: { ru: 'как устроен Data Matrix и его рамка', en: 'how Data Matrix and its border work' },
  },
  tracking: {
    title: { ru: 'Честный знак', en: 'Russia introduces national product labelling' }, by: { ru: 'ЦРПТ, оператор системы', en: 'Gowling WLG' },
    url: { ru: 'https://честныйзнак.рф/o-chestnom-znake/', en: 'https://gowlingwlg.com/en-gb/insights-resources/articles/2021/russia-introduces-national-product-labelling' },
    proves: { ru: 'маркировка товаров в России', en: 'how goods are tracked in Russia' },
  },
  dmSizes: {
    title: 'Version.java', by: both('ZXing'),
    url: 'https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/datamatrix/decoder/Version.java',
    proves: { ru: 'Data Matrix 14×14: 8 байт данных и 10 запасных', en: 'Data Matrix 14×14: 8 data and 10 spare bytes' },
  },
  fields: {
    title: 'GenericGF.java', by: both('ZXing'),
    url: 'https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/common/reedsolomon/GenericGF.java',
    proves: { ru: 'полиномы 0x11D и 0x12D', en: 'the polynomials 0x11D and 0x12D' },
  },
  utf8: {
    title: 'RFC 3629: UTF-8', by: both('IETF'),
    url: 'https://www.rfc-editor.org/rfc/rfc3629.html',
    proves: { ru: 'как знаки записаны байтами', en: 'how characters are written as bytes' },
  },
  route: {
    title: 'How to read QR symbols without your mobile telephone', by: { ru: 'Американское математическое общество', en: 'American Mathematical Society' },
    url: 'https://www.ams.org/publicoutreach/feature-column/fc-2013-02',
    proves: { ru: 'маршрут змейки', en: 'the route of the snake' },
  },
  placement: {
    title: 'Module placement in matrix', by: both('Thonky'),
    url: `${THONKY}/module-placement-matrix`,
    proves: { ru: 'где стоят «глаза» и другие ориентиры', en: 'where the eyes and the other landmarks go' },
  },
  encoding: {
    title: 'Data encoding', by: both('Thonky'),
    url: `${THONKY}/data-encoding`,
    proves: { ru: 'заголовок, конец текста и заполнение', en: 'the header, the terminator and the padding' },
  },
  masking: {
    title: 'Data masking', by: both('Thonky'),
    url: `${THONKY}/data-masking`,
    proves: { ru: 'восемь масок и штрафные баллы', en: 'the eight masks and the penalty points' },
  },
  format: {
    title: 'Format and version information', by: both('Thonky'),
    url: `${THONKY}/format-version-information`,
    proves: { ru: 'служебная запись и её маска 0x5412', en: 'the format note and its mask 0x5412' },
  },
  parity: {
    title: 'Error correction coding', by: both('Thonky'),
    url: `${THONKY}/error-correction-coding`,
    proves: { ru: 'как считают запасные байты', en: 'how the spare bytes are calculated' },
  },
  curve: {
    title: 'Reed–Solomon error correction', by: { ru: 'Википедия', en: 'Wikipedia' },
    url: 'https://en.wikipedia.org/wiki/Reed%E2%80%93Solomon_error_correction',
    proves: { ru: 'лишние точки на кривой возвращают потерянные', en: 'extra points on a curve bring lost ones back' },
  },
  raid: {
    title: 'The mathematics of RAID-6', by: both('H. Peter Anvin'),
    url: 'https://www.kernel.org/pub/linux/kernel/people/hpa/raid6.pdf',
    proves: { ru: 'та же математика в дисках', en: 'the same math in disk arrays' },
  },
  voyager: {
    title: 'Empowering digital communications', by: both('MIT Lincoln Laboratory'),
    url: 'https://www.ll.mit.edu/impact/empowering-digital-communications',
    proves: { ru: 'коды Рида — Соломона на «Вояджере»', en: 'Reed–Solomon codes on Voyager' },
  },
  shamir: {
    title: 'How to share a secret', by: both('Adi Shamir, 1979'),
    url: 'https://courses.csail.mit.edu/6.857/2017/files-2017/shamir.pdf',
    proves: { ru: 'секрет, спрятанный в кривой', en: 'a secret hidden in a curve' },
  },
  wallets: {
    title: 'SLIP-0039: Shamir’s secret-sharing for mnemonic codes', by: both('SatoshiLabs'),
    url: 'https://github.com/satoshilabs/slips/blob/master/slip-0039.md',
    proves: { ru: 'схема Шамира в криптокошельке', en: 'Shamir’s scheme in a crypto wallet' },
  },
  bch: {
    title: 'BCH code', by: { ru: 'Википедия', en: 'Wikipedia' },
    url: 'https://en.wikipedia.org/wiki/BCH_code',
    proves: { ru: 'защита служебной записи: до 3 ошибок', en: 'how the format note survives up to 3 errors' },
  },
  margin: {
    title: 'Point for determining the code area', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/howto/code.html',
    proves: { ru: 'белое поле в 4 клетки', en: 'the white margin of 4 cells' },
  },
  brightness: {
    title: 'ImageView.h', by: both('ZXing-C++'),
    url: `${ZXING}/ImageView.h#L41-L47`,
    proves: { ru: 'как цвет превращается в яркость', en: 'how color turns into brightness' },
  },
  threshold: {
    title: 'HybridBinarizer.cpp', by: both('ZXing-C++'),
    url: `${ZXING}/HybridBinarizer.cpp#L191-L193`,
    proves: { ru: 'свой порог для каждого участка', en: 'a separate threshold for each region' },
  },
  sampling: {
    title: 'GridSampler.cpp', by: both('ZXing-C++'),
    url: `${ZXING}/GridSampler.cpp#L45-L68`,
    proves: { ru: 'сканер смотрит на центры клеток', en: 'the scanner looks at the centers of cells' },
  },
  inverted: {
    title: 'DecodeHintType', by: both('ZXing'),
    url: 'https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/DecodeHintType.java',
    proves: { ru: 'чтение негатива включают отдельно', en: 'reading a negative is a separate option' },
  },
  redLight: {
    title: 'FAQ', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/faq.html',
    proves: { ru: 'красный код и сканер с красным светом', en: 'a red code and a scanner with a red light' },
  },
  split: {
    title: 'Structured append', by: both('DENSO WAVE'),
    url: 'https://www.qrcode.com/en/about/featurePage/featurePage6.html',
    proves: { ru: 'одно сообщение в 16 кодах', en: 'one message split across 16 codes' },
  },
  mp3: {
    title: 'LAME manual', by: both('LAME'),
    url: 'https://github.com/rbrito/lame/blob/af984672a95bb0eedc9f3193604e269c97cca162/doc/html/detailed.html#L283-L294',
    proves: { ru: 'MP3 от 8 кбит/с, обычно 128', en: 'MP3 from 8 kbit/s, 128 by default' },
  },
  contents: {
    title: 'Barcode contents', by: both('ZXing'),
    url: 'https://github.com/zxing/zxing/wiki/Barcode-Contents',
    proves: { ru: 'как записать Wi-Fi, контакт, событие и сообщение', en: 'how to write Wi-Fi, a contact, an event and a message' },
  },
  scam: {
    title: 'Scammers hide harmful links in QR codes', by: { ru: 'Федеральная торговая комиссия США', en: 'US Federal Trade Commission' },
    url: 'https://consumer.ftc.gov/consumer-alerts/2023/12/scammers-hide-harmful-links-qr-codes-steal-your-information',
    proves: { ru: 'почему важно прочитать адрес', en: 'why the address is worth reading' },
  },
  eclipse: {
    title: 'Solar eclipse of August 2, 2027', by: { ru: 'Википедия', en: 'Wikipedia' },
    url: 'https://en.wikipedia.org/wiki/Solar_eclipse_of_August_2,_2027',
    proves: { ru: 'затмение у Луксора', en: 'the eclipse near Luxor' },
  },
  iphone: {
    title: { ru: 'Сканирование QR-кодов с помощью iPhone или iPad', en: 'Scan a QR code with your iPhone or iPad' }, by: both('Apple'),
    url: { ru: 'https://support.apple.com/ru-ru/102680', en: 'https://support.apple.com/en-us/102680' },
    proves: { ru: 'сканер в камере iPhone', en: 'the scanner in the iPhone camera' },
  },
  android: {
    title: 'How do you scan QR codes on Android?', by: both('Google'),
    url: 'https://www.android.com/articles/how-do-you-scan-qr-codes-on-android/',
    proves: { ru: 'сканер в камере Android', en: 'the scanner in the Android camera' },
  },
  mattkc: {
    title: 'Snake in a QR code', by: both('MattKC'),
    url: 'https://mattkc.com/etc/snakeqr/',
    proves: { ru: '«Змейка» для Windows в одном коде', en: 'Snake for Windows in a single code' },
  },
  standard: {
    title: 'ISO/IEC 18004:2024', by: both('ISO'),
    url: 'https://www.iso.org/standard/83389.html',
    proves: { ru: 'сам стандарт QR-кода, полный текст платный', en: 'the QR code standard itself; the full text is paid' },
  },
  zxing: {
    title: 'ZXing-C++', by: both('GitHub'),
    url: 'https://github.com/zxing-cpp/zxing-cpp',
    proves: { ru: 'сканер, который работает на этой странице', en: 'the scanner this page uses' },
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
export const SOURCE_LIST = Object.entries(SOURCES) as [SourceId, Source][];
export const sourceNumber = (id: SourceId) => SOURCE_LIST.findIndex(([k]) => k === id) + 1;
const inBoth = (v: string | Text): Text => (typeof v === 'string' ? both(v) : v);
export const sourceUrl = (id: SourceId) => inBoth((SOURCES[id] as Source).url);
export const sourceTitle = (id: SourceId) => inBoth((SOURCES[id] as Source).title);
