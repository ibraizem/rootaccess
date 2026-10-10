# Solar Intelligence — Allax CRM — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à Allax CRM un moteur d'analyse + simulation solaire (PVGIS) rattaché aux leads : par lead (fiche) et en lot (résultat de recherche), avec hypothèses financières FR paramétrables.

**Architecture :** moteur dans neuro-api (Rust/Axum) → `/v1/solar/{analyze,simulate,estimate,jobs}` ; persistance + config dans crm-backend (NestJS/Prisma, `enrichedData.solar` + table `SolarConfig`) ; UI dans crm-frontend (panneau fiche lead, batch liste, settings admin). Le proxy `AllaxProxyController` rend `/v1/solar/*` joignable sans code générique ; les endpoints NestJS dédiés ne servent qu'à persister/charger la config.

**Tech Stack :** Rust (Axum, reqwest, serde, utoipa, tokio) ; NestJS 11 + Prisma 5 (PostgreSQL) ; React 19 + Vite + Tailwind 4 + Framer Motion + React Query + i18next + axios.

---

## Politique de build (IMPORTANT — règle utilisateur)

> **Ne JAMAIS lancer `cargo build`, `cargo run`, `cargo test`, `bun run build` sans demande explicite.** `cargo check` est autorisé. Pour ce plan : les étapes « Run test » côté Rust et front sont exécutées **par l'utilisateur** (ou après son feu vert). En session, la vérification de compilation Rust se fait avec `cargo check -p neuro-api`. Côté NestJS, `vitest run` est utilisé (pas un build prod). Côté front, on teste via dev server, jamais `bun run build` (cf. règle `crm-frontend-ts-baseline`).

## Conventions vérifiées (ancrage code)

- **Rust handler pattern** (`crates/neuro-api/src/handlers/leads.rs:43`) : `State(Arc<AppState>)`, `claims: Claims`, `Json(req)` → `Result<Json<T>, ApiError>`, annoté `#[utoipa::path(...)]`.
- **Router** (`crates/neuro-api/src/router.rs:363`) : `.route("/v1/leads/extract", post(handlers::leads::leads_extract_handler))`. `/v1/solar/*` se monte au même endroit.
- **Proxy transparent** (`crm-backend/src/ra-api/allax-proxy.controller.ts:51`) : `@All('v1/*path')` forward tout `/api/allax/v1/*` vers RA. Aucun ajout requis pour exposer solar au front en preview.
- **RaApiService.post** (`crm-backend/src/ra-api/ra-api.service.ts:111`) : `post<T>(_req, path, body)` injecte `X-API-Key`. C'est l'appel à réutiliser pour les endpoints persistants.
- **SettingsController** (`crm-backend/src/settings/settings.controller.ts`) : `@UseGuards(AuthGuard, RolesGuard)`, `@Roles("ADMIN")` pour les PUT.
- **Lead model** (`crm-backend/prisma/schema.prisma:172-304`) : `latitude Float?`, `longitude Float?`, `address/city/postalCode/department`, `enrichedData Json?`.
- **Client front** (`crm-frontend/src/services/ra-api.ts:373`) : objet `raApi` + types DTO ; `raClient` baseURL `/api/allax`.

---

## File Structure

### neuro-api (Rust)
- Create `crates/neuro-api/src/handlers/solar/mod.rs` — DTOs + handlers `analyze`/`simulate`/`estimate` + jobs, annotations utoipa.
- Create `crates/neuro-api/src/handlers/solar/pvgis.rs` — client PVGIS PVcalc (IO) + parsing.
- Create `crates/neuro-api/src/handlers/solar/footprint.rs` — estimation emprise toiture (OSM Overpass) + géocodage repli BAN.
- Create `crates/neuro-api/src/handlers/solar/economics.rs` — moteur économique FR **pur** (payback, TRI, VAN, score). Le plus testé.
- Modify `crates/neuro-api/src/handlers/mod.rs` — `pub mod solar;`.
- Modify `crates/neuro-api/src/router.rs:~377` — monter `/v1/solar/*`.
- Modify le doc OpenAPI (là où `paths(...)` liste les handlers, typiquement `crates/neuro-api/src/openapi.rs` ou équivalent) — ajouter les chemins solar.

### crm-backend (NestJS)
- Modify `crm-backend/prisma/schema.prisma` — model `SolarConfig`.
- Create `crm-backend/prisma/migrations/<ts>_solar_config/migration.sql` — table `SolarConfig` (`IF NOT EXISTS`).
- Create `crm-backend/src/settings/solar-defaults.ts` — valeurs FR par défaut (seed).
- Modify `crm-backend/src/settings/settings.service.ts` — `getSolarConfig`/`updateSolarConfig`.
- Modify `crm-backend/src/settings/settings.controller.ts` — `GET/PUT /settings/solar`.
- Create `crm-backend/src/leads/solar.service.ts` — orchestration (géocodage + appel RA + persistance `enrichedData.solar`).
- Modify `crm-backend/src/leads/leads.controller.ts` — routes `:id/solar/*` + `solar/batch`.
- Modify `crm-backend/src/leads/leads.module.ts` — provider `SolarService`.

### crm-frontend (React)
- Modify `crm-frontend/src/services/ra-api.ts` — types solar + méthodes client.
- Create `crm-frontend/src/services/solar-api.ts` — client des endpoints persistants `/leads/:id/solar/*`, `/settings/solar`.
- Modify `crm-frontend/src/i18n/locales/fr.ts` + `en.ts` — clés `solar.*`.
- Create `crm-frontend/src/components/leads/SolarPanel.tsx` — panneau fiche lead.
- Create `crm-frontend/src/components/leads/SolarBatchBar.tsx` — action lot + suivi job.
- Create `crm-frontend/src/pages/settings/SolarSettings.tsx` — formulaire admin hypothèses.
- Modify la fiche lead (drawer/page lead détail) — monter `SolarPanel`.
- Modify la liste leads — colonnes solaires + intégrer `SolarBatchBar`.

---

# PHASE 1 — neuro-api : moteur économique pur (le cœur testable)

On commence par `economics.rs` : pures fonctions, sans IO, donc TDD propre et rapide.

## Task 1 : Types & barèmes économiques

**Files:**
- Create: `crates/neuro-api/src/handlers/solar/economics.rs`
- Modify: `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1 : Déclarer le module**

Dans `crates/neuro-api/src/handlers/mod.rs`, ajouter :

```rust
pub mod solar;
```

(Le `mod.rs` de `solar/` est créé Task 5 ; pour l'instant on crée d'abord le sous-module economics et on le rendra `pub` depuis `solar/mod.rs`. Pour compiler Task 1 isolément, créer un `solar/mod.rs` minimal :)

Create `crates/neuro-api/src/handlers/solar/mod.rs` (minimal, complété Task 5) :

```rust
//! Solar Intelligence — analyse PVGIS + simulation économique FR.
pub mod economics;
```

- [ ] **Step 2 : Écrire les types + barèmes (avec test de barème)**

Create `crates/neuro-api/src/handlers/solar/economics.rs` :

```rust
//! Moteur économique solaire FR — PUR (aucune IO).
//!
//! Toutes les constantes réglementaires (CAPEX, tarif OA, prime
//! autoconsommation, TVA) transitent par `Assumptions` : RIEN n'est codé
//! en dur ici. Les valeurs par défaut FR vivent côté crm-backend
//! (`solar-defaults.ts`) et sont éditables par l'admin.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// Barème par palier de puissance : valeur appliquée si `peak_kwc <= max_kwc`,
/// premier palier correspondant gagnant (paliers triés croissants).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PowerTier {
    pub max_kwc: f64,
    pub value: f64,
}

