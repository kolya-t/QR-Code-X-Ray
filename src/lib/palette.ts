import type { ModuleType } from '../qr/encoder';

/** Colors of one style. The canvases read them here, the page reads the same values as CSS variables. */
export interface Palette {
  paper: string;
  panel: string;
  rule: string;
  ink: string;
  muted: string;
  steel: string;
  bch: string;
  data: string;
  ec: string;
  damage: string;
}

export const DRAWING: Palette = {
  paper: '#F5F2EB', panel: '#ECE8DF', rule: '#D6D0C4', ink: '#1B1A17', muted: '#5F5B52',
  steel: '#3A3832', bch: '#B86B1B', data: '#1D5B9B', ec: '#2E6F5E', damage: '#B91C1C',
};

export let { ink: INK, muted: MUTED, rule: RULE, panel: PANEL, paper: PAPER, steel: STEEL, bch: BCH, data: DATA, ec: EC, damage: DAMAGE } = DRAWING;
export const WHITE = '#FFFFFF';

/** Color only encodes a layer of the QR code. */
export const TYPE_COLOR = {} as Record<ModuleType, string>;

/** Switches the colors. Importers see the new values because module exports are live. */
export function applyPalette(p: Palette) {
  ({ ink: INK, muted: MUTED, rule: RULE, panel: PANEL, paper: PAPER, steel: STEEL, bch: BCH, data: DATA, ec: EC, damage: DAMAGE } = p);
  Object.assign(TYPE_COLOR, {
    finder: STEEL, separator: STEEL, timing: STEEL, alignment: STEEL, dark: STEEL,
    format: BCH, data: DATA, ec: EC, remainder: MUTED,
  });
  if (typeof document === 'undefined') return;
  for (const [name, value] of Object.entries(p)) document.documentElement.style.setProperty(`--color-${name}`, value);
}
applyPalette(DRAWING);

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
