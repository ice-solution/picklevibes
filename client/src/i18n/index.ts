import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import zhTW from './locales/zh-TW.json';
import enUS from './locales/en-US.json';
import pcZhTW from './locales/pc-zh-TW.json';
import pcEnUS from './locales/pc-en-US.json';

function deepMerge(
  base: Record<string, unknown>,
  extra: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  Object.keys(extra).forEach((key) => {
    const b = base[key];
    const e = extra[key];
    if (
      b &&
      e &&
      typeof b === 'object' &&
      typeof e === 'object' &&
      !Array.isArray(b) &&
      !Array.isArray(e)
    ) {
      out[key] = deepMerge(b as Record<string, unknown>, e as Record<string, unknown>);
    } else {
      out[key] = e;
    }
  });
  return out;
}

const resources = {
  'zh-TW': {
    translation: deepMerge(zhTW as Record<string, unknown>, pcZhTW as Record<string, unknown>),
  },
  'en-US': {
    translation: deepMerge(enUS as Record<string, unknown>, pcEnUS as Record<string, unknown>),
  },
};

function syncDocumentLang(lng: string) {
  if (typeof document === 'undefined') return;
  const lang = lng.startsWith('en') ? 'en' : 'zh-Hant';
  document.documentElement.lang = lang;
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'zh-TW',
    debug: process.env.NODE_ENV === 'development',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
    },
  })
  .then(() => {
    syncDocumentLang(i18n.language);
  });

i18n.on('languageChanged', syncDocumentLang);

export function i18nDateLocale(lng?: string): string {
  const code = lng || i18n.language || 'zh-TW';
  return code.startsWith('en') ? 'en-HK' : 'zh-HK';
}

export default i18n;
