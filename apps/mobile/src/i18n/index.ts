import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { getItem, setItem } from '../lib/storage';
import ar from './locales/ar.json';
import en from './locales/en.json';
import he from './locales/he.json';

export const LANGUAGES = [
  { code: 'en', label: 'English', rtl: false },
  { code: 'ar', label: 'عربي', rtl: true },
  { code: 'he', label: 'עברית', rtl: true },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

const LANGUAGE_KEY = 'homefix_language';

export function isRTL(code: string): boolean {
  return LANGUAGES.some((l) => l.code === code && l.rtl);
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ar: { translation: ar },
    he: { translation: he },
  },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: { escapeValue: false },
});

// Bring back the language chosen last time, then remember every new choice.
getItem(LANGUAGE_KEY).then(async (saved) => {
  if (saved && saved !== i18n.language && LANGUAGES.some((l) => l.code === saved)) {
    await i18n.changeLanguage(saved);
  }
  i18n.on('languageChanged', (lng) => setItem(LANGUAGE_KEY, lng));
});

export default i18n;
