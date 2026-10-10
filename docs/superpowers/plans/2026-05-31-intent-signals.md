# Signaux d'intention datés (Allax Lead V2) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Détecter des signaux d'intention réels et datés (funding, acquisition, embauche, expansion) via fan-out de recherche web + classification LLM, les exposer avec leur récence, et booster `intent_score` selon la fraîcheur — en V2 premium.

**Architecture:** Module `leads_intent` (helpers purs récence/boost/requêtes + orchestration `detect_timed_signals`) appuyé sur `WebSearchClient` (ra-pilot→DDG) et une fonction de classification LLM `scoring::classify_timed_signals` (réutilise le backend de scoring). Cache Redis `intent:{domain}` TTL 7j. Boost déterministe post-scoring sur `intent_score`. Gating V2, parité sync/async.

**Tech Stack:** Rust (chrono, serde, async), `WebSearchClient`, backend LLM scoring, Redis ; frontend React/TS + i18next.

**Contrainte builds ([[no-builds]]) :** pas de `cargo build`/`run`/`bun run build` ; `cargo check`, `cargo test -p <crate>`, `bunx tsc --noEmit` autorisés. Pas de git → ignorer les steps commit.

**Pré-requis vérifiés (session 2026-05-31) :**
- `LeadSignals` (`leads_shared.rs:319`) : `tech_stack`, `is_hiring`, `social_links`, `intent_score: Option<f32>`, `industry_fit_score`, `size_fit_score`, `intent_signals: Vec<String>`, `signals_evidence: Vec<SignalEvidence>`. `signals.intent_score` posé à `leads_shared.rs:1240`.
- `scoring::IntentSignal` (enum serde rename : funding/acquisition/hiring/expanding/replatforming/partnership/media_buzz/other). `generate_via_backend(backend, prompt, max_tokens) -> Result<String>` (privé à `scoring`). `resolve_local_or_cerebras(state, None) -> Result<LlmBackend, BackendResolutionError>`.
- `WebSearchClient::search(&self, &SearchQuery) -> Result<Vec<SearchResult>, String>` ; `SearchQuery { query: String, location: Option<String>, count: u8, time_range: Option<String>, language: Option<String> }` ; `SearchResult { title, url, description }`.
- Redis : idiome `redis::cmd("SETEX")...` + `conn.get` (cf. `leads_enrich`). `chrono` dep dispo.

---

## Carte des fichiers

**Créés :** `crates/neuro-api/src/handlers/leads_intent.rs` (helpers purs + `detect_timed_signals` + cache).
**Modifiés :** `handlers/mod.rs` ; `handlers/leads_shared.rs` (DTOs `TimedSignal`/`Recency` + champs `LeadSignals` + câblage + boost) ; `scoring/mod.rs` (`classify_timed_signals` + `ClassifiedSignal`) ; `scoring/prompts.rs` (prompt) ; `leads_export_sweeper.rs` (parité async) ; `openapi.rs` ; frontend (`LeadResultBody.tsx`, `i18n/locales/{fr,en}.json`, `pages/products/LeadGeneration.tsx`).

---

## Phase 1 — DTOs + helpers purs

### Task 1 : DTOs `Recency` + `TimedSignal` + champs `LeadSignals`

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter les DTOs après `SignalEvidence`**

```rust
/// Récence d'un signal d'intention daté.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Recency { Hot, Warm, Aging, RecentUnknown, Cold }

/// Signal d'intention daté, issu du fan-out de recherche (v2 premium).
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct TimedSignal {
    /// Type de signal (taxonomie IntentSignal, stringifiée) : funding|acquisition|hiring|…
    pub signal: String,
    pub snippet: String,
    pub source_url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    pub recency: Recency,
}
```

- [ ] **Step 2: Étendre `LeadSignals`**

Ajouter à la struct `LeadSignals` :

```rust
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub timed_signals: Vec<TimedSignal>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signal_freshness: Option<Recency>,
```

- [ ] **Step 3: Compléter les initialisations de `LeadSignals`**

