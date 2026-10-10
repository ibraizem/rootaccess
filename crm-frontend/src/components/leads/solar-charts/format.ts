// Helper de formatage numérique localisé partagé par les composants solar-charts.
// Extrait du pattern `useNumberFormat()` de SolarResultCard pour réutilisation
// dans les graphiques recharts (axes, tooltips, légendes).

import { useTranslation } from 'react-i18next';

/** Hook : retourne un formatteur de nombre selon la locale active (fr-FR / en-US). */
export function useNumberFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  return (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    }).format(value);
}

/** Couleur de seuil de score (≥70 emerald / ≥40 amber / else slate). HEX pour recharts. */
export function scoreColor(score: number): string {
  if (score >= 70) return '#10b981'; // emerald-500
  if (score >= 40) return '#f59e0b'; // amber-500
  return '#94a3b8'; // slate-400
}

/** Classe Tailwind de texte pour le score (cohérent avec scoreColor). */
export function scoreTextClass(score: number): string {
  if (score >= 70) return 'text-emerald-500';
  if (score >= 40) return 'text-amber-500';
  return 'text-slate-400';
}

/** Accent solaire unique réutilisé partout (amber-500). */
export const SOLAR_ACCENT = '#f59e0b';
/** Neutre slate pour les secondaires (slate-400). */
export const SLATE_NEUTRAL = '#94a3b8';

/**
 * Garde-fou recharts v3 : filtre les valeurs non finies (NaN/undefined/Infinity).
 * recharts peut émettre `<circle r=undefined>` si on lui passe des valeurs sales.
 */
export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
