# Solar Intelligence — Allax CRM

**Date :** 2026-06-02
**Périmètre :** Enrichissement renforcé + Solar Analysis + Solar Simulator, rattachés au cycle de vie d'un lead.
**Hors périmètre (explicitement écarté par le user) :** refonte de la coquille de navigation (sidebar hover/GSAP, drawer mobile, admin layout/dark-mode), refonte des écrans Search/Extract existants. La recherche est réutilisée telle quelle.

---

## 1. Objectif

Transformer Allax CRM en outil de qualification solaire : à partir d'un lead (entreprise + adresse), évaluer le potentiel photovoltaïque de sa toiture (**Solar Analysis**, physique) puis chiffrer une installation et son ROI (**Solar Simulator**, économique, cadre français). Utilisable **par lead** (fiche) et **en lot** (résultat de recherche) pour trier la prospection par rentabilité.

Décisions cadre (validées) :
- Source de données : **PVGIS** (JRC, API publique gratuite, sans clé, couverture France).
- Surface de toiture : **hybride** — estimation auto depuis l'emprise bâtiment, corrigeable à la main.
- Modèle économique : **FR réaliste + paramétrable** (hypothèses par défaut conformes au cadre FR, toutes éditables par l'admin).
- Déclenchement : **par lead + batch**.
- Enrichissement : **renforcé** pour garantir lat/lon + adresse + emprise toiture avant calcul.
- Endpoints `analyze` et `simulate` **séparés** (+ un combiné de confort `estimate`).
- **Score de potentiel 0–100** dérivé de (production/m² × inverse du payback), pour le tri en liste.

---

## 2. Architecture (3 couches, conforme à l'existant)

```
crm-frontend (React/Vite/Tailwind/Framer/i18n)
   │  fiche lead · batch liste · settings admin
   ▼  (axios → /api)
crm-backend (NestJS/Prisma)
   │  persistance enrichedData.solar · SolarConfig workspace · proxy
   ▼  (RaApiService, X-API-Key)
neuro-api (Rust/Axum)  →  /v1/solar/*
   │  moteur PVGIS · emprise toiture (OSM/cadastre) · moteur économique FR · jobs batch (Redis Stream)
   ▼
PVGIS (re.jrc.ec.europa.eu) · OSM Overpass / cadastre FR · BAN (repli géocodage)
```

Justifications ancrées dans le code :
- `Lead` possède déjà `latitude Float?`, `longitude Float?`, `address/city/postalCode/department`, et `enrichedData Json?` (`crm-backend/prisma/schema.prisma:172-304`). Le solaire se stocke dans `enrichedData.solar`, à côté de `enrichedData.maps` / `.sirene`.
- Géocodeur de fait déjà présent : `/v1/maps/search` (neuro-api) renvoie `lat/lng` ; `applyGoogleCandidate` les écrit sur le lead (`crm-backend/src/leads/leads.service.ts:2195-2196`).
- `/v1/solar/*` se monte à plat dans `crates/neuro-api/src/router.rs` (~ligne 360), même pattern que `/v1/leads/*`, jobs inclus.
- Aucun code `solar`/`pvgis` n'existe (grep = 0) → pas de conflit.

---

## 3. Couche neuro-api (Rust) — moteur

Nouveau module `crates/neuro-api/src/handlers/solar.rs` (+ `solar/` interne si nécessaire : `pvgis.rs`, `footprint.rs`, `economics.rs`).

### 3.1 `POST /v1/solar/analyze` — physique

**Input**
```jsonc
{
  "lat": 48.85, "lon": 2.35,           // requis (ou "address" → géocodage interne)
  "address": "12 rue X, 75000 Paris",  // optionnel, utilisé si lat/lon absents
  "peak_kwc": 36.0,                     // optionnel ; sinon dérivé de surface
  "surface_m2": 220.0,                  // optionnel ; sinon estimé via emprise
  "tilt": null,                         // défaut : optimum tertiaire (toiture plate → angle optimal PVGIS)
  "azimuth": 0,                         // 0 = plein sud (convention PVGIS aspect)
  "system_loss_pct": 14.0,             // défaut PVGIS
  "exploitable_factor": 0.65            // surface au sol → surface PV exploitable
}
```

**Traitement**
1. Si `lat/lon` absents → géocoder `address` (maps search, repli BAN).
2. Si `surface_m2`/`peak_kwc` absents → estimer l'emprise (OSM Overpass `way[building]` au point, repli cadastre FR) → `surface_m2 = footprint × exploitable_factor` → `peak_kwc = surface_m2 × densité` (densité par défaut ≈ 0,18 kWc/m²).
3. Appel PVGIS PVcalc : `GET https://re.jrc.ec.europa.eu/api/v5_2/PVcalc?lat=&lon=&peakpower=&loss=&angle=&aspect=&mountingplace=building&outputformat=json` (sans clé).

**Output**
```jsonc
{
  "input": { "lat","lon","surface_m2","peak_kwc","tilt","azimuth","source": "estimated|provided|geocoded" },
  "analysis": {
    "production_kwh_year": 41250,
    "monthly_kwh": [/* 12 */],
    "irradiation_kwh_m2_year": 1320,
    "specific_yield_kwh_per_kwc": 1146,
    "co2_avoided_kg_year": 2310            // production × facteur d'émission réseau FR (paramétrable)
  }
}
```

### 3.2 `POST /v1/solar/simulate` — économique (FR paramétrable)

**Input** : résultat d'`analyze` (ou ses inputs) + override d'hypothèses. Les hypothèses non fournies sont prises depuis la `SolarConfig` du workspace (passées par crm-backend dans la requête).

```jsonc
{
  "peak_kwc": 36.0,
  "production_kwh_year": 41250,
  "assumptions": {
    "capex_eur_per_kwc": [{"max_kwc":9,"eur":2200},{"max_kwc":36,"eur":1500},{"max_kwc":100,"eur":1100}],
    "elec_buy_price_eur_kwh": 0.20,
    "elec_inflation_pct": 0.04,
    "self_consumption_ratio": 0.7,
    "oa_resale_tariff_eur_kwh": [{"max_kwc":9,"eur":0.13},{"max_kwc":100,"eur":0.078}],
    "prime_autoconso_eur_per_kwc": [{"max_kwc":9,"eur":220},{"max_kwc":36,"eur":160},{"max_kwc":100,"eur":190}],
    "tva_pct_by_power": [{"max_kwc":9,"pct":0.10},{"max_kwc":1000,"pct":0.20}],
    "panel_degradation_pct_year": 0.005,
    "horizon_years": 25
  }
}
```

**Output**
```jsonc
{
  "simulation": {
    "capex_eur": 54000,
    "prime_autoconso_eur": 5760,
    "net_capex_eur": 48240,
    "self_consumed_kwh_year": 28875,
    "surplus_kwh_year": 12375,
    "savings_year_1_eur": 6740,            // autoconso évitée + revente surplus
    "payback_years": 7.2,
    "tri_pct": 0.114,                       // TRI / IRR sur l'horizon
    "van_eur": 38900,                       // VAN au taux d'actualisation par défaut
    "cashflow_cumulative_eur": [/* horizon_years+1 */],
    "potential_score": 78                   // 0–100, voir §6
  }
}
```

**Valeurs par défaut FR :** les nombres ci-dessus sont des **ordres de grandeur de départ**. À l'implémentation, les constantes réglementaires (tarif OA, prime autoconsommation, paliers TVA) sont **calées sur l'arrêté tarifaire en vigueur** au moment du dev, puis exposées éditables. Le moteur ne code aucune de ces valeurs en dur : elles transitent toujours via `assumptions` (depuis `SolarConfig`).

### 3.3 `POST /v1/solar/estimate` — combiné de confort
Enchaîne `analyze` puis `simulate` en un appel (pour l'action fiche lead « one-shot »). Retourne `{ input, analysis, simulation }`.

### 3.4 Batch — `POST /v1/solar/jobs`, `GET /v1/solar/jobs/:id`, `GET /v1/solar/jobs/:id/results`
Même pattern que `/v1/leads/jobs` (Redis Stream, statut + résultats partiels paginés). Input : liste de `{lead_id, lat, lon, address, surface_m2?}`. Chaque item passe par `estimate`. Résultats progressifs consommables en SSE/polling côté CRM.

### 3.5 Garde-fous
- `validate_url_not_internal` non concerné (pas d'URL user), mais valider lat∈[-90,90], lon∈[-180,180], `peak_kwc>0`, surfaces > 0.
- Timeout + retry sur PVGIS et Overpass ; si Overpass échoue → surface non estimée (champ `source: "manual_required"`) plutôt que retour vide silencieux.
- jamais d'`analyze` qui renvoie une production nulle silencieuse : si PVGIS échoue → erreur explicite.

---

## 4. Couche crm-backend (NestJS) — persistance + proxy

### 4.1 Proxy moteur (dans `LeadsModule`, via `RaApiService`)
- `POST /leads/:id/solar/analyze` → géocode si besoin (maps search existant), appelle `/v1/solar/analyze`, écrit `enrichedData.solar.analysis` + `.input`, met à jour `latitude/longitude` si comblés.
- `POST /leads/:id/solar/simulate` → charge `SolarConfig` workspace, appelle `/v1/solar/simulate`, écrit `enrichedData.solar.simulation`.
- `POST /leads/:id/solar/estimate` → combiné, écrit l'ensemble + `computedAt`.
- `POST /leads/solar/batch` → crée un `/v1/solar/jobs`, persiste l'id job, expose `GET /leads/solar/batch/:jobId` (statut + résultats), écrit chaque résultat sur le lead correspondant à la complétion.

### 4.2 Config financière workspace
- Stockage **en DB** (conforme à *no-invented-config-files* : pas de .toml/.yaml). Réutiliser le pattern `SettingsModule`.
- `GET /settings/solar` / `PUT /settings/solar` (PUT réservé ADMIN via `RolesGuard`).
- Modèle `SolarConfig` (workspace-scoped) : tous les champs de `assumptions` (§3.2) + facteur d'émission réseau FR + densité kWc/m² + facteur d'exploitabilité + taux d'actualisation VAN.
- Migration Prisma : table `SolarConfig` **ou** clé dédiée dans la table settings existante. Respecter l'invariant *migration↔runner* et `IF NOT EXISTS`. Seed = valeurs FR de départ.

### 4.3 Persistance lead
`enrichedData.solar` :
```jsonc
{
  "input":      { "lat","lon","surface_m2","peak_kwc","tilt","azimuth","source" },
  "analysis":   { "production_kwh_year","monthly_kwh","irradiation_kwh_m2_year","specific_yield_kwh_per_kwc","co2_avoided_kg_year" },
  "simulation": { "capex_eur","net_capex_eur","savings_year_1_eur","payback_years","tri_pct","van_eur","cashflow_cumulative_eur","potential_score" },
  "computedAt": "2026-06-02T..."
}
```
Champs dénormalisés pour tri/filtre liste (colonnes Prisma optionnelles **ou** lecture via `enrichedData` selon perf) : `solarKwc`, `solarProductionKwhYear`, `solarPaybackYears`, `solarScore`. Choix tranché à l'implémentation selon volumétrie ; si colonnes → migration dédiée.

---

## 5. Couche crm-frontend (React) — 3 surfaces

Design system existant uniquement : Tailwind 4 + tokens `--ax-*`, Framer Motion, React Query, Zustand, **i18n FR/EN obligatoire** (clés dans `src/i18n/locales/{fr,en}.ts`). Pas de GSAP, pas de hardcode texte.

1. **Fiche lead — panneau « Analyse solaire »**
   - Bouton d'action déclenchant `estimate`.
   - Bloc *Analysis* : graphe production mensuelle (lib charts déjà présente), irradiation, productible spécifique, CO₂ évité.
   - Bloc *Simulator* : CAPEX/net, payback, TRI, VAN, courbe de cash-flow cumulé, badge score.
   - Surcharges en direct : surface m² / kWc / hypothèses → recalcul (`simulate` seul si seules les hypothèses changent, sinon `estimate`).

2. **Liste / résultats de recherche — batch**
   - Multi-sélection → « Analyser le solaire (lot) » → `POST /leads/solar/batch`.
   - Suivi de job avec résultats progressifs (polling/SSE), compteurs.
   - Nouvelles colonnes triables/filtrables : kWc, production kWh/an, payback, **score 0–100**. Permet de trier la prospection par ROI.

3. **Settings (admin) — hypothèses financières**
   - Formulaire éditant `SolarConfig` (`GET/PUT /settings/solar`), réservé ADMIN.
   - Tous les paramètres de §3.2 + facteurs (émission, densité, exploitabilité, actualisation).

Service front : étendre `services/ra-api.ts` (ou `api.ts`) avec `solarAnalyze/simulate/estimate/batch` + `getSolarConfig/putSolarConfig`.

---

## 6. Score de potentiel (0–100)

But : trier la prospection. Combinaison normalisée de :
- **Densité de production** : `production_kwh_year / surface_m2` (proxy qualité gisement/toiture).
- **Rentabilité** : inverse du `payback_years` (plus court = meilleur).

`score = round(100 × (w1 · norm(prod_density) + w2 · norm(1/payback)))`, poids par défaut `w1=0.4, w2=0.6`, bornes de normalisation calibrées sur des plages FR réalistes, paramétrables dans `SolarConfig`. Score borné [0,100]. Documenté côté UI (tooltip i18n) pour ne pas être une boîte noire.

---

## 7. Réutilisation explicite (pas de réinvention)
- Géocodage = `/v1/maps/search` existant (repli BAN seulement si nécessaire).
- Batch = pattern `/v1/leads/jobs` (Redis Stream) recopié.
- Stockage = `enrichedData` (pattern `maps`/`sirene`).
- Proxy = `RaApiService` + `X-API-Key`.
- Settings = pattern `SettingsModule`.
- Charts/animations/i18n = libs déjà installées.

---

## 8. Invariants prod-ready à respecter (rappel)
- migration ↔ runner synchronisés, `IF NOT EXISTS`.
- 4 sources cohérentes par endpoint neuro-api : router + utoipa (OpenAPI) + signature handler + client front.
- `enrichedData.solar` jamais écrit partiellement de façon incohérente (transaction / write atomique du blob).
- Pas de retour `analysis`/`results` vide silencieux : échec PVGIS/Overpass = erreur explicite ou `source: manual_required`.
- Pas de sous-route livrée en stub : `analyze`, `simulate`, `estimate`, `jobs`, `jobs/:id`, `jobs/:id/results` livrés ensemble et câblés bout-en-bout.
- i18n FR+EN pour 100% des textes ajoutés.

---

## 9. Découpage de livraison (un seul lot cohérent, pas de travail différé)
1. neuro-api : module `solar` (pvgis + footprint + economics) + `analyze`/`simulate`/`estimate` + jobs + utoipa + tests.
2. crm-backend : `SolarConfig` (migration + `GET/PUT /settings/solar`) + endpoints leads solar (analyze/simulate/estimate/batch) + persistance `enrichedData.solar` + tests.
3. crm-frontend : panneau fiche lead + batch liste (colonnes/filtres + score) + settings admin + clés i18n FR/EN + client API.

Tout est livré dans la même passe (sous-routes incluses), conformément à *no-deferred-work* / *no-stubs*.

---

## 10. Risques / points ouverts (non bloquants)
- **Calage des constantes FR** (tarif OA, prime, TVA) : à sourcer sur l'arrêté en vigueur lors du dev ; le design garantit qu'elles sont 100% paramétrables, donc le risque est sur la *valeur seed*, pas sur l'architecture.
- **Couverture emprise bâtiment** : OSM/cadastre incomplet sur certains bâtiments → repli saisie manuelle (déjà prévu par l'hybride).
- **Toiture plate tertiaire** : orientation/inclinaison réelles inconnues → défaut « optimum » PVGIS, surchargeable. Acceptable pour un premier chiffrage commercial, affinable.
- **Colonnes dénormalisées vs lecture JSON** pour le tri liste : tranché à l'implémentation selon volumétrie.
