// En-tête du rapport solaire : ScoreGauge à gauche + une rangée de 4 gros KPI
// (production/an, payback, économies année 1, CO₂/an). Valeurs tabular-nums en grand,
// labels petits en majuscules. Aéré, ancre visuelle du rapport. Nombres localisés.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sun, Clock, PiggyBank, Leaf } from 'lucide-react';
import type { SolarEstimate } from '../../../services/solar-api';
import { ScoreGauge } from './ScoreGauge';
import { useNumberFormat, isFiniteNumber } from './format';

interface KpiHeroProps {
  estimate: SolarEstimate;
}

const BigKpi: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  accent?: string;
}> = ({ icon, label, value, unit, accent }) => (
  <div className="flex flex-col gap-1">
    <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400">
      <span className={accent ?? 'text-amber-500'}>{icon}</span>
      {label}
    </span>
    <span className="text-2xl font-black tabular-nums leading-none text-slate-900 dark:text-white">
      {value}
      {unit && <span className="ml-1 text-sm font-bold text-slate-400">{unit}</span>}
    </span>
  </div>
);

export const KpiHero: React.FC<KpiHeroProps> = ({ estimate }) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const { analysis, simulation } = estimate;
  const hasPayback = isFiniteNumber(simulation.payback_years);
  const paybackValue = hasPayback ? nf(simulation.payback_years, 1) : '—';

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8">
      <ScoreGauge score={simulation.potential_score} />

      <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        <BigKpi
          icon={<Sun size={13} />}
          label={t('solar.production')}
          value={nf(analysis.production_kwh_year)}
          unit="kWh"
        />
        <BigKpi
          icon={<Clock size={13} />}
          label={t('solar.payback')}
          value={
            hasPayback ? t('solar.paybackYears', { value: paybackValue }) : '—'
          }
        />
        <BigKpi
          icon={<PiggyBank size={13} />}
          label={t('solar.savings')}
          value={nf(simulation.savings_year_1_eur)}
          unit="€"
          accent="text-emerald-500"
        />
        <BigKpi
          icon={<Leaf size={13} />}
          label={t('solar.co2')}
          value={nf(analysis.co2_avoided_kg_year)}
          unit="kg"
          accent="text-emerald-500"
        />
      </div>
    </div>
  );
};

export default KpiHero;
