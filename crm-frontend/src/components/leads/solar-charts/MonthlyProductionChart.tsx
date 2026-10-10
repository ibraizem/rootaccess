// Production mensuelle (recharts BarChart). Barres amber, x = initiales de mois
// localisées (t('solar.months') = tableau de 12), y = kWh, grille légère, tooltip kWh.
// Garde-fou : on rend ce qui est présent même si length !== 12 ; vide -> message.

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { useNumberFormat, isFiniteNumber, SOLAR_ACCENT } from './format';

interface MonthlyProductionChartProps {
  monthly: number[];
  height?: number;
}

export const MonthlyProductionChart: React.FC<MonthlyProductionChartProps> = ({
  monthly,
  height = 200,
}) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const months = t('solar.months', { returnObjects: true }) as string[];
  const labels = Array.isArray(months) ? months : [];

  // Garde-fou recharts v3 : on filtre les valeurs non finies et on rend ce qui reste,
  // même si le tableau n'a pas exactement 12 entrées.
  const data = (Array.isArray(monthly) ? monthly : [])
    .map((v, i) => ({ month: labels[i] ?? String(i + 1), value: v }))
    .filter((d) => isFiniteNumber(d.value));

  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400">
        {t('solar.noData')}
      </div>
    );
  }

  return (
    <div className="w-full" style={{ minHeight: height }}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 700 }}
            tickLine={false}
            axisLine={{ stroke: 'rgba(148,163,184,0.3)' }}
            interval={0}
          />
          <YAxis
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={(v) => nf(Number(v))}
          />
          <Tooltip
            cursor={{ fill: 'rgba(245,158,11,0.08)' }}
            contentStyle={{
              borderRadius: '14px',
              border: 'none',
              background: 'rgba(15,23,42,0.95)',
              color: '#fff',
              fontSize: '12px',
            }}
            formatter={(value: number | string) => [
              `${nf(Number(value))} kWh`,
              t('solar.monthlyProduction'),
            ]}
          />
          <Bar
            dataKey="value"
            fill={SOLAR_ACCENT}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default MonthlyProductionChart;
