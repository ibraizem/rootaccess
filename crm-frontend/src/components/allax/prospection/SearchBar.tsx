import React, { useMemo, useRef } from 'react';
import { Search, MapPin, Briefcase, Layers, Globe, ChevronDown } from 'lucide-react';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { cn } from '../../../lib/utils';
import {
  COUNTRIES, REGIONS, DEPARTMENTS,
  getRegionsByCountry, getDeptsByRegion, regionHasDirectCities, getRegionCities,
  type GeoRegion, type GeoDept,
} from '../../../lib/geo-data';

interface SearchBarProps {
  sector: string;
  nafCode: string;
  limit: number;
  includeSirene: boolean;
  isMaxMode: boolean;
  loading: boolean;
  geoCountries: string[];
  geoRegions: string[];
  geoDepartments: string[];
  selectedCities: string[];
  onSector: (v: string) => void;
  onNafCode: (v: string) => void;
  onLimit: (v: number) => void;
  onIncludeSirene: (v: boolean) => void;
  onIsMaxMode: (v: boolean) => void;
  onGeoCountries: (v: string[]) => void;
  onGeoRegions: (v: string[]) => void;
  onGeoDepartments: (v: string[]) => void;
  onSelectedCities: (v: string[]) => void;
  onSearch: () => void;
  onToggleAdvanced: () => void;
}

const JOB_OPTIONS = [
  { code: '', label: 'Tous les métiers' },
  { code: '43.22A', label: 'Plomberie / Recherche de fuite' },
  { code: '43.22B', label: 'Chauffage / Pompe à chaleur' },
  { code: '43.21A', label: 'Électricité' },
  { code: '43.32B', label: 'Serrurerie / Menuiserie métal' },
  { code: '43.32A', label: 'Menuiserie PVC / Bois' },
  { code: '43.34Z', label: 'Vitrerie / Peinture' },
  { code: '43.91B', label: 'Couverture / Toiture' },
  { code: '81.29A', label: 'Dératisation / Nuisibles' },
  { code: '95.22Z', label: 'Électroménager (Réparation)' },
  { code: '43.39Z', label: 'Bricolage / Petits travaux' },
  { code: '43.99Z', label: 'Maçonnerie / Tous corps d\'état' },
];

function ChipCheckbox<T extends { id: string; name: string }>({
  item, checked, onChange,
}: { item: T; checked: boolean; onChange: (id: string, v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(item.id, !checked)}
      className={cn(
        "px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all border select-none",
        checked
          ? "bg-slate-800 text-white border-slate-700 dark:bg-white dark:text-slate-900 dark:border-slate-200"
          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
      )}
    >
      {item.name}
    </button>
  );
}

