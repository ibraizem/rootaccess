// Onglet Discover de la chasse de masse solaire.
// Secteur (+ zone, limite) → /v1/maps/search → POIs avec lat/lng →
// /v1/solar/jobs (RA) → polling → SolarResultsTable.
// Utilise Maps search (POIs avec coordonnées réelles) au lieu de leadsDiscover
// (domaines corporate non géocodables → échec moteur solaire).

import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2, Search } from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { raApi, type MapsPoi } from '../../../services/ra-api';
import { SolarResultsTable } from '../SolarResultsTable';
import { useSolarJobPolling } from './useSolarJobPolling';

interface DiscoverHuntTabProps {
  assumptions: Record<string, unknown>;
  disabled?: boolean;
}

export const DiscoverHuntTab: React.FC<DiscoverHuntTabProps> = ({ assumptions, disabled }) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('fr') ? 'fr-FR' : 'en-US';
  const nf = (n: number) => new Intl.NumberFormat(locale).format(n);

  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [limit, setLimit] = useState(20);
  const [foundCount, setFoundCount] = useState<number | null>(null);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Map lead_id → libellé (nom/adresse du POI) construit au lancement.
  const [labels, setLabels] = useState<Record<string, string>>({});
  const labelFor = useCallback((id: string) => labels[id], [labels]);

  const { start, status, rows, running, error: pollError } = useSolarJobPolling(
    raApi.solarJobStatus,
    2500,
    labelFor,
  );

  const run = async () => {
    if (disabled || !assumptions || !industry.trim() || launching || running) return;
    setError(null);
    setFoundCount(null);
    setLaunching(true);
    try {
      // Construit la requête Maps depuis les deux champs secteur + zone.
      const query = [industry.trim(), location.trim()].filter(Boolean).join(' ');
      const res = await raApi.mapsSearch({ query, limit });

      const pois = res.pois ?? [];
      setFoundCount(pois.length);

      const nextLabels: Record<string, string> = {};
      const items: Array<{ lead_id: string; lat?: number; lon?: number; address?: string }> = [];

      pois.forEach((poi: MapsPoi, i: number) => {
        // Ignore les POIs sans coordonnées NI adresse (non exploitables par le moteur solaire).
        if (poi.lat == null && poi.lng == null && !poi.address) return;

        const leadId = poi.google_url || poi.title || `m${i}`;
        const label = poi.title || poi.address || leadId;
        nextLabels[leadId] = label;

        items.push({
          lead_id: leadId,
          // Passe lat/lon directement → le moteur solaire skipe le géocodage.
          ...(poi.lat != null && poi.lng != null
            ? { lat: poi.lat, lon: poi.lng }
            : {}),
          address: poi.address,
        });
      });

      if (items.length === 0) {
        setError(t('solarHunting.noResults'));
        return;
      }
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Input
              label={t('solarHunting.industry')}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder={t('prospection.sectorPlaceholder')}
            />
          </div>
          <Input
            label={t('solarHunting.zone')}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t('prospection.zonePlaceholder')}
          />
          <Input
            label={t('solarHunting.limit')}
            type="number"
            min={1}
            value={limit}
            onChange={(e) => setLimit(Math.max(1, parseInt(e.target.value, 10) || 1))}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            {foundCount != null && (
              <span className="inline-flex items-center gap-1">
                <Search size={13} className="text-amber-500" />
                {t('solarHunting.found', { count: foundCount })}
              </span>
            )}
            {progress && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                {running && <Loader2 size={13} className="animate-spin" />}
                {t('solarHunting.progress', { done: nf(progress.done), total: nf(progress.total) })}
              </span>
            )}
          </div>
          <Button
            size="lg"
            isLoading={busy}
            disabled={disabled || !industry.trim() || busy}
            onClick={run}
          >
            {t('solarHunting.runHunt')}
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

export default DiscoverHuntTab;
