import { createContext, useContext } from 'react';

export type Lang = 'ru' | 'en';

/** Фраза на двух языках для мест, где перевод выбирают позже: причины отказа, списки. */
export interface Text {
  ru: string;
  en: string;
}

/** t('по-русски', 'in English') — обе версии стоят рядом с местом, где они видны. */
export type Translate = <X>(ru: X, en: X) => X;

export const TRANSLATE: Record<Lang, Translate> = {
  ru: (ru) => ru,
  en: (_, en) => en,
};

export const LangContext = createContext<Lang>('en');
export const useT = (): Translate => TRANSLATE[useContext(LangContext)];
export const pick = (t: Translate, text: Text) => t(text.ru, text.en);
