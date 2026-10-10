// En-tête de la carte de résultat Allax Lead.
// Affiche le nom + dénomination légale, badge "Déjà dans le CRM" et jauge de priorité.

import React from 'react';
import { Building2 } from 'lucide-react';
import { Badge } from '../../ui/Badge';
import type { LeadExtractData } from '../../../services/ra-api';

interface Props {
  company: LeadExtractData['company'];
  domain: string;
  alreadyInCrm?: boolean;
  priorityScore?: number;
}

export const ResultHeader: React.FC<Props> = ({ company, domain, alreadyInCrm, priorityScore }) => {
  const name = company.name || domain;
  const legal = company.denomination_legale;
  const showLegal = legal && legal.toLowerCase() !== name.toLowerCase();

  const pctValue = priorityScore != null ? Math.round(priorityScore * 100) : null;
  const barColor =
    pctValue == null ? ''
    : pctValue >= 80 ? 'from-emerald-500 to-green-400'
    : pctValue >= 50 ? 'from-amber-500 to-yellow-400'
    : 'from-red-500 to-rose-400';

  return (
    <header className="space-y-2">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <Building2 size={14} />
        {domain}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {company.favicon_url && (
            <img
              src={company.favicon_url}
              alt=""
              className="w-8 h-8 rounded-lg object-contain bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/50 shrink-0"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          )}
          <div className="min-w-0">
            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">
              {name}
            </h3>
            {showLegal && (
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {legal}
              </div>
            )}
          </div>
        </div>
        {alreadyInCrm && (
          <Badge
            variant="secondary"
            className="shrink-0 bg-slate-200/70 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300"
          >
            Déjà dans le CRM
          </Badge>
        )}
      </div>

      {pctValue != null && (
        <div className="pt-1">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Priorité
            </div>
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">{pctValue}%</div>
          </div>
          <div className="h-2 w-full bg-slate-200/60 dark:bg-slate-700/50 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full bg-linear-to-r ${barColor} transition-all duration-700 ease-out`}
              style={{ width: `${pctValue}%` }}
            />
          </div>
        </div>
      )}
    </header>
  );
};