/// Sélectionne la valeur du premier palier dont `peak_kwc <= max_kwc`.
/// Si aucun palier ne matche (puissance > tous les paliers), renvoie la
/// valeur du dernier palier.
pub fn tier_value(tiers: &[PowerTier], peak_kwc: f64) -> f64 {
    for t in tiers {
        if peak_kwc <= t.max_kwc {
            return t.value;
        }
    }
    tiers.last().map(|t| t.value).unwrap_or(0.0)
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Assumptions {
    /// CAPEX €/kWc par palier.
    pub capex_eur_per_kwc: Vec<PowerTier>,
    /// Prix d'achat de l'électricité réseau (€/kWh).
    pub elec_buy_price_eur_kwh: f64,
    /// Inflation annuelle du prix élec (ex. 0.04 = +4%/an).
    pub elec_inflation_pct: f64,
    /// Part de production autoconsommée (0..1).
    pub self_consumption_ratio: f64,
    /// Tarif de revente surplus (EDF OA) €/kWh par palier.
    pub oa_resale_tariff_eur_kwh: Vec<PowerTier>,
    /// Prime à l'autoconsommation €/kWc par palier (versée une fois).
    pub prime_autoconso_eur_per_kwc: Vec<PowerTier>,
    /// Taux de TVA par palier de puissance (0..1).
    pub tva_pct_by_power: Vec<PowerTier>,
    /// Dégradation annuelle des panneaux (ex. 0.005 = -0.5%/an).
    pub panel_degradation_pct_year: f64,
    /// Horizon de simulation (années).
    pub horizon_years: u32,
    /// Taux d'actualisation pour la VAN (ex. 0.04).
    pub discount_rate_pct: f64,
    /// Bornes de normalisation du score (densité prod & payback).
    pub score_prod_density_min: f64, // kWh/m²/an mappé à 0
    pub score_prod_density_max: f64, // kWh/m²/an mappé à 100
    pub score_payback_best_years: f64, // payback mappé à 100
    pub score_payback_worst_years: f64, // payback mappé à 0
    pub score_weight_prod: f64,    // w1
    pub score_weight_payback: f64, // w2
}

#[cfg(test)]
mod tier_tests {
    use super::*;

    fn tiers() -> Vec<PowerTier> {
        vec![
            PowerTier { max_kwc: 9.0, value: 2200.0 },
            PowerTier { max_kwc: 36.0, value: 1500.0 },
            PowerTier { max_kwc: 100.0, value: 1100.0 },
        ]
    }

    #[test]
    fn tier_value_picks_first_matching() {
        assert_eq!(tier_value(&tiers(), 6.0), 2200.0);
        assert_eq!(tier_value(&tiers(), 9.0), 2200.0);
        assert_eq!(tier_value(&tiers(), 30.0), 1500.0);
        assert_eq!(tier_value(&tiers(), 100.0), 1100.0);
    }

    #[test]
    fn tier_value_above_all_uses_last() {
        assert_eq!(tier_value(&tiers(), 250.0), 1100.0);
    }
}
```

- [ ] **Step 3 : Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile OK (warnings non bloquants tolérés). *(Exécution des tests `cargo test` par l'utilisateur — voir politique de build.)*

- [ ] **Step 4 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/economics.rs crates/neuro-api/src/handlers/solar/mod.rs crates/neuro-api/src/handlers/mod.rs
git commit -m "feat(solar): economics types + power-tier resolution"
```

---

## Task 2 : Simulation économique (savings, payback, TRI, VAN)

**Files:**
- Modify: `crates/neuro-api/src/handlers/solar/economics.rs`

- [ ] **Step 1 : Écrire les tests d'abord**

Ajouter en bas de `economics.rs` :

```rust
#[cfg(test)]
mod sim_tests {
    use super::*;

    fn assumptions() -> Assumptions {
        Assumptions {
            capex_eur_per_kwc: vec![
                PowerTier { max_kwc: 9.0, value: 2200.0 },
                PowerTier { max_kwc: 36.0, value: 1500.0 },
                PowerTier { max_kwc: 100.0, value: 1100.0 },
            ],
            elec_buy_price_eur_kwh: 0.20,
            elec_inflation_pct: 0.0, // simplifie l'assertion déterministe
            self_consumption_ratio: 0.7,
            oa_resale_tariff_eur_kwh: vec![PowerTier { max_kwc: 100.0, value: 0.078 }],
            prime_autoconso_eur_per_kwc: vec![PowerTier { max_kwc: 100.0, value: 160.0 }],
            tva_pct_by_power: vec![PowerTier { max_kwc: 1000.0, value: 0.20 }],
            panel_degradation_pct_year: 0.0, // simplifie
            horizon_years: 25,
            discount_rate_pct: 0.04,
            score_prod_density_min: 80.0,
            score_prod_density_max: 200.0,
            score_payback_best_years: 4.0,
            score_payback_worst_years: 14.0,
            score_weight_prod: 0.4,
            score_weight_payback: 0.6,
        }
    }

    #[test]
    fn year1_savings_combines_selfconso_and_surplus() {
        // 36 kWc, 41250 kWh/an, autoconso 70%
        // autoconso = 28875 kWh × 0.20 = 5775 €
        // surplus   = 12375 kWh × 0.078 = 965.25 €
        // total ≈ 6740.25 €
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert!((sim.savings_year_1_eur - 6740.25).abs() < 1.0, "got {}", sim.savings_year_1_eur);
        assert_eq!(sim.self_consumed_kwh_year.round(), 28875.0);
        assert_eq!(sim.surplus_kwh_year.round(), 12375.0);
    }

    #[test]
    fn capex_net_subtracts_prime() {
        // CAPEX = 36 × 1500 = 54000 ; prime = 36 × 160 = 5760 ; net = 48240
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert_eq!(sim.capex_eur.round(), 54000.0);
        assert_eq!(sim.prime_autoconso_eur.round(), 5760.0);
        assert_eq!(sim.net_capex_eur.round(), 48240.0);
    }

    #[test]
    fn payback_is_net_capex_over_year1_savings_when_flat() {
        // Sans inflation ni dégradation, payback ≈ 48240 / 6740.25 ≈ 7.16 ans
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert!((sim.payback_years - 7.16).abs() < 0.1, "got {}", sim.payback_years);
    }

    #[test]
    fn cashflow_has_horizon_plus_one_points_starting_negative() {
        let sim = simulate(36.0, 41250.0, &assumptions());
        assert_eq!(sim.cashflow_cumulative_eur.len(), 26); // year 0..=25
        assert!(sim.cashflow_cumulative_eur[0] < 0.0); // -net_capex à t0
        assert!(*sim.cashflow_cumulative_eur.last().unwrap() > 0.0); // positif à 25 ans
    }
}
```

- [ ] **Step 2 : Run (utilisateur) — vérifier l'échec**

Run: `cargo test -p neuro-api solar::economics::sim_tests`
Expected: FAIL « cannot find function `simulate` ».

- [ ] **Step 3 : Implémenter `simulate` + `Simulation`**

Ajouter dans `economics.rs` (avant les modules `#[cfg(test)]`) :

```rust
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Simulation {
    pub capex_eur: f64,
    pub prime_autoconso_eur: f64,
    pub net_capex_eur: f64,
    pub self_consumed_kwh_year: f64,
    pub surplus_kwh_year: f64,
    pub savings_year_1_eur: f64,
    pub payback_years: f64,
    pub tri_pct: f64,
    pub van_eur: f64,
    /// Cash-flow cumulé année 0..=horizon (longueur horizon+1).
    pub cashflow_cumulative_eur: Vec<f64>,
    /// Rempli par `score()` après coup (0 par défaut ici).
    pub potential_score: u32,
}

/// Flux annuel net (économies+revente) à l'année `y` (1-indexé),
/// avec inflation prix élec et dégradation panneaux.
fn yearly_savings(peak_kwc: f64, production_kwh: f64, a: &Assumptions, y: u32) -> f64 {
    let degr = (1.0 - a.panel_degradation_pct_year).powi((y - 1) as i32);
    let prod = production_kwh * degr;
    let price = a.elec_buy_price_eur_kwh * (1.0 + a.elec_inflation_pct).powi((y - 1) as i32);
    let self_kwh = prod * a.self_consumption_ratio;
    let surplus_kwh = prod - self_kwh;
    let oa = tier_value(&a.oa_resale_tariff_eur_kwh, peak_kwc);
    self_kwh * price + surplus_kwh * oa
}

pub fn simulate(peak_kwc: f64, production_kwh_year: f64, a: &Assumptions) -> Simulation {
    let capex_per_kwc = tier_value(&a.capex_eur_per_kwc, peak_kwc);
    let capex = capex_per_kwc * peak_kwc;
    let prime = tier_value(&a.prime_autoconso_eur_per_kwc, peak_kwc) * peak_kwc;
    let net_capex = (capex - prime).max(0.0);

    let self_kwh = production_kwh_year * a.self_consumption_ratio;
    let surplus_kwh = production_kwh_year - self_kwh;
    let savings_y1 = yearly_savings(peak_kwc, production_kwh_year, a, 1);

    // Cash-flow cumulé + payback (interpolation linéaire sur l'année de bascule).
    let mut cum = -net_capex;
    let mut cumulative = vec![cum];
    let mut prev = cum;
    let mut payback = f64::INFINITY;
    let mut van = -net_capex;
    for y in 1..=a.horizon_years {
        let cf = yearly_savings(peak_kwc, production_kwh_year, a, y);
        prev = cum;
        cum += cf;
        cumulative.push(cum);
        van += cf / (1.0 + a.discount_rate_pct).powi(y as i32);
        if payback.is_infinite() && cum >= 0.0 && cf > 0.0 {
            // fraction d'année : prev<0, cum>=0
            payback = (y - 1) as f64 + (-prev) / cf;
        }
    }

    let tri = irr(net_capex, peak_kwc, production_kwh_year, a);

    Simulation {
        capex_eur: capex,
        prime_autoconso_eur: prime,
        net_capex_eur: net_capex,
        self_consumed_kwh_year: self_kwh,
        surplus_kwh_year: surplus_kwh,
        savings_year_1_eur: savings_y1,
        payback_years: payback,
        tri_pct: tri,
        van_eur: van,
        cashflow_cumulative_eur: cumulative,
        potential_score: 0,
    }
}

/// TRI par bissection sur [−0.99, 1.0]. Renvoie 0 si pas de racine nette.
fn irr(net_capex: f64, peak_kwc: f64, production_kwh_year: f64, a: &Assumptions) -> f64 {
    let npv = |rate: f64| -> f64 {
        let mut v = -net_capex;
        for y in 1..=a.horizon_years {
            let cf = yearly_savings(peak_kwc, production_kwh_year, a, y);
            v += cf / (1.0 + rate).powi(y as i32);
        }
        v
    };
    let (mut lo, mut hi) = (-0.99_f64, 1.0_f64);
    if npv(lo) * npv(hi) > 0.0 {
        return 0.0;
    }
    for _ in 0..100 {
        let mid = (lo + hi) / 2.0;
        if npv(lo) * npv(mid) <= 0.0 { hi = mid; } else { lo = mid; }
    }
    (lo + hi) / 2.0
}
```

- [ ] **Step 4 : Run (utilisateur) — vérifier le succès**

Run: `cargo test -p neuro-api solar::economics::sim_tests`
Expected: PASS (4 tests).

- [ ] **Step 5 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/economics.rs
git commit -m "feat(solar): financial simulation (savings, payback, IRR, NPV, cashflow)"
```

---

## Task 3 : Score de potentiel 0–100

**Files:**
- Modify: `crates/neuro-api/src/handlers/solar/economics.rs`

- [ ] **Step 1 : Tests**

```rust
#[cfg(test)]
mod score_tests {
    use super::*;
    use super::sim_tests::*; // réutilise assumptions() — rendre `pub(super)` si besoin

    #[test]
    fn score_is_bounded_0_100() {
        let a = assumptions();
        assert_eq!(score(0.0, f64::INFINITY, &a), 0);          // nul
        assert_eq!(score(10_000.0, 1.0, &a), 100);             // saturé haut
    }

    #[test]
    fn shorter_payback_scores_higher() {
        let a = assumptions();
        let s_fast = score(150.0, 5.0, &a);
        let s_slow = score(150.0, 12.0, &a);
        assert!(s_fast > s_slow);
    }
}
```

> Note : rendre `fn assumptions()` accessible — déclarer `pub(super) fn assumptions()` dans `sim_tests` ou dupliquer un helper dans `score_tests`. Choisir la duplication si l'accès cross-module pose souci (DRY toléré pour les fixtures de test).

- [ ] **Step 2 : Run (utilisateur)** — `cargo test -p neuro-api solar::economics::score_tests` → FAIL « cannot find function `score` ».

- [ ] **Step 3 : Implémenter `score` + `apply_score`**

```rust
fn norm(v: f64, min: f64, max: f64) -> f64 {
    if max <= min { return 0.0; }
    ((v - min) / (max - min)).clamp(0.0, 1.0)
}

/// Score 0–100 = 100 × (w1·norm(densité prod) + w2·norm(rapidité payback)).
/// `prod_density` = production kWh/an ÷ surface m². `payback_years` infini → 0.
pub fn score(prod_density: f64, payback_years: f64, a: &Assumptions) -> u32 {
    let n_prod = norm(prod_density, a.score_prod_density_min, a.score_prod_density_max);
    // payback : best→1, worst→0 (inversé)
    let n_pay = if payback_years.is_finite() {
        1.0 - norm(payback_years, a.score_payback_best_years, a.score_payback_worst_years)
    } else { 0.0 };
    let raw = a.score_weight_prod * n_prod + a.score_weight_payback * n_pay;
    (raw * 100.0).round().clamp(0.0, 100.0) as u32
}

/// Renseigne `potential_score` sur une simulation à partir de la surface.
pub fn apply_score(sim: &mut Simulation, production_kwh_year: f64, surface_m2: f64, a: &Assumptions) {
    let density = if surface_m2 > 0.0 { production_kwh_year / surface_m2 } else { 0.0 };
    sim.potential_score = score(density, sim.payback_years, a);
}
```

- [ ] **Step 4 : Run (utilisateur)** — `cargo test -p neuro-api solar::economics` → PASS (tous modules).

- [ ] **Step 5 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/economics.rs
git commit -m "feat(solar): potential score 0-100 (prod density × payback)"
```

---

## Task 4 : Client PVGIS (analyse physique)

**Files:**
- Create: `crates/neuro-api/src/handlers/solar/pvgis.rs`
- Modify: `crates/neuro-api/src/handlers/solar/mod.rs` (`pub mod pvgis;`)

- [ ] **Step 1 : Test de parsing (sur payload PVGIS figé)**

Create `crates/neuro-api/src/handlers/solar/pvgis.rs` :

```rust
//! Client PVGIS v5.2 PVcalc — production PV grid-connected.
//! Doc : https://re.jrc.ec.europa.eu/api/v5_2/PVcalc (gratuit, sans clé).

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use crate::error::ApiError;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AnalysisResult {
    pub production_kwh_year: f64,
    pub monthly_kwh: Vec<f64>,
    pub irradiation_kwh_m2_year: f64,
    pub specific_yield_kwh_per_kwc: f64,
    pub co2_avoided_kg_year: f64,
}

/// Paramètres physiques d'entrée pour PVGIS.
#[derive(Debug, Clone)]
pub struct PvgisParams {
    pub lat: f64,
    pub lon: f64,
    pub peak_kwc: f64,
    pub loss_pct: f64,
    pub angle: f64,   // inclinaison
    pub aspect: f64,  // azimut (0 = sud)
}

/// Facteur d'émission réseau FR (kg CO₂/kWh) — passé par l'appelant (config).
pub fn co2_avoided(production_kwh_year: f64, grid_factor_kg_per_kwh: f64) -> f64 {
    production_kwh_year * grid_factor_kg_per_kwh
}

/// Parse la réponse JSON PVGIS PVcalc → AnalysisResult (hors CO₂).
pub fn parse_pvcalc(json: &serde_json::Value, peak_kwc: f64) -> Result<AnalysisResult, ApiError> {
    let totals = json
        .pointer("/outputs/totals/fixed")
        .ok_or_else(|| ApiError::bad_gateway("PVGIS: outputs.totals.fixed manquant"))?;
    let e_y = totals.get("E_y").and_then(|v| v.as_f64())
        .ok_or_else(|| ApiError::bad_gateway("PVGIS: E_y manquant"))?;
    let hi_y = totals.get("H(i)_y").and_then(|v| v.as_f64()).unwrap_or(0.0);

    let monthly = json.pointer("/outputs/monthly/fixed")
        .and_then(|m| m.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.get("E_m").and_then(|v| v.as_f64())).collect::<Vec<_>>())
        .unwrap_or_default();

    Ok(AnalysisResult {
        production_kwh_year: e_y,
        monthly_kwh: monthly,
        irradiation_kwh_m2_year: hi_y,
        specific_yield_kwh_per_kwc: if peak_kwc > 0.0 { e_y / peak_kwc } else { 0.0 },
        co2_avoided_kg_year: 0.0, // rempli par l'appelant via co2_avoided()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_extracts_yearly_monthly_specific() {
        let payload = serde_json::json!({
            "outputs": {
                "totals": { "fixed": { "E_y": 41250.0, "H(i)_y": 1320.0 } },
                "monthly": { "fixed": [
                    {"month": 1, "E_m": 2000.0}, {"month": 2, "E_m": 2500.0}
                ]}
            }
        });
        let r = parse_pvcalc(&payload, 36.0).unwrap();
        assert_eq!(r.production_kwh_year, 41250.0);
        assert_eq!(r.irradiation_kwh_m2_year, 1320.0);
        assert_eq!(r.monthly_kwh, vec![2000.0, 2500.0]);
        assert!((r.specific_yield_kwh_per_kwc - 1145.83).abs() < 0.1);
    }

    #[test]
    fn parse_errors_when_totals_missing() {
        let bad = serde_json::json!({"outputs": {}});
        assert!(parse_pvcalc(&bad, 36.0).is_err());
    }

    #[test]
    fn co2_is_production_times_grid_factor() {
        assert!((co2_avoided(41250.0, 0.056) - 2310.0).abs() < 1.0);
    }
}
```

> **Vérifier `ApiError`** : adapter `ApiError::bad_gateway(msg)` au constructeur réel (`crates/neuro-api/src/error.rs`). S'il n'existe pas, utiliser la variante équivalente (ex. `ApiError::Upstream(...)` / `ApiError::internal(...)`). Lire `error.rs` avant d'écrire l'implémentation finale.

- [ ] **Step 2 : Implémenter l'appel HTTP `fetch_pvcalc`**

Ajouter dans `pvgis.rs` :

```rust
/// Appelle PVGIS PVcalc et renvoie le JSON brut. Réutilise un `reqwest::Client`
/// (idéalement celui de `AppState`). Timeout 20s, 1 retry.
pub async fn fetch_pvcalc(client: &reqwest::Client, p: &PvgisParams) -> Result<serde_json::Value, ApiError> {
    let url = "https://re.jrc.ec.europa.eu/api/v5_2/PVcalc";
    let query = [
        ("lat", p.lat.to_string()),
        ("lon", p.lon.to_string()),
        ("peakpower", p.peak_kwc.to_string()),
        ("loss", p.loss_pct.to_string()),
        ("angle", p.angle.to_string()),
        ("aspect", p.aspect.to_string()),
        ("mountingplace", "building".to_string()),
        ("outputformat", "json".to_string()),
    ];
    let resp = client.get(url).query(&query).send().await
        .map_err(|e| ApiError::bad_gateway(format!("PVGIS unreachable: {e}")))?;
    if !resp.status().is_success() {
        return Err(ApiError::bad_gateway(format!("PVGIS status {}", resp.status())));
    }
    resp.json::<serde_json::Value>().await
        .map_err(|e| ApiError::bad_gateway(format!("PVGIS bad json: {e}")))
}
```

Déclarer `pub mod pvgis;` dans `solar/mod.rs`.

- [ ] **Step 3 : Run (utilisateur)** — `cargo test -p neuro-api solar::pvgis::tests` → PASS (3 tests). `cargo check -p neuro-api` en session.

- [ ] **Step 4 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/pvgis.rs crates/neuro-api/src/handlers/solar/mod.rs
git commit -m "feat(solar): PVGIS PVcalc client + parsing + CO2"
```

---

## Task 5 : Estimation emprise toiture + géocodage repli

**Files:**
- Create: `crates/neuro-api/src/handlers/solar/footprint.rs`
- Modify: `crates/neuro-api/src/handlers/solar/mod.rs` (`pub mod footprint;`)

- [ ] **Step 1 : Tests purs (calcul surface/kWc + aire polygone)**

Create `crates/neuro-api/src/handlers/solar/footprint.rs` :

```rust
//! Estimation de la surface de toiture exploitable + kWc, et géocodage repli.
//! Source emprise : OSM Overpass (polygone bâtiment au point lat/lon).
//! Source géocodage repli : BAN (api-adresse.data.gouv.fr), gratuit FR.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use crate::error::ApiError;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct FootprintEstimate {
    pub footprint_m2: f64,
    pub usable_surface_m2: f64,
    pub peak_kwc: f64,
    /// "osm" | "manual_required"
    pub source: String,
}

