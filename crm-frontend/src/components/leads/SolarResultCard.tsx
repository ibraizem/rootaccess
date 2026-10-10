// Carte de résultat solaire — purement présentationnelle.
// Rend l'ensemble des métriques d'un `SolarEstimate` (production, puissance,
// payback, TRI, VAN, économies année 1, CO₂, CAPEX net) + un score 0–100 et
// les barres de production mensuelle. Réutilisée par l'analyseur ad-hoc de la
// page Solar Hunting ET par le détail de ligne du tableau (agent suivant).
// 100% i18n : tout texte via t('solar.*'). Nombres formatés selon la locale.

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Sun,
  Zap,
  TrendingUp,
  Leaf,
  PiggyBank,
  Clock,
  Ruler,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '../ui/Card';
import type { SolarEstimate } from '../../services/solar-api';
import { cn } from '../../lib/utils';

interface SolarResultCardProps {
  estimate: SolarEstimate;
  title?: string;
  className?: string;
}

/** Formatte un nombre selon la locale active (séparateurs de milliers). */
function useNumberFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  return (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    }).format(value);
}

/** Métrique élémentaire (icône + label + valeur). */
const Metric: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  accent?: string;
}> = ({ icon, label, value, accent }) => (
  <div className="flex flex-col gap-1 rounded-2xl border border-slate-200/60 dark:border-slate-800/50 bg-white/40 dark:bg-slate-900/40 p-3">
    <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400">
      <span className={cn('text-amber-500', accent)}>{icon}</span>
      {label}
    </span>
    <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{value}</span>
  </div>
);

/** Badge de score 0–100, couleur selon seuil (≥70 emerald / ≥40 amber / slate). */
export const SolarScoreBadge: React.FC<{ score: number; label: string; help: string }> = ({
  score,
  label,
  help,
}) => {
  const tone =
    score >= 70
      ? 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-900/20 dark:border-emerald-800/50'
      : score >= 40
        ? 'text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-900/20 dark:border-amber-800/50'
        : 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-800/40 dark:border-slate-700/50';
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl border p-3', tone)}>
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-current text-base font-black tabular-nums">
        {score}
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-black uppercase tracking-widest">{label}</div>
        <p className="text-[11px] font-medium opacity-80 leading-tight">{help}</p>
      </div>
    </div>
  );
};

/** Pastille de score compacte (pour les tableaux). Même seuils que le badge. */
export const SolarScorePill: React.FC<{ score: number }> = ({ score }) => {
  const tone =
    score >= 70
      ? 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-900/20 dark:border-emerald-800/50'
      : score >= 40
        ? 'text-amber-600 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-900/20 dark:border-amber-800/50'
        : 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-800/40 dark:border-slate-700/50';
  return (
    <span
      className={cn(
        'inline-flex h-7 w-9 items-center justify-center rounded-lg border text-xs font-black tabular-nums',
        tone,
      )}
    >
      {score}
    </span>
  );
};

/** Barres de production mensuelle (12 mois) en divs, hauteur relative au max. */
const MonthlyBars: React.FC<{ monthly: number[]; format: (v: number) => string }> = ({
  monthly,
  format,
}) => {
  const max = Math.max(...monthly, 1);
  return (
    <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/50 bg-white/40 dark:bg-slate-900/40 p-3">
      <div className="flex items-end gap-1 h-24">
        {monthly.map((v, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-gradient-to-t from-amber-500 to-orange-400 min-h-[2px] transition-all"
            style={{ height: `${(v / max) * 100}%` }}
            title={format(v)}
          />
        ))}
      </div>
    </div>
  );
};

export const SolarResultCard: React.FC<SolarResultCardProps> = ({ estimate, title, className }) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const isManual = estimate.input?.source === 'manual_required';

  if (isManual) {
    return (
      <Card className={cn('border-slate-200 dark:border-slate-800', className)}>
        {title && (
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-3">
            <Sun size={14} className="text-amber-500" />
            {title}
          </h3>
        )}
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-3 text-xs font-medium text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          {t('solar.sourceManual')}
        </div>
      </Card>
    );
  }

  return (
    <Card className={cn('border-slate-200 dark:border-slate-800', className)}>
      {title && (
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
          <Sun size={14} className="text-amber-500" />
          {title}
        </h3>
      )}

      <div className="space-y-4">
        <SolarScoreBadge
          score={estimate.simulation.potential_score}
          label={t('solar.score')}
          help={t('solar.scoreHelp')}
        />

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          <Metric
            icon={<Sun size={12} />}
            label={t('solar.production')}
            value={t('solar.perYear', { value: nf(estimate.analysis.production_kwh_year) })}
          />
          <Metric
            icon={<Zap size={12} />}
            label={t('solar.power')}
            value={`${nf(estimate.input.peak_kwc, 1)} kWc`}
          />
          <Metric
            icon={<Clock size={12} />}
            label={t('solar.payback')}
            value={
              Number.isFinite(estimate.simulation.payback_years)
                ? t('solar.paybackYears', { value: nf(estimate.simulation.payback_years, 1) })
                : '—'
            }
          />
          <Metric
            icon={<PiggyBank size={12} />}
            label={t('solar.savings')}
            value={`${nf(estimate.simulation.savings_year_1_eur)} €`}
            accent="text-emerald-500"
          />
          <Metric
            icon={<Leaf size={12} />}
            label={t('solar.co2')}
            value={t('solar.co2Value', { value: nf(estimate.analysis.co2_avoided_kg_year) })}
            accent="text-emerald-500"
          />
          <Metric
            icon={<Ruler size={12} />}
            label={t('solar.surface')}
            value={`${nf(estimate.input.surface_m2)} m²`}
          />
          <Metric
            icon={<TrendingUp size={12} />}
            label={t('solar.tri')}
            value={`${nf(estimate.simulation.tri_pct * 100, 1)} %`}
            accent="text-blue-500"
          />
          <Metric
            icon={<TrendingUp size={12} />}
            label={t('solar.van')}
            value={`${nf(estimate.simulation.van_eur)} €`}
            accent="text-blue-500"
          />
          <Metric
            icon={<PiggyBank size={12} />}
            label={t('solar.netCapex')}
            value={`${nf(estimate.simulation.net_capex_eur)} €`}
          />
        </div>

        {estimate.analysis.monthly_kwh.length > 0 && (
          <MonthlyBars
            monthly={estimate.analysis.monthly_kwh}
            format={(v) => t('solar.perYear', { value: nf(v) })}
          />
        )}
      </div>
    </Card>
  );
};

export default SolarResultCard;
