// Allax Lead — Historique des jobs bulk + drill enrichi par row.

import React, { useEffect, useState } from 'react';
import { History as HistoryIcon, ChevronDown, ChevronRight, ExternalLink, Target } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { LeadResultCard, isDecisionMaker } from '../../components/allax/LeadResultCard';
import { CampaignInjectionModal } from '../../components/allax/CampaignInjectionModal';
import {
  raApi,
  type LeadsJobStatus,
  type LeadRow,
  type LeadExtractData,
  type LeadDecisionMaker,
} from '../../services/ra-api';
import { PageHeader } from '../../components/PageHeader';

export const History: React.FC = () => {
  const { error: showError } = useToast();
  const [jobs, setJobs] = useState<LeadsJobStatus[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [tier, setTier] = useState<'pro' | 'max'>('max');
  const [drillId, setDrillId] = useState<string | null>(null);
  const [drillRows, setDrillRows] = useState<LeadRow[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [isInjectModalOpen, setIsInjectModalOpen] = useState(false);
  const [hideInCrm, setHideInCrm] = useState(false);
  const [minPriority, setMinPriority] = useState(0);

  useEffect(() => {
    setLoadingJobs(true);
    raApi
      .leadsJobsList(tier === 'max')
      .then(setJobs)
      .catch((e) => showError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingJobs(false));
  }, [tier]);

  const drill = async (id: string) => {
    setDrillId(id);
    setExpandedRowId(null);
    setHideInCrm(false);
    setMinPriority(0);
    setDrillRows([]);
    setDrillError(null);
    setDrillLoading(true);
    try {
      // Charge TOUS les leads du job (pagination : le plafond API est 200/page).
      const PAGE_SIZE = 200;
      const all: LeadRow[] = [];
      for (let page = 1; page <= 100; page++) {
        const r = await raApi.leadsJobsDrill(id, tier === 'max', page, PAGE_SIZE);
        all.push(...r);
        if (r.length < PAGE_SIZE) break;
      }
      setDrillRows(all);
    } catch (e) {
      setDrillRows([]);
      setDrillError(e instanceof Error ? e.message : String(e));
    } finally {
      setDrillLoading(false);
    }
  };

  // Liste affichée : tri par priorité décroissante (sans muter l'état source)
  // puis application des filtres locaux.
  const displayRows = drillRows
    .slice()
    .sort((a, b) => {
      const pa = (a.data as { priority_score?: number })?.priority_score ?? 0;
      const pb = (b.data as { priority_score?: number })?.priority_score ?? 0;
      return pb - pa;
    })
    .filter((row) => {
      const d = row.data as { priority_score?: number; already_in_crm?: boolean };
      if (hideInCrm && d?.already_in_crm === true) return false;
      if ((d?.priority_score ?? 0) * 100 < minPriority) return false;
      return true;
    });

  return (
    <div className="space-y-4 pb-12">

      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <HistoryIcon className="text-primary-500" size={16} />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Historique des jobs
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Crawl et extractions passées
              </p>
            </div>
          </div>
        }
        right={
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as 'pro' | 'max')}
            className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="pro">Pro</option>
            <option value="max">Max</option>
          </select>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">

      {loadingJobs && jobs.length === 0 ? (
        <Card className="space-y-3">
          <Skeleton variant="text" width="30%" height={16} />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} height={40} />
          ))}
        </Card>
      ) : (
      <Card noPadding>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              {['ID', 'Statut', 'Requêtes', 'Avancement', 'Coût', 'Créé', ''].map((h, i) => (
                <th
                  key={i}
                  className="text-left px-4 py-3 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr
                key={j.id}
                className="border-t border-slate-200/60 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-900/30"
              >
                <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {j.id.slice(0, 8)}…
                </td>
                <td className="px-4 py-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {j.status}
                  </span>
                </td>
                <td className="px-4 py-3">{j.queries.length}</td>
                <td className="px-4 py-3">
                  {j.completed}/{j.total}
                </td>
                <td className="px-4 py-3">€{j.total_cost.toFixed(3)}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {new Date(j.created_at).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  <Button variant="ghost" size="sm" onClick={() => drill(j.id)}>
                    Détail →
                  </Button>
                </td>
              </tr>
            ))}
            {jobs.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  Aucun job pour le moment.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </Card>
      )}

      {drillId && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Détail · {drillId.slice(0, 8)} ·{' '}
              {displayRows.length < drillRows.length
                ? `${displayRows.length} leads (sur ${drillRows.length})`
                : `${drillRows.length} leads`}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setDrillId(null)}>
              ✕
            </Button>
          </div>

          {drillLoading && (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} height={56} />
              ))}
            </div>
          )}

          {!drillLoading && drillError && (
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              Le chargement du détail a échoué. Réessayez.
            </p>
          )}

          {!drillLoading && !drillError && drillRows.length > 0 && (
            <div className="pb-2 border-b border-slate-200/60 dark:border-slate-800/50">
              <Button
                onClick={() => setIsInjectModalOpen(true)}
                variant="primary"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-1.5"
              >
                <Target size={16} />
                Injecter ces {drillRows.length} leads dans le CRM
              </Button>
            </div>
          )}

          {!drillLoading && !drillError && drillRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/50">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hideInCrm}
                  onChange={(e) => setHideInCrm(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                />
                Masquer ceux déjà dans le CRM
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-bold uppercase tracking-wider text-slate-500">
                  Priorité min.
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={minPriority}
                  onChange={(e) => setMinPriority(Number(e.target.value))}
                  className="accent-blue-600"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minPriority}
                  onChange={(e) =>
                    setMinPriority(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-14 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>
          )}

          {drillLoading || drillError ? null : drillRows.length === 0 ? (
            <p className="text-sm text-slate-500">Aucun lead dans ce détail.</p>
          ) : displayRows.length === 0 ? (
            <p className="text-sm text-slate-500">Aucun lead ne correspond aux filtres.</p>
          ) : (
            <div className="space-y-2">
              {displayRows.map((r) => {
                const data = (r.data ?? {}) as Partial<LeadExtractData>;
                const company = data.company ?? {};
                const contacts: LeadDecisionMaker[] = data.contacts ?? [];
                const dms = contacts.filter(isDecisionMaker);
                const intent = data.signals?.intent_score;
                const isExpanded = expandedRowId === r.id;
                return (
                  <div
                    key={r.id}
                    className="border border-slate-200/60 dark:border-slate-800/50 rounded-xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {company.name || data.domain || '—'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {data.domain || '—'} · {contacts.length} contacts · {dms.length}{' '}
                            décideur{dms.length > 1 ? 's' : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          {intent != null && (
                            <span>
                              <span className="font-bold uppercase tracking-wider text-slate-500 mr-1">
                                Intent
                              </span>
                              <span className="text-blue-600 dark:text-blue-400 font-bold">
                                {Math.round(intent * 100)}%
                              </span>
                            </span>
                          )}
                          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </div>
                      </div>
                    </button>
                    {isExpanded && (
                      <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30 border-t border-slate-200/60 dark:border-slate-800/50">
                        <LeadResultCard data={data as LeadExtractData} />
                        {r.source_url && (
                          <a
                            href={r.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-3 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Source <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <CampaignInjectionModal
        isOpen={isInjectModalOpen}
        onClose={() => setIsInjectModalOpen(false)}
        leads={drillRows.map((r) => r.data).filter(Boolean)}
        defaultCampaignName={
          drillId
            ? `Campagne Allax - Job ${drillId.slice(0, 8)}`
            : undefined
        }
      />
      </div>
    </div>
  );
};