Trouver les constructions `LeadSignals { ... }` (`grep -n "LeadSignals {" leads_shared.rs`) et ajouter `timed_signals: Vec::new(), signal_freshness: None,`.

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

---

### Task 2 : Helpers purs (récence + boost + requêtes)

**Files:** Create `crates/neuro-api/src/handlers/leads_intent.rs` ; Modify `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Dans `handlers/mod.rs`, ajouter `pub mod leads_intent;`.

- [ ] **Step 2: Écrire les helpers purs + tests**

Create `crates/neuro-api/src/handlers/leads_intent.rs` :

```rust
//! Signaux d'intention datés (V2) : fan-out recherche + classification LLM,
//! mapping récence, boost de fraîcheur sur l'intent_score.

use crate::handlers::leads_shared::{Recency, TimedSignal};
use chrono::NaiveDate;

/// Signaux à forte valeur qui déclenchent un boost de fraîcheur.
const HIGH_VALUE: &[&str] = &["funding", "acquisition", "hiring", "expanding"];

/// Mappe une date ISO (`YYYY-MM-DD`) vers une récence, relative à `now`.
pub fn recency_from_date(date: &str, now: NaiveDate) -> Recency {
    match NaiveDate::parse_from_str(date.get(0..10).unwrap_or(date), "%Y-%m-%d") {
        Ok(d) => {
            let days = (now - d).num_days();
            if days < 0 { Recency::RecentUnknown }       // date future improbable
            else if days < 30 { Recency::Hot }
            else if days < 90 { Recency::Warm }
            else if days < 180 { Recency::Aging }
            else { Recency::Cold }
        }
        Err(_) => Recency::RecentUnknown,
    }
}

/// Boost associé à une récence (pour un signal à forte valeur).
fn recency_boost(r: Recency) -> f32 {
    match r {
        Recency::Hot => 0.20,
        Recency::Warm => 0.10,
        Recency::Aging => 0.05,
        Recency::RecentUnknown => 0.05,
        Recency::Cold => 0.0,
    }
}

/// Rang de récence pour départager (plus grand = plus frais).
fn recency_rank(r: Recency) -> u8 {
    match r { Recency::Hot => 4, Recency::Warm => 3, Recency::Aging => 2, Recency::RecentUnknown => 1, Recency::Cold => 0 }
}

/// Calcule le boost de fraîcheur + la récence déclencheuse parmi les signaux à
/// forte valeur. Boost borné à 0.20.
pub fn freshness_boost(signals: &[TimedSignal]) -> (f32, Option<Recency>) {
    let mut best: Option<Recency> = None;
    for s in signals {
        if HIGH_VALUE.contains(&s.signal.as_str()) {
            if best.map(|b| recency_rank(s.recency) > recency_rank(b)).unwrap_or(true) {
                best = Some(s.recency);
            }
        }
    }
    match best {
        Some(r) => (recency_boost(r).min(0.20), Some(r)),
        None => (0.0, None),
    }
}