export const SearchBar: React.FC<SearchBarProps> = ({
  sector, nafCode, limit, includeSirene, isMaxMode, loading,
  geoCountries, geoRegions, geoDepartments, selectedCities,
  onSector, onNafCode, onLimit, onIncludeSirene, onIsMaxMode,
  onGeoCountries, onGeoRegions, onGeoDepartments, onSelectedCities,
  onSearch, onToggleAdvanced,
}) => {
  const frSelected = geoCountries.includes('FR');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((sector.trim() || nafCode) && geoCountries.length > 0) onSearch();
  };

  // derived geo lists
  const visibleRegions = useMemo(
    () => geoCountries.length > 0 ? REGIONS.filter(r => geoCountries.includes(r.country)) : [],
    [geoCountries],
  );
  const visibleDepts = useMemo(
    () => {
      if (geoRegions.length > 0) return DEPARTMENTS.filter(d => geoRegions.includes(d.region));
      if (geoCountries.length > 0) return DEPARTMENTS.filter(d =>
        geoCountries.includes(d.country) && getRegionsByCountry(d.country).some(r => r.id === d.region)
      );
      return [];
    },
    [geoCountries, geoRegions],
  );
  const visibleCities = useMemo(
    () => {
      const cities: { name: string }[] = [];
      const seen = new Set<string>();
      const add = (name: string) => { if (!seen.has(name)) { seen.add(name); cities.push({ name }); } };

      // cities from selected departments (FR/BE)
      const deptTargets = geoDepartments.length > 0
        ? DEPARTMENTS.filter(d => geoDepartments.includes(d.id))
        : (geoRegions.length > 0 ? DEPARTMENTS.filter(d => geoRegions.includes(d.region)) : []);
      deptTargets.forEach(d => d.cities.forEach(add));

      // cities from regions with direct cities (MA)
      const regionTargets = geoRegions.length > 0 ? geoRegions : (geoCountries.includes('MA') ? getRegionsByCountry('MA').map(r => r.id) : []);
      regionTargets.forEach(rid => {
        if (regionHasDirectCities(rid)) getRegionCities(rid).forEach(add);
      });

      return cities;
    },
    [geoCountries, geoRegions, geoDepartments],
  );

  const toggleCountry = (id: string, add: boolean) => {
    const next = add ? [...geoCountries, id] : geoCountries.filter(c => c !== id);
    // auto-remove regions/depts of deselected country
    const removedRegions = geoRegions.filter(r => REGIONS.find(reg => reg.id === r)?.country !== id);
    const removedDepts = geoDepartments.filter(d => {
      const dept = DEPARTMENTS.find(dp => dp.id === d);
      return dept && dept.country !== id;
    });
    if (add) {
      onGeoCountries(next);
    } else {
      onGeoCountries(next);
      onGeoRegions(geoRegions.filter(r => !removedRegions.includes(r)));
      onGeoDepartments(geoDepartments.filter(d => !removedDepts.includes(d)));
    }
  };

  const toggleRegion = (id: string, add: boolean) => {
    const next = add ? [...geoRegions, id] : geoRegions.filter(r => r !== id);
    // auto-remove depts of deselected region
    const removedDepts = geoDepartments.filter(d => {
      const dept = DEPARTMENTS.find(dp => dp.id === d);
      return dept && dept.region === id;
    });
    if (add) {
      onGeoRegions(next);
    } else {
      onGeoRegions(next);
      onGeoDepartments(geoDepartments.filter(d => !removedDepts.includes(d)));
    }
  };

  const toggleDept = (id: string, add: boolean) => {
    onGeoDepartments(add ? [...geoDepartments, id] : geoDepartments.filter(d => d !== id));
  };

  const toggleCity = (name: string, add: boolean) => {
    onSelectedCities(add ? [...selectedCities, name] : selectedCities.filter(c => c !== name));
  };

  const summaryParts: string[] = [];
  if (geoCountries.length > 0) summaryParts.push(geoCountries.map(c => COUNTRIES.find(co => co.id === c)?.name).join(', '));
  if (geoRegions.length > 0) summaryParts.push(`${geoRegions.length} région${geoRegions.length > 1 ? 's' : ''}`);
  if (geoDepartments.length > 0) summaryParts.push(`${geoDepartments.length} dépt${geoDepartments.length > 1 ? 's' : ''}`);
  const geoSummary = summaryParts.join(' · ') || 'Aucune zone sélectionnée';

  return (
    <Card noPadding>
      <form onSubmit={submit}>
        {/* ── Section 1 : Ciblage ─────────────────────────────── */}
        <div className="p-5">
          <div className="flex items-center gap-1.5 mb-4">
            <div className="w-5 h-5 rounded-md bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center">
              <Search size={11} className="text-primary-600 dark:text-primary-400" />
            </div>
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Ciblage</span>
          </div>

          {/* Métier + Code NAF (côte à côte) */}
          <div className="grid grid-cols-1 gap-3 mb-4 md:grid-cols-2">
            <label className="group relative">
              <span className="mb-1.5 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                Métier / Secteur
              </span>
              <div className="relative">
                <Briefcase size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-primary-500 transition-colors pointer-events-none" />
                <input
                  className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none transition-all focus:bg-white focus:border-primary-300 focus:ring-2 focus:ring-primary-500/10 dark:border-slate-700 dark:bg-slate-900 dark:focus:bg-slate-900"
                  placeholder="ex: plombier, boulangerie, chauffagiste…"
                  value={sector}
                  onChange={(e) => onSector(e.target.value)}
                />
              </div>
            </label>

            {frSelected && includeSirene && (
              <label className="group relative">
                <span className="mb-1.5 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  Code NAF / Métier
                </span>
                <div className="relative">
                  <Briefcase size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-primary-500 transition-colors pointer-events-none" />
                  <select
                    value={nafCode}
                    onChange={(e) => onNafCode(e.target.value)}
                    className="w-full h-10 pl-8 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold outline-none appearance-none cursor-pointer transition-all focus:bg-white focus:border-primary-300 focus:ring-2 focus:ring-primary-500/10 dark:border-slate-700 dark:bg-slate-900 dark:focus:bg-slate-900"
                  >
                    {JOB_OPTIONS.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                  </select>
                  <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </label>
            )}
          </div>

          {/* Pays */}
          <div className="mb-3">
            <span className="mb-1.5 block text-[10px] font-bold text-slate-500 dark:text-slate-400">Pays cibles</span>
            <div className="flex flex-wrap gap-2">
              {COUNTRIES.map(c => (
                <ChipCheckbox
                  key={c.id} item={c}
                  checked={geoCountries.includes(c.id)}
                  onChange={(id, add) => toggleCountry(id, add)}
                />
              ))}
            </div>
          </div>

          {/* Régions */}
          {visibleRegions.length > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Régions</span>
                <div className="flex items-center gap-2">
                  {geoRegions.length < visibleRegions.length && (
                    <button type="button" onClick={() => onGeoRegions(visibleRegions.map(r => r.id))}
                      className="text-[9px] font-bold text-primary-500 hover:text-primary-700"
                    >Tout sélectionner</button>
                  )}
                  {geoRegions.length > 0 && (
                    <button type="button" onClick={() => onGeoRegions([])}
                      className="text-[9px] font-bold text-slate-400 hover:text-slate-600"
                    >Tout effacer</button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {visibleRegions.map(r => (
                  <ChipCheckbox key={r.id} item={r}
                    checked={geoRegions.includes(r.id)}
                    onChange={(id, add) => toggleRegion(id, add)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Départements */}
          {visibleDepts.length > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Départements</span>
                <div className="flex items-center gap-2">
                  {geoDepartments.length < visibleDepts.length && (
                    <button type="button" onClick={() => onGeoDepartments(visibleDepts.map(d => d.id))}
                      className="text-[9px] font-bold text-primary-500 hover:text-primary-700"
                    >Tout sélectionner</button>
                  )}
                  {geoDepartments.length > 0 && (
                    <button type="button" onClick={() => onGeoDepartments([])}
                      className="text-[9px] font-bold text-slate-400 hover:text-slate-600"
                    >Tout effacer</button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                {visibleDepts.map(d => (
                  <ChipCheckbox key={d.id} item={d}
                    checked={geoDepartments.includes(d.id)}
                    onChange={(id, add) => toggleDept(id, add)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Villes ciblées (tous pays — cliquables) */}
          {visibleCities.length > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  Villes <span className="text-slate-400 font-normal lowercase">({selectedCities.length || 'toutes'} sélectionnée{selectedCities.length > 1 ? 's' : ''})</span>
                </span>
                <div className="flex items-center gap-2">
                  {selectedCities.length < visibleCities.length && (
                    <button type="button" onClick={() => onSelectedCities(visibleCities.map(c => c.name))}
                      className="text-[9px] font-bold text-primary-500 hover:text-primary-700"
                    >Tout sélectionner</button>
                  )}
                  {selectedCities.length > 0 && (
                    <button type="button" onClick={() => onSelectedCities([])}
                      className="text-[9px] font-bold text-slate-400 hover:text-slate-600"
                    >Tout effacer</button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {visibleCities.map(c => (
                  <ChipCheckbox key={c.name} item={{ id: c.name, name: c.name }}
                    checked={selectedCities.includes(c.name)}
                    onChange={(_id, add) => toggleCity(c.name, add)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Volume max (champ taille normale) */}
          <div className="mb-3">
            <span className="mb-1.5 block text-[10px] font-bold text-slate-500 dark:text-slate-400">
              Volume max de leads
            </span>
            <div className="relative">
              <Layers size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" />
              <select
                value={limit}
                onChange={(e) => onLimit(Number(e.target.value))}
                className="w-full h-10 pl-8 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold outline-none appearance-none cursor-pointer transition-all focus:bg-white focus:border-primary-300 focus:ring-2 focus:ring-primary-500/10 dark:border-slate-700 dark:bg-slate-900 dark:focus:bg-slate-900"
              >
                <option value={50}>50 leads</option>
                <option value={100}>100 leads</option>
                <option value={500}>500 leads</option>
                <option value={1000}>1 000 leads</option>
                <option value={5000}>5 000 leads</option>
                <option value={10000}>10 000 leads</option>
              </select>
              <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Résumé zone */}
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            <MapPin size={11} />
            <span className={cn(geoCountries.length === 0 && 'italic')}>{geoSummary}</span>
          </div>
        </div>

        {/* ── Divider ──────────────────────────────────────── */}
        <div className="h-px bg-slate-100 dark:bg-slate-800 mx-5" />

        {/* ── Section 2 : Produit (tier selector) ─────────── */}
        <div className="p-5">
          <div className="flex items-center gap-1.5 mb-4">
            <div className="w-5 h-5 rounded-md bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
              <span className="text-[9px] font-black text-amber-600 dark:text-amber-400">$</span>
            </div>
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Produit</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onIsMaxMode(false)}
              className={cn(
                "relative p-4 rounded-2xl border-2 transition-all text-left overflow-hidden",
                !isMaxMode
                  ? "border-emerald-400 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/30 dark:to-slate-900"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600"
              )}
            >
              {!isMaxMode && (
                <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-800" />
              )}
              <div className="flex items-center gap-3 mb-2">
                <div className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black",
                  !isMaxMode
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                )}>P</div>
                <div>
                  <div className={cn(
                    "text-sm font-black",
                    !isMaxMode ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500"
                  )}>Pro</div>
                  <div className={cn(
                    "text-[11px] font-bold",
                    !isMaxMode ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                  )}>0,02 € / lead</div>
                </div>
              </div>
              <ul className={cn(
                "text-[10px] space-y-0.5",
                !isMaxMode ? "text-emerald-700/70 dark:text-emerald-300/70" : "text-slate-400"
              )}>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-current" /> Email + téléphone</li>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-current" /> Extraction rapide homepage</li>
              </ul>
            </button>

            <button
              type="button"
              onClick={() => onIsMaxMode(true)}
              className={cn(
                "relative p-4 rounded-2xl border-2 transition-all text-left overflow-hidden",
                isMaxMode
                  ? "border-amber-400 bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/30 dark:to-slate-900"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600"
              )}
            >
              {isMaxMode && (
                <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-amber-200 dark:ring-amber-800" />
              )}
              <div className="flex items-center gap-3 mb-2">
                <div className={cn(
                  "w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black",
                  isMaxMode
                    ? "bg-amber-500 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                )}>M</div>
                <div>
                  <div className={cn(
                    "text-sm font-black",
                    isMaxMode ? "text-amber-700 dark:text-amber-300" : "text-slate-500"
                  )}>Max <span className="text-[9px]">★</span></div>
                  <div className={cn(
                    "text-[11px] font-bold",
                    isMaxMode ? "text-amber-600 dark:text-amber-400" : "text-slate-400"
                  )}>0,25 € / lead</div>
                </div>
              </div>
              <ul className={cn(
                "text-[10px] space-y-0.5",
                isMaxMode ? "text-amber-700/70 dark:text-amber-300/70" : "text-slate-400"
              )}>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-current" /> Scoring IA + décideurs</li>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-current" /> LinkedIn + signaux d'intent</li>
              </ul>
            </button>
          </div>
        </div>

        {/* ── Divider ──────────────────────────────────────── */}
        <div className="h-px bg-slate-100 dark:bg-slate-800 mx-5" />

        {/* ── Section 3 : Sources ────────────────────────────── */}
        <div className="p-5">
          <div className="flex items-center gap-1.5 mb-4">
            <div className="w-5 h-5 rounded-md bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center">
              <Globe size={11} className="text-violet-600 dark:text-violet-400" />
            </div>
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Sources</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className={cn(
              "relative flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer select-none transition-all",
              !frSelected ? "opacity-50 cursor-not-allowed" : "hover:border-primary-300 dark:hover:border-primary-700"
            )}>
              <input
                type="checkbox"
                checked={includeSirene}
                disabled={!frSelected}
                onChange={(e) => onIncludeSirene(e.target.checked)}
                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer disabled:cursor-not-allowed"
              />
              <div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Base INSEE France</span>
                <p className="text-[9px] text-slate-400">SIRENE · disponible uniquement en France</p>
              </div>
            </label>

            {frSelected && includeSirene && (
              <Button type="button" variant="outline" size="sm" onClick={onToggleAdvanced}
                className="border-primary-300 text-primary-600 hover:bg-primary-50 dark:border-primary-700 dark:text-primary-400 dark:hover:bg-primary-900/30"
              >
                Options avancées <span className="text-[11px] ml-1">→</span>
              </Button>
            )}
          </div>


        </div>

        {/* ── Search button (full-width) ───────────────────── */}
        <div className="px-5 pb-5">
          <button
            type="submit"
            disabled={loading || (!sector.trim() && !nafCode) || geoCountries.length === 0}
            className={cn(
              "w-full h-11 rounded-2xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2.5",
              loading || !sector.trim() || geoCountries.length === 0
                ? "bg-slate-200 text-slate-400 cursor-not-allowed dark:bg-slate-800"
                : "bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            )}
          >
            {loading ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Recherche en cours…
              </>
            ) : (
              <>
                <Search size={14} />
                Rechercher
              </>
            )}
          </button>
        </div>
      </form>
    </Card>
  );
};