/// Aire d'un polygone lat/lon (m²) via formule du lacet + correction
/// cosinus de latitude (approx. equirectangulaire, suffisante à l'échelle bât.).
pub fn polygon_area_m2(coords: &[(f64, f64)]) -> f64 {
    if coords.len() < 3 { return 0.0; }
    let lat0 = coords[0].0.to_radians();
    let m_per_deg_lat = 111_320.0;
    let m_per_deg_lon = 111_320.0 * lat0.cos();
    let pts: Vec<(f64, f64)> = coords.iter()
        .map(|(la, lo)| (lo * m_per_deg_lon, la * m_per_deg_lat))
        .collect();
    let mut area = 0.0;
    for i in 0..pts.len() {
        let (x1, y1) = pts[i];
        let (x2, y2) = pts[(i + 1) % pts.len()];
        area += x1 * y2 - x2 * y1;
    }
    (area / 2.0).abs()
}

/// footprint → surface exploitable → kWc.
pub fn estimate_from_footprint(footprint_m2: f64, exploitable_factor: f64, kwc_per_m2: f64) -> FootprintEstimate {
    let usable = footprint_m2 * exploitable_factor;
    FootprintEstimate {
        footprint_m2,
        usable_surface_m2: usable,
        peak_kwc: usable * kwc_per_m2,
        source: "osm".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn square_100m_side_is_about_10000m2() {
        // carré ~100m de côté autour de lat 48.85
        let d_lat = 100.0 / 111_320.0;
        let d_lon = 100.0 / (111_320.0 * 48.85_f64.to_radians().cos());
        let sq = vec![
            (48.85, 2.35),
            (48.85, 2.35 + d_lon),
            (48.85 + d_lat, 2.35 + d_lon),
            (48.85 + d_lat, 2.35),
        ];
        let a = polygon_area_m2(&sq);
        assert!((a - 10_000.0).abs() < 50.0, "got {a}");
    }

    #[test]
    fn estimate_applies_factors() {
        let e = estimate_from_footprint(1000.0, 0.65, 0.18);
        assert_eq!(e.usable_surface_m2, 650.0);
        assert!((e.peak_kwc - 117.0).abs() < 0.01);
        assert_eq!(e.source, "osm");
    }
}
```

- [ ] **Step 2 : Run (utilisateur)** — `cargo test -p neuro-api solar::footprint::tests` → PASS (2 tests).

- [ ] **Step 3 : Implémenter les appels réseau (Overpass + BAN)**

Ajouter dans `footprint.rs` :

```rust
/// Récupère le 1er polygone bâtiment OSM contenant/à proximité du point.
/// Renvoie None si rien trouvé (→ l'appelant met source = "manual_required").
pub async fn fetch_building_footprint(client: &reqwest::Client, lat: f64, lon: f64) -> Result<Option<f64>, ApiError> {
    // Overpass : bâtiments dans un rayon de 30 m, on prend le plus grand.
    let q = format!(
        "[out:json][timeout:15];way(around:30,{lat},{lon})[\"building\"];out geom;"
    );
    let resp = client.post("https://overpass-api.de/api/interpreter")
        .body(format!("data={}", urlencoding::encode(&q)))
        .header("Content-Type", "application/x-www-form-urlencoded")
        .send().await
        .map_err(|e| ApiError::bad_gateway(format!("Overpass unreachable: {e}")))?;
    let json = resp.json::<serde_json::Value>().await
        .map_err(|e| ApiError::bad_gateway(format!("Overpass bad json: {e}")))?;
    let mut best = 0.0_f64;
    if let Some(elems) = json.get("elements").and_then(|e| e.as_array()) {
        for el in elems {
            if let Some(geom) = el.get("geometry").and_then(|g| g.as_array()) {
                let coords: Vec<(f64, f64)> = geom.iter()
                    .filter_map(|p| Some((p.get("lat")?.as_f64()?, p.get("lon")?.as_f64()?)))
                    .collect();
                let a = polygon_area_m2(&coords);
                if a > best { best = a; }
            }
        }
    }
    Ok(if best > 0.0 { Some(best) } else { None })
}

/// Géocodage repli BAN : adresse → (lat, lon). None si non résolu.
pub async fn geocode_ban(client: &reqwest::Client, address: &str) -> Result<Option<(f64, f64)>, ApiError> {
    let resp = client.get("https://api-adresse.data.gouv.fr/search/")
        .query(&[("q", address), ("limit", "1")])
        .send().await
        .map_err(|e| ApiError::bad_gateway(format!("BAN unreachable: {e}")))?;
    let json = resp.json::<serde_json::Value>().await
        .map_err(|e| ApiError::bad_gateway(format!("BAN bad json: {e}")))?;
    let coords = json.pointer("/features/0/geometry/coordinates")
        .and_then(|c| c.as_array())
        .and_then(|c| Some((c.get(1)?.as_f64()?, c.get(0)?.as_f64()?))); // GeoJSON = [lon, lat]
    Ok(coords)
}
```

> **Dépendance** : `urlencoding` est probablement déjà dans l'arbre (sinon utiliser `reqwest`'s form: `.form(&[("data", q)])` à la place — préférer `.form(...)` pour éviter d'ajouter une crate). Adapter à ce qui est présent (vérifier `Cargo.toml`).

Déclarer `pub mod footprint;` dans `solar/mod.rs`.

- [ ] **Step 4 : Run (utilisateur)** — tests footprint toujours PASS ; `cargo check -p neuro-api` en session.

- [ ] **Step 5 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/footprint.rs crates/neuro-api/src/handlers/solar/mod.rs
git commit -m "feat(solar): roof footprint estimate (OSM) + BAN geocode fallback"
```

---

## Task 6 : DTOs requête/réponse + handlers analyze/simulate/estimate

**Files:**
- Modify: `crates/neuro-api/src/handlers/solar/mod.rs`

- [ ] **Step 1 : DTOs**

Dans `solar/mod.rs`, sous les `pub mod` :

```rust
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use std::sync::Arc;
use axum::{extract::State, Json};
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;

use economics::{Assumptions, Simulation, simulate, apply_score};
use pvgis::{AnalysisResult, PvgisParams, parse_pvcalc, fetch_pvcalc, co2_avoided};
use footprint::{estimate_from_footprint, fetch_building_footprint, geocode_ban};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarInput {
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    pub address: Option<String>,
    pub peak_kwc: Option<f64>,
    pub surface_m2: Option<f64>,
    #[serde(default)]
    pub tilt: Option<f64>,
    #[serde(default = "default_aspect")]
    pub azimuth: f64,
    #[serde(default = "default_loss")]
    pub system_loss_pct: f64,
    #[serde(default = "default_exploitable")]
    pub exploitable_factor: f64,
    #[serde(default = "default_kwc_per_m2")]
    pub kwc_per_m2: f64,
    /// Facteur d'émission réseau FR (kg CO₂/kWh).
    #[serde(default = "default_grid_factor")]
    pub grid_factor_kg_per_kwh: f64,
}
fn default_aspect() -> f64 { 0.0 }
fn default_loss() -> f64 { 14.0 }
fn default_exploitable() -> f64 { 0.65 }
fn default_kwc_per_m2() -> f64 { 0.18 }
fn default_grid_factor() -> f64 { 0.056 }

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ResolvedInput {
    pub lat: f64,
    pub lon: f64,
    pub surface_m2: f64,
    pub peak_kwc: f64,
    pub tilt: f64,
    pub azimuth: f64,
    /// "provided" | "geocoded" | "estimated" | "manual_required"
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AnalyzeResponse {
    pub input: ResolvedInput,
    pub analysis: AnalysisResult,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateRequest {
    pub peak_kwc: f64,
    pub production_kwh_year: f64,
    pub surface_m2: f64,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SimulateResponse {
    pub simulation: Simulation,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EstimateRequest {
    #[serde(flatten)]
    pub input: SolarInput,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EstimateResponse {
    pub input: ResolvedInput,
    pub analysis: AnalysisResult,
    pub simulation: Simulation,
}
```

- [ ] **Step 2 : Fonction de résolution des entrées (lat/lon/surface/kWc)**

```rust
/// Résout lat/lon (géocode si besoin) et surface/kWc (estime si besoin).
async fn resolve_input(state: &Arc<AppState>, input: &SolarInput) -> Result<ResolvedInput, ApiError> {
    let client = &state.http_client; // ADAPTER au champ réel de AppState (voir note)

    // 1) lat/lon
    let (lat, lon, mut source) = match (input.lat, input.lon) {
        (Some(la), Some(lo)) => (la, lo, "provided".to_string()),
        _ => {
            let addr = input.address.as_deref()
                .ok_or_else(|| ApiError::bad_request("lat/lon ou address requis"))?;
            let (la, lo) = geocode_ban(client, addr).await?
                .ok_or_else(|| ApiError::bad_request("adresse non géocodable"))?;
            (la, lo, "geocoded".to_string())
        }
    };
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return Err(ApiError::bad_request("coordonnées hors bornes"));
    }

    // 2) surface / kWc
    let (surface_m2, peak_kwc) = match (input.surface_m2, input.peak_kwc) {
        (_, Some(kwc)) if kwc > 0.0 => {
            (input.surface_m2.unwrap_or(kwc / input.kwc_per_m2.max(0.0001)), kwc)
        }
        (Some(s), _) if s > 0.0 => (s, s * input.kwc_per_m2),
        _ => {
            match fetch_building_footprint(client, lat, lon).await? {
                Some(fp) => {
                    let e = estimate_from_footprint(fp, input.exploitable_factor, input.kwc_per_m2);
                    source = "estimated".to_string();
                    (e.usable_surface_m2, e.peak_kwc)
                }
                None => {
                    source = "manual_required".to_string();
                    (0.0, 0.0)
                }
            }
        }
    };

    Ok(ResolvedInput {
        lat, lon, surface_m2, peak_kwc,
        tilt: input.tilt.unwrap_or(if input.azimuth == 0.0 { 35.0 } else { 30.0 }),
        azimuth: input.azimuth,
        source,
    })
}
```

> **Note AppState** : remplacer `state.http_client` par le vrai champ (lire `crates/neuro-api/src/models.rs` → `struct AppState`). S'il n'y a pas de client partagé, instancier `reqwest::Client::new()` localement (acceptable, mais préférer le partagé). De même `ApiError::bad_request` : adapter au constructeur réel.

- [ ] **Step 3 : Handlers**

```rust
#[utoipa::path(post, path = "/v1/solar/analyze", tag = "solar",
    request_body = SolarInput,
    responses((status = 200, body = AnalyzeResponse), (status = 400), (status = 401), (status = 502)),
    security(("bearer_jwt" = []), ("api_key" = [])))]
pub async fn solar_analyze_handler(
    State(state): State<Arc<AppState>>,
    _claims: Claims,
    Json(input): Json<SolarInput>,
) -> Result<Json<AnalyzeResponse>, ApiError> {
    let resolved = resolve_input(&state, &input).await?;
    if resolved.peak_kwc <= 0.0 {
        return Err(ApiError::bad_request("surface/kWc indéterminés (source manual_required) — fournir surface_m2 ou peak_kwc"));
    }
    let params = PvgisParams {
        lat: resolved.lat, lon: resolved.lon, peak_kwc: resolved.peak_kwc,
        loss_pct: input.system_loss_pct, angle: resolved.tilt, aspect: resolved.azimuth,
    };
    let raw = fetch_pvcalc(&state.http_client, &params).await?;
    let mut analysis = parse_pvcalc(&raw, resolved.peak_kwc)?;
    analysis.co2_avoided_kg_year = co2_avoided(analysis.production_kwh_year, input.grid_factor_kg_per_kwh);
    Ok(Json(AnalyzeResponse { input: resolved, analysis }))
}

#[utoipa::path(post, path = "/v1/solar/simulate", tag = "solar",
    request_body = SimulateRequest,
    responses((status = 200, body = SimulateResponse), (status = 400), (status = 401)),
    security(("bearer_jwt" = []), ("api_key" = [])))]
pub async fn solar_simulate_handler(
    State(_state): State<Arc<AppState>>,
    _claims: Claims,
    Json(req): Json<SimulateRequest>,
) -> Result<Json<SimulateResponse>, ApiError> {
    let mut sim = simulate(req.peak_kwc, req.production_kwh_year, &req.assumptions);
    apply_score(&mut sim, req.production_kwh_year, req.surface_m2, &req.assumptions);
    Ok(Json(SimulateResponse { simulation: sim }))
}

#[utoipa::path(post, path = "/v1/solar/estimate", tag = "solar",
    request_body = EstimateRequest,
    responses((status = 200, body = EstimateResponse), (status = 400), (status = 401), (status = 502)),
    security(("bearer_jwt" = []), ("api_key" = [])))]
pub async fn solar_estimate_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<EstimateRequest>,
) -> Result<Json<EstimateResponse>, ApiError> {
    let analyze = solar_analyze_handler(State(state.clone()), claims.clone(), Json(req.input)).await?.0;
    let mut sim = simulate(analyze.input.peak_kwc, analyze.analysis.production_kwh_year, &req.assumptions);
    apply_score(&mut sim, analyze.analysis.production_kwh_year, analyze.input.surface_m2, &req.assumptions);
    Ok(Json(EstimateResponse { input: analyze.input, analysis: analyze.analysis, simulation: sim }))
}
```

> Vérifier que `Claims` est `Clone`. Sinon, refactorer `solar_estimate_handler` pour appeler une fonction interne `analyze_inner(&state, input)` partagée (pas le handler), afin d'éviter le clone de `Claims`.

- [ ] **Step 4 : Vérifier compilation**

Run: `cargo check -p neuro-api`
Expected: OK (après ajustements AppState/ApiError signalés).

- [ ] **Step 5 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar/mod.rs
git commit -m "feat(solar): analyze/simulate/estimate handlers + input resolution"
```

---

## Task 7 : Montage router + OpenAPI

**Files:**
- Modify: `crates/neuro-api/src/router.rs:~377`
- Modify: le fichier OpenAPI (`paths(...)`) — repérer où `leads_*_handler` sont listés.

- [ ] **Step 1 : Monter les routes**

Après le bloc `/v1/leads/jobs/:id/leads` (`router.rs:377`), insérer :

```rust
        // /v1/solar/* — analyse PVGIS + simulation économique FR (Allax CRM).
        .route("/v1/solar/analyze", post(handlers::solar::solar_analyze_handler))
        .route("/v1/solar/simulate", post(handlers::solar::solar_simulate_handler))
        .route("/v1/solar/estimate", post(handlers::solar::solar_estimate_handler))
```

- [ ] **Step 2 : Enregistrer les paths utoipa**

Dans la struct `#[derive(OpenApi)] #[openapi(paths(...))]`, ajouter à côté des handlers leads :

```rust
            handlers::solar::solar_analyze_handler,
            handlers::solar::solar_simulate_handler,
            handlers::solar::solar_estimate_handler,
```

Et dans `components(schemas(...))`, ajouter : `handlers::solar::SolarInput`, `ResolvedInput`, `AnalyzeResponse`, `SimulateRequest`, `SimulateResponse`, `EstimateRequest`, `EstimateResponse`, `economics::Assumptions`, `economics::PowerTier`, `economics::Simulation`, `pvgis::AnalysisResult`.

- [ ] **Step 3 : Vérifier compilation**

Run: `cargo check -p neuro-api`
Expected: OK. Les 4 sources cohérentes (router + utoipa + handler + DTO) sont alignées.

- [ ] **Step 4 : Commit**

```bash
git add crates/neuro-api/src/router.rs crates/neuro-api/src/openapi.rs
git commit -m "feat(solar): mount /v1/solar routes + OpenAPI schemas"
```

---

## Task 8 : Jobs batch solaire (async)

> Réutilise le pattern `leads_shared` (Redis Streams). Si l'infra worker `neuro-worker` doit consommer un nouveau stream `neuro:solar:estimate`, l'ajouter symétriquement (cf. mémoire `bulk-jobs-redis-stream` : api ET worker doivent consommer le MÊME stream). **Avant d'implémenter**, lire `crates/neuro-api/src/handlers/leads_shared.rs::leads_jobs_create_inner` pour copier la mécanique exacte (création row job, publish stream, statut).

**Files:**
- Modify: `crates/neuro-api/src/handlers/solar/mod.rs` (+ éventuel `solar/jobs.rs`)
- Modify: `crates/neuro-api/src/router.rs`
- Modify: worker `crates/neuro-worker/...` (consumer du stream `neuro:solar:estimate`)

- [ ] **Step 1 : DTOs job**

```rust
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarBatchItem {
    pub lead_id: String,
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    pub address: Option<String>,
    pub surface_m2: Option<f64>,
    pub peak_kwc: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarJobCreateRequest {
    pub items: Vec<SolarBatchItem>,
    pub assumptions: Assumptions,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarJobCreated { pub id: String }

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarJobItemResult {
    pub lead_id: String,
    pub status: String, // "ok" | "failed"
    pub error: Option<String>,
    pub estimate: Option<EstimateResponse>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SolarJobStatusDTO {
    pub id: String,
    pub status: String, // pending|running|completed|failed
    pub total: u32,
    pub completed: u32,
    pub results: Vec<SolarJobItemResult>,
    pub created_at: String,
    pub updated_at: String,
}
```

- [ ] **Step 2 : Handlers jobs** (create / get / results) — calquer 1:1 sur `leads_jobs_*` : persistance de l'état job (table jobs existante ou table dédiée `solar_jobs`), publication sur `neuro:solar:estimate`, lecture statut. Pour chaque item, le worker exécute la logique `analyze_inner + simulate + apply_score` (factoriser `analyze_inner` en fonction libre réutilisable par worker et handler).

```rust
#[utoipa::path(post, path = "/v1/solar/jobs", tag = "solar",
    request_body = SolarJobCreateRequest,
    responses((status = 202, body = SolarJobCreated), (status = 400), (status = 401)),
    security(("bearer_jwt" = []), ("api_key" = [])))]
pub async fn solar_jobs_create_handler(
    State(state): State<Arc<AppState>>, claims: Claims, Json(req): Json<SolarJobCreateRequest>,
) -> Result<Json<SolarJobCreated>, ApiError> {
    // 1) valider items non vide ; 2) créer row job (status=pending) ;
    // 3) XADD neuro:solar:estimate { job_id, items, assumptions } ;
    // 4) renvoyer { id }.
    todo_replace_with_leads_pattern()
}
```

> **Pas de stub livré** : ce step n'est « terminé » que lorsque create/get/results sont câblés bout-en-bout ET que le worker consomme le stream et écrit les résultats (mémoire `no-stubs`, `no-deferred-work`). Le pseudo-`todo_replace_with_leads_pattern()` ci-dessus est un repère de structure à remplacer par la copie fidèle de `leads_jobs_create_inner` — il ne doit PAS subsister.

- [ ] **Step 3 : Routes + OpenAPI**

```rust
        .route("/v1/solar/jobs",
            post(handlers::solar::solar_jobs_create_handler)
                .get(handlers::solar::solar_jobs_list_handler))
        .route("/v1/solar/jobs/:id", get(handlers::solar::solar_jobs_get_handler))
        .route("/v1/solar/jobs/:id/results", get(handlers::solar::solar_jobs_results_handler))
```

- [ ] **Step 4 : Worker consumer** — ajouter dans `neuro-worker` la consommation de `neuro:solar:estimate` (lire le pattern du consumer leads), exécuter chaque item, écrire le résultat dans l'état job. Vérifier que les défauts de stream/groupe sont IDENTIQUES côté api et worker (piège vécu).

- [ ] **Step 5 : Vérifier compilation** — `cargo check -p neuro-api && cargo check -p neuro-worker`.

- [ ] **Step 6 : Commit**

```bash
git add crates/neuro-api/src/handlers/solar crates/neuro-api/src/router.rs crates/neuro-worker
git commit -m "feat(solar): async batch jobs (Redis stream + worker consumer)"
```

---

# PHASE 2 — crm-backend : config FR + persistance

## Task 9 : Model `SolarConfig` + migration + défauts FR

**Files:**
- Modify: `crm-backend/prisma/schema.prisma`
- Create: `crm-backend/prisma/migrations/<timestamp>_solar_config/migration.sql`
- Create: `crm-backend/src/settings/solar-defaults.ts`

- [ ] **Step 1 : Model Prisma**

Dans `schema.prisma`, ajouter (scopé workspace, 1 ligne par workspace) :

```prisma
model SolarConfig {
  id          String   @id @default(cuid())
  workspaceId String   @unique
  /// Bloc Assumptions complet (miroir du DTO Rust economics::Assumptions) + facteurs.
  assumptions Json
  updatedAt   DateTime @updatedAt
  createdAt   DateTime @default(now())

  workspace   Workspace @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
}
```

Et ajouter la relation inverse dans `model Workspace { ... solarConfig SolarConfig? }`.

- [ ] **Step 2 : Migration SQL (idempotente)**

Create `migration.sql` :

```sql
CREATE TABLE IF NOT EXISTS "SolarConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "assumptions" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SolarConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SolarConfig_workspaceId_key" ON "SolarConfig"("workspaceId");
ALTER TABLE "SolarConfig" DROP CONSTRAINT IF EXISTS "SolarConfig_workspaceId_fkey";
ALTER TABLE "SolarConfig" ADD CONSTRAINT "SolarConfig_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

> Respecter l'invariant **migration ↔ runner** : si le repo applique les migrations via un runner custom (et pas `prisma migrate deploy`), enregistrer cette migration dans le même mécanisme que les autres (vérifier comment `20260524_allax_saas_serviceaccount.sql` est appliquée).

- [ ] **Step 3 : Défauts FR (seed, valeurs réelles à caler)**

Create `solar-defaults.ts` :

```ts
// Hypothèses solaires FR par défaut. Valeurs de DÉPART à confirmer sur
// l'arrêté tarifaire en vigueur (tarif OA, prime autoconsommation, TVA).
// Éditables par l'admin via PUT /settings/solar — jamais codées en dur ailleurs.
export const DEFAULT_SOLAR_ASSUMPTIONS = {
  capex_eur_per_kwc: [
    { max_kwc: 9, value: 2200 },
    { max_kwc: 36, value: 1500 },
    { max_kwc: 100, value: 1100 },
    { max_kwc: 500, value: 900 },
  ],
  elec_buy_price_eur_kwh: 0.20,
  elec_inflation_pct: 0.04,
  self_consumption_ratio: 0.7,
  oa_resale_tariff_eur_kwh: [
    { max_kwc: 9, value: 0.13 },
    { max_kwc: 100, value: 0.078 },
    { max_kwc: 500, value: 0.078 },
  ],
  prime_autoconso_eur_per_kwc: [
    { max_kwc: 9, value: 220 },
    { max_kwc: 36, value: 160 },
    { max_kwc: 100, value: 190 },
    { max_kwc: 500, value: 100 },
  ],
  tva_pct_by_power: [
    { max_kwc: 9, value: 0.10 },
    { max_kwc: 1000, value: 0.20 },
  ],
  panel_degradation_pct_year: 0.005,
  horizon_years: 25,
  discount_rate_pct: 0.04,
  score_prod_density_min: 80,
  score_prod_density_max: 200,
  score_payback_best_years: 4,
  score_payback_worst_years: 14,
  score_weight_prod: 0.4,
  score_weight_payback: 0.6,
  // facteurs physiques (passés à analyze)
  exploitable_factor: 0.65,
  kwc_per_m2: 0.18,
  grid_factor_kg_per_kwh: 0.056,
  system_loss_pct: 14,
} as const;

export type SolarAssumptions = typeof DEFAULT_SOLAR_ASSUMPTIONS;
```

- [ ] **Step 4 : Régénérer le client Prisma**

Run: `cd crm-backend && npx prisma generate`
Expected: client régénéré avec `prisma.solarConfig`. *(La création de table en DB se fait par le runner/`prisma migrate` côté utilisateur.)*

- [ ] **Step 5 : Commit**

```bash
git add crm-backend/prisma/schema.prisma crm-backend/prisma/migrations crm-backend/src/settings/solar-defaults.ts
git commit -m "feat(solar): SolarConfig model + migration + FR default assumptions"
```

---

## Task 10 : Service + endpoints `/settings/solar`

**Files:**
- Modify: `crm-backend/src/settings/settings.service.ts`
- Modify: `crm-backend/src/settings/settings.controller.ts`
- Test: `crm-backend/src/settings/settings.service.spec.ts` (ou voisin existant)

- [ ] **Step 1 : Test du service (get crée le défaut si absent)**

Ajouter un test (vitest) :

```ts
import { describe, it, expect, vi } from 'vitest';
import { SettingsService } from './settings.service';
import { DEFAULT_SOLAR_ASSUMPTIONS } from './solar-defaults';

describe('SolarConfig', () => {
  it('getSolarConfig returns defaults when none stored', async () => {
    const prisma = {
      solarConfig: { findUnique: vi.fn().mockResolvedValue(null) },
    } as any;
    const svc = new SettingsService(prisma /*, autres deps */);
    const cfg = await svc.getSolarConfig('ws_1');
    expect(cfg.assumptions).toEqual(DEFAULT_SOLAR_ASSUMPTIONS);
  });
});
```

> Adapter le constructeur `SettingsService` à ses vraies deps (lire le fichier). Si la résolution du `workspaceId` se fait autrement (ex. workspace unique global), suivre le pattern de `getWorkspace()`.

- [ ] **Step 2 : Run** — `cd crm-backend && npx vitest run src/settings` → FAIL (méthode absente).

- [ ] **Step 3 : Implémenter le service**

```ts
import { DEFAULT_SOLAR_ASSUMPTIONS } from './solar-defaults';

// dans SettingsService :
async getSolarConfig(workspaceId: string) {
  const row = await this.prisma.solarConfig.findUnique({ where: { workspaceId } });
  return { assumptions: row?.assumptions ?? DEFAULT_SOLAR_ASSUMPTIONS };
}

async updateSolarConfig(workspaceId: string, assumptions: unknown) {
  const row = await this.prisma.solarConfig.upsert({
    where: { workspaceId },
    create: { workspaceId, assumptions: assumptions as any },
    update: { assumptions: assumptions as any },
  });
  return { assumptions: row.assumptions };
}
```

- [ ] **Step 4 : Endpoints controller**

Dans `settings.controller.ts` :

```ts
  @Get("solar")
  getSolar(@Req() req: any) {
    return this.settingsService.getSolarConfig(req.user.workspaceId);
  }

  @Put("solar")
  @Roles("ADMIN")
  updateSolar(@Req() req: any, @Body() data: any) {
    return this.settingsService.updateSolarConfig(req.user.workspaceId, data.assumptions ?? data);
  }
```

> Vérifier que `req.user.workspaceId` est disponible (sinon résoudre via `prisma.user.findUnique`, comme `AllaxProxyController.trackUsage`).

- [ ] **Step 5 : Run** — `npx vitest run src/settings` → PASS.

- [ ] **Step 6 : Commit**

```bash
git add crm-backend/src/settings
git commit -m "feat(solar): GET/PUT /settings/solar with FR defaults fallback"
```

---

## Task 11 : `SolarService` — orchestration + persistance lead

**Files:**
- Create: `crm-backend/src/leads/solar.service.ts`
- Modify: `crm-backend/src/leads/leads.module.ts`
- Test: `crm-backend/src/leads/solar.service.spec.ts`

- [ ] **Step 1 : Test (persistance enrichedData.solar)**

```ts
import { describe, it, expect, vi } from 'vitest';
import { SolarService } from './solar.service';

describe('SolarService', () => {
  it('estimateForLead persists result under enrichedData.solar and stamps computedAt', async () => {
    const lead = { id: 'l1', latitude: 48.85, longitude: 2.35, address: 'x', enrichedData: { maps: {} } };
    const prisma = {
      lead: {
        findUnique: vi.fn().mockResolvedValue(lead),
        update: vi.fn().mockImplementation(({ data }) => ({ ...lead, ...data })),
      },
    } as any;
    const ra = { post: vi.fn().mockResolvedValue({
      input: { lat: 48.85, lon: 2.35, surface_m2: 220, peak_kwc: 36, tilt: 35, azimuth: 0, source: 'estimated' },
      analysis: { production_kwh_year: 41250, monthly_kwh: [], irradiation_kwh_m2_year: 1320, specific_yield_kwh_per_kwc: 1146, co2_avoided_kg_year: 2310 },
      simulation: { payback_years: 7.2, potential_score: 78, capex_eur: 54000 },
    }) } as any;
    const settings = { getSolarConfig: vi.fn().mockResolvedValue({ assumptions: { horizon_years: 25 } }) } as any;

    const svc = new SolarService(prisma, ra, settings);
    const res = await svc.estimateForLead({} as any, 'l1');

    expect(ra.post).toHaveBeenCalledWith(expect.anything(), '/v1/solar/estimate', expect.objectContaining({ assumptions: expect.anything() }));
    const updateArg = prisma.lead.update.mock.calls[0][0];
    expect(updateArg.data.enrichedData.solar.simulation.potential_score).toBe(78);
    expect(updateArg.data.enrichedData.solar.computedAt).toBeTypeOf('string');
    expect(updateArg.data.enrichedData.maps).toBeDefined(); // ne pas écraser les autres blocs
    expect(res.simulation.potential_score).toBe(78);
  });
});
```

- [ ] **Step 2 : Run** — `npx vitest run src/leads/solar.service.spec.ts` → FAIL.

- [ ] **Step 3 : Implémenter le service**

```ts
import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { RaApiService } from '../ra-api/ra-api.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class SolarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ra: RaApiService,
    private readonly settings: SettingsService,
  ) {}

  /// analyze + simulate combinés pour un lead, résultat persisté.
  async estimateForLead(req: Request, leadId: string) {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new Error('lead not found');

    const { assumptions } = await this.settings.getSolarConfig((lead as any).workspaceId);

    const input: any = {
      lat: lead.latitude ?? undefined,
      lon: lead.longitude ?? undefined,
      address: lead.latitude && lead.longitude ? undefined :
        [lead.address, lead.postalCode, lead.city].filter(Boolean).join(' '),
      exploitable_factor: (assumptions as any).exploitable_factor,
      kwc_per_m2: (assumptions as any).kwc_per_m2,
      grid_factor_kg_per_kwh: (assumptions as any).grid_factor_kg_per_kwh,
      system_loss_pct: (assumptions as any).system_loss_pct,
    };

    const result: any = await this.ra.post(req, '/v1/solar/estimate', { ...input, assumptions });

    const enriched = { ...(lead.enrichedData as any ?? {}) };
    enriched.solar = {
      input: result.input,
      analysis: result.analysis,
      simulation: result.simulation,
      computedAt: new Date().toISOString(),
    };
    const patch: any = { enrichedData: enriched };
    // comble lat/lon si géocodés
    if ((lead.latitude == null || lead.longitude == null) && result.input?.lat != null) {
      patch.latitude = result.input.lat;
      patch.longitude = result.input.lon;
    }
    await this.prisma.lead.update({ where: { id: leadId }, data: patch });
    return result;
  }
}
```

Dans `leads.module.ts` : ajouter `SolarService` aux `providers` et importer `SettingsModule` (exporter `SettingsService` si nécessaire).

- [ ] **Step 4 : Run** — `npx vitest run src/leads/solar.service.spec.ts` → PASS.

- [ ] **Step 5 : Commit**

```bash
git add crm-backend/src/leads/solar.service.ts crm-backend/src/leads/solar.service.spec.ts crm-backend/src/leads/leads.module.ts
git commit -m "feat(solar): SolarService — estimate per lead + persist enrichedData.solar"
```

---

## Task 12 : Endpoints leads solar (estimate) + batch

**Files:**
- Modify: `crm-backend/src/leads/leads.controller.ts`
- Modify: `crm-backend/src/leads/solar.service.ts` (méthodes batch)

- [ ] **Step 1 : Endpoint estimate par lead**

Dans `leads.controller.ts` (suit le pattern des routes `:id/enrich-*`) :

```ts
  @Post(":id/solar/estimate")
  solarEstimate(@Req() req: any, @Param("id") id: string) {
    return this.solarService.estimateForLead(req, id);
  }
