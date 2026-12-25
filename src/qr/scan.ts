/**
 * Настоящий сканер ZXing-C++ (пакет zxing-wasm) поверх картинки. Одна и та же
 * функция работает в тестах и в интерфейсе: сканер видит только пиксели
 * и ничего не знает о том, как код был построен.
 */
import { prepareZXingModule, type ZXingReaderModule } from 'zxing-wasm/reader';

type Options = Parameters<ZXingReaderModule['readBarcodesFromPixmap']>[3];

/** Числа — номера вариантов в ZXing: 0 — порог по участкам, автоматическая кодировка, обычный текст. */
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

/** Сканер написан на C++ и собран в WebAssembly: до первого чтения его нужно загрузить. */
export async function loadScanner(wasmBinary: ArrayBuffer): Promise<void> {
  zxing = await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
}

/** ZXing просят прочитать картинку один раз и сразу: обёртка пакета делает то же самое, но асинхронно. */
function read(gray: Uint8Array, width: number, height: number, options: Options): string | null {
  if (!zxing) throw new Error('Сканер ещё не загружен');
  const at = zxing._malloc(gray.length);
  zxing.HEAPU8.set(gray, at);
  const found = zxing.readBarcodesFromPixmap(at, width, height, options);
  zxing._free(at);
  const bytes = found.size() > 0 ? found.get(0)!.bytes : null;
  // Кодировку в QR-код не пишут, её угадывают. Мы всегда записываем UTF-8.
  const text = bytes?.length ? new TextDecoder().decode(bytes) : null;
  found.delete();
  return text;
}

export interface Shot {
  /** Пикселей на модуль. */
  scale: number;
  /** Повернуть кадр на 90°. */
  turned: boolean;
}

/** Матрица side×side (1 — чёрный) → кадр в оттенках серого. */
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

/** Возвращает распознанный текст или null, если сканер ничего не прочитал. */
export function scanGrid(grid: Uint8Array, side: number, shot: Shot = { scale: 4, turned: false }): string | null {
  const { gray, width } = photograph(grid, side, shot);
  return read(gray, width, width, OPTIONS);
}

/** Готовый кадр RGBA: им пользуется раздел о стиле. negative — искать светлые клетки на тёмном. */
export function scanFrame(data: Uint8ClampedArray, width: number, negative = false): string | null {
  const gray = new Uint8Array(width * (data.length / 4 / width));
  for (let i = 0; i < gray.length; i++) {
    // Глаз и камера ярче всего видят зелёный, поэтому доли разные.
    gray[i] = (306 * data[i * 4] + 601 * data[i * 4 + 1] + 117 * data[i * 4 + 2] + 512) >> 10;
  }
  return read(gray, width, gray.length / width, { ...OPTIONS, tryInvert: negative });
}

/** Коды других видов: ими проверяются рисунки штрихкода и Data Matrix. */
export function scanOther(format: 'EAN-13' | 'DataMatrix', gray: Uint8Array, width: number): string | null {
  return read(gray, width, gray.length / width, { ...OPTIONS, formats: format });
}
