import type { ComponentType } from 'react';
import type { Text } from '../lib/lang';
import { applyPalette, DRAWING, type Palette } from '../lib/palette';
import { BlocksHero } from './BlocksHero';
import { DrawingHero } from './DrawingHero';
import { ReceiptHero } from './ReceiptHero';

export interface HeroProps {
  title: string;
  lead: string;
}

interface Style {
  name: Text;
  palette: Palette;
  Hero: ComponentType<HeroProps>;
}

export const STYLES = {
  drawing: { name: { ru: 'Чертёж', en: 'Drawing' }, palette: DRAWING, Hero: DrawingHero },
  blocks: {
    name: { ru: 'Конструктор', en: 'Blocks' },
    palette: {
      paper: '#FFFFFF', panel: '#F1F2F6', rule: '#D8DAE3', ink: '#22242B', muted: '#5A5D69',
      steel: '#2B2D36', bch: '#D9480F', data: '#1B62D6', ec: '#0F7F47', damage: '#C8102E',
    },
    Hero: BlocksHero,
  },
  receipt: {
    name: { ru: 'Чек', en: 'Receipt' },
    palette: {
      paper: '#FDFDFB', panel: '#F0F1EC', rule: '#CDD0C8', ink: '#1A1B1D', muted: '#55585A',
      steel: '#1A1B1D', bch: '#C2410C', data: '#1558A6', ec: '#1C7A48', damage: '#C81E2C',
    },
    Hero: ReceiptHero,
  },
} satisfies Record<string, Style>;

export type StyleId = keyof typeof STYLES;
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
export const isStyle = (v: string): v is StyleId => v in STYLES;

export function applyStyle(id: StyleId) {
  const s: Style = STYLES[id];
  applyPalette(s.palette);
  document.documentElement.dataset.style = id;
}
