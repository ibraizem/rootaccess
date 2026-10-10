// Hook de polling partagé pour les jobs solaires batch (Discover / Liste / CRM).
// Mappe `results[]` → `SolarResultRow[]` et s'arrête sur completed/failed.
// Un `labelFor(leadId)` optionnel permet de surcharger le libellé de ligne
// (ex. nom du lead CRM au lieu de l'id). Nettoyage de l'intervalle au unmount.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SolarResultRow } from '../SolarResultsTable';
import type { SolarEstimate } from '../../../services/solar-api';

// Statut générique commun aux deux backends (RA et crm-backend).
export interface SolarBatchStatus {
  status?: 'pending' | 'running' | 'completed' | 'failed' | string;
  total?: number;
  completed?: number;
  results?: Array<{
    lead_id: string;
    status?: string;
    error?: string;
    estimate?: SolarEstimate;
  }>;
}

interface UseSolarJobPollingResult {
  start: (jobId: string) => void;
  status: SolarBatchStatus | null;
  rows: SolarResultRow[];
  running: boolean;
  error: string | null;
}

const TERMINAL = new Set(['completed', 'failed']);

/**
 * @param fetchStatus  Récupère le statut d'un job (RA: solarJobStatus, CRM: batchStatus).
 * @param labelFor     Optionnel : libellé d'affichage pour un lead_id donné.
 */
export function useSolarJobPolling(
  fetchStatus: (jobId: string) => Promise<SolarBatchStatus>,
  intervalMs = 2500,
  labelFor?: (leadId: string) => string | undefined,
): UseSolarJobPollingResult {
  const [status, setStatus] = useState<SolarBatchStatus | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobIdRef = useRef<string | null>(null);
  const fetchRef = useRef(fetchStatus);
  const labelRef = useRef(labelFor);
  fetchRef.current = fetchStatus;
  labelRef.current = labelFor;

  const clear = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const poll = useCallback(async () => {
    const id = jobIdRef.current;
    if (!id) return;
    try {
      const s = await fetchRef.current(id);
      setStatus(s);
      if (s.status && TERMINAL.has(s.status)) {
        setRunning(false);
        clear();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setRunning(false);
      clear();
    }
  }, [clear]);

  const start = useCallback(
    (jobId: string) => {
      clear();
      jobIdRef.current = jobId;
      setStatus(null);
      setError(null);
      setRunning(true);
      // Premier poll immédiat, puis intervalle.
      void poll();
      timerRef.current = setInterval(() => void poll(), intervalMs);
    },
    [clear, poll, intervalMs],
  );

  // Nettoyage au démontage.
  useEffect(() => clear, [clear]);

  const rows: SolarResultRow[] = (status?.results ?? []).map((r) => ({
    key: r.lead_id,
    label: labelRef.current?.(r.lead_id) || r.lead_id,
    estimate: r.estimate,
    status: r.status,
    error: r.error,
  }));

  return { start, status, rows, running, error };
}

export default useSolarJobPolling;
