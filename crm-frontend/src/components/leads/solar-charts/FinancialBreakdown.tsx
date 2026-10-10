// Décomposition financière sobre : CAPEX HT → +TVA → −prime → Net (net mis en avant)
// sous forme de barre segmentée + 4 lignes labellisées, plus 2 chips KPI TRI / VAN.
// Pas de chart lourd ; barres/lignes propres, corporate. Nombres localisés.

import React from 'react';
import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import { useNumberFormat, isFiniteNumber, SOLAR_ACCENT, SLATE_NEUTRAL } from './format';
import { cn } from '../../../lib/utils';

interface FinancialBreakdownProps {
  capexHt: number;
  tva: number;
  prime: number;
  netCapex: number;
  tri: number; // ratio (ex: 0.12 -> 12 %)
  van: number;
}

const Row: React.FC<{
  label: string;
  value: string;
  sign?: '+' | '−';
  emphasis?: boolean;
  dotColor?: string;
}> = ({ label, value, sign, emphasis, dotColor }) => (
  <div
    className={cn(
      'flex items-center justify-between py-2',
      emphasis && 'mt-1 rounded-xl bg-amber-50 dark:bg-amber-900/15 px-3',
    )}
  >
    <span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
      {dotColor && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: dotColor }} />}
      {label}
    </span>
    <span
      className={cn(
        'tabular-nums',
        emphasis
          ? 'text-sm font-black text-amber-600 dark:text-amber-400'
          : 'text-xs font-bold text-slate-900 dark:text-white',
      )}
    >
      {sign && <span className="mr-0.5 text-slate-400">{sign}</span>}
      {value} €
    </span>
  </div>
);

const Chip: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex flex-1 flex-col gap-1 rounded-2xl border border-slate-200/60 dark:border-slate-800/50 bg-white/40 dark:bg-slate-900/40 p-3">
    <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400">
      <TrendingUp size={12} className="text-amber-500" />
      {label}
    </span>
    <span className="text-sm font-black tabular-nums text-slate-900 dark:text-white">{value}</span>
  </div>
);

export const FinancialBreakdown: React.FC<FinancialBreakdownProps> = ({
  capexHt,
  tva,
  prime,
  netCapex,
  tri,
  van,
}) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();

  const sHt = isFiniteNumber(capexHt) ? capexHt : 0;
  const sTva = isFiniteNumber(tva) ? tva : 0;
  const sPrime = isFiniteNumber(prime) ? prime : 0;
  const sNet = isFiniteNumber(netCapex) ? netCapex : 0;

  // Barre segmentée : HT + TVA = total brut ; la prime se déduit. Largeurs en %.
  const gross = sHt + sTva;
  const htPct = gross > 0 ? (sHt / gross) * 100 : 100;
  const tvaPct = gross > 0 ? (sTva / gross) * 100 : 0;
  const primePct = gross > 0 ? Math.min(100, (sPrime / gross) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Barre segmentée brut (HT + TVA) avec retrait visuel de la prime */}
      <div className="space-y-1.5">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div style={{ width: `${htPct}%`, background: SOLAR_ACCENT }} />
          <div style={{ width: `${tvaPct}%`, background: SLATE_NEUTRAL }} />
        </div>
        {primePct > 0 && (
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-transparent">
            <div
              className="rounded-full"
              style={{ width: `${primePct}%`, background: '#10b981', opacity: 0.7 }}
            />
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
        <Row label={t('solar.capexHt')} value={nf(sHt)} dotColor={SOLAR_ACCENT} />
        <Row label={t('solar.tva')} value={nf(sTva)} sign="+" dotColor={SLATE_NEUTRAL} />
        <Row label={t('solar.prime')} value={nf(sPrime)} sign="−" dotColor="#10b981" />
        <Row label={t('solar.netCapex')} value={nf(sNet)} emphasis />
      </div>

      <div className="flex gap-2">
        <Chip
          label={t('solar.tri')}
          value={isFiniteNumber(tri) ? `${nf(tri * 100, 1)} %` : '—'}
        />
        <Chip label={t('solar.van')} value={isFiniteNumber(van) ? `${nf(van)} €` : '—'} />
      </div>
    </div>
  );
};

export default FinancialBreakdown;
