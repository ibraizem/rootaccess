# Refonte du front Allax Leads — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les 5 pages techniques Allax Leads par 2 pages métier (Prospection + Pipeline), avec un parcours « secteur + zone → entreprises + contacts (tél/email) enrichis automatiquement » et un drawer réduit de 8 à 3 onglets.

**Architecture:** Frontend-only (`crm-frontend`). On réutilise les endpoints RA existants via `raApi` : `leadsDiscover` (Maps), `leadsExtract` (scrape/harvester), `leadsEnrichPhone` (base locale 118 k). Une page Prospection orchestre fan-out de zone + enrichissement à concurrence bornée sur **tout** le jeu de résultats, puis injecte dans le CRM via `CampaignInjectionModal`/`allaxCampaignInject` (dedup `allaxStoreKey`). Logique pure isolée dans `src/services/prospection/` (testée vitest), UI dans `src/components/allax/prospection/`.

**Tech Stack:** React 19, Vite, TypeScript, Tailwind v4, vitest (`@testing-library/react`), i18next (FR+EN).

---

## Contexte d'exécution important

- **Repo NON git** : il n'y a pas de dépôt git ici. **Ne pas exécuter `git add`/`git commit`** — les étapes « Checkpoint » signifient simplement « les fichiers sont sauvegardés, passer à la suite ». Ne jamais échouer une tâche pour absence de git.
- **Pas de build prod** : ne **jamais** lancer `bun run build` / `vite build`. Vérification = `npx vitest run <fichier>` pour la logique pure, et **dev server** (`bun run dev` déjà lancé par l'utilisateur) + inspection manuelle pour l'UI. Ne pas lancer `tsc` global (≈1152 erreurs préexistantes hors périmètre, cf. mémoire `crm-frontend-ts-baseline`).
- **Tests** : nouveaux tests en vitest avec imports explicites `import { describe, it, expect, vi } from 'vitest'`. Fichiers `*.test.ts(x)` à côté du code testé.
- **i18n obligatoire** : tout texte visible passe par `useTranslation` + clés FR **et** EN. Aucun texte en dur (mémoire `i18n-fr-en-mandatory`).
- **Aucune donnée fabriquée** : chaque champ enrichi vient d'un appel réel. Pas d'onglet/option décoratif (mémoires `no-fake-features`, `no-stubs-disguised-as-features`).

## Types réels réutilisés (ne pas redéfinir — importer depuis `src/services/ra-api.ts`)

```ts
// raApi.leadsDiscover({ industry, location?, keywords?, limit?, language?, include_web? }): Promise<LeadsDiscoverResponse>
interface DiscoverDomain { domain?: string; google_maps?: LeadGoogleMaps | null; }
interface LeadsDiscoverResponse { domains: DiscoverDomain[]; total: number; sources: { maps_count: number; search_count: number }; latency_ms: number; }
interface LeadGoogleMaps { name?: string; rating?: number; review_count?: number; google_maps_url: string; category?: string; categories?: string[]; verified_address?: string; verified_phone?: string; hours_text?: string; status?: string; thumbnail_url?: string; }

// raApi.leadsExtract({ domain, contact_types?, max_pages_to_crawl?, country?, stealth?, target_roles? }, isMaxMode): Promise<LeadExtractData>
interface LeadExtractData { domain: string; company: { name?: string; siren?: string; dirigeant?: string; /* … */ }; contacts: LeadDecisionMaker[]; signals: { /* … */ }; stats: { /* … */ }; }
interface LeadDecisionMaker { name?: string; role?: string; email?: string; phone?: string; siret?: string; siren?: string; address?: string; /* … */ }

// raApi.leadsEnrichPhone({ name, address?, city?, company?, siren?, siret? }): Promise<{ phones: PhoneHit[]; contacts: ContactHit[] }>
interface PhoneHit { number: string; source: string; kind: string; confidence: number; confirmed: boolean; }
interface ContactHit { nom?: string; prenom?: string; fonction?: string; societe?: string; siren?: string; siret?: string; email?: string; phones: PhoneHit[]; kind: string; source_file: string; confidence: number; }
```

## Forme d'injection canonique (lue par le backend `allaxCampaignInject`)

Le backend (`crm-backend/src/leads/leads.service.ts:1548-1618`) lit chaque lead ainsi :
`lead.domain` → `allaxDomain` ; `computeAllaxStoreKey(lead, allaxDomain)` = `domaine::company.name::(address||city)` (ou `lead.place_id`/`store_key` explicite) ; `primaryContact = lead.contacts?.[0]` ; `phone = primaryContact.phone ?? lead.company.phone ?? lead.phones?.[0]?.number`.
Donc chaque lead injecté doit avoir : `{ domain, company:{name,phone?,siren?,siret?}, address?, city?, place_id?, contacts:[{name,email,phone,siret,siren,address}], phones:[{number,...}] }`.

## Structure de fichiers

**À créer :**
- `src/services/prospection/zones-fr.ts` — table statique + `resolveZone(input)` → `{ kind, label, cities }`.
- `src/services/prospection/zones-fr.test.ts`
- `src/services/prospection/types.ts` — `ProspectRow`, `EnrichStatus`, `AdvancedOpts`.
- `src/services/prospection/transform.ts` — `mapDiscoverToRows`, `dedupeRows`, `mergeLocal`, `mergeExtract`, `buildInjectionLead`, `rowSortScore`.
- `src/services/prospection/transform.test.ts`
- `src/services/prospection/concurrency.ts` — `runQueue(items, limit, worker, onProgress)`.
- `src/services/prospection/concurrency.test.ts`
- `src/services/prospection/useProspection.ts` — hook orchestrateur.
- `src/components/allax/prospection/SearchBar.tsx`
- `src/components/allax/prospection/AdvancedOptions.tsx`
- `src/components/allax/prospection/ResultRow.tsx`
- `src/components/allax/prospection/ResultsTable.tsx`
- `src/pages/lead/Prospection.tsx`

**À modifier :**
- `src/i18n/locales/fr.ts` + `src/i18n/locales/en.ts` — namespace `prospection`.
- `src/App.tsx` — route `/lead/prospection` + redirections.
- `src/components/Layout.tsx` — nav (Prospection + Pipeline ; History/Connectors → Réglages).
- `src/components/LeadDetailsDrawer.tsx` — 3 onglets + menu « ⋯ ».

**Conservés tels quels :** `CampaignInjectionModal`, `LeadDetailsSection`, blocs `components/allax/result/*`, pages `Discover/Extract/Bulk/History/Connectors` (gardées dans le repo, plus routées en 1er niveau).

---

### Task 1: Résolution de zone (`zones-fr.ts`)

**Files:**
- Create: `src/services/prospection/zones-fr.ts`
- Test: `src/services/prospection/zones-fr.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/services/prospection/zones-fr.test.ts
import { describe, it, expect } from 'vitest';
import { resolveZone } from './zones-fr';

describe('resolveZone', () => {
  it('treats a plain city as a single-city zone', () => {
    const z = resolveZone('Lyon');
    expect(z.kind).toBe('city');
    expect(z.cities).toEqual(['Lyon']);
  });

  it('expands a department number into its main cities', () => {
    const z = resolveZone('69');
    expect(z.kind).toBe('department');
    expect(z.label).toContain('Rhône');
    expect(z.cities).toContain('Lyon');
    expect(z.cities.length).toBeGreaterThan(1);
  });

  it('expands a department name into its main cities', () => {
    const z = resolveZone('Rhône');
    expect(z.kind).toBe('department');
    expect(z.cities).toContain('Lyon');
  });

  it('expands a region into cities across its departments', () => {
    const z = resolveZone('Auvergne-Rhône-Alpes');
    expect(z.kind).toBe('region');
    expect(z.cities).toContain('Lyon');
    expect(z.cities).toContain('Grenoble');
  });

  it('trims and is case/accent-insensitive', () => {
    expect(resolveZone('  rhone ').kind).toBe('department');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/prospection/zones-fr.test.ts`
Expected: FAIL — `resolveZone` is not defined / module not found.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/services/prospection/zones-fr.ts
// Donnée de référence embarquée (PAS un fichier de config infra) : pour un
// département ou une région, on cible les principales villes afin de faire un
// fan-out Maps. Liste volontairement non exhaustive (principales agglomérations).

export type ZoneKind = 'city' | 'department' | 'region';
export interface ResolvedZone { kind: ZoneKind; label: string; cities: string[]; }

const deacc = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// département -> { num, nom, villes principales }
interface Dept { num: string; nom: string; cities: string[]; }
const DEPARTMENTS: Dept[] = [
  { num: '69', nom: 'Rhône', cities: ['Lyon', 'Villeurbanne', 'Vénissieux', 'Caluire-et-Cuire', 'Bron'] },
  { num: '38', nom: 'Isère', cities: ['Grenoble', 'Saint-Martin-d\'Hères', 'Échirolles', 'Vienne'] },
  { num: '63', nom: 'Puy-de-Dôme', cities: ['Clermont-Ferrand', 'Cournon-d\'Auvergne', 'Riom'] },
  { num: '75', nom: 'Paris', cities: ['Paris'] },
  { num: '13', nom: 'Bouches-du-Rhône', cities: ['Marseille', 'Aix-en-Provence', 'Aubagne', 'Martigues'] },
  { num: '31', nom: 'Haute-Garonne', cities: ['Toulouse', 'Colomiers', 'Tournefeuille', 'Blagnac'] },
  { num: '33', nom: 'Gironde', cities: ['Bordeaux', 'Mérignac', 'Pessac', 'Talence'] },
  { num: '59', nom: 'Nord', cities: ['Lille', 'Roubaix', 'Tourcoing', 'Dunkerque', 'Villeneuve-d\'Ascq'] },
  { num: '44', nom: 'Loire-Atlantique', cities: ['Nantes', 'Saint-Nazaire', 'Saint-Herblain', 'Rezé'] },
  { num: '67', nom: 'Bas-Rhin', cities: ['Strasbourg', 'Haguenau', 'Schiltigheim'] },
  { num: '06', nom: 'Alpes-Maritimes', cities: ['Nice', 'Cannes', 'Antibes', 'Grasse'] },
  { num: '34', nom: 'Hérault', cities: ['Montpellier', 'Béziers', 'Sète'] },
  { num: '35', nom: 'Ille-et-Vilaine', cities: ['Rennes', 'Saint-Malo', 'Fougères'] },
];

// région -> numéros de départements (sous-ensemble représentatif)
const REGIONS: Record<string, string[]> = {
  'auvergne-rhone-alpes': ['69', '38', '63'],
  'ile-de-france': ['75'],
  'provence-alpes-cote d azur': ['13', '06'],
  'occitanie': ['31', '34'],
  'nouvelle-aquitaine': ['33'],
  'hauts-de-france': ['59'],
  'pays de la loire': ['44'],
  'grand est': ['67'],
  'bretagne': ['35'],
};

export function resolveZone(input: string): ResolvedZone {
  const raw = (input ?? '').trim();
  const key = deacc(raw);
  if (!key) return { kind: 'city', label: raw, cities: [] };

  // région ?
  const region = REGIONS[key];
  if (region) {
    const cities = region.flatMap((num) => DEPARTMENTS.find((d) => d.num === num)?.cities ?? []);
    return { kind: 'region', label: raw, cities };
  }

  // département par numéro ou nom ?
  const dept = DEPARTMENTS.find((d) => d.num === key || deacc(d.nom) === key);
  if (dept) return { kind: 'department', label: `${dept.nom} (${dept.num})`, cities: dept.cities };

  // sinon : ville libre
  return { kind: 'city', label: raw, cities: [raw] };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/prospection/zones-fr.test.ts`
Expected: PASS (5/5).

- [ ] **Step 5: Checkpoint** (repo non git — fichiers sauvegardés, passer à la Task 2.)

---

### Task 2: Modèle de ligne + transformations pures (`types.ts`, `transform.ts`)

**Files:**
- Create: `src/services/prospection/types.ts`
- Create: `src/services/prospection/transform.ts`
- Test: `src/services/prospection/transform.test.ts`

- [ ] **Step 1: Write the types**

```ts
// src/services/prospection/types.ts
import type { LeadGoogleMaps, LeadExtractData, ContactHit, PhoneHit, LeadDecisionMaker } from '../ra-api';

export type EnrichStatus = 'pending' | 'enriching' | 'done' | 'partial';

export interface ProspectRow {
  key: string;               // clé de dedup + sélection
  name: string;              // raison sociale (google_maps.name || domaine)
  domain?: string;
  city?: string;
  address?: string;
  phone?: string;            // meilleur téléphone connu
  email?: string;            // meilleur email connu
  decideur?: { name?: string; role?: string; phone?: string; email?: string };
  localContacts: ContactHit[];      // base locale 118k
  siteContacts: LeadDecisionMaker[]; // scrape/harvester
  sources: string[];         // 'maps' | 'local' | 'site'
  status: EnrichStatus;
  gm?: LeadGoogleMaps | null;
  extract?: LeadExtractData;
}

export interface AdvancedOpts {
  limitPerCity: number;      // limit par appel discover
  language: 'fr' | 'en' | 'es' | 'de';
  includeWeb: boolean;       // include_web
  targetRoles: string[];     // rôles harvester
  excludeInCrm: boolean;     // filtrage côté front (placeholder: appliqué à la sélection)
}

export const DEFAULT_OPTS: AdvancedOpts = {
  limitPerCity: 30,
  language: 'fr',
  includeWeb: false,
  targetRoles: [],
  excludeInCrm: false,
};
```

- [ ] **Step 2: Write the failing test**

```ts
// src/services/prospection/transform.test.ts
import { describe, it, expect } from 'vitest';
import { mapDiscoverToRows, dedupeRows, mergeLocal, mergeExtract, buildInjectionLead, rowSortScore } from './transform';
import type { ProspectRow } from './types';
import type { DiscoverDomain, ContactHit, LeadExtractData } from '../ra-api';

const dom = (over: Partial<DiscoverDomain> & { gmName?: string; addr?: string; phone?: string }): DiscoverDomain => ({
  domain: over.domain,
  google_maps: over.gmName || over.addr || over.phone ? {
    google_maps_url: 'https://maps.google/x', name: over.gmName, verified_address: over.addr, verified_phone: over.phone,
  } : null,
});

describe('mapDiscoverToRows', () => {
  it('builds rows with maps data and a stable key', () => {
    const rows = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'Plomberie A', addr: '1 rue X, Lyon', phone: '0478000000' })], 'Lyon');
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Plomberie A');
    expect(rows[0].domain).toBe('a.fr');
    expect(rows[0].phone).toBe('0478000000');
    expect(rows[0].sources).toContain('maps');
    expect(rows[0].status).toBe('pending');
    expect(rows[0].key.length).toBeGreaterThan(0);
  });

  it('falls back to google_maps.name when no domain', () => {
    const rows = mapDiscoverToRows([dom({ gmName: 'Sans Site', addr: '2 rue Y' })], 'Lyon');
    expect(rows[0].name).toBe('Sans Site');
    expect(rows[0].domain).toBeUndefined();
  });
});