```

Injecter `SolarService` dans le constructeur du controller.

- [ ] **Step 2 : Test batch service**

```ts
it('startBatch creates RA job and stores jobId', async () => {
  const ra = { post: vi.fn().mockResolvedValue({ id: 'job_1' }) } as any;
  const prisma = { lead: { findMany: vi.fn().mockResolvedValue([
    { id: 'l1', latitude: 48.8, longitude: 2.3, address: 'a', postalCode: '75000', city: 'Paris' },
  ]) } } as any;
  const settings = { getSolarConfig: vi.fn().mockResolvedValue({ assumptions: {} }) } as any;
  const svc = new SolarService(prisma, ra, settings);
  const r = await svc.startBatch({} as any, ['l1'], 'ws_1');
  expect(ra.post).toHaveBeenCalledWith(expect.anything(), '/v1/solar/jobs', expect.objectContaining({ items: expect.any(Array) }));
  expect(r.id).toBe('job_1');
});
```

- [ ] **Step 3 : Implémenter batch (start + poll)**

```ts
  async startBatch(req: Request, leadIds: string[], workspaceId: string) {
    const { assumptions } = await this.settings.getSolarConfig(workspaceId);
    const leads = await this.prisma.lead.findMany({ where: { id: { in: leadIds } } });
    const items = leads.map((l) => ({
      lead_id: l.id,
      lat: l.latitude ?? undefined,
      lon: l.longitude ?? undefined,
      address: l.latitude && l.longitude ? undefined : [l.address, l.postalCode, l.city].filter(Boolean).join(' '),
    }));
    return this.ra.post<{ id: string }>(req, '/v1/solar/jobs', { items, assumptions });
  }

  async batchStatus(req: Request, jobId: string) {
    const status: any = await this.ra.post(req, `/v1/solar/jobs/${jobId}`, {}); // GET via proxy si besoin
    // À la complétion, persister chaque résultat sur le lead correspondant.
    if (status?.status === 'completed' && Array.isArray(status.results)) {
      for (const r of status.results) {
        if (r.status === 'ok' && r.estimate) {
          const lead = await this.prisma.lead.findUnique({ where: { id: r.lead_id } });
          if (!lead) continue;
          const enriched = { ...((lead.enrichedData as any) ?? {}) };
          enriched.solar = { ...r.estimate, computedAt: new Date().toISOString() };
          await this.prisma.lead.update({ where: { id: r.lead_id }, data: { enrichedData: enriched } });
        }
      }
    }
    return status;
  }
