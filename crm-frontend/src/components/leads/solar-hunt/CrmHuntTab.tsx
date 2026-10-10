// Onglet CRM de la chasse de masse solaire.
// Picker de leads CRM (réutilise useLeads → apiService.getLeads) → sélection →
// /api/leads/solar/batch (crm-backend, persiste sur les leads) → polling → table.
// Pas d'hypothèses : le crm-backend applique sa propre SolarConfig.

import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2, Search } from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { useLeads } from '../../../hooks/useLeads';
import { solarApi } from '../../../services/solar-api';
import { SolarResultsTable } from '../SolarResultsTable';
import { useSolarJobPolling } from './useSolarJobPolling';

const PAGE_SIZE = 50;

export const CrmHuntTab: React.FC = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  const nf = (n: number) => new Intl.NumberFormat(locale).format(n);

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { leads, loading } = useLeads({ page: 1, limit: PAGE_SIZE, search: search.trim() || undefined });

  // Libellé d'affichage par lead (nom / adresse), pour la table et le polling.
  const labelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const l of leads) {
      const parts = [l.company || l.contactName, l.address || l.city].filter(Boolean);
      m[l.id] = parts.join(' — ') || l.id;
    }
    return m;
  }, [leads]);
  const labelFor = useCallback((id: string) => labelMap[id], [labelMap]);

  const { start, status, rows, running, error: pollError } = useSolarJobPolling(
    solarApi.batchStatus,
    2500,
    labelFor,
  );

  const allIds = useMemo(() => leads.map((l) => l.id), [leads]);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.includes(id));

  const toggleOne = (id: string, checked: boolean) =>
    setSelected((prev) => (checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)));

  const toggleAll = (checked: boolean) =>
    setSelected((prev) =>
      checked ? Array.from(new Set([...prev, ...allIds])) : prev.filter((id) => !allIds.includes(id)),
    );

  const run = async () => {
    if (selected.length === 0 || launching || running) return;
    setError(null);
    setLaunching(true);
    try {
      const job = await solarApi.startBatch(selected);
      start(job.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLaunching(false);
    }
  };

  const progress = status ? { done: status.completed ?? 0, total: status.total ?? 0 } : null;
  const busy = launching || running;

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 dark:border-slate-800">
        <div className="mb-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('solarHunting.crmSearch')}
          />
        </div>

        <div className="mb-2 flex items-center justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 accent-amber-500"
              checked={allSelected}
              onChange={(e) => toggleAll(e.target.checked)}
            />
            {t('solarHunting.selectAll')}
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {t('solarHunting.selected', { count: selected.length })}
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto rounded-2xl border border-slate-200/60 dark:border-slate-800/50">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-xs text-slate-400">
              <Loader2 size={14} className="animate-spin" />
              {t('common.loading', 'Chargement…')}
            </div>
          ) : leads.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              <Search size={14} className="mx-auto mb-1" />
              {t('solarHunting.noResults')}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/50 dark:divide-slate-800/40">
              {leads.map((l) => {
                const checked = selected.includes(l.id);
                const sub = [l.address, l.city].filter(Boolean).join(', ');
                return (
                  <li key={l.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-amber-500"
                        checked={checked}
                        onChange={(e) => toggleOne(l.id, e.target.checked)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {l.company || l.contactName || l.id}
                        </span>
                        {sub && (
                          <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {sub}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {progress && (
            <span className="inline-flex items-center gap-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {running && <Loader2 size={13} className="animate-spin" />}
              {t('solarHunting.progress', { done: nf(progress.done), total: nf(progress.total) })}
            </span>
          )}
          <Button
            size="lg"
            className="ml-auto"
            isLoading={busy}
            disabled={selected.length === 0 || busy}
            onClick={run}
          >
            {t('solarHunting.runCrm')}
          </Button>
        </div>

        {(error || pollError) && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-800/50 dark:bg-rose-900/20 dark:text-rose-300">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            {error || pollError}
          </div>
        )}
      </Card>

      {rows.length > 0 && <SolarResultsTable rows={rows} />}
    </div>
  );
};

export default CrmHuntTab;
