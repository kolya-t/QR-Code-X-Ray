import { useCallback, useRef, useState } from 'react';
import { useScanner } from '../lib/scanner';
import { scanFrame } from '../qr/scan';

const SIDE = 330;

/** Reads what is really drawn on a canvas, at most ten times a second. */
export function useCanvasScan() {
  const ready = useScanner() === 'ready';
  const [text, setText] = useState<string | null>(null);
  const small = useRef<HTMLCanvasElement>(undefined);
  const timer = useRef(0);
  const check = useCallback(
    (source: HTMLCanvasElement) => {
      if (!ready || timer.current) return;
      timer.current = window.setTimeout(() => {
        timer.current = 0;
        const c = (small.current ??= document.createElement('canvas'));
        c.width = c.height = SIDE;
        const x = c.getContext('2d', { willReadFrequently: true })!;
        x.fillStyle = '#fff';
        x.fillRect(0, 0, SIDE, SIDE);
        x.imageSmoothingQuality = 'high';
        x.drawImage(source, 0, 0, SIDE, SIDE);
        setText(scanFrame(x.getImageData(0, 0, SIDE, SIDE).data, SIDE));
      }, 100);
    },
    [ready],
  );
  return { ready, text, check };
}
