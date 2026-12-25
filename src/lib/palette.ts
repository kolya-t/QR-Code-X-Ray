import type { ModuleType } from '../qr/encoder';

export const INK = '#1B1A17';
export const MUTED = '#5F5B52';
export const RULE = '#D6D0C4';
export const PANEL = '#ECE8DF';
export const STEEL = '#3A3832';
export const BCH = '#B86B1B';
export const DATA = '#1D5B9B';
export const EC = '#2E6F5E';
export const DAMAGE = '#B91C1C';
export const WHITE = '#FFFFFF';

/** Color only encodes a layer of the QR code. */
export const TYPE_COLOR: Record<ModuleType, string> = {
  finder: STEEL,
  separator: STEEL,
  timing: STEEL,
  alignment: STEEL,
  dark: STEEL,
  format: BCH,
  data: DATA,
  ec: EC,
  remainder: MUTED,
};

const cache = new Map<string, string>();
const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

/** A linear mix of two #RRGGBB colors; t = 0 is the first one, t = 1 the second. */
export function mix(a: string, b: string, t: number): string {
  const q = Math.round(Math.min(1, Math.max(0, t)) * 32);
  const key = a + b + q;
  let v = cache.get(key);
  if (!v) {
    const k = q / 32;
    v = '#' + [0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - k) + channel(b, i) * k).toString(16).padStart(2, '0')).join('');
    cache.set(key, v);
  }
  return v;
}

/** The color of a module in the X-ray: black ones get the full tone of the layer, white ones a light tint. */
export const xrayColor = (type: ModuleType, dark: boolean) =>
  dark ? TYPE_COLOR[type] : mix(WHITE, TYPE_COLOR[type], type === 'separator' ? 0.06 : 0.13);
