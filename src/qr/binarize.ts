/**
 * How the scanner tells dark from light: the same math as in HybridBinarizer of ZXing-C++,
 * so that the page can show what is left of a picture before the search for the code begins.
 */
const BLOCK = 8;
const REACH = 2;
const MIN_RANGE = 24;

/** RGBA → brightness. The eye and the camera see green as the brightest, so the shares differ. */
export function toGray(data: Uint8ClampedArray): Uint8Array {
  const gray = new Uint8Array(data.length / 4);
  for (let i = 0; i < gray.length; i++) gray[i] = (306 * data[i * 4] + 601 * data[i * 4 + 1] + 117 * data[i * 4 + 2] + 512) >> 10;
  return gray;
}

/** A square brightness frame → 1 for dark, 0 for light. */
export function binarize(gray: Uint8Array, width: number): Uint8Array {
  const n = Math.ceil(width / BLOCK);
  const start = (i: number) => Math.min(i * BLOCK, width - BLOCK);
  const clamp = (v: number) => Math.min(n - REACH - 1, Math.max(REACH, v));

  // The middle between the darkest and the lightest pixel of a block; 0 if the block is almost even.
  const own = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let min = 255;
      let max = 0;
      for (let dy = 0; dy < BLOCK; dy++) {
        for (let dx = 0; dx < BLOCK; dx++) {
          const v = gray[(start(y) + dy) * width + start(x) + dx];
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
      own[y * n + x] = max - min > MIN_RANGE ? (max + min) >> 1 : 0;
    }
  }

  // Averaged with the neighbors; even blocks do not vote.
  const smooth = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sum = own[y * n + x] * 2;
      let count = own[y * n + x] ? 2 : 0;
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          const v = own[(clamp(y) + dy) * n + clamp(x) + dx];
          sum += v;
          if (v) count++;
        }
      }
      smooth[y * n + x] = count ? Math.floor(sum / count) : 0;
    }
  }
  // Gaps far from any contrast take the threshold of the next block that has one.
  let next = 0;
  for (let i = smooth.length - 1; i >= 0; i--) {
    if (smooth[i]) next = smooth[i];
    else smooth[i] = next;
  }
  for (let i = 1; i < smooth.length; i++) smooth[i] ||= smooth[i - 1];

  const dark = new Uint8Array(gray.length);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const threshold = smooth[y * n + x];
      for (let dy = 0; dy < BLOCK; dy++) {
        for (let dx = 0; dx < BLOCK; dx++) {
          const i = (start(y) + dy) * width + start(x) + dx;
          dark[i] = threshold && gray[i] <= threshold ? 1 : 0;
        }
      }
    }
  }
  return dark;
}
