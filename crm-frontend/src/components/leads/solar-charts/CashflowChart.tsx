// Courbe de trésorerie cumulée (recharts AreaChart). x = index d'année (0..N),
// y = € cumulés. ReferenceLine y=0 (seuil de rentabilité) + ReferenceLine x=payback
// si fini, labellisée. Stroke amber, remplissage très léger. Tooltip/axes localisés.
// Garde-fou : tableau vide ou non-fini -> message "données insuffisantes".

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { useNumberFormat, isFiniteNumber, SOLAR_ACCENT } from './format';

interface CashflowChartProps {
  cashflow: number[];
  paybackYears?: number;
  height?: number;
}

const NoData: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400">
    {label}
  </div>
);

export const CashflowChart: React.FC<CashflowChartProps> = ({
  cashflow,
  paybackYears,
  height = 220,
}) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  // Garde-fou recharts v3 : on ne garde que des points finis et on les indexe proprement.
  const data = (Array.isArray(cashflow) ? cashflow : [])
    .map((v, i) => ({ year: i, value: v }))
    .filter((d) => isFiniteNumber(d.value));

  if (data.length === 0) {
    return <NoData label={t('solar.noData')} />;
  }

  const hasPayback = isFiniteNumber(paybackYears);
  const paybackX = hasPayback ? Math.round(paybackYears as number) : undefined;

  return (
    <div className="w-full" style={{ minHeight: height }}>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
          <defs>
            <linearGradient id="cashflowFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SOLAR_ACCENT} stopOpacity={0.18} />
              <stop offset="100%" stopColor={SOLAR_ACCENT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickLine={false}
            axisLine={{ stroke: 'rgba(148,163,184,0.3)' }}
          />
          <YAxis
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={(v) => nf(Number(v))}
          />
          <Tooltip
            cursor={{ stroke: 'rgba(148,163,184,0.4)' }}
            contentStyle={{
              borderRadius: '14px',
              border: 'none',
              background: 'rgba(15,23,42,0.95)',
              color: '#fff',
              fontSize: '12px',
            }}
            labelFormatter={(label) => `${t('solar.year')} ${label}`}
            formatter={(value: number | string) => [`${nf(Number(value))} €`, t('solar.cashflow')]}
          />
          <ReferenceLine y={0} stroke="rgba(148,163,184,0.6)" strokeWidth={1} />
          {paybackX !== undefined && (
            <ReferenceLine
              x={paybackX}
              stroke={SOLAR_ACCENT}
              strokeDasharray="4 4"
              label={{
                value: t('solar.paybackYears', { value: paybackX }),
                position: 'insideTopRight',
                fill: SOLAR_ACCENT,
                fontSize: 10,
                fontWeight: 700,
              }}
            />
          )}
          <Area
            type="monotone"
            dataKey="value"
            stroke={SOLAR_ACCENT}
            strokeWidth={2.5}
            fill="url(#cashflowFill)"
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default CashflowChart;
