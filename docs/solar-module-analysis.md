# Module Solar — Analyse complète (3 couches)

> Analyse générée le 20/06/2026 — couvre Rust (neuro-lib + neuro-api + neuro-worker), NestJS (crm-backend), React/Vite (crm-frontend).

---

## 1. Architecture générale

```
┌─────────────────────────────────────────────────────────────────────────┐
│ REACT FRONTEND (:3000) — 17 fichiers                                    │
│                                                                         │
│  services/solar-api.ts  ←→  NestJS (/api/solar/*)  → persistant DB     │
│  services/ra-api.ts     ←→  RA proxy (/api/allax/v1/solar/*) → preview │
│                                                                         │
│  Pages : SolarHunting (non routée), SolarSettings (tab)                 │
│  Components : SolarPanel, SolarBatchBar, SolarResultCard, SolarResults  │
│  Charts (recharts) : ScoreGauge, Cashflow, MonthlyProd, Donut, FinBreak │
│  Tabs hunting : Discover (maps), List (adresses), CRM (leads)           │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ NESTJS BACKEND (:3001) — 5 fichiers                                     │
│                                                                         │
│  solar/solar.controller.ts (3 endpoints)                                │
│    POST /api/solar/estimate/:leadId  →  single lead (synchrone)         │
│    POST /api/solar/batch             →  batch leads (asynchrone)        │
│    GET  /api/solar/batch/:jobId      →  poll statut batch               │
│                                                                         │
│  solar/solar.service.ts                                                 │
│    estimateForLead()  →  RaApiService → /v1/solar/estimate              │
│    startBatch()       →  RaApiService → /v1/solar/jobs                  │
│    batchStatus()      →  RaApiService → /v1/solar/jobs/:id              │
│                                                                         │
│  settings/solar-defaults.ts  →  constantes FR (éditables admin)         │
│  prisma/schema.prisma        →  model SolarConfig (1 ligne/workspace)   │
│                                                                         │
│  NOTE : Ne passe PAS par AllaxProxy — pas de billing tracking           │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ RUST RA BACKEND (:3000) — ~10 fichiers                                  │
│                                                                         │
│  crates/neuro-lib/src/solar/  ← module PUR (aucune IO métier)           │
│    mod.rs        → DTOs + resolve_input() + analyze_inner() + estimate()│
│    economics.rs  → simulate() + score() (CAPEX/TVA/prime/VAN/TRI)       │
│    footprint.rs  → Overpass OSM + BAN géocodage                         │
│    pvgis.rs      → client PVGIS JRC (production kWh annuelle + mens.)   │
│                                                                         │
│  crates/neuro-api/src/handlers/solar/mod.rs  ← 7 endpoints              │
│    POST /v1/solar/analyze    → PVGIS synchrone                          │
│    POST /v1/solar/simulate   → simulation financière pure               │
│    POST /v1/solar/estimate   → analyze + simulate combiné               │
│    POST /v1/solar/jobs       → batch asynchrone                         │
│    GET  /v1/solar/jobs       → liste des jobs                           │
│    GET  /v1/solar/jobs/:id   → statut du job                            │
│    GET  /v1/solar/jobs/:id/results → résultats paginés                  │
│                                                                         │
│  crates/neuro-worker/src/jobs.rs  ← consumer Redis stream               │
│  migrations/*solar*.sql           ← table solar_jobs (pg)               │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Flux de données

### 2.1 Analyse lead unique (synchrone)

```
Frontend                         NestJS                         RA Rust
   │                                │                              │
   │ POST /leads/:id/solar/estimate │                              │
   │ ──────────────────────────────►│                              │
   │                                │ resolve assumptions (DB)     │
   │                                │ build body (lift factors)    │
   │                                │ POST /v1/solar/estimate      │
   │                                │ ────────────────────────────►│
   │                                │    resolve_input()           │
   │                                │      → géocode BAN si besoin │
   │                                │      → footprint OSM si besoin
   │                                │    fetch_pvcalc()            │
   │                                │    simulate() + score()      │
   │                                │    ← EstimateResponse        │
   │                                │                              │
   │                                │ persist in lead.enrichedData │
   │                                │ backfill lat/lon si résolu   │
   │    ← SolarEstimate             │                              │
