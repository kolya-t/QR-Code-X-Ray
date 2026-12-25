import { useEffect, useRef, useState } from 'react';
import { scanGrid } from '../qr/scan';

export interface ScanResult {
  text: string | null;
  ms: number;
}

/**
 * Запускает jsQR на сетке модулей не чаще раза в кадр. Пока мазок идёт,
 * промежуточные сетки пропускаются, последняя всегда проверяется.
 */
export function useScan(grid: Uint8Array, side: number): ScanResult | null {
  const [result, setResult] = useState<ScanResult | null>(null);
  const latest = useRef({ grid, side });
  const raf = useRef(0);
  latest.current = { grid, side };

  useEffect(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const t0 = performance.now();
      const text = scanGrid(latest.current.grid, latest.current.side);
      setResult({ text, ms: performance.now() - t0 });
    });
  }, [grid, side]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    },
    [],
  );
  return result;
}