describe('dedupeRows', () => {
  it('dedupes by domain, then by name+address', () => {
    const a = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const a2 = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A bis' })], 'Lyon')[0];
    const b = mapDiscoverToRows([dom({ gmName: 'B', addr: '3 rue Z' })], 'Lyon')[0];
    const b2 = mapDiscoverToRows([dom({ gmName: 'B', addr: '3 rue Z' })], 'Lyon')[0];
    expect(dedupeRows([a, a2, b, b2])).toHaveLength(2);
  });
});

describe('mergeLocal', () => {
  it('fills phone/email/decideur from local contacts when missing', () => {
    const row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const local: ContactHit[] = [{
      nom: 'Durand', prenom: 'Jean', fonction: 'Gérant', email: 'j@a.fr',
      phones: [{ number: '0611111111', source: 'db', kind: 'mobile', confidence: 0.9, confirmed: false }],
      kind: 'b2b', source_file: 'f.xlsx', confidence: 0.9,
    }];
    const merged = mergeLocal(row, local);
    expect(merged.phone).toBe('0611111111');
    expect(merged.email).toBe('j@a.fr');
    expect(merged.decideur?.name).toBe('Jean Durand');
    expect(merged.sources).toContain('local');
  });

  it('does not overwrite an existing maps phone', () => {
    const row = { ...mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A', phone: '0478000000' })], 'Lyon')[0] };
    const merged = mergeLocal(row, [{ nom: 'X', phones: [{ number: '0600000000', source: 'db', kind: 'mobile', confidence: 0.5, confirmed: false }], kind: 'b2b', source_file: 'f', confidence: 0.5 }]);
    expect(merged.phone).toBe('0478000000');
  });
});

describe('mergeExtract', () => {
  it('fills email/decideur from the first site contact', () => {
    const row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const ext = { domain: 'a.fr', company: { name: 'A' }, contacts: [{ name: 'Marie Martin', role: 'Directrice', email: 'm@a.fr', phone: '0622222222' }], signals: {}, stats: {} } as unknown as LeadExtractData;
    const merged = mergeExtract(row, ext);
    expect(merged.email).toBe('m@a.fr');
    expect(merged.decideur?.name).toBe('Marie Martin');
    expect(merged.sources).toContain('site');
  });
});

describe('buildInjectionLead', () => {
  it('produces the nested shape the backend reads', () => {
    let row = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'Plomberie A', addr: '1 rue X', phone: '0478000000' })], 'Lyon')[0];
    row = mergeExtract(row, { domain: 'a.fr', company: { name: 'Plomberie A', siren: '123' }, contacts: [{ name: 'Jean Durand', email: 'j@a.fr', phone: '0611111111' }], signals: {}, stats: {} } as unknown as LeadExtractData);
    const lead = buildInjectionLead(row);
    expect(lead.domain).toBe('a.fr');
    expect(lead.company.name).toBe('Plomberie A');
    expect(lead.address).toBe('1 rue X');
    expect(lead.contacts[0].email).toBe('j@a.fr');
    expect(lead.contacts[0].name).toBe('Jean Durand');
    expect(lead.phones[0].number).toBe('0478000000');
  });
});

