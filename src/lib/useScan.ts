import { useEffect, useRef, useState } from 'react';
import { scanGrid } from '../qr/scan';
import { useScanner } from './scanner';

export interface ScanResult {
  text: string | null;
  ms: number;
}

/**
 * Runs the scanner on the grid of modules at most once per frame. During a stroke
 * intermediate grids are skipped, and the last one is always checked.
 */
export function useScan(grid: Uint8Array, side: number): ScanResult | null {
  const [result, setResult] = useState<ScanResult | null>(null);
  const latest = useRef({ grid, side });
  const raf = useRef(0);
  const ready = useScanner() === 'ready';
  latest.current = { grid, side };

  useEffect(() => {
    if (!ready || raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const t0 = performance.now();
      const text = scanGrid(latest.current.grid, latest.current.side);
      setResult({ text, ms: performance.now() - t0 });
    });
  }, [grid, side, ready]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    },
    [],
  );
  return result;
}