```

> `batchStatus` lit le statut RA. Si le verbe GET ne passe pas par `ra.post`, ajouter une méthode `ra.get` (ou utiliser `proxyServiceAccount('GET', ...)`). Aligner sur ce qui existe.

Controller :

```ts
  @Post("solar/batch")
  solarBatch(@Req() req: any, @Body("leadIds") leadIds: string[]) {
    return this.solarService.startBatch(req, leadIds, req.user.workspaceId);
  }

  @Get("solar/batch/:jobId")
  solarBatchStatus(@Req() req: any, @Param("jobId") jobId: string) {
    return this.solarService.batchStatus(req, jobId);
  }
```

- [ ] **Step 4 : Run** — `npx vitest run src/leads` → PASS.

- [ ] **Step 5 : Commit**

```bash
git add crm-backend/src/leads
git commit -m "feat(solar): lead estimate + batch endpoints with persistence on completion"
```

---

# PHASE 3 — crm-frontend : UI premium (design system existant)

> Règles : i18n FR+EN obligatoire (aucun texte hardcodé), Tailwind + tokens `--ax-*`, Framer Motion (PAS GSAP). Tester via dev server, jamais `bun run build`.

## Task 13 : Client API solar + types

**Files:**
- Create: `crm-frontend/src/services/solar-api.ts`
- Modify: `crm-frontend/src/services/api.ts` (réutiliser l'instance axios CRM `/api`)

- [ ] **Step 1 : Types + méthodes**

Create `solar-api.ts` :

```ts
// Client des endpoints solaires PERSISTANTS du crm-backend (/api/leads/:id/solar/*,
// /api/settings/solar). Distinct de ra-api.ts (preview non persisté via proxy).
import { api } from './api'; // AxiosInstance baseURL http://localhost:3001/api