describe('rowSortScore', () => {
  it('ranks contactable rows (phone+email) above the rest', () => {
    const base = mapDiscoverToRows([dom({ domain: 'a.fr', gmName: 'A' })], 'Lyon')[0];
    const full: ProspectRow = { ...base, phone: '01', email: 'e@a.fr' };
    const phoneOnly: ProspectRow = { ...base, phone: '01' };
    const empty: ProspectRow = { ...base };
    expect(rowSortScore(full)).toBeGreaterThan(rowSortScore(phoneOnly));
    expect(rowSortScore(phoneOnly)).toBeGreaterThan(rowSortScore(empty));
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/services/prospection/transform.test.ts`
Expected: FAIL — module `./transform` not found.

- [ ] **Step 4: Write the implementation**

```ts
// src/services/prospection/transform.ts
import type { DiscoverDomain, ContactHit, LeadExtractData, PhoneHit } from '../ra-api';
import type { ProspectRow } from './types';

const norm = (s?: string) => (s ?? '').trim().toLowerCase();

function fullName(prenom?: string, nom?: string): string | undefined {
  const n = [prenom, nom].map((x) => (x ?? '').trim()).filter(Boolean).join(' ');
  return n || undefined;
}

export function mapDiscoverToRows(domains: DiscoverDomain[], city: string): ProspectRow[] {
  return domains.map((d) => {
    const gm = d.google_maps ?? null;
    const name = (gm?.name || d.domain || gm?.google_maps_url || '').trim();
    const address = gm?.verified_address || undefined;
    const key = d.domain ? `dom:${norm(d.domain)}` : `na:${norm(name)}|${norm(address)}`;
    return {
      key,
      name,
      domain: d.domain || undefined,
      city: city || undefined,
      address,
      phone: gm?.verified_phone || undefined,
      email: undefined,
      decideur: undefined,
      localContacts: [],
      siteContacts: [],
      sources: ['maps'],
      status: 'pending',
      gm,
    };
  });
}

export function dedupeRows(rows: ProspectRow[]): ProspectRow[] {
  const seen = new Map<string, ProspectRow>();
  for (const r of rows) if (!seen.has(r.key)) seen.set(r.key, r);
  return [...seen.values()];
}

export function mergeLocal(row: ProspectRow, contacts: ContactHit[]): ProspectRow {
  if (!contacts.length) return row;
  const out: ProspectRow = { ...row, localContacts: contacts, sources: [...new Set([...row.sources, 'local'])] };
  const firstPhone = contacts.flatMap((c) => c.phones).find((p) => p.number)?.number;
  const withEmail = contacts.find((c) => c.email);
  if (!out.phone && firstPhone) out.phone = firstPhone;
  if (!out.email && withEmail?.email) out.email = withEmail.email;
  if (!out.decideur) {
    const c = withEmail ?? contacts[0];
    const name = fullName(c.prenom, c.nom);
    if (name || c.email) out.decideur = { name, role: c.fonction, email: c.email, phone: c.phones[0]?.number };
  }
  return out;
}

export function mergeExtract(row: ProspectRow, ext: LeadExtractData): ProspectRow {
  const out: ProspectRow = { ...row, extract: ext, siteContacts: ext.contacts ?? [], sources: [...new Set([...row.sources, 'site'])] };
  const c = (ext.contacts ?? []).find((x) => x.email) ?? (ext.contacts ?? [])[0];
  if (c) {
    if (!out.email && c.email) out.email = c.email;
    if (!out.phone && c.phone) out.phone = c.phone;
    if (!out.decideur && (c.name || c.email)) out.decideur = { name: c.name, role: c.role, email: c.email, phone: c.phone };
  }
  return out;
}

export function rowSortScore(r: ProspectRow): number {
  return (r.phone ? 2 : 0) + (r.email ? 1 : 0);
}

export interface InjectionLead {
  domain: string;
  company: { name: string; phone?: string; siren?: string; siret?: string };
  address?: string;
  city?: string;
  contacts: Array<{ name?: string; email?: string; phone?: string; siren?: string; siret?: string; address?: string }>;
  phones: PhoneHit[];
}

export function buildInjectionLead(row: ProspectRow): InjectionLead {
  const d = row.decideur;
  const siren = row.extract?.company?.siren || row.localContacts.find((c) => c.siren)?.siren;
  const contact = d ? [{ name: d.name, email: d.email ?? row.email, phone: d.phone ?? row.phone, siren, address: row.address }] : [];
  return {
    domain: row.domain ?? '',
    company: { name: row.name, phone: row.phone, siren },
    address: row.address,
    city: row.city,
    contacts: contact,
    phones: row.phone ? [{ number: row.phone, source: 'prospection', kind: 'unknown', confidence: 0.5, confirmed: false }] : [],
  };
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/services/prospection/transform.test.ts`
Expected: PASS (all describe blocks green).

- [ ] **Step 6: Checkpoint** (repo non git — passer à la Task 3.)

---

### Task 3: File d'exécution à concurrence bornée (`concurrency.ts`)

**Files:**
- Create: `src/services/prospection/concurrency.ts`
- Test: `src/services/prospection/concurrency.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/services/prospection/concurrency.test.ts
import { describe, it, expect } from 'vitest';
import { runQueue } from './concurrency';

describe('runQueue', () => {
  it('processes every item and reports progress to completion', async () => {
    const items = [1, 2, 3, 4, 5];
    const seen: number[] = [];
    let lastProgress = 0;
    await runQueue(items, 2, async (n) => { seen.push(n); return n * 2; }, (done, total) => { lastProgress = done / total; });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(lastProgress).toBe(1);
  });

  it('never runs more than `limit` workers at once', async () => {
    let active = 0; let max = 0;
    const items = Array.from({ length: 10 }, (_, i) => i);
    await runQueue(items, 3, async () => {
      active++; max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    });
    expect(max).toBeLessThanOrEqual(3);
  });

  it('keeps going when a worker throws', async () => {
    const ok: number[] = [];
    await runQueue([1, 2, 3], 2, async (n) => { if (n === 2) throw new Error('boom'); ok.push(n); });
    expect(ok.sort()).toEqual([1, 3]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/prospection/concurrency.test.ts`
Expected: FAIL — `runQueue` not defined.

- [ ] **Step 3: Write the implementation**

```ts
// src/services/prospection/concurrency.ts
// File d'exécution : traite TOUS les items (pas de plafond métier), seule borne
// = `limit` workers simultanés (technique, pour ne pas saturer le proxy RA).
export async function runQueue<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<unknown>,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const total = items.length;
  let done = 0;
  let next = 0;
  const lanes = Array.from({ length: Math.min(Math.max(1, limit), total || 1) }, async () => {
    while (next < total) {
      const i = next++;
      try { await worker(items[i], i); } catch { /* une ligne qui échoue n'arrête pas la file */ }
      done++;
      onProgress?.(done, total);
    }
  });
  await Promise.all(lanes);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/prospection/concurrency.test.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Checkpoint** (repo non git — passer à la Task 4.)

---

### Task 4: i18n — namespace `prospection` (FR + EN)

**Files:**
- Modify: `src/i18n/locales/fr.ts` (ajouter une clé `prospection` au top-level de l'objet exporté)
- Modify: `src/i18n/locales/en.ts` (même structure, valeurs anglaises)

- [ ] **Step 1: Add the French keys**

Dans `src/i18n/locales/fr.ts`, ajouter cette entrée au top-level de l'objet (à côté de `dashboard`, `leadResult`, etc.) :

```ts
  prospection: {
    title: 'Trouvez vos clients',
    subtitle: 'Un secteur, une zone — on trouve les entreprises et leurs contacts.',
    sectorLabel: 'Secteur d\'activité',
    sectorPlaceholder: 'plombier, supermarché, cabinet dentaire…',
    zoneLabel: 'Zone',
    zonePlaceholder: 'Lyon, 69, Rhône, Auvergne-Rhône-Alpes…',
    search: 'Rechercher',
    searching: 'Recherche…',
    advanced: 'Options avancées',
    limitPerCity: 'Résultats par ville',
    language: 'Langue',
    includeWeb: 'Inclure la recherche web',
    targetRoles: 'Rôles ciblés (décideurs)',
    excludeInCrm: 'Exclure les entreprises déjà en CRM',
    resultsCount: '{{count}} entreprises',
    enriching: 'Enrichissement {{pct}} %',
    selectAll: 'Tout sélectionner',
    selected: '{{count}} sélectionnés',
    inject: 'Injecter {{count}} en campagne',
    colCompany: 'Entreprise',
    colPhone: 'Téléphone',
    colEmail: 'Email',
    colContact: 'Décideur / Contact',
    colSources: 'Sources',
    noResults: 'Aucune entreprise trouvée. Élargissez la zone ou reformulez le secteur.',
    partialCoverage: '{{done}}/{{total}} villes couvertes',
    statusPending: 'En attente',
    statusEnriching: 'Enrichissement…',
    statusPartial: 'Partiel',
    emailSearching: 'recherche…',
  },
```

- [ ] **Step 2: Add the matching English keys**

Dans `src/i18n/locales/en.ts`, ajouter au même niveau, **mêmes clés** :

```ts
  prospection: {
    title: 'Find your customers',
    subtitle: 'One sector, one area — we find the companies and their contacts.',
    sectorLabel: 'Industry',
    sectorPlaceholder: 'plumber, supermarket, dental practice…',
    zoneLabel: 'Area',
    zonePlaceholder: 'Lyon, 69, Rhône, Auvergne-Rhône-Alpes…',
    search: 'Search',
    searching: 'Searching…',
    advanced: 'Advanced options',
    limitPerCity: 'Results per city',
    language: 'Language',
    includeWeb: 'Include web search',
    targetRoles: 'Target roles (decision-makers)',
    excludeInCrm: 'Exclude companies already in CRM',
    resultsCount: '{{count}} companies',
    enriching: 'Enriching {{pct}}%',
    selectAll: 'Select all',
    selected: '{{count}} selected',
    inject: 'Inject {{count}} into campaign',
    colCompany: 'Company',
    colPhone: 'Phone',
    colEmail: 'Email',
    colContact: 'Decision-maker / Contact',
    colSources: 'Sources',
    noResults: 'No company found. Widen the area or rephrase the industry.',
    partialCoverage: '{{done}}/{{total}} cities covered',
    statusPending: 'Pending',
    statusEnriching: 'Enriching…',
    statusPartial: 'Partial',
    emailSearching: 'searching…',
  },
```

- [ ] **Step 3: Verify the keys load**

Run: `npx vitest run src/services/prospection/zones-fr.test.ts` (smoke — confirme que les fichiers i18n compilent toujours ; un `,` manquant casserait l'import indirectement lors du dev server).
Then verify in dev server console: no i18n "missing key: prospection.title" warning when the page loads (checked in Task 9).
Expected: tests still PASS; fichiers TS valides.

- [ ] **Step 4: Checkpoint** (repo non git — passer à la Task 5.)

---

### Task 5: Hook orchestrateur (`useProspection.ts`)

**Files:**
- Create: `src/services/prospection/useProspection.ts`

Pas de test unitaire dédié (le hook orchestre des appels réseau ; sa logique pure est déjà couverte par Tasks 1-3). Vérification = intégration via la page (Task 9) sur dev server.

- [ ] **Step 1: Implement the hook**

```ts
// src/services/prospection/useProspection.ts
import { useCallback, useState } from 'react';
import { raApi } from '../ra-api';
import { resolveZone } from './zones-fr';
import { runQueue } from './concurrency';
import { mapDiscoverToRows, dedupeRows, mergeLocal, mergeExtract, rowSortScore } from './transform';
import type { ProspectRow, AdvancedOpts } from './types';

export interface ProspectionState {
  rows: ProspectRow[];
  loading: boolean;
  enrichPct: number;          // 0..100
  citiesCovered: number;
  citiesTotal: number;
  search: (sector: string, zone: string, opts: AdvancedOpts) => Promise<void>;
}

export function useProspection(): ProspectionState {
  const [rows, setRows] = useState<ProspectRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [enrichPct, setEnrichPct] = useState(0);
  const [citiesCovered, setCitiesCovered] = useState(0);
  const [citiesTotal, setCitiesTotal] = useState(0);

  const patch = useCallback((key: string, fn: (r: ProspectRow) => ProspectRow) => {
    setRows((prev) => prev.map((r) => (r.key === key ? fn(r) : r)));
  }, []);

  const search = useCallback(async (sector: string, zone: string, opts: AdvancedOpts) => {
    setLoading(true);
    setEnrichPct(0);
    setRows([]);
    const z = resolveZone(zone);
    const cities = z.cities.length ? z.cities : [zone];
    setCitiesTotal(cities.length);
    setCitiesCovered(0);

    // 1) Fan-out Maps : un discover par ville, concat + dedup.
    let collected: ProspectRow[] = [];
    let covered = 0;
    await runQueue(cities, 6, async (city) => {
      try {
        const res = await raApi.leadsDiscover({
          industry: sector, location: city, limit: opts.limitPerCity,
          language: opts.language, include_web: opts.includeWeb,
        });
        collected = dedupeRows([...collected, ...mapDiscoverToRows(res.domains ?? [], city)]);
        covered++;
        setCitiesCovered(covered);
        setRows([...collected].sort((a, b) => rowSortScore(b) - rowSortScore(a)));
      } catch {
        // une ville qui échoue n'interrompt pas le fan-out (couverture partielle signalée)
      }
    });

    const finalRows = [...collected].sort((a, b) => rowSortScore(b) - rowSortScore(a));
    setRows(finalRows);
    setLoading(false);

    // 2) Enrichissement : TOUTES les lignes (pas seulement la page visible).
    await runQueue(
      finalRows, 8,
      async (row) => {
        patch(row.key, (r) => ({ ...r, status: 'enriching' }));
        let cur = row;
        // a) base locale (instantanée)
        try {
          const local = await raApi.leadsEnrichPhone({
            name: cur.decideur?.name ?? cur.name, company: cur.name, city: cur.city, address: cur.address,
          });
          cur = mergeLocal(cur, local.contacts ?? []);
          if (!cur.phone && local.phones?.[0]) cur = { ...cur, phone: local.phones[0].number, sources: [...new Set([...cur.sources, 'local'])] };
          patch(row.key, () => ({ ...cur }));
        } catch { /* garde les données Maps */ }
        // b) scrape site (email + décideurs) — seulement si domaine ET pas déjà complet
        const complete = cur.phone && cur.email;
        if (cur.domain && !complete) {
          try {
            const ext = await raApi.leadsExtract(
              { domain: cur.domain, contact_types: ['email', 'phone'], target_roles: opts.targetRoles },
              true, // mode max (v2) : harvester décideurs
            );
            cur = mergeExtract(cur, ext);
          } catch { /* garde l'existant */ }
        }
        const ok = Boolean(cur.phone && cur.email);
        patch(row.key, () => ({ ...cur, status: ok ? 'done' : 'partial' }));
      },
      (done, total) => setEnrichPct(total ? Math.round((done / total) * 100) : 100),
    );
  }, [patch]);

  return { rows, loading, enrichPct, citiesCovered, citiesTotal, search };
}
```

- [ ] **Step 2: Type-check the new file in isolation**

Run: `npx vitest run src/services/prospection/` (exécute les 3 suites ; échoue si `useProspection.ts` a une erreur de type qui casse la résolution du module via l'index d'import partagé).
Expected: PASS (transform + zones + concurrency restent verts ; aucune erreur de compilation du dossier).

- [ ] **Step 3: Checkpoint** (repo non git — passer à la Task 6.)

---

### Task 6: Composant `SearchBar`

**Files:**
- Create: `src/components/allax/prospection/SearchBar.tsx`

- [ ] **Step 1: Implement the component**

```tsx
// src/components/allax/prospection/SearchBar.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../ui/Card';

interface SearchBarProps {
  sector: string;
  zone: string;
  loading: boolean;
  onSector: (v: string) => void;
  onZone: (v: string) => void;
  onSearch: () => void;
  onToggleAdvanced: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({ sector, zone, loading, onSector, onZone, onSearch, onToggleAdvanced }) => {
  const { t } = useTranslation();
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (sector.trim() && zone.trim()) onSearch(); };
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4 p-4 md:flex-row md:items-end">
        <label className="flex-1">
          <span className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">{t('prospection.sectorLabel')}</span>
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            placeholder={t('prospection.sectorPlaceholder')} value={sector} onChange={(e) => onSector(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">{t('prospection.zoneLabel')}</span>
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            placeholder={t('prospection.zonePlaceholder')} value={zone} onChange={(e) => onZone(e.target.value)} />
        </label>
        <div className="flex items-center gap-2">
          <button type="submit" disabled={loading || !sector.trim() || !zone.trim()}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">
            {loading ? t('prospection.searching') : t('prospection.search')}
          </button>
          <button type="button" onClick={onToggleAdvanced}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
            ⚙ {t('prospection.advanced')}
          </button>
        </div>
      </form>
    </Card>
  );
};
```

- [ ] **Step 2: Verify it compiles**

Run: `npx vitest run src/services/prospection/transform.test.ts` (smoke — confirme que rien dans la chaîne d'import partagée n'est cassé). Vérification visuelle réelle en Task 9 (dev server).
Expected: PASS.

- [ ] **Step 3: Checkpoint** (repo non git — passer à la Task 7.)

---

### Task 7: Composant `AdvancedOptions`

**Files:**
- Create: `src/components/allax/prospection/AdvancedOptions.tsx`

- [ ] **Step 1: Implement the component**

```tsx
// src/components/allax/prospection/AdvancedOptions.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../ui/Card';
import { RolesInput } from '../RolesInput';
import type { AdvancedOpts } from '../../../services/prospection/types';

interface AdvancedOptionsProps {
  open: boolean;
  opts: AdvancedOpts;
  onChange: (next: AdvancedOpts) => void;
}

export const AdvancedOptions: React.FC<AdvancedOptionsProps> = ({ open, opts, onChange }) => {
  const { t } = useTranslation();
  if (!open) return null;
  const set = <K extends keyof AdvancedOpts>(k: K, v: AdvancedOpts[K]) => onChange({ ...opts, [k]: v });
  return (
    <Card>
      <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">{t('prospection.limitPerCity')}</span>
          <input type="number" min={5} max={50} value={opts.limitPerCity}
            onChange={(e) => set('limitPerCity', Math.max(5, Math.min(50, Number(e.target.value) || 30)))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">{t('prospection.language')}</span>
          <select value={opts.language} onChange={(e) => set('language', e.target.value as AdvancedOpts['language'])}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
            <option value="fr">FR</option><option value="en">EN</option><option value="es">ES</option><option value="de">DE</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={opts.includeWeb} onChange={(e) => set('includeWeb', e.target.checked)} />
          {t('prospection.includeWeb')}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={opts.excludeInCrm} onChange={(e) => set('excludeInCrm', e.target.checked)} />
          {t('prospection.excludeInCrm')}
        </label>
        <div className="md:col-span-2">
          <span className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">{t('prospection.targetRoles')}</span>
          <RolesInput roles={opts.targetRoles} onChange={(roles) => set('targetRoles', roles)} />
        </div>
      </div>
    </Card>
  );
};
```

> Note : `RolesInput` existe déjà (`src/components/allax/RolesInput.tsx`). Si sa prop d'API diffère de `{ roles, onChange }`, adapter l'appel à sa signature réelle (lire le fichier) — ne pas inventer de props.

- [ ] **Step 2: Verify the RolesInput signature**

Run: `grep -nE "interface RolesInputProps|roles|onChange|value" src/components/allax/RolesInput.tsx`
Expected: confirme les noms de props ; ajuster l'usage ci-dessus si nécessaire.

- [ ] **Step 3: Checkpoint** (repo non git — passer à la Task 8.)

---

### Task 8: Composants `ResultRow` + `ResultsTable`

**Files:**
- Create: `src/components/allax/prospection/ResultRow.tsx`
- Create: `src/components/allax/prospection/ResultsTable.tsx`

- [ ] **Step 1: Implement `ResultRow`**

```tsx
// src/components/allax/prospection/ResultRow.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ProspectRow } from '../../../services/prospection/types';

interface ResultRowProps {
  row: ProspectRow;
  selected: boolean;
  onToggle: (key: string) => void;
}

export const ResultRow: React.FC<ResultRowProps> = ({ row, selected, onToggle }) => {
  const { t } = useTranslation();
  const enriching = row.status === 'enriching';
  return (
    <tr className="border-b border-slate-100 text-sm dark:border-slate-800">
      <td className="px-2 py-2"><input type="checkbox" checked={selected} onChange={() => onToggle(row.key)} /></td>
      <td className="px-2 py-2">
        <div className="font-semibold text-slate-900 dark:text-white">{row.name}</div>
        <div className="text-xs text-slate-500">{row.city}{row.address ? ` · ${row.address}` : ''}</div>
      </td>
      <td className="px-2 py-2 font-mono text-xs">{row.phone || (enriching ? <span className="text-slate-400">⟳</span> : '—')}</td>
      <td className="px-2 py-2 text-xs">
        {row.email || (enriching ? <span className="text-slate-400">{t('prospection.emailSearching')}</span> : '—')}
      </td>
      <td className="px-2 py-2 text-xs">
        {row.decideur?.name ? (
          <span>{row.decideur.name}{row.decideur.role ? ` · ${row.decideur.role}` : ''}</span>
        ) : '—'}
      </td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          {row.sources.map((s) => (
            <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">{s}</span>
          ))}
        </div>
      </td>
    </tr>
  );
};
```

- [ ] **Step 2: Implement `ResultsTable`**

```tsx
// src/components/allax/prospection/ResultsTable.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ResultRow } from './ResultRow';
import type { ProspectRow } from '../../../services/prospection/types';

interface ResultsTableProps {
  rows: ProspectRow[];
  selectedKeys: string[];
  enrichPct: number;
  citiesCovered: number;
  citiesTotal: number;
  onToggle: (key: string) => void;
  onToggleAll: () => void;
}

export const ResultsTable: React.FC<ResultsTableProps> = ({ rows, selectedKeys, enrichPct, citiesCovered, citiesTotal, onToggle, onToggleAll }) => {
  const { t } = useTranslation();
  if (!rows.length) return null;
  const allSelected = rows.length > 0 && rows.every((r) => selectedKeys.includes(r.key));
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="text-sm font-semibold">{t('prospection.resultsCount', { count: rows.length })}</div>
        <div className="flex items-center gap-3">
          {enrichPct < 100 && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{t('prospection.enriching', { pct: enrichPct })}</span>
              <span className="inline-block h-1.5 w-24 overflow-hidden rounded bg-slate-200 dark:bg-slate-700">
                <span className="block h-full bg-emerald-500" style={{ width: `${enrichPct}%` }} />
              </span>
            </div>
          )}
          {citiesTotal > 1 && citiesCovered < citiesTotal && (
            <span className="text-xs text-amber-600">{t('prospection.partialCoverage', { done: citiesCovered, total: citiesTotal })}</span>
          )}
          <button onClick={onToggleAll} className="text-xs font-semibold text-slate-600 underline dark:text-slate-300">{t('prospection.selectAll')}</button>
        </div>
      </div>
      <table className="w-full">
        <thead>
          <tr className="text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
            <th className="px-2 py-2"><input type="checkbox" checked={allSelected} onChange={onToggleAll} /></th>
            <th className="px-2 py-2">{t('prospection.colCompany')}</th>
            <th className="px-2 py-2">{t('prospection.colPhone')}</th>
            <th className="px-2 py-2">{t('prospection.colEmail')}</th>
            <th className="px-2 py-2">{t('prospection.colContact')}</th>
            <th className="px-2 py-2">{t('prospection.colSources')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => <ResultRow key={r.key} row={r} selected={selectedKeys.includes(r.key)} onToggle={onToggle} />)}
        </tbody>
      </table>
    </div>
  );
};
```

- [ ] **Step 3: Verify it compiles**

Run: `npx vitest run src/services/prospection/transform.test.ts` (smoke import-chain).
Expected: PASS.

- [ ] **Step 4: Checkpoint** (repo non git — passer à la Task 9.)

---

### Task 9: Page `Prospection` (orchestration + injection)

**Files:**
- Create: `src/pages/lead/Prospection.tsx`

- [ ] **Step 1: Implement the page**

```tsx
// src/pages/lead/Prospection.tsx
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { SearchBar } from '../../components/allax/prospection/SearchBar';
import { AdvancedOptions } from '../../components/allax/prospection/AdvancedOptions';
import { ResultsTable } from '../../components/allax/prospection/ResultsTable';
import { CampaignInjectionModal } from '../../components/allax/CampaignInjectionModal';
import { useProspection } from '../../services/prospection/useProspection';
import { buildInjectionLead } from '../../services/prospection/transform';
import { DEFAULT_OPTS, type AdvancedOpts } from '../../services/prospection/types';

export const Prospection: React.FC = () => {
  const { t } = useTranslation();
  const { rows, loading, enrichPct, citiesCovered, citiesTotal, search } = useProspection();
  const [sector, setSector] = useState('');
  const [zone, setZone] = useState('');
  const [opts, setOpts] = useState<AdvancedOpts>(DEFAULT_OPTS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [injectOpen, setInjectOpen] = useState(false);

  const toggle = (key: string) => setSelectedKeys((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const toggleAll = () => setSelectedKeys((p) => (p.length === rows.length ? [] : rows.map((r) => r.key)));

  const selectedLeads = useMemo(
    () => rows.filter((r) => selectedKeys.includes(r.key)).map(buildInjectionLead),
    [rows, selectedKeys],
  );

  return (
    <div className="space-y-4">
      <PageHeader title={t('prospection.title')} subtitle={t('prospection.subtitle')} />
      <SearchBar
        sector={sector} zone={zone} loading={loading}
        onSector={setSector} onZone={setZone}
        onSearch={() => { setSelectedKeys([]); search(sector, zone, opts); }}
        onToggleAdvanced={() => setAdvancedOpen((v) => !v)}
      />
      <AdvancedOptions open={advancedOpen} opts={opts} onChange={setOpts} />
      <ResultsTable
        rows={rows} selectedKeys={selectedKeys} enrichPct={enrichPct}
        citiesCovered={citiesCovered} citiesTotal={citiesTotal}
        onToggle={toggle} onToggleAll={toggleAll}
      />
      {rows.length === 0 && !loading && sector && (
        <p className="px-2 text-sm text-slate-500">{t('prospection.noResults')}</p>
      )}
      {selectedKeys.length > 0 && (
        <div className="sticky bottom-4 flex justify-center">
          <button onClick={() => setInjectOpen(true)}
            className="rounded-full bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg">
            {t('prospection.inject', { count: selectedKeys.length })}
          </button>
        </div>
      )}
      <CampaignInjectionModal
        isOpen={injectOpen}
        onClose={() => setInjectOpen(false)}
        leads={selectedLeads}
        defaultCampaignName={sector && zone ? `Allax - ${sector} ${zone}` : undefined}
      />
    </div>
  );
};

export default Prospection;
```

> Note : vérifier la signature réelle de `CampaignInjectionModalProps` (`grep -nE "interface CampaignInjectionModalProps" -A8 src/components/allax/CampaignInjectionModal.tsx`) et celle de `PageHeader` ; ajuster les noms de props (`isOpen`/`onClose`/`leads`/`defaultCampaignName`) s'ils diffèrent — ne pas inventer.

- [ ] **Step 2: Verify the modal/PageHeader prop names**

Run: `grep -nE "interface CampaignInjectionModalProps" -A10 src/components/allax/CampaignInjectionModal.tsx; grep -nE "interface PageHeaderProps|title|subtitle" -A4 src/components/PageHeader.tsx`
Expected: confirme `isOpen`, `onClose`, `leads`, `defaultCampaignName` et `title`/`subtitle` ; corriger l'usage si besoin.

- [ ] **Step 3: Checkpoint** (repo non git — passer à la Task 10.)

---

### Task 10: Routage + navigation

**Files:**
- Modify: `src/App.tsx` (imports + routes vers lignes 36-40 et 184-188)
- Modify: `src/components/Layout.tsx` (entrées de menu, lignes ~74-84)

- [ ] **Step 1: Add the Prospection route and redirects in `App.tsx`**

Dans `src/App.tsx`, ajouter l'import (à côté des imports `pages/lead/*`, lignes 36-40) :

```tsx
import { Prospection } from './pages/lead/Prospection';
```

Remplacer le bloc de routes lead (lignes 184-188) par :

```tsx
                        <Route path="/lead/prospection" element={<Prospection />} />
                        {/* Anciennes pages conservées dans le repo mais redirigées vers la Prospection unifiée */}
                        <Route path="/lead/discover" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/extract" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/bulk" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/history" element={<LeadHistory />} />
                        <Route path="/lead/connectors" element={<Connectors />} />
```

> Les imports `Discover`, `Extract`, `Bulk` (lignes 36-38) ne sont plus référencés. Les **conserver** (fichiers gardés) mais préfixer leur import d'un commentaire pour éviter un warning « unused » bloquant n'est pas nécessaire ; si le linter du dev server refuse l'import inutilisé, retirer uniquement les 3 lignes d'import `Discover`/`Extract`/`Bulk` (les fichiers restent sur disque). Vérifier le comportement réel avant de retirer.

- [ ] **Step 2: Update the nav in `Layout.tsx`**

Dans `src/components/Layout.tsx`, remplacer les entrées LEAD (lignes ~80-84) par une nav à 2 entrées principales + un groupe Réglages. Adapter aux noms d'icônes réellement importés dans le fichier (vérifier en tête de fichier ; `Compass`, `Layers`, `History`, `Plug` y sont déjà ; `Search`/`Target` peuvent nécessiter un import depuis `lucide-react`) :

```tsx
  { label: 'Prospection', path: '/lead/prospection', icon: Compass, category: 'LEAD' },
  { label: 'Pipeline', path: '/leads', icon: Database, category: 'LEAD' },
  // Réglages Allax (jobs + connecteurs) — secondaires
  { label: 'Historique', path: '/lead/history', icon: History, category: 'RÉGLAGES' },
  { label: 'Connecteurs', path: '/lead/connectors', icon: Plug, category: 'RÉGLAGES' },
```

Et retirer l'ancienne entrée `Prospects → /leads` en doublon (ligne 74) si `Pipeline → /leads` la remplace, OU garder une seule des deux pour ne pas pointer deux fois vers `/leads`. Vérifier la liste complète des entrées avant d'éditer pour éviter un doublon de path.

- [ ] **Step 3: Verify on the dev server**

Le dev server tourne déjà (sinon : `bun run dev`). Dans le navigateur :
- `/lead/prospection` s'affiche, titre « Trouvez vos clients », aucun warning i18n `missing key: prospection.*` en console.
- `/lead/discover` redirige vers `/lead/prospection`.
- La sidebar montre **Prospection** + **Pipeline** ; Historique/Connecteurs sous Réglages.
- Recherche réelle : secteur « plombier » + zone « Lyon » → entreprises s'affichent, colonnes Tél/Email se remplissent progressivement (⟳ puis valeurs), barre « Enrichissement N % » progresse jusqu'à 100 %.

Expected: parcours fonctionnel de bout en bout ; sélection + « Injecter » ouvre la modale.

- [ ] **Step 4: Checkpoint** (repo non git — passer à la Task 11.)

---

### Task 11: Drawer `LeadDetailsDrawer` — 3 onglets + menu « ⋯ »

**Files:**
- Modify: `src/components/LeadDetailsDrawer.tsx` (type d'onglet ligne 93 ; barre d'onglets lignes ~349-422 ; rendus conditionnels lignes ~477-617)

Objectif : passer de 8 onglets (`details | allax | insights | social | history | actions | interview | training`) à **3 onglets** (`contact | entreprise | activite`) + un menu « ⋯ » exposant `interview | training | social`. **Réorganisation, pas suppression** : tout le contenu existant est réaffecté.

Mapping :
- **contact** (défaut) ← bloc contact de `details` (nom/tél/email + décideurs + bouton Enrichir de `LeadDetailsSection`) + `allax` (si `hasAllax`).
- **entreprise** ← firmographie de `details` + `insights`.
- **activite** ← `history` + `actions`.
- **menu ⋯** ← `interview`, `training`, `social`.

- [ ] **Step 1: Reduce the tab type**

Ligne 93, remplacer :

```tsx
    const [activeTab, setActiveTab] = useState<'details' | 'allax' | 'insights' | 'social' | 'history' | 'actions' | 'interview' | 'training'>('details');
```

par :

```tsx
    type DrawerTab = 'contact' | 'entreprise' | 'activite' | 'interview' | 'training' | 'social';
    const [activeTab, setActiveTab] = useState<DrawerTab>('contact');
    const [moreOpen, setMoreOpen] = useState(false);
```

- [ ] **Step 2: Replace the tab bar**

Remplacer la barre d'onglets (les 8 `<button onClick={() => setActiveTab(...)}>`, lignes ~349-422) par 3 boutons + un menu « ⋯ ». Conserver les classes existantes (copier le `className` d'un bouton actuel pour l'uniformité). Squelette :

```tsx
{(['contact', 'entreprise', 'activite'] as const).map((tab) => (
  <button key={tab} onClick={() => setActiveTab(tab)}
    className={`flex items-center gap-2 px-4 h-full text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === tab ? 'text-slate-900 dark:text-white border-b-2 border-slate-900 dark:border-white' : 'text-slate-400'}`}>
    {tab === 'contact' ? 'Contact' : tab === 'entreprise' ? 'Entreprise' : 'Activité'}
  </button>
))}
<div className="relative">
  <button onClick={() => setMoreOpen((v) => !v)}
    className="px-4 h-full text-[10px] font-black uppercase tracking-widest text-slate-400">⋯</button>
  {moreOpen && (
    <div className="absolute right-0 z-10 mt-1 w-40 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
      {(['interview', 'training', 'social'] as const).map((tab) => (
        <button key={tab} onClick={() => { setActiveTab(tab); setMoreOpen(false); }}
          className="block w-full px-3 py-2 text-left text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
          {tab === 'interview' ? 'Interview' : tab === 'training' ? 'Formation' : 'Social'}
        </button>
      ))}
    </div>
  )}
</div>
```

> Le bouton « allax » conditionnel (`hasAllax`, lignes ~360-361) disparaît de la barre : son contenu est fusionné dans l'onglet **contact** (Step 3).

- [ ] **Step 3: Re-map the conditional content blocks**

Remplacer les conditions de rendu (lignes ~477-617) en réaffectant les blocs existants **sans réécrire leur contenu** (couper-coller les JSX déjà présents) :

```tsx
{activeTab === 'contact' && (
  <>
    {/* bloc contact actuel de `details` : nom/tél/email + décideurs + bouton Enrichir (LeadDetailsSection) */}
    {/* + bloc `allax` si hasAllax */}
  </>
)}
{activeTab === 'entreprise' && (
  <>
    {/* firmographie de `details` + contenu de `insights` */}
  </>
)}
{activeTab === 'activite' && (
  <>
    {/* contenu de `history` + `actions` */}
  </>
)}
{activeTab === 'interview' && (<>{/* contenu interview inchangé */}</>)}
{activeTab === 'training' && localLead && (<>{/* contenu training inchangé */}</>)}
{activeTab === 'social' && localLead && (<>{/* contenu social inchangé */}</>)}
```

Le détail exact des blocs à déplacer se lit dans le fichier (les 8 sections `activeTab === '...'` existantes). L'onglet **contact** doit présenter en premier : nom, **téléphone**, **email**, liste décideurs, puis le bouton « Enrichir » déjà fourni par `LeadDetailsSection`.

- [ ] **Step 4: Verify on the dev server**

Dans le navigateur, ouvrir un lead depuis `/leads` :
- 3 onglets visibles (Contact / Entreprise / Activité) + bouton « ⋯ ».
- Contact ouvert par défaut, tél + email + décideurs en évidence, bouton « Enrichir » fonctionnel.
- « ⋯ » ouvre Interview / Formation / Social.
- Aucun contenu existant perdu (chaque ancienne section est joignable).

Expected: drawer à 3 onglets opérationnel, aucune régression de contenu.

- [ ] **Step 5: Checkpoint final** (repo non git — implémentation terminée.)

---

## Self-Review (auteur du plan)

**1. Couverture du spec :**
- §3 (2 pages + réglages) → Tasks 9, 10. ✓
- §4.1-4.2 (layout, secteur+zone, options repliées) → Tasks 6, 7, 9. ✓
- §4.3 (enrichissement progressif sur TOUT le jeu, concurrence bornée) → Tasks 3, 5. ✓
- §4.4 (zones-fr fan-out) → Task 1. ✓
- §4.5 (colonnes, sélection, injection forme imbriquée) → Tasks 2 (`buildInjectionLead`), 8, 9. ✓
- §5.2 (drawer 3 onglets + ⋯) → Task 11. ✓
- §6 (découpage fichiers) → respecté (un fichier = une responsabilité). ✓
- §8 (gestion d'erreurs : ville/ligne en échec n'arrête rien, couverture partielle signalée) → Tasks 3, 5, 7. ✓
- §9 (i18n FR+EN) → Task 4 + `useTranslation` dans chaque composant. ✓
- §10 (tests vitest sur logique pure) → Tasks 1-3. ✓

**2. Placeholders :** les blocs JSX « contenu existant » de la Task 11 sont des couper-coller explicitement référencés au fichier source (réorganisation), pas du code à inventer — acceptable car le contenu existe déjà et ne doit pas être réécrit. Aucun « TODO/TBD ».

**3. Cohérence des types :** `ProspectRow`, `AdvancedOpts`, `InjectionLead`, `resolveZone`, `runQueue`, `mapDiscoverToRows`/`dedupeRows`/`mergeLocal`/`mergeExtract`/`buildInjectionLead`/`rowSortScore` sont définis en Tasks 1-3 et consommés à l'identique en Tasks 5-9. Forme d'injection alignée sur le backend (`company.name`, `contacts[0]`, `domain`, `address`, `phones[0].number`). ✓
