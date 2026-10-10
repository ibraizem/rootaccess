# Chasse directeur de magasin + multi-sources numéro (V2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Couche visuelle CRM = frontend-design à l'exécution.

**Goal:** Pour des GMS, cibler le directeur de magasin (nom via harvester) et collecter ses numéros via une chaîne multi-sources (numéros d'établissement + chaîne nom+ville→annuaire avec garde anti-homonyme), sans BYOK.

**Architecture:** Nouveau module `leads_phone_finder` (helpers purs : extraction tél FR, requête annuaire, garde nom+ville ; + `find_director_phones`). DTO `PhoneHit` + `phones[]` sur la réponse lead. Ajout `rocketreach.co`/`pagesblanches.fr` au fan-out. Câblage dans le bloc premium sync + sweeper. V2 only.

**Tech Stack:** Rust (regex, reqwest via fetch_strategy, WebSearchClient, Redis) ; React/TS (CRM).

**Contraintes :** PAS de git. PAS de `cargo build`/`bun run build` ; `cargo check -p neuro-api`, `cargo test -p neuro-api --bin neuro-api <filtre>`, `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep <zone>` autorisés. Données jamais fabriquées ; numéro non confirmé → flag `confirmed=false`, jamais présenté comme sûr.

**Pré-requis vérifiés (2026-06-02) :**
- `leads_role_harvest::harvest_people_by_role(state, company, domain, role) -> Vec<DecisionMaker>` ; `build_query(company, role) = "\"role\" \"company\""` ; appelé en sync (`leads_shared.rs:1311`) et bulk (`leads_export_sweeper.rs:224`).
- `leads_enrich_sources::external_sources()` = `Vec<ScrapedSource{name, domain, base_confidence}>` (pappers/societe.com/pjpro=pagesjaunes.fr/datalegal).
- `leads_decision_makers::normalize_name(&str) -> String` (lower+déaccent+compact) réutilisable pour la garde.
- `crate::handlers::fetch_strategy::fetch_with_fallback(url, FetchStrategy::aggressive()) -> Result<FetchResult{content,html},_>` (utilisé par les sources scrapées).
- `WebSearchClient::search(&SearchQuery)` ; `SearchResult{title,url,description}`.
- Ville : sync = `maps_data.verified_address` (best-effort) ; bulk = `data.city`.
- `LeadsExtractResponse`/`LeadRowDTO` déjà étendus précédemment (already_in_crm, priority_score, etc.). `ra-api.ts` reflète.

---

## Phase 0 — DTO

### Task 1 : `PhoneHit` + champ `phones`

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`, `crm-frontend/src/services/ra-api.ts`

- [ ] **Step 1: struct `PhoneHit` (leads_shared.rs)**

Après `struct SignalEvidence` (ou près des DTOs leads), ajouter :
```rust
/// Un numéro de téléphone trouvé pour un lead, avec sa provenance.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PhoneHit {
    pub number: String,
    /// google_maps | pagesjaunes | pagesblanches | site
    pub source: String,
    /// etablissement | standard | direct_annuaire
    pub kind: String,
    pub confidence: f32,
    /// `true` si attaché après garde anti-homonyme (nom+ville cohérents).
    pub confirmed: bool,
}
```

- [ ] **Step 2: champ `phones` sur la réponse**

Ajouter à `LeadsExtractResponse` ET `LeadRowDTO` :
```rust
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub phones: Vec<PhoneHit>,
```
Initialiser `phones: Vec::new()` dans les sites de construction de `LeadsExtractResponse` (et lire depuis `data` pour `LeadRowDTO` comme les autres champs : `data.get("phones")` → `Vec<PhoneHit>` via `serde_json::from_value`, sinon `Vec::new()`).

- [ ] **Step 3: utoipa + ra-api**

`leads.rs`/`leads_v2.rs` : ajouter `PhoneHit` au `pub use`. `openapi.rs` : `crate::handlers::leads::PhoneHit` dans `components(schemas(...))`.
`ra-api.ts` : `export interface PhoneHit { number: string; source: string; kind: string; confidence: number; confirmed: boolean }` ; ajouter `phones?: PhoneHit[]` à `LeadExtractData` et au type des rows.

- [ ] **Step 4: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.
Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep "services/ra-api"`
Expected: VIDE.

---

## Phase 1 — Module phone-finder (helpers purs)

### Task 2 : extraction tél FR + requête annuaire + garde anti-homonyme

