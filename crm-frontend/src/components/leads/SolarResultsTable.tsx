// Tableau de résultats solaires — purement présentationnel.
// Reçoit des lignes `{ key, label, estimate?, status?, error? }` (typiquement
// les résultats d'un job batch côté agent suivant) et les affiche triées par
// score de potentiel décroissant par défaut. Les lignes sans estimation /
// en erreur coulent en bas. En-têtes triables (client-side). Une ligne peut
// se déplier pour afficher la `SolarResultCard` complète.
// 100% i18n. Nombres formatés selon la locale.

import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, AlertTriangle, Loader2 } from 'lucide-react';
import type { SolarEstimate } from '../../services/solar-api';
import { SolarResultCard, SolarScorePill } from './SolarResultCard';
import { cn } from '../../lib/utils';

export interface SolarResultRow {
  key: string;
  label: string;
  estimate?: SolarEstimate;
  status?: string;
  error?: string;
}

interface SolarResultsTableProps {
  rows: SolarResultRow[];
  className?: string;
}

type SortKey = 'label' | 'power' | 'production' | 'payback' | 'score';
type SortDir = 'asc' | 'desc';

function useNumberFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  return (value: number, digits = 0) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    }).format(value);
}

/** Renvoie la valeur triable d'une ligne pour une colonne donnée.
 *  Les lignes sans estimation retournent une sentinelle qui les fait couler
 *  en bas quel que soit le sens de tri. */
function sortValue(row: SolarResultRow, key: SortKey): number | string {
  const est = row.estimate;
  switch (key) {
    case 'label':
      return row.label?.toLowerCase() ?? '';
    case 'power':
      return est?.input.peak_kwc ?? -Infinity;
    case 'production':
      return est?.analysis.production_kwh_year ?? -Infinity;
    case 'payback': {
      const p = est?.simulation.payback_years;
      return p != null && Number.isFinite(p) ? p : Infinity;
    }
    case 'score':
      return est?.simulation.potential_score ?? -Infinity;
  }
}

const HEADER_CLASS =
  'px-3 py-2 text-left text-[10px] font-black uppercase tracking-widest text-slate-400 select-none cursor-pointer hover:text-slate-600 dark:hover:text-slate-200';

export const SolarResultsTable: React.FC<SolarResultsTableProps> = ({ rows, className }) => {
  const { t } = useTranslation();
  const nf = useNumberFormat();
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      // Score/numériques : décroissant par défaut ; label : croissant.
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const sorted = useMemo(() => {
    const withEstimate = rows.filter((r) => r.estimate && !r.error);
    const withoutEstimate = rows.filter((r) => !r.estimate || r.error);

    const cmp = (a: SolarResultRow, b: SolarResultRow) => {
      const va = sortValue(a, sortKey);
      const vb = sortValue(b, sortKey);
      let res: number;
      if (typeof va === 'string' || typeof vb === 'string') {
        res = String(va).localeCompare(String(vb));
      } else {
        res = va === vb ? 0 : va < vb ? -1 : 1;
      }
      return sortDir === 'asc' ? res : -res;
    };

    // Les lignes valides triées ; les invalides toujours en bas (triées par label).
    return [
      ...withEstimate.sort(cmp),
      ...withoutEstimate.sort((a, b) => a.label.localeCompare(b.label)),
    ];
  }, [rows, sortKey, sortDir]);

  const sortIndicator = (key: SortKey) =>
    key === sortKey ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '';

  const statusLabel = (row: SolarResultRow): React.ReactNode => {
    if (row.error) {
      return (
        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
          <AlertTriangle size={12} />
          {row.error}
        </span>
      );
    }
    if (row.estimate?.input?.source === 'manual_required') {
      return <span className="text-amber-600 dark:text-amber-400">{t('solar.sourceManual')}</span>;
    }
    const s = row.status;
    if (s === 'pending' || s === 'running') {
      return (
        <span className="inline-flex items-center gap-1 text-slate-500">
          <Loader2 size={12} className="animate-spin" />
          {s}
        </span>
      );
    }
    return <span className="text-slate-500">{s ?? '—'}</span>;
  };

  return (
    <div
      className={cn(
        'overflow-x-auto rounded-3xl border border-slate-200/60 dark:border-slate-800/50',
        className,
      )}
    >
      <table className="w-full border-collapse text-sm">
        <thead className="bg-slate-50/60 dark:bg-slate-900/40">
          <tr>
            <th className="w-8 px-2 py-2" />
            <th className={HEADER_CLASS} onClick={() => toggleSort('label')}>
              {t('solarHunting.colLabel')}
              {sortIndicator('label')}
            </th>
            <th className={cn(HEADER_CLASS, 'text-right')} onClick={() => toggleSort('power')}>
              {t('solarHunting.colPower')}
              {sortIndicator('power')}
            </th>
            <th className={cn(HEADER_CLASS, 'text-right')} onClick={() => toggleSort('production')}>
              {t('solarHunting.colProduction')}
              {sortIndicator('production')}
            </th>
            <th className={cn(HEADER_CLASS, 'text-right')} onClick={() => toggleSort('payback')}>
              {t('solarHunting.colPayback')}
              {sortIndicator('payback')}
            </th>
            <th className={cn(HEADER_CLASS, 'text-center')} onClick={() => toggleSort('score')}>
              {t('solarHunting.colScore')}
              {sortIndicator('score')}
            </th>
            <th className="px-3 py-2 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
              {t('solarHunting.colStatus')}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const est = row.estimate;
            const canExpand = !!est && !row.error;
            const isOpen = expanded === row.key;
            return (
              <React.Fragment key={row.key}>
                <tr
                  className={cn(
                    'border-t border-slate-200/50 dark:border-slate-800/40',
                    canExpand && 'cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-900/40',
                  )}
                  onClick={() => canExpand && setExpanded(isOpen ? null : row.key)}
                >
                  <td className="px-2 py-2 text-slate-400">
                    {canExpand ? (
                      isOpen ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )
                    ) : null}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                    {row.label}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {est ? nf(est.input.peak_kwc, 1) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {est
                      ? t('solar.perYear', { value: nf(est.analysis.production_kwh_year) })
                      : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {est && Number.isFinite(est.simulation.payback_years)
                      ? t('solar.paybackYears', { value: nf(est.simulation.payback_years, 1) })
                      : '—'}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {est ? <SolarScorePill score={est.simulation.potential_score} /> : '—'}
                  </td>
                  <td className="px-3 py-2 text-xs font-medium">{statusLabel(row)}</td>
                </tr>
                {isOpen && est && (
                  <tr className="border-t border-slate-200/50 dark:border-slate-800/40">
                    <td colSpan={7} className="bg-slate-50/40 dark:bg-slate-900/30 p-3">
                      <SolarResultCard estimate={est} title={row.label} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
          {sorted.length === 0 && (
            <tr>
              <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">
                —
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default SolarResultsTable;
