# QR Code X-Ray

**Open the site: https://kolya-t.github.io/QR-Code-X-Ray/**

An interactive look inside a QR code, in English and Russian. Type your own text and the whole page takes that very code apart. An overview comes first, followed by nine short sections that go from the barcode to games stored inside a QR code. Each has something to try: X-ray a cell, build the code step by step, erase a part and see at once whether a real scanner still reads it, and finally read a code by hand.

Built with Vite, React, TypeScript and Tailwind CSS. The QR encoder is written from scratch, and the scanner is [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) compiled to WebAssembly.

```bash
npm install
npm run dev      # development server
npm test         # encoder, texts in both languages, phone codes, scanning with ZXing
npm run build    # type check and build into dist/
```

Every push to `main` is tested, built and published by GitHub Actions (`.github/workflows/pages.yml`).

## Modules

| File | What is inside |
|---|---|
| `src/qr/gf256.ts` | the field GF(256) with the polynomial `0x11D`, generator polynomials, Reed–Solomon bytes |
| `src/qr/encoder.ts` | ISO/IEC 18004 encoder: versions 1–6, byte mode, UTF-8, L/M/Q/H, 8 masks, penalties, BCH, metadata for every module |
| `src/qr/damage.ts` | damage grid that includes the quiet zone, brushes, ready-made attacks, reasons why a code fails |
| `src/qr/scan.ts` | matrix → frame → ZXing-C++ (`zxing-wasm`); the tests and the page share this function |
| `src/qr/binarize.ts` | how ZXing tells dark from light; the curtain of section 07 shows the result |
| `src/qr/ean13.ts` | EAN-13 barcode for comparison: drawing, check digit, reading a row |
| `src/qr/dataMatrix.ts` | 14×14 Data Matrix code for comparison with QR |
| `src/lib/lang.ts`, `words.ts` | the two page languages and plural forms |
| `src/lib/scanner.ts` | loads the scanner and reports when it is ready |
| `src/lib/drawStyled.ts` | the styled code and its “photo” with blur, noise and uneven light |
| `src/lib/usePainting.ts` | the brush of sections 05 and 06: strokes, undo, fingers that scroll |
| `src/lib/` | canvas, symbol drawing, module descriptions, build timeline |
| `src/styles/` | page styles: a palette, a first screen and CSS for each |
| `src/data/sources.ts`, `src/components/Sources.tsx` | sources of the facts: a numbered link after a fact and the list at the end of the page |
| `src/data/` | games stored in QR codes and texts for the phone camera; `scripts/make-game-qr.ts` builds the matrices |
| `src/components/Overview.tsx`, `TextField.tsx` | first screen: the text field, a camera finding the code, its four parts |
| `src/components/SectionNav.tsx` | sticky section bar and the RU / EN switch |
| `src/components/stands/` | what the reader plays with inside the sections: X-ray and build (03), eraser and repair (05) |
| `src/components/chapters/` | sections 01–09: barcode, letters, snake, masks, spare bytes, weak spots, style, limits, reading a code by hand |

## Design decisions

- **English and Russian.** Both versions of a phrase sit side by side in the code: `t('по-русски', 'in English')`. The page opens in English, and the choice is kept in `sessionStorage`.
- **Plain words first, engineering details always visible.** The main text says cell, byte, spare bytes, format note. Terms of the standard, formulas and hex values sit next to it in their own style: a framed note or a monospaced line (`src/components/Engineering.tsx`). They only add what the main text does not say, so they can be skipped. Reasons for a failed scan are stored as a `plain` / `deep` pair.
- **The verdict in the style section** is based on a blurred picture with noise and uneven light, not on the clean drawing. Light cells on a dark background are read as a negative, and the page warns that not every scanner can do this.
- **Damage marks under the eraser.** A red frame means a damaged cell, and the inside of the cell looks the way the scanner sees it, so a phone pointed at the screen agrees with the verdict in most cases. A solid red cell on black was read as light.
- **A long text lowers the protection level by itself.** The level is chosen in section 05, and the first screen only asks for the text. The chosen level comes back as soon as the text fits it again.
- **A finger over the eraser.** A vertical drag scrolls the page, and a drag that starts sideways paints, so a full-width canvas does not trap the reader on a phone.
- **Games inside a code.** The page scans the drawn matrix and runs the resulting string in a sandboxed `iframe`. A phone will not run such a program.
- **The `remainder` type.** The 7 remainder modules of versions 2–6 belong neither to the data nor to the error correction, so they have a type of their own.
- **Correction limit.** The counter shows ⌊EC/2⌋ per block, which is what a real decoder fixes. For versions 1-L, 1-M and 2-L the standard plans for one codeword less and leaves the rest as protection against false decoding.
- **“25% of the center”** counts codewords, not area, because the spare is measured in codewords. A cutout of a quarter of the area breaks even level H: none of 120 test codes could be read.
- **Penalty N3** is searched for inside the symbol, without the quiet zone. Implementations differ here, and the choice of mask does not affect readability.
- **No ECI header**, as in most generators: cameras recognize UTF-8 by its content.
- **Scanner.** The `.wasm` file is about 1 MB and loads once when the page opens; there is no verdict until it is ready. The page calls the low-level synchronous function of `zxing-wasm`, so a check fits into one frame and the verdict does not flicker during a brush stroke. After updating the package, run `npm test` first.

## What the tests check

- `scripts/test-encoder.ts` compares error correction bytes and format strings with published values, and 576 matrices, module by module, with the independent `qrcode` encoder. The barcode is checked against JsBarcode and the Data Matrix against bwip-js. Any single wrong digit in a barcode must be noticed.
- `scripts/test-i18n.ts` goes through every module and every reason for failure and makes sure the English texts contain no Cyrillic.
- `scripts/test-limits.ts` scans the game codes and the phone codes and compares the result with the original byte by byte.
- `scripts/test-scan.ts` renders codes and expects ZXing to return exactly the original string: Latin, URLs, Cyrillic, emoji, all versions, levels and masks, and 800 random strings. It also checks the damage counter (a code at the limit reads, one byte over does not), the four attacks from section 06, 600 random brush strokes, and the barcode and Data Matrix from section 01.

`tools/` holds browser checks that need [Playwright](https://playwright.dev) and a running `npx vite preview --port 4173`: `node tools/e2e.cjs` and `node tools/e2e-limits.cjs`. `python3 tools/inline.py` packs the build into a single file, `dist/single/index.html`.
