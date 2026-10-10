// Panneau d'analyse solaire (PVGIS + simulation économique FR) pour la fiche lead.
// Déclenche /api/leads/:id/solar/estimate à la demande via React Query (useMutation),
// puis affiche les métriques (production, puissance, payback, économies, CO₂) + un
// score de potentiel 0–100 et une mini-barre mensuelle (divs, sans dépendance chart).
// 100% i18n : tout texte passe par t('solar.*').

import React from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Sun,
  Loader2,
  AlertTriangle,
  Zap,
  TrendingUp,
  Leaf,
  PiggyBank,
  Clock,
  Ruler,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { solarApi, type SolarEstimate } from '../../services/solar-api';
import { cn } from '../../lib/utils';

interface SolarPanelProps {
  leadId: string;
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

/** Badge de score 0–100, couleur selon seuil. */
const ScoreBadge: React.FC<{ score: number; label: string; help: string }> = ({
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

export const SolarPanel: React.FC<SolarPanelProps> = ({ leadId, className }) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const mutation = useMutation<SolarEstimate, Error, void>({
    mutationFn: () => solarApi.estimateLead(leadId),
  });

  const data = mutation.data;
  const isManual = data?.input?.source === 'manual_required';

  return (
    <Card className={cn('border-slate-200 dark:border-slate-800', className)}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <Sun size={14} className="text-amber-500" />
          {t('solar.title')}
        </h3>
        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="text-[9px] font-black uppercase px-2 py-1 rounded flex items-center gap-1.5 transition-all shadow-sm bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white active:scale-95 disabled:opacity-50"
        >
          {mutation.isPending ? (
            <>
              <Loader2 size={10} className="animate-spin" />
              <span>{t('solar.analyze')}</span>
            </>
          ) : (
            <>
              <Sun size={10} />
              <span>{t('solar.analyze')}</span>
            </>
          )}
        </button>
      </div>

      {mutation.isError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800/50 bg-rose-50 dark:bg-rose-900/20 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          {(mutation.error as any)?.response?.data?.message ||
            mutation.error?.message ||
            t('solar.title')}
        </div>
      )}

      {isManual && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-900/20 p-3 text-xs font-medium text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          {t('solar.sourceManual')}
        </div>
      )}

      {data && !isManual && (
        <div className="space-y-4">
          <ScoreBadge
            score={data.simulation.potential_score}
            label={t('solar.score')}
            help={t('solar.scoreHelp')}
          />

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <Metric
              icon={<Sun size={12} />}
              label={t('solar.production')}
              value={t('solar.perYear', { value: nf(data.analysis.production_kwh_year) })}
            />
            <Metric
              icon={<Zap size={12} />}
              label={t('solar.power')}
              value={`${nf(data.input.peak_kwc, 1)} kWc`}
            />
            <Metric
              icon={<Clock size={12} />}
              label={t('solar.payback')}
              value={
                Number.isFinite(data.simulation.payback_years)
                  ? t('solar.paybackYears', { value: nf(data.simulation.payback_years, 1) })
                  : '—'
              }
            />
            <Metric
              icon={<PiggyBank size={12} />}
              label={t('solar.savings')}
              value={`${nf(data.simulation.savings_year_1_eur)} €`}
              accent="text-emerald-500"
            />
            <Metric
              icon={<Leaf size={12} />}
              label={t('solar.co2')}
              value={t('solar.co2Value', { value: nf(data.analysis.co2_avoided_kg_year) })}
              accent="text-emerald-500"
            />
            <Metric
              icon={<Ruler size={12} />}
              label={t('solar.surface')}
              value={`${nf(data.input.surface_m2)} m²`}
            />
            <Metric
              icon={<TrendingUp size={12} />}
              label={t('solar.tri')}
              value={`${nf(data.simulation.tri_pct * 100, 1)} %`}
              accent="text-blue-500"
            />
            <Metric
              icon={<TrendingUp size={12} />}
              label={t('solar.van')}
              value={`${nf(data.simulation.van_eur)} €`}
              accent="text-blue-500"
            />
            <Metric
              icon={<PiggyBank size={12} />}
              label={t('solar.netCapex')}
              value={`${nf(data.simulation.net_capex_eur)} €`}
            />
          </div>

          {/* Mini barre de production mensuelle (sans dépendance chart). */}
          {data.analysis.monthly_kwh.length > 0 && (
            <MonthlyBars
              monthly={data.analysis.monthly_kwh}
              format={(v) => t('solar.perYear', { value: nf(v) })}
            />
          )}
        </div>
      )}
    </Card>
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

export default SolarPanel;
