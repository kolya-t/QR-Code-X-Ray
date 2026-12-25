/**
 * Настоящий декодер jsQR поверх матрицы модулей. Одна и та же функция
 * используется в тестах и в интерфейсе: сканер видит только пиксели
 * и ничего не знает о том, как код был построен.
 */
import * as jsQRModule from 'jsqr';
import type { QRCode } from 'jsqr';

type Decoder = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: 'dontInvert' | 'onlyInvert' | 'attemptBoth' | 'invertFirst' },
) => QRCode | null;

/** jsqr — UMD-пакет: Vite и Node раскладывают его default-экспорт по-разному. */
const jsQR = ((): Decoder => {
  let m: unknown = jsQRModule;
  while (typeof m !== 'function') m = (m as { default: unknown }).default;
  return m as Decoder;
})();

/** Матрица side×side (1 — чёрный) → чёрно-белый RGBA-буфер. */
export function gridToRgba(grid: Uint8Array, side: number, scale: number) {
  const width = side * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      if (!grid[r * side + c]) continue;
      for (let y = r * scale; y < (r + 1) * scale; y++) {
        for (let x = c * scale; x < (c + 1) * scale; x++) {
          const i = (y * width + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  return { data, width };
}

/** Поворот сетки на 90° по часовой стрелке. */
function rotate(grid: Uint8Array, side: number): Uint8Array {
  const out = new Uint8Array(side * side);
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) out[c * side + side - 1 - r] = grid[r * side + c];
  }
  return out;
}

export interface Shot {
  /** Пикселей на модуль. */
  scale: number;
  /** Повернуть кадр на 90°. */
  turned: boolean;
}

/**
 * Камера телефона снимает десятки кадров, jsQR получает два. Второй повёрнут:
 * jsQR ищет «глаза» построчно и берёт одну лучшую тройку кандидатов, поэтому
 * случайное ложное 1:1:3:1:1 в одном направлении сбивает его при любом масштабе.
 */
export const SHOTS: readonly Shot[] = [
  { scale: 5, turned: false },
  { scale: 5, turned: true },
];

/** Один готовый кадр RGBA: им пользуется раздел о стиле, где код рисуется не сеткой, а холстом. */
export function scanFrame(data: Uint8ClampedArray, width: number): string | null {
  const result = jsQR(data, width, width, { inversionAttempts: 'dontInvert' });
  return result && result.binaryData.length > 0 ? result.data : null;
}

/** Возвращает распознанный текст или null, если декодер ничего не прочитал. */
export function scanGrid(grid: Uint8Array, side: number, shots: readonly Shot[] = SHOTS): string | null {
  for (const { scale, turned } of shots) {
    const { data, width } = gridToRgba(turned ? rotate(grid, side) : grid, side, scale);
    const text = scanFrame(data, width);
    if (text !== null) return text;
  }
  return null;
}