**Files:** Create `crates/neuro-api/src/handlers/leads_phone_finder.rs` ; Modify `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

`handlers/mod.rs` : `pub mod leads_phone_finder;`.

- [ ] **Step 2: helpers purs + tests**

Create `leads_phone_finder.rs` :
```rust
//! Chasse de numéros pour le directeur de magasin (V2) : extraction tél FR,
//! requêtes annuaire (Pages Blanches / PagesJaunes), garde anti-homonyme.

use crate::handlers::leads_decision_makers::normalize_name;

/// Extrait les numéros de téléphone français d'un texte (formats 0X… et +33…).
pub fn extract_phones_fr(text: &str) -> Vec<String> {
    let re = regex::Regex::new(
        r"(?:(?:\+33|0033)\s?[1-9]|0[1-9])(?:[\s.\-]?\d{2}){4}"
    ).unwrap();
    let mut out: Vec<String> = Vec::new();
    for m in re.find_iter(text) {
        let raw = m.as_str();
        let digits: String = raw.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
        if !out.contains(&digits) {
            out.push(digits);
        }
    }
    out
}

/// Requête annuaire pour un directeur : `"<nom>" <ville>` scopée au site.
pub fn build_annuaire_query(site: &str, name: &str, city: &str) -> String {
    format!("site:{} \"{}\" {}", site, name, city)
}

/// Garde anti-homonyme : un numéro de page annuaire n'est `confirmed` que si
/// le texte contient le nom (tokens normalisés) ET la ville du magasin.
pub fn phone_confirmed(director_name: &str, store_city: &str, page_text: &str) -> bool {
    let page = normalize_name(page_text); // lower+déaccent (réutilise le helper décideurs)
    let name_norm = normalize_name(director_name);
    let name_ok = name_norm
        .split_whitespace()
        .filter(|t| t.len() > 2)
        .all(|t| page.contains(t));
    let city_ok = {
        let c = normalize_name(store_city);
        !c.is_empty() && page.contains(&c)
    };
    name_ok && city_ok
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_fr_phones() {
        let t = "Tel : 04 78 12 34 56 ou +33 6 12 34 56 78. standard 01.69.64.10.72";
        let p = extract_phones_fr(t);
        assert!(p.iter().any(|n| n == "0478123456"));
        assert!(p.iter().any(|n| n == "+33612345678"));
        assert!(p.iter().any(|n| n == "0169641072"));
    }

    #[test]
    fn annuaire_query_scoped() {
        let q = build_annuaire_query("pagesblanches.fr", "Jean Dupont", "Lyon");
        assert!(q.contains("site:pagesblanches.fr") && q.contains("Jean Dupont") && q.contains("Lyon"));
    }

    #[test]
    fn guard_requires_name_and_city() {
        let page = "Jean DUPONT — Lyon 69003 — 04 78 12 34 56";
        assert!(phone_confirmed("Jean Dupont", "Lyon", page));      // nom+ville ok
        assert!(!phone_confirmed("Jean Dupont", "Marseille", page)); // ville KO
        assert!(!phone_confirmed("Paul Martin", "Lyon", page));      // nom KO
    }
}
```

- [ ] **Step 3: tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_phone_finder::tests`
Expected: 3 PASS.

---

## Phase 2 — Orchestration phone-finding

### Task 3 : `find_director_phones` + cache

**Files:** Modify `crates/neuro-api/src/handlers/leads_phone_finder.rs`

- [ ] **Step 1: clé cache + orchestration**

