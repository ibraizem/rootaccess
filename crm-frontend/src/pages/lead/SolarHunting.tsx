// Allax Lead — Solar Hunting : qualification du potentiel solaire des prospects.
// Première moitié : composants de résultat partagés (SolarResultCard /
// SolarResultsTable), analyseur d'adresse ad-hoc et panneau d'hypothèses.
// Les 3 onglets de chasse de masse (Discover / Liste / CRM) sont posés par
// l'agent suivant aux points de montage `data-hunt-tab` ci-dessous.

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Sun, MapPin, AlertTriangle, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { solarApi } from '../../services/solar-api';
import { raApi } from '../../services/ra-api';
import type { SolarEstimate } from '../../services/solar-api';
import { SolarResultCard } from '../../components/leads/SolarResultCard';
import { DiscoverHuntTab } from '../../components/leads/solar-hunt/DiscoverHuntTab';
import { ListHuntTab } from '../../components/leads/solar-hunt/ListHuntTab';
import { CrmHuntTab } from '../../components/leads/solar-hunt/CrmHuntTab';
// Réexport pour que l'agent suivant câble les résultats de job dans les onglets.
export { SolarResultsTable } from '../../components/leads/SolarResultsTable';
export type { SolarResultRow } from '../../components/leads/SolarResultsTable';

type HuntTab = 'discover' | 'list' | 'crm';

/** Extrait les facteurs physiques du bloc `assumptions` pour les remonter au
 *  top-level du body `solarEstimate` (le struct RA `Assumptions` ignore ces
 *  clés ; RA les attend séparément). On passe AUSSI tout `assumptions`. */
function liftPhysicalFactors(assumptions: Record<string, unknown> | undefined) {
  const a = assumptions ?? {};
  const num = (k: string): number | undefined =>
    typeof a[k] === 'number' ? (a[k] as number) : undefined;
  return {
    exploitable_factor: num('exploitable_factor'),
    kwc_per_m2: num('kwc_per_m2'),
    grid_factor_kg_per_kwh: num('grid_factor_kg_per_kwh'),
    system_loss_pct: num('system_loss_pct'),
  };
}

