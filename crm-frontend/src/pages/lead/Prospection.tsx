import React, { useMemo, useState } from 'react';
import { Users, Target, Settings2, Search, CheckCircle2, Database, Plus, Loader2, FileSpreadsheet, Download, Zap, Sparkles } from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { SearchBar } from '../../components/allax/prospection/SearchBar';
import { AdvancedOptions } from '../../components/allax/prospection/AdvancedOptions';
import { ResultsTable } from '../../components/allax/prospection/ResultsTable';
import { CampaignInjectionModal } from '../../components/allax/CampaignInjectionModal';
import { useProspection } from '../../services/prospection/useProspection';
import { buildInjectionLead } from '../../services/prospection/transform';
import { exportCsv, exportXlsx } from '../../services/prospection/export';
import { DEFAULT_OPTS, type AdvancedOpts } from '../../services/prospection/types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../lib/utils';

type SubTab = 'search' | 'results';

export const Prospection: React.FC = () => {
  const { success } = useToast();
  const { rows, loading, enriching, enrichPct, citiesCovered, citiesTotal, search } = useProspection();

  const [sector, setSector] = useState('');
  const [nafCode, setNafCode] = useState('');
  const [geoCountries, setGeoCountries] = useState<string[]>(['FR']);
  const [geoRegions, setGeoRegions] = useState<string[]>([]);
  const [geoDepartments, setGeoDepartments] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [limit, setLimit] = useState(100);
  const [includeSirene, setIncludeSirene] = useState(true);
  const [opts, setOpts] = useState<AdvancedOpts>({ ...DEFAULT_OPTS, isMaxMode: false });
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [subTab, setSubTab] = useState<SubTab>('search');
  const [injectOpen, setInjectOpen] = useState(false);
  const [injectLeads, setInjectLeads] = useState<any[]>([]);

  const COST_PER_LEAD = opts.isMaxMode ? 0.25 : 0.02;
  const TIER_LABEL = opts.isMaxMode ? 'Max' : 'Pro';

  const toggle = (key: string) => setSelectedKeys(p => p.includes(key) ? p.filter(k => k !== key) : [...p, key]);
  const toggleAll = () => setSelectedKeys(p => p.length === rows.length ? [] : rows.map(r => r.key));

  const selectedLeads = useMemo(
    () => rows.filter(r => selectedKeys.includes(r.key)).map(buildInjectionLead),
    [rows, selectedKeys],
  );

  const handleSearch = async () => {
    setSelectedKeys([]);
    setSelectedCities([]);
    setSubTab('results');
    await search(sector, nafCode, limit, includeSirene, opts, geoCountries, geoRegions, geoDepartments, selectedCities);
  };

  const handleToggleTier = (max: boolean) => setOpts(p => ({ ...p, isMaxMode: max }));

  const estimatedCost = rows.length * COST_PER_LEAD;

  const handleExportCsv = () => {
    const target = selectedKeys.length > 0 ? rows.filter(r => selectedKeys.includes(r.key)) : rows;
    exportCsv(target, `prospection-${sector}-${geoCountries.join('-')}`);
  };

  const handleExportXlsx = () => {
    const target = selectedKeys.length > 0 ? rows.filter(r => selectedKeys.includes(r.key)) : rows;
    exportXlsx(target, `prospection-${sector}-${geoCountries.join('-')}`);
  };

  const handleCreateList = () => {
    const target = selectedKeys.length > 0 ? selectedLeads : rows.map(buildInjectionLead);
    setInjectLeads(target);
    setInjectOpen(true);
  };

  const completeCount = rows.filter(r => r.phone && r.email).length;
  const phoneCount = rows.filter(r => r.phone).length;
  const pendingCount = rows.filter(r => r.status === 'pending' || r.status === 'enriching').length;

  return (
    <div className="space-y-4 pb-12 relative">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Users size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">Prospection</h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Trouvez et enrichissez les entreprises idéales
              </p>
            </div>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {/* Sub-tabs : Recherche / Résultats */}
        <div className="flex p-1 bg-slate-100 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 w-fit">
          <button
            onClick={() => setSubTab('search')}
            className={cn(
              "px-4 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5",
              subTab === 'search'
                ? "bg-white dark:bg-slate-900 text-primary-600 shadow-sm"
                : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            )}
          >
            <Settings2 size={14} /> Recherche
          </button>
          <button
            onClick={() => setSubTab('results')}
            className={cn(
              "px-4 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5",
              subTab === 'results'
                ? "bg-white dark:bg-slate-900 text-primary-600 shadow-sm"
                : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            )}
          >
            <Target size={14} /> Résultats {rows.length > 0 && `(${rows.length})`}
          </button>
        </div>

        {/* ── Onglet Recherche ──────────────────────────────────────── */}
        {subTab === 'search' && (
          <div className="space-y-4">
            <SearchBar
              sector={sector} nafCode={nafCode}
              limit={limit} includeSirene={includeSirene}
              isMaxMode={opts.isMaxMode}
              loading={loading}
              geoCountries={geoCountries} geoRegions={geoRegions} geoDepartments={geoDepartments}
              selectedCities={selectedCities}
              onSector={setSector}
              onNafCode={setNafCode} onLimit={setLimit}
              onIncludeSirene={setIncludeSirene}
              onIsMaxMode={handleToggleTier}
              onGeoCountries={setGeoCountries}
              onGeoRegions={setGeoRegions}
              onGeoDepartments={setGeoDepartments}
              onSelectedCities={setSelectedCities}
              onSearch={handleSearch}
              onToggleAdvanced={() => setAdvancedOpen(v => !v)}
            />
            <AdvancedOptions open={advancedOpen} opts={opts} onChange={setOpts} />

            {loading && (
              <div className="flex items-center justify-center py-8 text-slate-400 text-sm gap-2">
                <Loader2 size={16} className="animate-spin" />
                Recherche en cours…
              </div>
            )}
          </div>
        )}

        {/* ── Onglet Résultats ──────────────────────────────────────── */}
        {subTab === 'results' && (
          <div className="space-y-4">
            {/* KPIs */}
            <div className="grid grid-cols-4 gap-3">
              <KpiCard label="Résultats" value={rows.length} icon={<Database size={14} />} accent="primary" />
              <KpiCard label="Téléphone trouvé" value={phoneCount} sub={`${rows.length > 0 ? Math.round(phoneCount / rows.length * 100) : 0}%`} icon={<Target size={14} />} accent="blue" />
              <KpiCard label="Complets (Tél + Email)" value={completeCount} icon={<CheckCircle2 size={14} />} accent="green" />
              <KpiCard
                label={`Coût estimé (${TIER_LABEL})`}
                value={`${estimatedCost.toFixed(2)} €`}
                sub={`${COST_PER_LEAD.toFixed(2)} € × ${rows.length} lead${rows.length > 1 ? 's' : ''}`}
                icon={opts.isMaxMode ? <Sparkles size={14} /> : <Zap size={14} />}
                accent={opts.isMaxMode ? 'amber' : 'emerald'}
              />
            </div>

            {enriching && (
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{ width: `${enrichPct}%` }} />
              </div>
            )}

            {rows.length === 0 && !loading && (
              <div className="py-16 text-center">
                <Search size={32} className="text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Aucun résultat</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Lancez une recherche dans l'onglet "Recherche"</p>
              </div>
            )}

            <ResultsTable
              rows={rows}
              selectedKeys={selectedKeys}
              enrichPct={enrichPct}
              citiesCovered={citiesCovered}
              citiesTotal={citiesTotal}
              isMaxMode={opts.isMaxMode}
              onToggle={toggle}
              onToggleAll={toggleAll}
            />

            {/* Export bar */}
            {rows.length > 0 && (
              <div className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-slate-500 font-medium">
                  {selectedKeys.length > 0
                    ? `${selectedKeys.length} ligne${selectedKeys.length > 1 ? 's' : ''} sélectionnée${selectedKeys.length > 1 ? 's' : ''}`
                    : `${rows.length} résultat${rows.length > 1 ? 's' : ''} — exporter tout`
                  }
                </span>
                <div className="flex items-center gap-2">
                  <button onClick={handleExportCsv} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-all">
                    <Download size={12} /> CSV
                  </button>
                  <button onClick={handleExportXlsx} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-all">
                    <FileSpreadsheet size={12} /> XLSX
                  </button>
                  <button onClick={handleCreateList} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-primary-100 text-primary-700 hover:bg-primary-200 dark:bg-primary-900/40 dark:text-primary-300 dark:hover:bg-primary-900/60 transition-all">
                    <Plus size={12} /> Créer une liste
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Floating inject button ─────────────────────────────── */}
        {selectedKeys.length > 0 && (
          <div className="sticky bottom-4 flex justify-center z-50">
            <Button
              onClick={() => { setInjectLeads(selectedLeads); setInjectOpen(true); }}
              variant="primary"
              size="lg"
              className="shadow-lg shadow-primary-500/20"
            >
              <Plus size={16} className="mr-2" />
              Injecter {selectedKeys.length} prospect{selectedKeys.length > 1 ? 's' : ''} en campagne
            </Button>
          </div>
        )}
      </div>

      <CampaignInjectionModal
        isOpen={injectOpen}
        onClose={() => { setInjectOpen(false); setInjectLeads([]); }}
        leads={injectLeads}
        defaultCampaignName={sector && geoCountries.length > 0 ? `Allax - ${sector} ${geoCountries.join('-')}` : undefined}
      />
    </div>
  );
};

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  primary: { border: 'border-l-primary-500', iconBg: 'bg-primary-50 dark:bg-primary-950', iconText: 'text-primary-500' },
  slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
  emerald: { border: 'border-l-emerald-500', iconBg: 'bg-emerald-50 dark:bg-emerald-950', iconText: 'text-emerald-500' },
  amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: keyof typeof ACCENT_MAP;
}> = ({ label, value, sub, icon, accent = 'primary' }) => {
  const a = ACCENT_MAP[accent];
  return (
    <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
};

export default Prospection;
