// Jauge radiale de score 0–100 (recharts RadialBarChart, une seule barre + track
// de fond). Score centré, couleur selon le seuil (≥70 emerald / ≥40 amber / slate).
// Sobre & corporate. Garde-fou : score borné [0,100], NaN -> 0.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts';
import { scoreColor, scoreTextClass } from './format';
import { cn } from '../../../lib/utils';

interface ScoreGaugeProps {
  score: number;
  size?: number;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({ score, size = 140 }) => {
  const { t } = useTranslation();
  // Garde-fou recharts : valeur toujours finie et bornée.
  const safe = Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  const color = scoreColor(safe);
  const data = [{ name: 'score', value: safe, fill: color }];

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          innerRadius="74%"
          outerRadius="100%"
          barSize={10}
          data={data}
          startAngle={90}
          endAngle={-270}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
          <RadialBar
            background={{ fill: 'rgba(148,163,184,0.18)' }}
            dataKey="value"
            cornerRadius={20}
            angleAxisId={0}
            isAnimationActive={false}
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('text-2xl font-black tabular-nums leading-none', scoreTextClass(safe))}>
          {Math.round(safe)}
        </span>
        <span className="mt-1 text-[9px] font-black uppercase tracking-widest text-slate-400">
          {t('solar.score')}
        </span>
      </div>
    </div>
  );
};

export default ScoreGauge;
