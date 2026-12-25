import type { ComponentType } from 'react';
import type { TextFieldProps } from '../components/TextField';
import type { Text } from '../lib/lang';
import { applyPalette, DRAWING, type Palette } from '../lib/palette';
import { BanknoteHero } from './BanknoteHero';
import { DrawingHero } from './DrawingHero';
import { FormHero } from './FormHero';
import { NotesHero } from './NotesHero';
import { PunchHero } from './PunchHero';
import { ReceiptHero } from './ReceiptHero';
import { TicketHero } from './TicketHero';
import './banknote.css';
import './form.css';
import './notes.css';
import './punch.css';
import './ticket.css';

export interface HeroProps extends TextFieldProps {
  title: string;
  lead: string;
}

interface Style {
  name: Text;
  palette: Palette;
  /** Google Fonts families that only this style needs: they load when it is chosen. */
  fonts?: string;
  Hero: ComponentType<HeroProps>;
}

export const STYLES = {
  drawing: { name: { ru: 'Чертёж', en: 'Drawing' }, palette: DRAWING, Hero: DrawingHero },
  receipt: {
    name: { ru: 'Чек', en: 'Receipt' },
    palette: {
      paper: '#FDFDFB', panel: '#F0F1EC', rule: '#CDD0C8', ink: '#1A1B1D', muted: '#55585A',
      steel: '#1A1B1D', bch: '#C2410C', data: '#1558A6', ec: '#1C7A48', damage: '#C81E2C',
    },
    Hero: ReceiptHero,
  },
  notes: {
    name: { ru: 'Конспект', en: 'Notes' },
    palette: {
      paper: '#FCFDFD', panel: '#EDF3F8', rule: '#C3D5E3', ink: '#20242C', muted: '#4E5A68',
      steel: '#2B3140', bch: '#C4590A', data: '#1B62B5', ec: '#1B7F45', damage: '#C01B25',
    },
    fonts: 'Bad+Script&family=PT+Mono&family=PT+Sans:wght@400;700',
    Hero: NotesHero,
  },
  form: {
    name: { ru: 'Бланк', en: 'Form' },
    palette: {
      paper: '#FFFFFF', panel: '#FDEEE7', rule: '#F0C2AE', ink: '#16171A', muted: '#5E5450',
      steel: '#2A2B30', bch: '#B4500A', data: '#1B57A8', ec: '#1D7548', damage: '#C2172B',
    },
    fonts: 'PT+Mono&family=PT+Sans+Narrow:wght@700&family=PT+Sans:wght@400;700',
    Hero: FormHero,
  },
  ticket: {
    name: { ru: 'Билет', en: 'Ticket' },
    palette: {
      paper: '#FFFFFF', panel: '#EAF0F7', rule: '#C4CFDD', ink: '#10254A', muted: '#4B5A73',
      steel: '#10254A', bch: '#B5480F', data: '#1769C2', ec: '#0B7460', damage: '#C8202F',
    },
    fonts: 'Sofia+Sans:wght@400;600;700&family=Sofia+Sans+Extra+Condensed:wght@700;800',
    Hero: TicketHero,
  },
  banknote: {
    name: { ru: 'Банкнота', en: 'Banknote' },
    palette: {
      paper: '#F7FAF3', panel: '#E6EFE1', rule: '#B7CAB6', ink: '#1A2A23', muted: '#46594F',
      steel: '#1F3029', bch: '#A2511B', data: '#28568F', ec: '#2A7A45', damage: '#B3202C',
    },
    fonts: 'Old+Standard+TT:wght@400;700&family=PT+Mono&family=PT+Serif:ital,wght@0,400;0,700;1,400',
    Hero: BanknoteHero,
  },
  punch: {
    name: { ru: 'Перфокарта', en: 'Punched card' },
    palette: {
      paper: '#FCFAF2', panel: '#F3EBD2', rule: '#D9CBA0', ink: '#23221E', muted: '#5B5642',
      steel: '#34332D', bch: '#B5551A', data: '#1F5A96', ec: '#2C7453', damage: '#B8232A',
    },
    fonts: 'PT+Mono&family=PT+Sans:wght@400;700',
    Hero: PunchHero,
  },
} satisfies Record<string, Style>;

export type StyleId = keyof typeof STYLES;
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
export const isStyle = (v: string): v is StyleId => v in STYLES;

export function applyStyle(id: StyleId) {
  const s: Style = STYLES[id];
  applyPalette(s.palette);
  document.documentElement.dataset.style = id;
  if (s.fonts && !document.getElementById(`fonts-${id}`)) {
    const link = Object.assign(document.createElement('link'), { id: `fonts-${id}`, rel: 'stylesheet' });
    link.href = `https://fonts.googleapis.com/css2?family=${s.fonts}&display=swap`;
    document.head.append(link);
  }
}