export interface SolarAnalysis {
  production_kwh_year: number;
  monthly_kwh: number[];
  irradiation_kwh_m2_year: number;
  specific_yield_kwh_per_kwc: number;
  co2_avoided_kg_year: number;
}
export interface SolarSimulation {
  capex_eur: number; prime_autoconso_eur: number; net_capex_eur: number;
  self_consumed_kwh_year: number; surplus_kwh_year: number;
  savings_year_1_eur: number; payback_years: number; tri_pct: number; van_eur: number;
  cashflow_cumulative_eur: number[]; potential_score: number;
}
export interface SolarResolvedInput {
  lat: number; lon: number; surface_m2: number; peak_kwc: number;
  tilt: number; azimuth: number; source: string;
}
export interface SolarEstimate {
  input: SolarResolvedInput; analysis: SolarAnalysis; simulation: SolarSimulation;
}
export interface SolarAssumptions { [k: string]: unknown }

export const solarApi = {
  async estimateLead(leadId: string): Promise<SolarEstimate> {
    const r = await api.post<SolarEstimate>(`/leads/${leadId}/solar/estimate`);
    return r.data;
  },
  async startBatch(leadIds: string[]): Promise<{ id: string }> {
    const r = await api.post<{ id: string }>(`/leads/solar/batch`, { leadIds });
    return r.data;
  },
  async batchStatus(jobId: string): Promise<any> {
    const r = await api.get(`/leads/solar/batch/${jobId}`);
    return r.data;
  },
  async getConfig(): Promise<{ assumptions: SolarAssumptions }> {
    const r = await api.get(`/settings/solar`);
    return r.data;
  },
  async putConfig(assumptions: SolarAssumptions): Promise<{ assumptions: SolarAssumptions }> {
    const r = await api.put(`/settings/solar`, { assumptions });
    return r.data;
  },
};
```

> Vérifier le nom de l'export de l'instance axios dans `api.ts` (peut être `default` ou `api`). Adapter l'import.

- [ ] **Step 2 : Vérifier (typecheck ciblé)** — `cd crm-frontend && npx tsc --noEmit -p tsconfig.json 2>&1 | grep solar-api` (doit être vide). Cf. `crm-frontend-ts-baseline` : ne pas se fier au tsc global.

- [ ] **Step 3 : Commit**

```bash
git add crm-frontend/src/services/solar-api.ts
git commit -m "feat(solar): frontend API client (estimate/batch/config)"
```

---

## Task 14 : Clés i18n FR + EN

**Files:**
- Modify: `crm-frontend/src/i18n/locales/fr.ts`
- Modify: `crm-frontend/src/i18n/locales/en.ts`

- [ ] **Step 1 : Ajouter le bloc `solar` (FR)**

Dans `fr.ts`, ajouter sous la racine de l'objet de traduction :

```ts
  solar: {
    title: "Analyse solaire",
    analyze: "Analyser le solaire",
    analyzeBatch: "Analyser le solaire (lot)",
    production: "Production estimée",
    perYear: "{{value}} kWh/an",
    irradiation: "Irradiation",
    co2: "CO₂ évité",
    co2Value: "{{value}} kg/an",
    surface: "Surface exploitable",
    power: "Puissance",
    payback: "Retour sur investissement",
    paybackYears: "{{value}} ans",
    tri: "TRI",
    van: "VAN",
    capex: "Investissement",
    netCapex: "Investissement net (après prime)",
    savings: "Économies année 1",
    score: "Score de potentiel",
    scoreHelp: "Combine densité de production et rapidité d'amortissement (0–100).",
    sourceManual: "Surface non détectée — saisir la surface manuellement.",
    settings: {
      title: "Hypothèses solaires",
      capex: "CAPEX (€/kWc)",
      elecPrice: "Prix de l'électricité (€/kWh)",
      selfConsumption: "Taux d'autoconsommation",
      oaTariff: "Tarif de revente (EDF OA)",
      prime: "Prime à l'autoconsommation",
      horizon: "Horizon (années)",
      save: "Enregistrer",
      saved: "Hypothèses enregistrées",
    },
  },
