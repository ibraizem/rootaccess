import { useCallback, useRef, useState } from 'react';
import { raApi } from '../ra-api';
import api from '../api';
import { resolveGeoToCities, getFrenchDeptCodes } from '../../lib/geo-data';
import { runQueue } from './concurrency';
import { mapDiscoverToRows, mapSireneToRows, dedupeRows, mergeLocal, mergeExtract, rowSortScore } from './transform';
import type { ProspectRow, AdvancedOpts } from './types';

export interface ProspectionState {
  rows: ProspectRow[];
  loading: boolean;
  enriching: boolean;
  enrichPct: number;
  citiesCovered: number;
  citiesTotal: number;
  sireneCount: number;
  search: (sector: string, nafCode: string, limit: number, includeSirene: boolean, opts: AdvancedOpts, geoCountries: string[], geoRegions: string[], geoDepartments: string[], selectedCities: string[]) => Promise<void>;
}

export function useProspection(): ProspectionState {
  const [rows, setRows] = useState<ProspectRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [enrichPct, setEnrichPct] = useState(0);
  const [citiesCovered, setCitiesCovered] = useState(0);
  const [citiesTotal, setCitiesTotal] = useState(0);
  const [sireneCount, setSireneCount] = useState(0);
  const runIdRef = useRef(0);

  const patch = useCallback((key: string, fn: (r: ProspectRow) => ProspectRow) => {
    setRows((prev) => prev.map((r) => (r.key === key ? fn(r) : r)));
  }, []);

  const search = useCallback(async (
    sector: string,
    nafCode: string,
    limit: number,
    includeSirene: boolean,
    opts: AdvancedOpts,
    geoCountries: string[],
    geoRegions: string[],
    geoDepartments: string[],
    selectedCities: string[],
  ) => {
    const myRun = ++runIdRef.current;
    const safePatch = (key: string, fn: (r: ProspectRow) => ProspectRow) => {
      if (runIdRef.current !== myRun) return;
      patch(key, fn);
    };
    setLoading(true);
    setEnriching(false);
    setEnrichPct(0);
    setRows([]);
    setSireneCount(0);

    const resolved = resolveGeoToCities(geoCountries, geoRegions, geoDepartments);
    const cities = selectedCities.length > 0
      ? resolved.filter(c => selectedCities.includes(c))
      : resolved;
    if (cities.length === 0) {
      setLoading(false);
      return;
    }
    setCitiesTotal(cities.length);
    setCitiesCovered(0);

    let collected: ProspectRow[] = [];

    // 1) Fan-out Maps discovery
    let covered = 0;
    await runQueue(cities, 6, async (city) => {
      try {
        const res = await raApi.leadsDiscover(
          { industry: sector, location: city, limit: opts.limitPerCity, language: opts.language, include_web: opts.includeWeb },
          opts.isMaxMode,
        );
        collected = dedupeRows([...collected, ...mapDiscoverToRows(res.domains ?? [], city)]);
        covered++;
        if (runIdRef.current !== myRun) return;
        setCitiesCovered(covered);
        setRows([...collected].sort((a, b) => rowSortScore(b) - rowSortScore(a)));
      } catch (err) {
        console.error('[useProspection] discover échoué pour', city, ':', err);
      }
    });

    // 2) SIRENE si demandé (France uniquement)
    const frDeptCodes = getFrenchDeptCodes(geoDepartments);
    if (includeSirene && frDeptCodes.length > 0) {
      try {
        const sireneResults = await api.searchCompanies({
          nafCode: nafCode || undefined,
          location: frDeptCodes[0],
          limit: Math.min(limit, 100),
          sources: ['sirene', 'gmb'],
          isRgeOnly: opts.isRgeOnly,
        });
        const sireneRows = mapSireneToRows(sireneResults);
        collected = dedupeRows([...collected, ...sireneRows]);
        setSireneCount(sireneRows.length);
      } catch (err) {
        console.error('[useProspection] SIRENE échoué :', err);
      }
    }

    const finalRows = [...collected].sort((a, b) => rowSortScore(b) - rowSortScore(a)).slice(0, limit);
    if (runIdRef.current !== myRun) return;
    setRows(finalRows);
    setLoading(false);

    // 3) Enrichissement automatique (€0.02/lead)
    if (finalRows.length === 0) return;
    setEnriching(true);
    await runQueue(
      finalRows, 8,
      async (row) => {
        // Si déjà un téléphone Google Maps, pas besoin d'enrichir
        if (row.gm?.verified_phone) {
          safePatch(row.key, (r) => ({ ...r, status: 'done', phone: r.phone || row.gm!.verified_phone }));
          return;
        }

        safePatch(row.key, (r) => ({ ...r, status: 'enriching' }));
        let cur = row;

        // a) Annuaire local (téléphone)
        try {
          const local = await raApi.leadsEnrichPhone({
            name: cur.decideur?.name ?? cur.name, company: cur.name, city: cur.city, address: cur.address,
          });
          cur = mergeLocal(cur, local.contacts ?? []);
          if (!cur.phone && local.phones?.[0]) {
            cur = { ...cur, phone: local.phones[0].number, sources: [...new Set([...cur.sources, 'annuaire' as const])] as any };
          }
          safePatch(row.key, () => ({ ...cur }));
        } catch (err) {
          console.error('[useProspection] annuaire échoué pour', cur.key, ':', err);
        }

        // b) Scraping site si domaine disponible
        const complete = cur.phone && cur.email;
        if (cur.domain && !complete) {
          try {
            const ext = await raApi.leadsExtract(
              { domain: cur.domain, contact_types: ['email', 'phone'], target_roles: opts.targetRoles },
              opts.isMaxMode,
            );
            cur = mergeExtract(cur, ext);
          } catch (err) {
            console.error('[useProspection] extraction échouée pour', cur.key, ':', err);
          }
        }

        const ok = Boolean(cur.phone && cur.email);
        safePatch(row.key, () => ({ ...cur, status: ok ? 'done' : 'partial' }));
      },
      (done, total) => { if (runIdRef.current === myRun) setEnrichPct(total ? Math.round((done / total) * 100) : 100); },
    );
    if (runIdRef.current === myRun) setEnriching(false);
  }, [patch]);

  return { rows, loading, enriching, enrichPct, citiesCovered, citiesTotal, sireneCount, search };
}