Ajouter :
```rust
use crate::handlers::leads_shared::PhoneHit;
use crate::handlers::fetch_strategy::fetch_with_fallback;
use crate::models::AppState;
use neuro_lib::scrape_pipeline::FetchStrategy;
use neuro_lib::web_search::SearchQuery;
use std::sync::Arc;
use tracing::warn;

const ANNUAIRE_TTL_SECS: usize = 30 * 24 * 3600;
const ANNUAIRE_SITES: &[&str] = &["pagesblanches.fr", "pagesjaunes.fr"];

fn annuaire_cache_key(name: &str, city: &str) -> String {
    format!("annuaire:{}:{}", normalize_name(name), normalize_name(city))
}

/// Cherche les numéros du directeur via les annuaires (nom+ville), avec garde
/// anti-homonyme. Best-effort (erreurs tolérées → vecteur vide/partiel).
pub async fn find_director_phones(state: &Arc<AppState>, name: &str, city: &str) -> Vec<PhoneHit> {
    if name.trim().is_empty() || city.trim().is_empty() { return Vec::new(); }
    let key = annuaire_cache_key(name, city);
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<Vec<PhoneHit>>(&raw) { return v; }
        }
    }
    let mut hits: Vec<PhoneHit> = Vec::new();
    for site in ANNUAIRE_SITES {
        let sq = SearchQuery {
            query: build_annuaire_query(site, name, city),
            location: None, count: 3, time_range: None, language: Some("fr".to_string()),
        };
        let results = match state.search_client.search(&sq).await { Ok(r) => r, Err(_) => continue };
        for r in results.into_iter().take(2) {
            if !r.url.contains(site) { continue; }
            let page = match fetch_with_fallback(&r.url, FetchStrategy::aggressive()).await {
                Ok(p) => p, Err(_) => continue,
            };
            let text = if page.content.is_empty() { r.description.clone() } else { page.content.clone() };
            let confirmed = phone_confirmed(name, city, &text);
            for number in extract_phones_fr(&text) {
                if hits.iter().any(|h| h.number == number) { continue; }
                hits.push(PhoneHit {
                    number,
                    source: (*site).to_string(),
                    kind: "direct_annuaire".to_string(),
                    confidence: if confirmed { 0.7 } else { 0.3 },
                    confirmed,
                });
            }
        }
    }
    if let Ok(json) = serde_json::to_string(&hits) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX").arg(&key).arg(ANNUAIRE_TTL_SECS).arg(json).query_async(&mut conn).await;
        if let Err(e) = res { warn!("annuaire: SETEX KO ({}): {}", key, e); }
    }
    hits
}
```