```

### 2.2 Batch asynchrone (plusieurs leads)

```
Frontend                      NestJS                         RA Rust
   │                            │                               │
   │ POST /leads/solar/batch    │                               │
   │ ──────────────────────────►│                               │
   │                            │ POST /v1/solar/jobs           │
   │                            │ ─────────────────────────────►│
   │                            │     ← { id }                  │
   │    ← { id }               │                               │
   │                            │                               │ → INSERT solar_jobs (pg)
   │                            │                               │ → XADD stream Redis
   │                            │                               │
   │ ──[poll toutes les 2.5s]──│                               │ ← Worker lit stream
   │                            │                               │   → estimate() pour item
   │ GET /leads/solar/batch/:id │                               │   → UPDATE results[]
   │ ──────────────────────────►│ GET /v1/solar/jobs/:id       │
   │                            │ ─────────────────────────────►│
   │                            │    ← { status, completed,.. }│
   │    ← { results[], done }   │                               │
   │                            │                               │
   │ [si completed]             │ persist each result in lead    │
```

---

## 3. Structures de données (Rust → NestJS → Frontend)

| Concept | Rust (neuro-lib) | NestJS (JSON) | Frontend (TypeScript) |
|---------|-----------------|---------------|----------------------|
| **Hypothèses** | `Assumptions` struct typé | `SolarConfig.assumptions` JSON | `SolarAssumptions = Record<string, unknown>` |
| **Production PV** | `AnalysisResult` | `analysis` block | `SolarAnalysis` |
| **Économie** | `Simulation` | `simulation` block | `SolarSimulation` |
| **Entrée résolue** | `ResolvedInput` | `input` block | `SolarResolvedInput` |
| **Réponse complète** | `EstimateResponse` | full response | `SolarEstimate` |
| **Item batch** | `SolarBatchItem` | `items[]` | `SolarJobItem` |
| **Statut job** | `SolarJobStatusDTO` | response | `SolarBatchStatus` |
| **Résultat item** | `SolarJobItemResult` | `results[]` | `{ lead_id, status, error?, estimate? }` |
| **Barème** | `PowerTier { max_kwc, value }` | `[{max_kwc, value}]` | `{max_kwc, value}` |

### 3.1 Hypothèses (`Assumptions`)

```rust
pub struct Assumptions {
    // Financier
    elec_buy_price_eur_kwh: f64,        // 0.20
    elec_inflation_pct: f64,             // 0.04
    self_consumption_ratio: f64,         // 0.70
    panel_degradation_pct_year: f64,     // 0.005
    horizon_years: u32,                  // 25
    discount_rate_pct: f64,              // 0.04

    // Barèmes par palier (Vec<PowerTier>)
    capex_eur_per_kwc:            [{9,2200}, {36,1500}, {100,1100}, {500,900}]
    oa_resale_tariff_eur_kwh:     [{9,0.13}, {100,0.078}, {500,0.078}]
    prime_autoconso_eur_per_kwc:  [{9,220}, {36,160}, {100,190}, {500,100}]
    tva_pct_by_power:             [{9,0.10}, {1000,0.20}]

