import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Sun, Loader2 } from 'lucide-react';
import { solarApi } from '../../services/solar-api';
import { Button } from '../ui/Button';

/**
 * Barre d'action batch « analyser le solaire (lot) » sur les leads sélectionnés.
 * Lance le job via solarApi.startBatch puis poll solarApi.batchStatus toutes les 2s,
 * affiche completed/total, et appelle onDone (refetch liste) à completed|failed.
 */
export function SolarBatchBar({ selectedIds, onDone }: { selectedIds: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [starting, setStarting] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function start() {
    if (jobId || starting) return;
    setStarting(true);
    try {
      const { id } = await solarApi.startBatch(selectedIds);
      setProgress({ completed: 0, total: selectedIds.length });
      setJobId(id);
    } catch {
      setProgress(null);
    } finally {
      setStarting(false);
    }
  }

  useEffect(() => {
    if (!jobId) return;
    timer.current = setInterval(async () => {
      try {
        const s = await solarApi.batchStatus(jobId);
        setProgress({ completed: s.completed ?? 0, total: s.total ?? selectedIds.length });
        if (s.status === 'completed' || s.status === 'failed') {
          if (timer.current) clearInterval(timer.current);
          timer.current = null;
          setJobId(null);
          onDone();
        }
      } catch {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
        setJobId(null);
      }
    }, 2000);
    return () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  // Nettoyage du timer au démontage.
  useEffect(() => {
    return () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };
  }, []);

  if (selectedIds.length === 0) return null;

  const running = !!jobId || starting;

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={start}
        disabled={running}
        className="text-amber-600 border-amber-200 hover:bg-amber-50 dark:border-amber-900/50 dark:hover:bg-amber-900/20 h-8 text-[11px] px-2"
      >
        {running ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Sun size={14} className="mr-1.5" />}
        {t('solar.analyzeBatch')} ({selectedIds.length})
      </Button>
      {progress && (
        <span className="text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
          {progress.completed}/{progress.total}
        </span>
      )}
    </div>
  );
}
