// Répartition énergie : autoconsommation vs surplus revendu (recharts PieChart donut,
// 2 parts). Amber = autoconso, slate/blue = surplus. Centre = % d'autoconsommation.
// Légende = valeurs + %. Garde-fou : total <= 0 ou non-fini -> message.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useNumberFormat, isFiniteNumber, SOLAR_ACCENT, SLATE_NEUTRAL } from './format';

interface EnergySplitDonutProps {
  selfConsumed: number;
  surplus: number;
  size?: number;
}

export const EnergySplitDonut: React.FC<EnergySplitDonutProps> = ({
  selfConsumed,
  surplus,
  size = 160,
}) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const self = isFiniteNumber(selfConsumed) && selfConsumed > 0 ? selfConsumed : 0;
  const sur = isFiniteNumber(surplus) && surplus > 0 ? surplus : 0;
  const total = self + sur;

  if (total <= 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400">
        {t('solar.noData')}
      </div>
    );
  }

  const selfPct = Math.round((self / total) * 100);
  const surPct = 100 - selfPct;
  const data = [
    { name: t('solar.selfConsumption'), value: self, color: SOLAR_ACCENT },
    { name: t('solar.surplus'), value: sur, color: SLATE_NEUTRAL },
  ];

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-black tabular-nums text-amber-500 leading-none">
            {selfPct}%
          </span>
          <span className="mt-1 text-[9px] font-black uppercase tracking-widest text-slate-400">
            {t('solar.selfConsumption')}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm" style={{ background: SOLAR_ACCENT }} />
          <span className="font-medium text-slate-500 dark:text-slate-400">
            {t('solar.selfConsumption')}
          </span>
          <span className="font-black tabular-nums text-slate-900 dark:text-white">
            {nf(self)} kWh · {selfPct}%
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm" style={{ background: SLATE_NEUTRAL }} />
          <span className="font-medium text-slate-500 dark:text-slate-400">
            {t('solar.surplus')}
          </span>
          <span className="font-black tabular-nums text-slate-900 dark:text-white">
            {nf(sur)} kWh · {surPct}%
          </span>
        </div>
      </div>
    </div>
  );
};

export default EnergySplitDonut;
