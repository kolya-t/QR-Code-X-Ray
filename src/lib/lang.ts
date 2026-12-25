import { createContext, useContext } from 'react';

export type Lang = 'ru' | 'en';

/** A phrase in two languages for places where the translation is chosen later: failure reasons, lists. */
export interface Text {
  ru: string;
  en: string;
}

/** t('по-русски', 'in English'): both versions sit right where they are shown. */
export type Translate = <X>(ru: X, en: X) => X;

export const TRANSLATE: Record<Lang, Translate> = {
  ru: (ru) => ru,
  en: (_, en) => en,
};

export const LangContext = createContext<Lang>('en');
export const useT = (): Translate => TRANSLATE[useContext(LangContext)];
export const pick = (t: Translate, text: Text) => t(text.ru, text.en);
