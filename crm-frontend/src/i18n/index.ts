import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import { en } from './locales/en';
import { fr } from './locales/fr';

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'fr',
    lng: 'fr',
    supportedLngs: ['fr', 'en'],
    interpolation: { escapeValue: false },
    resources: {
      en: { translation: en },
      fr: { translation: fr },
    },
    detection: {
      // 1er chargement : FR forcé. Le toggle utilisateur persiste via cookie
      // pour les visites suivantes. On retire `navigator` pour éviter le bug
      // "tout en EN sur browser non-FR" tant que la couverture i18n grandit.
      order: ['cookie', 'querystring'],
      caches: ['cookie'],
      cookieMinutes: 60 * 24 * 365,
      cookieDomain: typeof window !== 'undefined' ? window.location.hostname : undefined,
    },
  });

export default i18n;