    // Scoring
    score_prod_density_min: f64,         // 80
    score_prod_density_max: f64,         // 200
    score_payback_best_years: f64,       // 4
    score_payback_worst_years: f64,      // 14
    score_weight_prod: f64,              // 0.4
    score_weight_payback: f64,           // 0.6
}
```

### 3.2 Facteurs physiques (liftés au top-level, PAS dans Assumptions Rust)

```typescript
exploitable_factor: 0.65     // Ratio surface exploitable toiture
kwc_per_m2: 0.18             // kWc installable par m²
grid_factor_kg_per_kwh: 0.056 // Facteur CO₂ réseau (kg/kWh)
system_loss_pct: 14           // Pertes système (%)
```

### 3.3 Simulation output

```rust
pub struct Simulation {
    capex_ht_eur: f64,                    // CAPEX HT
    tva_eur: f64,                         // TVA
    capex_eur: f64,                       // CAPEX TTC
    prime_autoconso_eur: f64,            // Prime auto-consommation
    net_capex_eur: f64,                  // CAPEX net après prime
    self_consumed_kwh_year: f64,         // kWh autoconsommés/an
    surplus_kwh_year: f64,               // kWh surplus/an
    savings_year_1_eur: f64,             // Économies année 1
    payback_years: f64,                  // Retour sur investissement (ans)
    tri_pct: f64,                        // TRI (%)
    van_eur: f64,                        // VAN (€)
    cashflow_cumulative_eur: Vec<f64>,  // Cash-flow cumulé année 0..horizon
    potential_score: u32,                // Score 0-100
}
```

---

## 4. Endpoints détaillés

### 4.1 Rust RA

| Méthode | Route | Body | Retour | Description |
|---------|-------|------|--------|-------------|
| `POST` | `/v1/solar/analyze` | `SolarInput` | `AnalyzeResponse` | PVGIS uniquement |
| `POST` | `/v1/solar/simulate` | `SimulateRequest` | `SimulateResponse` | Économique uniquement |
| `POST` | `/v1/solar/estimate` | `SolarInput` + `Assumptions` | `EstimateResponse` | Analyse + simulation |
| `POST` | `/v1/solar/jobs` | `{items, assumptions}` | `{id}` | Crée job batch (202) |
| `GET` | `/v1/solar/jobs` | query: `?limit=N` | `SolarJobStatusDTO[]` | Liste jobs |
| `GET` | `/v1/solar/jobs/:id` | — | `SolarJobStatusDTO` | Statut job |
| `GET` | `/v1/solar/jobs/:id/results` | query: `?page=&page_size=` | paginé | Résultats |

### 4.2 NestJS CRM

| Méthode | Route | Body | Retour | Description |
|---------|-------|------|--------|-------------|
| `POST` | `/api/solar/estimate/:leadId` | — | `SolarEstimate` | Analyse + persist |
| `POST` | `/api/solar/batch` | `{leadIds: string[]}` | `{id}` | Batch + persist |
| `GET` | `/api/solar/batch/:jobId` | — | `SolarBatchStatus` | Poll + persist results |

### 4.3 Frontend API calls

| Service | Méthode | Route | Usage |
|---------|---------|-------|-------|
| `solar-api.ts` | `estimateLead(id)` | `POST /leads/:id/solar/estimate` | Panel lead |
| `solar-api.ts` | `startBatch(ids)` | `POST /leads/solar/batch` | Batch CRM |
| `solar-api.ts` | `batchStatus(id)` | `GET /leads/solar/batch/:id` | Poll CRM |
| `solar-api.ts` | `getConfig()` | `GET /settings/solar` | Charger config |
| `solar-api.ts` | `putConfig(data)` | `PUT /settings/solar` | Sauver config |
| `ra-api.ts` | `solarEstimate(body)` | `POST /v1/solar/estimate` | Preview ad-hoc |
| `ra-api.ts` | `solarJobsCreate(body)` | `POST /v1/solar/jobs` | Batch preview |
| `ra-api.ts` | `solarJobStatus(id)` | `GET /v1/solar/jobs/:id` | Poll preview |

---

## 5. Frontend — Arbre des composants

```
SolarHunting (page — non routée)
├── AssumptionsPanel (collapsible : prix élec, autoconso, horizon)
│   └── "Apply" → fusionne avec config serveur
├── Ad-hoc analyzer (address + surface + power + azimuth + tilt)
│   └── useMutation → SolarResultCard
└── Mass Hunting (3 tabs)
    ├── DiscoverHuntTab (secteur + zone + limit)
    │   └── useSolarJobPolling → SolarResultsTable
    ├── ListHuntTab (textarea d'adresses)
    │   └── useSolarJobPolling → SolarResultsTable
    └── CrmHuntTab (checkbox leads CRM)
        └── useSolarJobPolling → SolarResultsTable

SolarPanel (dans lead drawer)
└── useMutation → score + metrics + monthly bars

SolarBatchBar (dans lead table, multi-select)
└── startBatch + poll → refetch leads

SolarSettings (tab settings)
└── useQuery/useMutation → form fields + tier editors

SolarResultsTable
└── rows triables, expand → SolarResultCard

SolarResultCard
└── ScoreBadge + MetricsGrid + MonthlyBars

Solar-charts (recharts)
├── ScoreGauge (RadialBarChart)
├── KpiHero (ScoreGauge + 4 big KPIs)
├── CashflowChart (AreaChart + referenceLine)
├── MonthlyProductionChart (BarChart 12 mois)
├── EnergySplitDonut (PieChart donut)
└── FinancialBreakdown (segmented bar + chips)
```

---

## 6. Composant clé : `SolarService` (NestJS)

```typescript
@Injectable()
export class SolarService {
  constructor(
    private prisma: PrismaService,
    private raApi: RaApiService,
    private settings: SettingsService,
  ) {}

  // Analyse synchrone 1 lead → persist dans lead.enrichedData.solar
  async estimateForLead(req, leadId, userId): Promise<SolarEstimate>

  // Crée job batch asynchrone RA
  async startBatch(req, leadIds[], userId): Promise<{ id: string }>

  // Poll job status + persist individual results
  async batchStatus(jobId): Promise<SolarBatchStatus>
}
```

### Flux `estimateForLead()` :
1. Fetch lead + résoudre adresse (lat/lon ou address+postalCode+city)
2. Résoudre assumptions via `SettingsService.getSolarConfig(userId)`
3. **Lifter** les facteurs physiques du block `assumptions` vers le top-level
4. POST vers RA `/v1/solar/estimate`
5. Persist result dans `lead.enrichedData.solar` (deep-merge JSON)
6. Backfill `lead.latitude/longitude` si résolus par géocodage

---

## 7. Composant clé : `useSolarJobPolling` (Frontend)

```typescript
function useSolarJobPolling<T>(
  fetchStatus: (jobId: string) => Promise<T>,
  intervalMs = 2500,
  labelFor?: (result: any) => string,
): {
  start: (jobId: string) => void;
  status: string | null;
  rows: SolarResultRow[];
  running: boolean;
  error: string | null;
}
```

- Hook React générique de polling
- Utilisé par les 3 tabs de chasse (Discover, List, CRM)
- Nettoie l'intervalle au unmount
- Arrête sur statuts terminaux `completed` / `failed`

---

## 8. Schéma DB

### `SolarConfig` (Prisma — 1 ligne par workspace)

```prisma
model SolarConfig {
  id          String   @id @default(cuid())
  workspaceId String   @unique
  assumptions Json     // miroir du DTO Rust Assumptions + facteurs physiques
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
}
```

### `solar_jobs` (PostgreSQL — table Rust)

```sql
CREATE TABLE solar_jobs (
  id              UUID PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  items           JSONB NOT NULL,          -- SolarBatchItem[]
  total           INT NOT NULL,
  completed       INT NOT NULL DEFAULT 0,
  results         JSONB NOT NULL DEFAULT '[]',   -- SolarJobItemResult[]
  total_cost      DOUBLE PRECISION DEFAULT 0,
  status          TEXT CHECK(status IN ('pending','running','completed','failed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 9. Points d'attention

### 9.1 Route mismatch Frontend ↔ Backend

Le frontend appelle `POST /leads/:id/solar/estimate` mais NestJS expose `POST /solar/estimate/:leadId` — l'ordre des segments diffère.

### 9.2 SolarHunting page non routée

`src/pages/lead/SolarHunting.tsx` existe mais n'est importée dans aucun routeur React (App.tsx). La page est inaccessible via navigation.

### 9.3 Physical factors lifting (DRY non respecté)

Les 4 facteurs physiques (`exploitable_factor`, `kwc_per_m2`, `grid_factor_kg_per_kwh`, `system_loss_pct`) sont stockés dans le JSON `assumptions` côté CRM, mais l'API Rust les attend au top-level du body. La logique de lift est dupliquée :
- **Backend** : `solar.service.ts` lignes 56-59
- **Frontend** : `SolarHunting.tsx` fonction `liftPhysicalFactors()` lignes 31-41

### 9.4 Deux API parallèles

Deux façons de faire la même chose :
- `solar-api.ts` → via NestJS → persistant (utilisé dans SolarPanel, CrmHuntTab)
- `ra-api.ts` → via proxy Allax → non-persistant (utilisé dans Discover/List/Ad-hoc)

### 9.5 Pas de billing

Le module solar passe directement par `RaApiService` (clé API service-account), pas par `AllaxProxyController`. Aucun tracking dans `AllaxUsageRecord` — contrairement aux autres endpoints RA.

### 9.6 Rust worker — clé de stream partagée

La clé de stream Redis `neuro:solar:estimate` DOIT être identique entre le handler API (producteur) et le worker (consommateur). Toute divergence bloque les jobs à 0/N.

### 9.7 Score couleur

Le score (0-100) est affiché avec un code couleur partout :
- ≥ 70 → `emerald` (vert)
- ≥ 40 → `amber` (orange)
- < 40 → `slate` (gris)

---

## 10. Tests

| Couche | Fichier | Tests |
|--------|---------|-------|
| Rust | `economics.rs` | 7 tests : tier_value, simulate (year1, capex, payback, cashflow), score bounds |
| Rust | `pvgis.rs` | 3 tests : parsing, erreur si totals manquant, CO₂ calculation |
| Rust | `footprint.rs` | 2 tests : polygon area, estimate from footprint |
| NestJS | `solar-config.spec.ts` | E2E settings CRUD |
| Frontend | — | Pas de tests frontend pour le module solar |

---

## 11. Fichiers par couche

### Rust (neuro-lib)

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `src/solar/mod.rs` | 240 | DTOs, resolve_input, analyze_inner, estimate |
| `src/solar/economics.rs` | 330 | Moteur économique (Assumptions, Simulation, simulate, score) |
| `src/solar/pvgis.rs` | 110 | Client PVGIS JRC (fetch + parse) |
| `src/solar/footprint.rs` | 129 | Overpass OSM + BAN géocodage |

### Rust (neuro-api)

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `src/handlers/solar/mod.rs` | 464 | 7 endpoints HTTP + DTOs batch |
| `src/router.rs` (extrait) | ~15 | Routes registration (tag "solar") |

### Rust (neuro-worker)

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `src/jobs.rs` (extrait solar) | ~370 | Consumer Redis stream, process_solar_job |

### NestJS

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `src/solar/solar.module.ts` | 20 | Module declaration |
| `src/solar/solar.controller.ts` | 80 | 3 endpoints |
| `src/solar/solar.service.ts` | 160 | Business logic + RA calls |
| `src/settings/solar-defaults.ts` | 60 | Constantes FR |
| `prisma/schema.prisma` | ~15 | model SolarConfig |

### Frontend React

| Fichier | Lignes | Rôle |
|---------|--------|------|
| `src/services/solar-api.ts` | 94 | API client NestJS |
| `src/services/ra-api.ts` (extrait solar) | ~36 | API client RA proxy |
| `src/pages/lead/SolarHunting.tsx` | 318 | Page chasse solaire (non routée) |
| `src/pages/settings/SolarSettings.tsx` | 223 | Page config admin |
| `src/components/leads/SolarPanel.tsx` | 235 | Analyse par lead (drawer) |
| `src/components/leads/SolarBatchBar.tsx` | 89 | Action batch |
| `src/components/leads/SolarResultCard.tsx` | 230 | Carte résultat |
| `src/components/leads/SolarResultsTable.tsx` | 236 | Tableau résultats batch |
| `src/components/leads/solar-hunt/DiscoverHuntTab.tsx` | 164 | Tab chasse par zone |
| `src/components/leads/solar-hunt/ListHuntTab.tsx` | 117 | Tab chasse par liste |
| `src/components/leads/solar-hunt/CrmHuntTab.tsx` | 176 | Tab chasse depuis CRM |
| `src/components/leads/solar-hunt/useSolarJobPolling.ts` | 105 | Hook polling |
| `src/components/leads/solar-charts/*.tsx` | ~500 | 6 composants recharts |
| `src/i18n/locales/fr.ts` (extrait solar) | ~70 | Traductions FR |
| `src/i18n/locales/en.ts` (extrait solar) | ~70 | Traductions EN |
