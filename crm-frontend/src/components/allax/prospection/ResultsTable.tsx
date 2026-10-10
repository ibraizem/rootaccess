import React, { useMemo } from 'react';
import { Download, FileSpreadsheet, Zap, Sparkles } from 'lucide-react';
import { ResultRow } from './ResultRow';
import { exportCsv, exportXlsx } from '../../../services/prospection/export';
import type { ProspectRow } from '../../../services/prospection/types';

interface ResultsTableProps {
  rows: ProspectRow[];
  selectedKeys: string[];
  enrichPct: number;
  citiesCovered: number;
  citiesTotal: number;
  isMaxMode: boolean;
  onToggle: (key: string) => void;
  onToggleAll: () => void;
}

export const ResultsTable: React.FC<ResultsTableProps> = ({
  rows, selectedKeys, enrichPct, citiesCovered, citiesTotal, isMaxMode, onToggle, onToggleAll,
}) => {
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  if (!rows.length) return null;

  const allSelected = rows.length > 0 && rows.every((r) => selectedSet.has(r.key));
  const selectedRows = rows.filter(r => selectedSet.has(r.key));
  const exportRows = selectedRows.length > 0 ? selectedRows : rows;
  const costPerLead = isMaxMode ? 0.25 : 0.02;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            {rows.length} entreprise{rows.length > 1 ? 's' : ''}
          </span>
          {selectedKeys.length > 0 && (
            <span className="text-[10px] font-bold text-primary-600 bg-primary-50 px-2 py-0.5 rounded dark:bg-primary-900/30 dark:text-primary-300">
              {selectedKeys.length} sélectionné{selectedKeys.length > 1 ? 's' : ''}
            </span>
          )}
          <span className={cn(
            "flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded",
            isMaxMode
              ? "text-amber-600 bg-amber-50 dark:bg-amber-900/30 dark:text-amber-300"
              : "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-300"
          )}>
            {isMaxMode ? <Sparkles size={10} /> : <Zap size={10} />}
            {costPerLead.toFixed(2)} €
          </span>
        </div>
        <div className="flex items-center gap-3">
          {enrichPct < 100 && (
            <div className="flex items-center gap-2 text-[10px] text-slate-500">
              <span>Enrichissement {enrichPct}%</span>
              <span className="inline-block h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <span className="block h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${enrichPct}%` }} />
              </span>
            </div>
          )}
          {citiesTotal > 1 && citiesCovered < citiesTotal && (
            <span className="text-[10px] text-amber-600 font-bold">
              {citiesCovered}/{citiesTotal} villes
            </span>
          )}

          <button
            onClick={() => exportCsv(exportRows)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-all"
            title="Télécharger CSV"
          >
            <Download size={12} /> CSV
          </button>
          <button
            onClick={() => exportXlsx(exportRows)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-all"
            title="Télécharger Excel"
          >
            <FileSpreadsheet size={12} /> XLSX
          </button>

          <button onClick={onToggleAll} className="text-[10px] font-bold text-slate-500 underline underline-offset-2 hover:text-slate-700 transition-all">
            {allSelected ? 'Tout déselectionner' : 'Tout sélectionner'}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
              <th className="px-2 py-2 w-8"><input type="checkbox" checked={allSelected} onChange={onToggleAll} className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer" /></th>
              <th className="px-2 py-2">Entreprise</th>
              <th className="px-2 py-2">Téléphone</th>
              <th className="px-2 py-2">Email</th>
              <th className="px-2 py-2">Décideur</th>
              <th className="px-2 py-2">Sources</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => <ResultRow key={r.key} row={r} selected={selectedSet.has(r.key)} onToggle={onToggle} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
};

function cn(...classes: (string | false | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}