/// Construit les requêtes de fan-out pour une entreprise (cap 2).
pub fn build_queries(company: &str) -> Vec<String> {
    let c = company.trim();
    vec![
        format!("\"{}\" (levée de fonds OR acquisition OR ouverture OR partenariat OR nomination)", c),
        format!("(site:hellowork.com OR site:welcometothejungle.com) \"{}\"", c),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::handlers::leads_shared::TimedSignal;

    fn sig(signal: &str, recency: Recency) -> TimedSignal {
        TimedSignal { signal: signal.into(), snippet: "x".into(), source_url: "u".into(), date: None, recency }
    }

    #[test]
    fn recency_buckets() {
        let now = NaiveDate::from_ymd_opt(2026, 5, 31).unwrap();
        assert_eq!(recency_from_date("2026-05-20", now), Recency::Hot);
        assert_eq!(recency_from_date("2026-04-01", now), Recency::Warm);
        assert_eq!(recency_from_date("2026-01-15", now), Recency::Aging);
        assert_eq!(recency_from_date("2024-01-01", now), Recency::Cold);
        assert_eq!(recency_from_date("pas-une-date", now), Recency::RecentUnknown);
    }

    #[test]
    fn boost_picks_best_high_value() {
        let signals = vec![sig("media_buzz", Recency::Hot), sig("funding", Recency::Warm), sig("hiring", Recency::Aging)];
        let (boost, r) = freshness_boost(&signals);
        assert!((boost - 0.10).abs() < f32::EPSILON); // funding Warm gagne (media_buzz non high-value)
        assert_eq!(r, Some(Recency::Warm));
    }

    #[test]
    fn boost_zero_without_high_value() {
        let signals = vec![sig("media_buzz", Recency::Hot), sig("partnership", Recency::Hot)];
        assert_eq!(freshness_boost(&signals), (0.0, None));
    }

    #[test]
    fn queries_contain_company_and_axes() {
        let q = build_queries("Acme SAS");
        assert_eq!(q.len(), 2);
        assert!(q[0].contains("Acme SAS") && q[0].contains("levée de fonds"));
        assert!(q[1].contains("hellowork.com") && q[1].contains("welcometothejungle.com"));
    }
}
```

- [ ] **Step 3: Lancer les tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_intent::tests`
Expected: 4 PASS.

---

## Phase 2 — Classification LLM

### Task 3 : `scoring::classify_timed_signals`

**Files:** Modify `crates/neuro-api/src/scoring/mod.rs`, `crates/neuro-api/src/scoring/prompts.rs`

- [ ] **Step 1: Ajouter le prompt**

Dans `scoring/prompts.rs`, ajouter une fonction :

```rust
/// Prompt de classification de snippets de recherche en signaux d'intention datés.
pub fn timed_signals_prompt(company: &str, snippets: &str) -> String {
    format!(
        "Tu analyses des résultats de recherche web sur l'entreprise \"{company}\".\n\
         Identifie UNIQUEMENT les signaux d'intention commerciale réels et récents.\n\
         Catégories autorisées: funding, acquisition, hiring, expanding, replatforming, partnership, media_buzz, other.\n\
         Pour chaque signal pertinent, renvoie un objet JSON: \
         {{\"signal\": <catégorie>, \"snippet\": <extrait <=200 char>, \"source_url\": <url>, \"date\": <YYYY-MM-DD ou null>}}.\n\
         Ignore les résultats hors sujet (autre entreprise homonyme).\n\
         Réponds STRICTEMENT par un tableau JSON (vide si aucun signal).\n\n\
         Résultats:\n{snippets}\n\nJSON:"
    )
}
```

- [ ] **Step 2: Ajouter `ClassifiedSignal` + `classify_timed_signals` (mod.rs)**

Dans `scoring/mod.rs` :

```rust
/// Signal classé par le LLM depuis des snippets de recherche.
#[derive(Debug, Clone, serde::Deserialize)]
pub struct ClassifiedSignal {
    pub signal: String,
    pub snippet: String,
    #[serde(default)]
    pub source_url: String,
    #[serde(default)]
    pub date: Option<String>,
}

/// Classe des snippets de recherche en signaux d'intention. `snippets` =
/// concaténation `titre | description | url` par ligne. Renvoie `[]` si backend
/// indisponible ou parse KO (jamais d'erreur fatale — signal best-effort).
pub async fn classify_timed_signals(
    state: &Arc<AppState>,
    company: &str,
    snippets: &str,
) -> Vec<ClassifiedSignal> {
    let backend = match crate::llm_slots::resolve_local_or_cerebras(state, None) {
        Ok(b) => b,
        Err(_) => return Vec::new(),
    };
    let prompt = crate::scoring::prompts::timed_signals_prompt(company, snippets);
    let raw = match generate_via_backend(&backend, &prompt, 512).await {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    // Extraire le 1er tableau JSON de la réponse.
    let parsed = raw.find('[').and_then(|start| raw.rfind(']').map(|end| &raw[start..=end]))
        .and_then(|j| serde_json::from_str::<Vec<ClassifiedSignal>>(j).ok());
    parsed.unwrap_or_default()
}
```

> Vérifier que `score_lead_inner`/`generate_via_backend` sont dans le même module (`scoring/mod.rs`) — `classify_timed_signals` doit pouvoir appeler `generate_via_backend` (privé au module). Si `prompts` n'est pas déjà `pub mod` dans mod.rs, ajuster le chemin.

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (warning "never used" sur `classify_timed_signals` toléré jusqu'à Task 4).

---

## Phase 3 — Orchestration + cache

### Task 4 : `detect_timed_signals` + cache Redis

**Files:** Modify `crates/neuro-api/src/handlers/leads_intent.rs`

- [ ] **Step 1: Écrire le test de clé cache (échoue)**

Ajouter dans `mod tests` :

```rust
    #[test]
    fn intent_cache_key_namespaced() {
        assert_eq!(intent_cache_key("acme.fr"), "intent:acme.fr");
    }
```

- [ ] **Step 2: Implémenter clé + orchestration**

Ajouter au module :

```rust
use crate::models::AppState;
use neuro_lib::web_search::SearchQuery;
use std::sync::Arc;
use tracing::warn;

const INTENT_TTL_SECS: usize = 7 * 24 * 3600;

fn intent_cache_key(domain: &str) -> String { format!("intent:{}", domain) }

/// Détecte les signaux d'intention datés d'une entreprise (caché 7j).
pub async fn detect_timed_signals(state: &Arc<AppState>, company: &str, domain: &str) -> Vec<TimedSignal> {
    let key = intent_cache_key(domain);
    // Cache
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<Vec<TimedSignal>>(&raw) { return v; }
        }
    }
    // Fan-out recherche
    let mut snippets = String::new();
    for q in build_queries(company) {
        let sq = SearchQuery { query: q, location: None, count: 5, time_range: Some("year".to_string()), language: Some("fr".to_string()) };
        if let Ok(results) = state.search_client.search(&sq).await {
            for r in results.into_iter().take(5) {
                snippets.push_str(&format!("{} | {} | {}\n", r.title, r.description, r.url));
            }
        }
    }
    if snippets.trim().is_empty() { return Vec::new(); }

    // Classification LLM
    let classified = crate::scoring::classify_timed_signals(state, company, &snippets).await;
    let now = chrono::Utc::now().date_naive();
    let signals: Vec<TimedSignal> = classified.into_iter().map(|c| {
        let recency = match &c.date {
            Some(d) if !d.is_empty() && d != "null" => recency_from_date(d, now),
            _ => Recency::RecentUnknown,
        };
        TimedSignal { signal: c.signal, snippet: c.snippet, source_url: c.source_url, date: c.date.filter(|d| d != "null" && !d.is_empty()), recency }
    }).collect();

    // Écriture cache (best-effort)
    if let Ok(json) = serde_json::to_string(&signals) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX").arg(&key).arg(INTENT_TTL_SECS).arg(json).query_async(&mut conn).await;
        if let Err(e) = res { warn!("intent: SETEX KO ({}): {}", key, e); }
    }
    signals
}
```

- [ ] **Step 3: Vérifier le test de clé + compilation**

Run: `cargo test -p neuro-api --bin neuro-api leads_intent::tests::intent_cache_key_namespaced`
Expected: PASS.

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 4 — Câblage V2

### Task 5 : Brancher dans `leads_extract_inner` (sync) + boost

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Appeler la détection + appliquer le boost (bloc premium)**

Dans le bloc `if config.is_premium`, APRÈS la résolution décideurs (Cluster C) et la vérif emails (Cluster B), insérer :

```rust
                // ── Signaux d'intention datés (Cluster D) ──
                {
                    let cn = company.name.clone().unwrap_or_else(|| req.domain.clone());
                    let timed = crate::handlers::leads_intent::detect_timed_signals(&state, &cn, &req.domain).await;
                    let (boost, freshness) = crate::handlers::leads_intent::freshness_boost(&timed);
                    if let Some(base) = signals.intent_score {
                        signals.intent_score = Some((base + boost).min(1.0));
                    }
                    signals.signal_freshness = freshness;
                    signals.timed_signals = timed;
                }
```

> `signals` est `mut` (il est muté juste au-dessus par le scoring, ex `signals.intent_score = Some(...)`). Placer ce bloc à l'intérieur du `match scoring_result { Ok(score) => { ... if config.is_premium { ... } } }`, après les clusters B/C, là où `signals` et `company` sont en scope.

- [ ] **Step 2: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (warnings dead-code des Tasks 2-4 résorbés).

---

### Task 6 : Parité async (sweeper)

**Files:** Modify `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: Détecter + booster côté async**

Dans `scan_and_score`, branche `is_premium`, après le scoring : calculer les signaux datés et le boost, puis les injecter dans le `merge_patch`. La variable société = `data.get("legal_name").or(data.get("name"))`, domaine = `source_url`.

```rust
            // Cluster D — signaux datés (async, parité)
            let company_for_intent = data.get("legal_name").or_else(|| data.get("name")).and_then(|v| v.as_str()).unwrap_or(&source_url).to_string();
            let timed = crate::handlers::leads_intent::detect_timed_signals(state, &company_for_intent, &source_url).await;
            let (intent_boost, freshness) = crate::handlers::leads_intent::freshness_boost(&timed);
            let boosted_intent = (result.intent_score + intent_boost).min(1.0);
```

Dans le `serde_json::json!` du `merge_patch` (premium ET dans la partie commune si `intent_score` y est posé), utiliser `boosted_intent` au lieu de `result.intent_score` pour la clé `intent_score`, et ajouter :

```rust
                "timed_signals": serde_json::to_value(&timed).unwrap_or(serde_json::Value::Null),
                "signal_freshness": serde_json::to_value(&freshness).unwrap_or(serde_json::Value::Null),
```

> Vérifier où `intent_score` est écrit dans le merge_patch async actuel (V1 ET V2). Le boost ne doit s'appliquer qu'en premium : pour V1, garder `result.intent_score`. Structurer : `let final_intent = if is_premium { boosted_intent } else { result.intent_score };` et n'exécuter `detect_timed_signals` que si `is_premium`.

- [ ] **Step 2: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 5 — Surface publique

### Task 7 : OpenAPI

**Files:** Modify `crates/neuro-api/src/openapi.rs`, `crates/neuro-api/src/handlers/{leads,leads_v2}.rs`

- [ ] **Step 1: Ré-exporter + enregistrer les schémas**

Dans `leads.rs` et `leads_v2.rs`, ajouter `Recency, TimedSignal` au `pub use crate::handlers::leads_shared::{...}`.
Dans `openapi.rs`, `components(schemas(...))`, ajouter :
```rust
        crate::handlers::leads::TimedSignal,
        crate::handlers::leads::Recency,
```

- [ ] **Step 2: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

### Task 8 : Frontend signaux datés + i18n

**Files:** Modify `frontend/src/components/products/LeadResultBody.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Types TS**

Dans `LeadResultBody.tsx`, ajouter :
```typescript
export interface TimedSignal {
    signal: string;
    snippet: string;
    source_url: string;
    date?: string;
    recency: 'hot' | 'warm' | 'aging' | 'recent_unknown' | 'cold';
}
```
Étendre `LeadSignals` : `timed_signals?: TimedSignal[]; signal_freshness?: 'hot'|'warm'|'aging'|'recent_unknown'|'cold';`

- [ ] **Step 2: Rendu**

Si `signals.timed_signals?.length`, afficher une section "Signaux récents" : par signal, un badge type (`t('products.lead_generation.intent.types.<signal>')`) + une pastille de récence colorée (`hot`=rouge vif, `warm`=ambre, `aging`=gris, autres=neutre) avec libellé `t('products.lead_generation.intent.recency.<recency>')` + lien `source_url`. Réutiliser le style des badges existants. Aucun texte en dur.

- [ ] **Step 3: i18n FR**

Sous `products.lead_generation` :
```json
"intent": {
  "section": "Signaux récents",
  "types": { "funding": "Levée de fonds", "acquisition": "Acquisition", "hiring": "Recrutement", "expanding": "Expansion", "replatforming": "Refonte tech", "partnership": "Partenariat", "media_buzz": "Presse", "other": "Autre" },
  "recency": { "hot": "Très récent", "warm": "Récent", "aging": "Il y a quelques mois", "recent_unknown": "Récent", "cold": "Ancien" }
}
```

- [ ] **Step 4: i18n EN (miroir)**

```json
"intent": {
  "section": "Recent signals",
  "types": { "funding": "Funding round", "acquisition": "Acquisition", "hiring": "Hiring", "expanding": "Expansion", "replatforming": "Re-platforming", "partnership": "Partnership", "media_buzz": "Press", "other": "Other" },
  "recency": { "hot": "Very recent", "warm": "Recent", "aging": "A few months ago", "recent_unknown": "Recent", "cold": "Old" }
}
```
Insérer dans le bloc ACTIF. Valider JSON.

- [ ] **Step 5: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur. JSON FR/EN valides.

---

### Task 9 : Page produit — argument timing

**Files:** Modify `frontend/src/pages/products/LeadGeneration.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Section "sachez quand appeler"**

Ajouter une section (ton directeurs commerciaux), via `t('products.lead_generation.timing_section.*')`, pattern cohérent, sans fuite tech.

- [ ] **Step 2: i18n FR + EN**

FR :
```json
"timing_section": {
  "section": "TIMING",
  "title": "Sachez quand appeler",
  "description": "On détecte les signaux récents — levées de fonds, recrutements, expansions — et on remonte en priorité les entreprises au bon moment. Vos commerciaux appellent quand le besoin est chaud, pas au hasard."
}
```
EN miroir :
```json
"timing_section": {
  "section": "TIMING",
  "title": "Know when to call",
  "description": "We detect recent signals — funding rounds, hiring, expansions — and surface the companies that are ready right now. Your reps call when the need is hot, not at random."
}
```

- [ ] **Step 3: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 6 — Vérification finale

### Task 10 : Revue de cohérence

- [ ] **Step 1: Compilation**

Run: `cargo check -p neuro-api`
Expected: 0 erreur, pas de warning dead-code sur `leads_intent`/`classify_timed_signals`.

- [ ] **Step 2: Tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_intent`
Expected: tous PASS (5 : 4 helpers + clé cache).

- [ ] **Step 3: Checklist invariants**

- [ ] V2 only : détection + boost dans le bloc `is_premium` (sync) ET conditionné `is_premium` (async).
- [ ] sync == async : `detect_timed_signals` + boost dans les deux.
- [ ] 4 lieux frontend : type TS + rendu `LeadResultBody` + i18n FR + EN.
- [ ] Jamais de drop : signaux + evidence (snippet/source_url) exposés ; backend LLM KO → `[]` sans planter.
- [ ] Cache TTL 7j (court, assumé) ; erreurs Redis tolérées.
- [ ] Boost borné (cap 0.20, `.min(1.0)`) ; seuls funding/acquisition/hiring/expanding boostent.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 détection → Tasks 2-4 ; §5 modèle récence/TimedSignal → Tasks 1-2 ; §6 boost → Task 2 (`freshness_boost`) + Task 5 (application) ; §7 cache 7j → Task 4 ; §8 câblage sync+async → Tasks 5-6 ; §9 surface publique → Tasks 7-9 ; §10 tests → Tasks 2,4,10 ; §11 invariants → Task 10.
- **Placeholders :** aucun bloc vide. Task 6 décrit l'intégration JSON (forme dépendante du json! existant) avec valeurs exactes.
- **Cohérence des types :** `Recency`/`TimedSignal` (Task 1) utilisés par `leads_intent` (Tasks 2,4) et le frontend (Task 8) ; `ClassifiedSignal`/`classify_timed_signals` (Task 3) consommés par `detect_timed_signals` (Task 4) ; `freshness_boost`/`recency_from_date`/`build_queries` (Task 2) utilisés Task 4-5 ; `signals.intent_score`/`signals.timed_signals`/`signals.signal_freshness` cohérents Task 1↔5.
- **À valider à l'exécution (signalé inline) :** `prompts` accessible depuis `scoring/mod.rs` ; emplacement de `signals` mut dans le bloc premium ; où `intent_score` est écrit dans le merge_patch async (V1 vs V2) ; `chrono::Utc::now().date_naive()` dispo (chrono est dep).
```