```

- [ ] **Step 2 : Bloc `solar` (EN)** — mêmes clés, valeurs anglaises dans `en.ts` :

```ts
  solar: {
    title: "Solar analysis",
    analyze: "Run solar analysis",
    analyzeBatch: "Run solar analysis (batch)",
    production: "Estimated production",
    perYear: "{{value}} kWh/yr",
    irradiation: "Irradiation",
    co2: "CO₂ avoided",
    co2Value: "{{value}} kg/yr",
    surface: "Usable area",
    power: "Capacity",
    payback: "Payback",
    paybackYears: "{{value}} yrs",
    tri: "IRR",
    van: "NPV",
    capex: "Investment",
    netCapex: "Net investment (after grant)",
    savings: "Year 1 savings",
    score: "Potential score",
    scoreHelp: "Combines production density and payback speed (0–100).",
    sourceManual: "Roof not detected — enter the area manually.",
    settings: {
      title: "Solar assumptions",
      capex: "CAPEX (€/kWp)",
      elecPrice: "Electricity price (€/kWh)",
      selfConsumption: "Self-consumption ratio",
      oaTariff: "Feed-in tariff",
      prime: "Self-consumption grant",
      horizon: "Horizon (years)",
      save: "Save",
      saved: "Assumptions saved",
    },
  },
```

- [ ] **Step 3 : Vérifier la parité des clés** — `cd crm-frontend && node -e "const fr=require('./src/i18n/locales/fr.ts');" ` n'est pas trivial (TS). À la place, vérifier visuellement que les deux blocs `solar` ont exactement les mêmes clés. (cf. `i18n-fr-en-mandatory`.)

- [ ] **Step 4 : Commit**

```bash
git add crm-frontend/src/i18n/locales/fr.ts crm-frontend/src/i18n/locales/en.ts
git commit -m "feat(solar): i18n FR/EN keys"
```

---

## Task 15 : `SolarPanel` (fiche lead)

**Files:**
- Create: `crm-frontend/src/components/leads/SolarPanel.tsx`
- Modify: la fiche/drawer lead détail (monter le panneau)

- [ ] **Step 1 : Composant**

Create `SolarPanel.tsx` :

```tsx
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { solarApi, SolarEstimate } from '../../services/solar-api';