- [ ] **Step 2: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile (warning never-used jusqu'au câblage toléré).

---

## Phase 3 — Sources & rôle magasin

### Task 4 : ajouter rocketreach + pages blanches + rôles magasin

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich_sources.rs`

- [ ] **Step 1: ajouter rocketreach.co (teaser nom/titre)**

Dans `external_sources()`, ajouter :
```rust
        Box::new(ScrapedSource { name: "rocketreach", domain: "rocketreach.co", base_confidence: 0.6 }),
```
(Le `parse_company_page` existant via `LeadExtractor` en tire ce qu'il peut — nom/contacts présents dans le teaser. Le numéro gated n'est PAS extrait : c'est attendu, documenté dans le spec.)

> Note : pas de `deterministic_url` pour rocketreach → il passe par le chemin recherche `site:rocketreach.co "<nom_entreprise>"`. Confiance basse (0.6) car teaser.

- [ ] **Step 2: rôles magasin dans le harvest (leads_role_harvest.rs)**

Le harvester reçoit déjà un `role`. Côté appelant (Task 5), on passera les rôles magasin. Pas de modif structurelle ici ; vérifier que `build_query` gère bien un rôle multi-mots (il met des guillemets → OK).

- [ ] **Step 2b: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 4 — Câblage V2

### Task 5 : sync (`leads_extract_inner`) — collecte numéros + chaîne directeur

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: déclarer l'accumulateur + collecter les numéros établissement**

Avant le bloc scoring (près de `resp_priority`), ajouter `let mut resp_phones: Vec<crate::handlers::leads_shared::PhoneHit> = Vec::new();`.
Dans le bloc premium, après l'enrichissement A : si `maps_data.verified_phone` présent, push :
```rust
                    if let Some(gm) = &maps_data {
                        if let Some(p) = gm.verified_phone.as_ref().filter(|s| !s.is_empty()) {
                            resp_phones.push(crate::handlers::leads_shared::PhoneHit {
                                number: p.clone(), source: "google_maps".into(),
                                kind: "etablissement".into(), confidence: 0.8, confirmed: true,
                            });
                        }
                    }
```

- [ ] **Step 2: chaîne directeur (après harvest décideurs, Cluster C/role-harvest)**

Là où `target_roles` est harvesté (≈1311), pour le 1er décideur trouvé avec un nom, dériver la ville (depuis `maps_data.verified_address` — best-effort : dernier segment/ville ; sinon `req`/None) et appeler :
```rust
                    if let Some(dm) = llm_dms.first() {
                        let city = maps_data.as_ref()
                            .and_then(|gm| gm.verified_address.clone())
                            .unwrap_or_default();
                        if !dm.name.trim().is_empty() && !city.is_empty() {
                            let dphones = crate::handlers::leads_phone_finder::find_director_phones(&state, &dm.name, &city).await;
                            resp_phones.extend(dphones);
                        }
                    }
```
(Adapter `llm_dms` au nom réel de la variable des décideurs harvestés dans ce scope.)

- [ ] **Step 3: attacher à la réponse**

Dans la construction de `resp`, mettre `phones: resp_phones,`.

- [ ] **Step 4: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

### Task 6 : bulk (sweeper) — parité

**Files:** Modify `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: collecte + chaîne dans la branche premium**

Après le harvest décideurs (≈224), si un décideur a un nom et `data.city` présent : `find_director_phones(state, name, city)`. Collecter aussi le numéro établissement depuis `data` (Maps) si présent. Injecter dans le `merge_patch` :
```rust
                "phones": serde_json::to_value(&phones_vec).unwrap_or(serde_json::Value::Null),
```
où `phones_vec: Vec<PhoneHit>` agrège établissement + annuaire (mêmes règles que sync). `city` = `data.get("city")`.

- [ ] **Step 2: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 5 — Frontend CRM

### Task 7 : rendu des numéros (provenance + confiance)

**Files:** Modify `crm-frontend/src/components/allax/result/ContactsBlock.tsx` (ou un nouveau `PhonesBlock.tsx`), `LeadResultCard.tsx`, i18n

- [ ] **Step 1: type + rendu**

Le type `PhoneHit` est dans `ra-api.ts` (Task 1). Dans `LeadResultCard` (ou un `PhonesBlock`), si `data.phones?.length`, afficher une section « Téléphones » : par numéro → le numéro + badge `source` + badge `kind` (établissement/standard/annuaire) + pastille confiance ; si `confirmed === false` → libellé gris « non confirmé ». Réutiliser `Badge`/styles existants. FR. AUCUN texte en dur.

- [ ] **Step 2: i18n FR**

Sous `products.lead_generation`, ajouter :
```json
"phones": { "title": "Téléphones", "unconfirmed": "non confirmé",
  "kind": { "etablissement": "Établissement", "standard": "Standard", "direct_annuaire": "Annuaire" } }
```

- [ ] **Step 3: Vérifier**

Run: `cd crm-frontend && bunx tsc --noEmit 2>&1 | grep -E "components/allax|services/ra-api"`
Expected: VIDE.

---

## Phase 6 — Vérification

### Task 8 : revue

- [ ] **Step 1: compile + tests**

Run: `cargo check -p neuro-api`
Expected: 0 erreur, pas de dead-code sur `leads_phone_finder`.
Run: `cargo test -p neuro-api --bin neuro-api leads_phone_finder`
Expected: 3 PASS.

- [ ] **Step 2: checklist**

- [ ] `phones[]` exposé (DTO + utoipa + ra-api + rendu CRM).
- [ ] Garde anti-homonyme : `confirmed=false` si nom OU ville ne matchent pas → jamais présenté comme sûr.
- [ ] Tous les numéros gardés avec provenance (pas d'écrasement).
- [ ] rocketreach = nom/titre seulement (numéro gated, documenté).
- [ ] sync == async (phone-finding dans extract ET sweeper).
- [ ] [[linkedin-no-direct-scraping]] respecté ; pas de fuite tech UI.
- [ ] RGPD Pages Blanches = assumé (provenance + confirmed exposés au client).

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 rôle magasin → Task 4/5 ; §5 sources (rocketreach/pagesblanches) → Tasks 3-4 ; §6 pipeline (collecte + chaîne + garde) → Tasks 2-3,5-6 ; §7 DTO PhoneHit → Task 1 ; §8 câblage sync+bulk → Tasks 5-6 ; §9 surface → Tasks 1,7 ; §10 tests → Tasks 2,8 ; §11 invariants → Task 8.
- **Placeholders :** code Rust déterministe fourni verbatim (regex tél, garde, find_director_phones) ; rendu CRM spécifié par champs (frontend-design produit le JSX).
- **Cohérence des types :** `PhoneHit` (Task 1) consommé par `find_director_phones` (Task 3), le câblage (Tasks 5-6), le frontend (Task 7) ; `phone_confirmed`/`extract_phones_fr`/`build_annuaire_query` (Task 2) utilisés Task 3 ; `normalize_name` réutilisé de `leads_decision_makers`.
- **À valider à l'exécution :** nom réel de la variable décideurs dans le scope sync (`llm_dms`) ; dérivation ville depuis `verified_address` (best-effort, sinon skip la chaîne) ; sites de construction `LeadsExtractResponse` pour `phones: Vec::new()` ; `pagesblanches.fr` anti-bot peut renvoyer peu (couverture partielle assumée).
```
