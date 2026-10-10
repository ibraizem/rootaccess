// Onglet Liste de la chasse de masse solaire.
// Textarea (une adresse par ligne) → /v1/solar/jobs (RA) → polling → table.

import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Textarea } from '../../ui/Textarea';
import { raApi } from '../../../services/ra-api';
import { SolarResultsTable } from '../SolarResultsTable';
import { useSolarJobPolling } from './useSolarJobPolling';

interface ListHuntTabProps {
  assumptions: Record<string, unknown>;
  disabled?: boolean;
}

export const ListHuntTab: React.FC<ListHuntTabProps> = ({ assumptions, disabled }) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  const nf = (n: number) => new Intl.NumberFormat(locale).format(n);

  const [text, setText] = useState('');
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [labels, setLabels] = useState<Record<string, string>>({});
  const labelFor = useCallback((id: string) => labels[id], [labels]);

  const { start, status, rows, running, error: pollError } = useSolarJobPolling(
    raApi.solarJobStatus,
    2500,
    labelFor,
  );

  const run = async () => {
    if (disabled || !assumptions || launching || running) return;
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setError(t('solarHunting.emptyInput'));
      return;
    }
    setError(null);
    setLaunching(true);
    try {
      const nextLabels: Record<string, string> = {};
      const items = lines.map((line, i) => {
        const leadId = `l${i}`;
        nextLabels[leadId] = line;
        return { lead_id: leadId, address: line };
      });
      setLabels(nextLabels);
      const job = await raApi.solarJobsCreate(items, assumptions);
      start(job.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLaunching(false);
    }
  };

  const progress = useMemo(() => {
    if (!status) return null;
    return { done: status.completed ?? 0, total: status.total ?? 0 };
  }, [status]);

  const busy = launching || running;

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 dark:border-slate-800">
        <label className="mb-2 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('solarHunting.listLabel')}
        </label>
        <Textarea
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('solarHunting.listHint')}
        />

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
            disabled={disabled || busy}
            onClick={run}
          >
            {t('solarHunting.runList')}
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

export default ListHuntTab;