export function SolarPanel({ leadId }: { leadId: string }) {
  const { t } = useTranslation();
  const [data, setData] = useState<SolarEstimate | null>(null);

  const mutation = useMutation({
    mutationFn: () => solarApi.estimateLead(leadId),
    onSuccess: setData,
  });

  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
      <header className="flex items-center justify-between">
        <h3 className="font-medium text-[var(--ax-ink)]">{t('solar.title')}</h3>
        <button
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="rounded-lg bg-[var(--ax-lead)] px-3 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {mutation.isPending ? '…' : t('solar.analyze')}
        </button>
      </header>

      {data?.input.source === 'manual_required' && (
        <p className="mt-3 text-sm text-amber-400">{t('solar.sourceManual')}</p>
      )}

      {data && data.input.source !== 'manual_required' && (
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3"
        >
          <Metric label={t('solar.production')} value={t('solar.perYear', { value: Math.round(data.analysis.production_kwh_year).toLocaleString() })} />
          <Metric label={t('solar.power')} value={`${data.input.peak_kwc.toFixed(1)} kWc`} />
          <Metric label={t('solar.payback')} value={t('solar.paybackYears', { value: data.simulation.payback_years.toFixed(1) })} />
          <Metric label={t('solar.savings')} value={`${Math.round(data.simulation.savings_year_1_eur).toLocaleString()} €`} />
          <Metric label={t('solar.co2')} value={t('solar.co2Value', { value: Math.round(data.analysis.co2_avoided_kg_year).toLocaleString() })} />
          <ScoreBadge score={data.simulation.potential_score} label={t('solar.score')} help={t('solar.scoreHelp')} />
        </motion.div>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-[var(--ax-ink)]/60">{label}</div>
      <div className="text-lg font-semibold text-[var(--ax-ink)]">{value}</div>
    </div>
  );
}

function ScoreBadge({ score, label, help }: { score: number; label: string; help: string }) {
  const color = score >= 70 ? 'var(--ax-lead)' : score >= 40 ? '#E0A82E' : '#9CA3AF';
  return (
    <div title={help}>
      <div className="text-xs text-[var(--ax-ink)]/60">{label}</div>
      <div className="text-lg font-semibold" style={{ color }}>{score}/100</div>
    </div>
  );
}
```

> Adapter les classes/tokens au design réel (lire un composant voisin, ex. un panneau existant de la fiche lead, pour matcher l'esthétique exacte). Le graphe mensuel (cashflow / monthly) peut être ajouté avec la lib charts déjà installée — réutiliser le composant chart existant plutôt qu'en importer une nouvelle.

- [ ] **Step 2 : Monter dans la fiche lead** — repérer le composant de détail lead (drawer ou page) et insérer `<SolarPanel leadId={lead.id} />` dans la colonne enrichissement.

- [ ] **Step 3 : Vérifier (dev server)** — `cd crm-frontend && bun run dev` (utilisateur), ouvrir une fiche lead, cliquer « Analyser le solaire », vérifier l'affichage. *(Pas de build prod.)*

- [ ] **Step 4 : Commit**

```bash
git add crm-frontend/src/components/leads/SolarPanel.tsx <fichier-fiche-lead-modifié>
git commit -m "feat(solar): SolarPanel on lead detail"
```

---

## Task 16 : Batch + colonnes liste + score

**Files:**
- Create: `crm-frontend/src/components/leads/SolarBatchBar.tsx`
- Modify: la liste leads (sélection + colonnes solaires)

- [ ] **Step 1 : `SolarBatchBar` (lancement + polling)**

```tsx
import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { solarApi } from '../../services/solar-api';

export function SolarBatchBar({ selectedIds, onDone }: { selectedIds: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function start() {
    const { id } = await solarApi.startBatch(selectedIds);
    setJobId(id);
  }

  useEffect(() => {
    if (!jobId) return;
    timer.current = setInterval(async () => {
      const s = await solarApi.batchStatus(jobId);
      setProgress({ completed: s.completed ?? 0, total: s.total ?? selectedIds.length });
      if (s.status === 'completed' || s.status === 'failed') {
        if (timer.current) clearInterval(timer.current);
        setJobId(null);
        onDone();
      }
    }, 2000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [jobId]);

  if (selectedIds.length === 0) return null;
  return (
    <div className="flex items-center gap-3">
      <button onClick={start} disabled={!!jobId}
        className="rounded-lg bg-[var(--ax-lead)] px-3 py-1.5 text-sm text-white disabled:opacity-50">
        {t('solar.analyzeBatch')} ({selectedIds.length})
      </button>
      {progress && <span className="text-sm text-[var(--ax-ink)]/70">{progress.completed}/{progress.total}</span>}
    </div>
  );
}
```

- [ ] **Step 2 : Colonnes solaires dans la liste** — ajouter colonnes triables lisant `lead.enrichedData?.solar` :
  - `solar.power` → `enrichedData.solar.input.peak_kwc`
  - `solar.production` → `enrichedData.solar.analysis.production_kwh_year`
  - `solar.payback` → `enrichedData.solar.simulation.payback_years`
  - `solar.score` → `enrichedData.solar.simulation.potential_score` (rendu via le `ScoreBadge`)

Suivre le mécanisme de colonnes/tri existant de la table leads (lire `CampaignLeadsTable.tsx` ou la table leads en place). Le tri/filtre par score s'appuie sur le backend `GET /leads` si les champs sont dénormalisés (sinon tri client sur la page courante — choisir selon ce qui existe ; si tri serveur souhaité, ajouter les colonnes dénormalisées Prisma + l'indexation, cf. spec §4.3).

- [ ] **Step 3 : Câbler `SolarBatchBar`** dans la barre d'actions de sélection de la liste, `onDone` = refetch React Query de la liste.

- [ ] **Step 4 : Vérifier (dev server)** — sélectionner plusieurs leads, lancer le lot, voir les compteurs progresser et les colonnes se remplir.

- [ ] **Step 5 : Commit**

```bash
git add crm-frontend/src/components/leads/SolarBatchBar.tsx <table-leads-modifiée>
git commit -m "feat(solar): batch bar + solar columns/score in lead list"
```

---

## Task 17 : Settings admin — hypothèses

**Files:**
- Create: `crm-frontend/src/pages/settings/SolarSettings.tsx`
- Modify: page/onglet Settings (monter l'onglet, admin only)

- [ ] **Step 1 : Formulaire**

```tsx
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { solarApi, SolarAssumptions } from '../../services/solar-api';

export default function SolarSettings() {
  const { t } = useTranslation();
  const [a, setA] = useState<SolarAssumptions | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { solarApi.getConfig().then((r) => setA(r.assumptions)); }, []);
  if (!a) return null;

  function setField(key: string, value: number) {
    setA({ ...a, [key]: value }); setSaved(false);
  }
  async function save() { await solarApi.putConfig(a!); setSaved(true); }

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="text-lg font-medium">{t('solar.settings.title')}</h2>
      <NumberField label={t('solar.settings.elecPrice')} value={a['elec_buy_price_eur_kwh'] as number} onChange={(v) => setField('elec_buy_price_eur_kwh', v)} step={0.01} />
      <NumberField label={t('solar.settings.selfConsumption')} value={a['self_consumption_ratio'] as number} onChange={(v) => setField('self_consumption_ratio', v)} step={0.05} />
      <NumberField label={t('solar.settings.horizon')} value={a['horizon_years'] as number} onChange={(v) => setField('horizon_years', v)} step={1} />
      {/* Les barèmes par palier (capex, OA, prime, TVA) : éditeur de tableau — réutiliser un composant de liste éditable existant, sinon JSON éditable contrôlé. */}
      <div className="flex items-center gap-3">
        <button onClick={save} className="rounded-lg bg-[var(--ax-lead)] px-4 py-2 text-white">{t('solar.settings.save')}</button>
        {saved && <span className="text-sm text-[var(--ax-lead)]">{t('solar.settings.saved')}</span>}
      </div>
    </div>
  );
}

function NumberField({ label, value, onChange, step }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block">
      <span className="text-sm text-[var(--ax-ink)]/70">{label}</span>
      <input type="number" step={step ?? 1} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2" />
    </label>
  );
}
```

- [ ] **Step 2 : Monter l'onglet Settings** (admin only — suivre le gating de rôle existant). Les barèmes par palier : implémenter un petit éditeur de lignes `{max_kwc, value}` (ajout/suppression), réutiliser un composant de liste éditable si présent.

- [ ] **Step 3 : Vérifier (dev server)** — modifier une hypothèse, sauvegarder, recharger → valeur persistée ; relancer une analyse → ROI reflète le changement.

- [ ] **Step 4 : Commit**

```bash
git add crm-frontend/src/pages/settings/SolarSettings.tsx <settings-page-modifiée>
git commit -m "feat(solar): admin solar assumptions settings"
```

---

## Self-Review (rempli)

**1. Couverture spec :**
- §3.1 analyze → Task 4 + 6. §3.2 simulate → Task 2/3 + 6. §3.3 estimate → Task 6. §3.4 jobs batch → Task 8 + 12. §3.5 garde-fous → bornes lat/lon (Task 6), erreurs explicites PVGIS/Overpass (Task 4/5), `manual_required` (Task 5/6/15).
- §4.1 proxy/persistance → Task 11/12. §4.2 SolarConfig DB + GET/PUT → Task 9/10. §4.3 enrichedData.solar + colonnes → Task 11 + 16.
- §5 trois surfaces front → Task 15 (fiche), 16 (batch+liste), 17 (settings). i18n → Task 14.
- §6 score → Task 3 (+ ScoreBadge Task 15/16).
- §8 invariants : migration IF NOT EXISTS (Task 9), 4-sources (Task 7), bornes/validation (Task 6), i18n (Task 14), pas de stub (note explicite Task 8).

**2. Placeholders :** le seul pseudo-code (`todo_replace_with_leads_pattern()` Task 8) est explicitement marqué « à remplacer par la copie de `leads_jobs_create_inner`, ne doit pas subsister » — Task 8 dépend de la lecture du vrai code worker, donc volontairement structurel et non livrable en l'état. Tout le reste contient du code complet.

**3. Cohérence des types :** `Assumptions` (Rust) ↔ `DEFAULT_SOLAR_ASSUMPTIONS` (TS) ↔ `SolarAssumptions` (front) : mêmes clés snake_case. `EstimateResponse {input, analysis, simulation}` identique côté Rust / SolarService / `SolarEstimate` front. `potential_score` cohérent partout. `peak_kwc`, `payback_years`, `production_kwh_year` cohérents.

**Notes d'adaptation à lever en exécution (lecture de code requise) :** champ HTTP client de `AppState` ; constructeurs `ApiError` ; `Claims: Clone` ; mécanisme d'application des migrations ; résolution `req.user.workspaceId` ; export de l'instance axios `api.ts` ; mécanisme de colonnes/tri de la table leads ; pattern exact `leads_jobs_*` pour le batch.