export const SolarHunting: React.FC = () => {
  const { t } = useTranslation();

  // ── Config (hypothèses) chargée une fois ───────────────────────────────
  const { data: cfg, isError: configError } = useQuery({
    queryKey: ['solar-config'],
    queryFn: solarApi.getConfig,
  });

  // État local éditable des leviers, semé depuis la config.
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const [elecPrice, setElecPrice] = useState<string>('');
  const [selfConsumption, setSelfConsumption] = useState<string>('');
  const [horizon, setHorizon] = useState<string>('');
  // Hypothèses effectivement appliquées aux estimations (merge config + leviers).
  const [appliedAssumptions, setAppliedAssumptions] = useState<Record<string, unknown> | undefined>(undefined);

  // Guard : config non chargée ou en erreur → blocage des appels RA.
  const configReady = !!appliedAssumptions;

  // Semer les inputs + appliquer la config dès qu'elle arrive.
  useEffect(() => {
    const a = cfg?.assumptions as Record<string, unknown> | undefined;
    if (!a) return;
    setAppliedAssumptions(a);
    if (typeof a.elec_buy_price_eur_kwh === 'number')
      setElecPrice(String(a.elec_buy_price_eur_kwh));
    if (typeof a.self_consumption_ratio === 'number')
      setSelfConsumption(String(a.self_consumption_ratio));
    if (typeof a.horizon_years === 'number') setHorizon(String(a.horizon_years));
  }, [cfg]);

  const applyAssumptions = () => {
    const base = (cfg?.assumptions as Record<string, unknown>) ?? {};
    const next: Record<string, unknown> = { ...base, ...appliedAssumptions };
    const ep = parseFloat(elecPrice);
    const sc = parseFloat(selfConsumption);
    const hz = parseInt(horizon, 10);
    if (Number.isFinite(ep)) next.elec_buy_price_eur_kwh = ep;
    if (Number.isFinite(sc)) next.self_consumption_ratio = sc;
    if (Number.isFinite(hz)) next.horizon_years = hz;
    setAppliedAssumptions(next);
  };

  // ── Analyseur ad-hoc ───────────────────────────────────────────────────
  const [address, setAddress] = useState('');
  const [surface, setSurface] = useState('');
  const [power, setPower] = useState('');
  const [azimuth, setAzimuth] = useState('');
  const [tilt, setTilt] = useState('');

  const adhoc = useMutation<SolarEstimate, Error, void>({
    mutationFn: () => {
      if (!appliedAssumptions) return Promise.reject(new Error('config-not-ready'));
      const physical = liftPhysicalFactors(appliedAssumptions);
      const num = (s: string) => {
        const v = parseFloat(s);
        return Number.isFinite(v) ? v : undefined;
      };
      return raApi.solarEstimate({
        address: address.trim(),
        surface_m2: num(surface),
        peak_kwc: num(power),
        azimuth: num(azimuth),
        tilt: num(tilt),
        ...physical,
        assumptions: appliedAssumptions,
      });
    },
  });

  // ── Onglets chasse de masse ────────────────────────────────────────────
  const [tab, setTab] = useState<HuntTab>('discover');
  const tabs = useMemo(
    () =>
      [
        { id: 'discover' as const, label: t('solarHunting.tabDiscover') },
        { id: 'list' as const, label: t('solarHunting.tabList') },
        { id: 'crm' as const, label: t('solarHunting.tabCrm') },
      ],
    [t],
  );

  return (
    <div className="space-y-4 pb-12">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Sun size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Ciblage prospection solaire
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                {t('solarHunting.subtitle')}
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">

      {/* ── Bannière config indisponible ─────────────────────────────────── */}
      {(!configReady || configError) && (
        <div className="flex items-start gap-2 rounded-xl border border-primary-200 bg-primary-50 p-3 text-xs font-medium text-primary-800 dark:border-primary-700/40 dark:bg-primary-900/20 dark:text-primary-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-primary-500" />
          {t('solarHunting.configUnavailable')}
        </div>
      )}

      {/* ── Panneau d'hypothèses (collapsible) ───────────────────────────── */}
      <Card noPadding className="border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setAssumptionsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4"
        >
          <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
            <SlidersHorizontal size={14} className="text-primary-500" />
            {t('solarHunting.assumptionsTitle')}
          </span>
          {assumptionsOpen ? (
            <ChevronUp size={16} className="text-slate-400" />
          ) : (
            <ChevronDown size={16} className="text-slate-400" />
          )}
        </button>
        {assumptionsOpen && (
          <div className="space-y-3 px-6 pb-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label={t('solarHunting.elecPrice')}
                type="number"
                step="0.01"
                value={elecPrice}
                onChange={(e) => setElecPrice(e.target.value)}
              />
              <Input
                label={t('solarHunting.selfConsumption')}
                type="number"
                step="0.05"
                value={selfConsumption}
                onChange={(e) => setSelfConsumption(e.target.value)}
              />
              <Input
                label={t('solarHunting.horizon')}
                type="number"
                step="1"
                value={horizon}
                onChange={(e) => setHorizon(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-400">{t('solarHunting.fullConfigNote')}</p>
              <Button variant="secondary" size="sm" onClick={applyAssumptions}>
                {t('solarHunting.apply')}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* ── Analyseur d'adresse ad-hoc ───────────────────────────────────── */}
      <Card className="border-slate-200 dark:border-slate-800">
        <h3 className="mb-4 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
          <MapPin size={14} className="text-primary-500" />
          {t('solarHunting.adhocTitle')}
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2 lg:col-span-5">
            <Input
              label={t('solarHunting.address')}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <Input
            label={t('solarHunting.surfaceOptional')}
            type="number"
            value={surface}
            onChange={(e) => setSurface(e.target.value)}
          />
          <Input
            label={t('solarHunting.powerOptional')}
            type="number"
            value={power}
            onChange={(e) => setPower(e.target.value)}
          />
          <Input
            label={t('solarHunting.orientation')}
            type="number"
            value={azimuth}
            onChange={(e) => setAzimuth(e.target.value)}
          />
          <Input
            label={t('solarHunting.tilt')}
            type="number"
            value={tilt}
            onChange={(e) => setTilt(e.target.value)}
          />
          <div className="flex items-end">
            <Button
              fullWidth
              size="lg"
              isLoading={adhoc.isPending}
              disabled={!configReady || !address.trim() || adhoc.isPending}
              onClick={() => adhoc.mutate()}
            >
              {t('solarHunting.analyze')}
            </Button>
          </div>
        </div>

        {adhoc.isError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-800/50 dark:bg-rose-900/20 dark:text-rose-300">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            {(adhoc.error as any)?.response?.data?.message ||
              adhoc.error?.message ||
              t('solarHunting.analyze')}
          </div>
        )}

        {adhoc.data && (
          <div className="mt-4">
            <SolarResultCard estimate={adhoc.data} />
          </div>
        )}
      </Card>

      {/* ── Chasse de masse : scaffold d'onglets ─────────────────────────── */}
      <div>
        <h3 className="mb-3 px-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
          {t('solarHunting.huntTitle')}
        </h3>

        <div className="mb-3 flex gap-1 border-b border-slate-200/60 dark:border-slate-800/50">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={
                tab === tb.id
                  ? 'border-b-2 border-primary-500 px-4 py-2 text-xs font-black text-primary-600 dark:text-primary-400'
                  : 'border-b-2 border-transparent px-4 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }
            >
              {tb.label}
            </button>
          ))}
        </div>

        {tab === 'discover' && (
          <div data-hunt-tab="discover">
            <DiscoverHuntTab assumptions={appliedAssumptions ?? {}} disabled={!configReady} />
          </div>
        )}
        {tab === 'list' && (
          <div data-hunt-tab="list">
            <ListHuntTab assumptions={appliedAssumptions ?? {}} disabled={!configReady} />
          </div>
        )}
        {tab === 'crm' && (
          <div data-hunt-tab="crm">
            <CrmHuntTab />
          </div>
        )}
      </div>
      </div>
    </div>
  );
};

export default SolarHunting;
