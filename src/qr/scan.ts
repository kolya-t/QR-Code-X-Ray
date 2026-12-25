/**
 * The real ZXing-C++ scanner (package zxing-wasm) on top of a picture. The same
 * function works in the tests and in the interface: the scanner sees only pixels
 * and knows nothing about how the code was built.
 */
import { prepareZXingModule, type ZXingReaderModule } from 'zxing-wasm/reader';

type Options = Parameters<ZXingReaderModule['readBarcodesFromPixmap']>[3];

/** The numbers are ZXing options: 0 is a local threshold, automatic encoding, plain text. */
const OPTIONS: Options = {
  formats: 'QRCode',
  tryHarder: true,
  tryRotate: true,
  tryInvert: false,
  tryDownscale: true,
  tryDenoise: false,
  binarizer: 0,
  isPure: false,
  downscaleThreshold: 500,
  downscaleFactor: 3,
  minLineCount: 2,
  maxNumberOfSymbols: 1,
  validateOptionalChecksum: true,
  returnErrors: false,
  eanAddOnSymbol: 0,
  textMode: 0,
  characterSet: 0,
  tryCode39ExtendedMode: false,
};

let zxing: ZXingReaderModule | null = null;

/** The scanner is written in C++ and compiled to WebAssembly: it has to be loaded before the first scan. */
export async function loadScanner(wasmBinary: ArrayBuffer): Promise<void> {
  zxing = await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
}

/** ZXing is asked to read the picture once and right away: the package wrapper does the same, but asynchronously. */
function read(gray: Uint8Array, width: number, height: number, options: Options): string | null {
  if (!zxing) throw new Error('Сканер ещё не загружен');
  const at = zxing._malloc(gray.length);
  zxing.HEAPU8.set(gray, at);
  const found = zxing.readBarcodesFromPixmap(at, width, height, options);
  zxing._free(at);
  const bytes = found.size() > 0 ? found.get(0)!.bytes : null;
  // A QR code does not name its encoding, so scanners guess it. We always write UTF-8.
  const text = bytes?.length ? new TextDecoder().decode(bytes) : null;
  found.delete();
  return text;
}

export interface Shot {
  /** Pixels per module. */
  scale: number;
  /** Turn the frame by 90°. */
  turned: boolean;
}

/** A side×side matrix (1 is black) → a grayscale frame. */
function photograph(grid: Uint8Array, side: number, { scale, turned }: Shot): { gray: Uint8Array; width: number } {
  const width = side * scale;
  const gray = new Uint8Array(width * width).fill(255);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const r = Math.floor(y / scale);
      const c = Math.floor(x / scale);
      if (grid[turned ? (side - 1 - c) * side + r : r * side + c]) gray[y * width + x] = 0;
    }
  }
  return { gray, width };
}

/** Returns the decoded text, or null if the scanner read nothing. */
export function scanGrid(grid: Uint8Array, side: number, shot: Shot = { scale: 4, turned: false }): string | null {
  const { gray, width } = photograph(grid, side, shot);
  return read(gray, width, width, OPTIONS);
}

/** A ready RGBA frame, used by the style section. negative: look for light cells on dark. */
export function scanFrame(data: Uint8ClampedArray, width: number, negative = false): string | null {
  const gray = new Uint8Array(width * (data.length / 4 / width));
  for (let i = 0; i < gray.length; i++) {
    // The eye and the camera see green as the brightest, so the shares differ.
    gray[i] = (306 * data[i * 4] + 601 * data[i * 4 + 1] + 117 * data[i * 4 + 2] + 512) >> 10;
  }
  return read(gray, width, gray.length / width, { ...OPTIONS, tryInvert: negative });
}

/** Other kinds of codes: used to check the drawings of the barcode and Data Matrix. */
export function scanOther(format: 'EAN-13' | 'DataMatrix', gray: Uint8Array, width: number): string | null {
  return read(gray, width, gray.length / width, { ...OPTIONS, formats: format });
}
