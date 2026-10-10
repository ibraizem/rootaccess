# Dédup CRM + priorisation ICP (Allax Lead V2) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dédoublonner les leads contre le CRM du client (flag `already_in_crm`, non-facturation) et exposer un `priority_score` composite qui agrège A→D pour trier les résultats — en V2 premium.

**Architecture:** Endpoint NestJS `POST /leads/allax-ingest/check` (HMAC, Prisma) côté `crm-backend` ; côté RA, `crm_webhook::check_existing_in_crm` (HTTP HMAC) + module `leads_crm_dedup` (cache Redis + tolérance panne + helpers `priority_score`/`contactability`). Câblage V2 sync + async, billing étendu, tri du drill par `priority_score`. Dédup gracieuse si pas de CRM.

**Tech Stack:** Rust (reqwest+hmac via `crm_webhook`, Redis, serde) ; NestJS/Prisma (`crm-backend`) ; frontend React/TS + i18next.

**Contrainte builds ([[no-builds]]) :** pas de `cargo build`/`run`/`bun run build` ; `cargo check`, `cargo test -p <crate>`, `bunx tsc --noEmit`, et côté CRM `cd crm-backend && bunx tsc --noEmit` (type-check, pas de build/nest start) autorisés. Pas de git → ignorer les steps commit.

**Pré-requis vérifiés (session 2026-06-01) :**
- `neuro_lib::crm_webhook` : `push_to_crm(...)`, env `ALLAX_CRM_WEBHOOK_URL` (= URL ingest `.../leads/allax-ingest`) + `ALLAX_CRM_WEBHOOK_SECRET` ; HMAC-SHA256 sur le body JSON, header `X-Allax-Signature: sha256=<hex>` ; `reqwest::Client`. URL absente → no-op.
- NestJS ingest : `@Controller('leads/allax-ingest')`, `@Post()` `ingest(...)`, vérif HMAC avec `ALLAX_WEBHOOK_SECRET` (valeur partagée avec le secret Rust), `rawBody = JSON.stringify(body)`, `expected = createHmac('sha256', secret).update(rawBody).digest('hex')`, `provided = signature.replace(/^sha256=/, '')`, `timingSafeEqual`. Scope org dérivé du `workspace_id` du body (PrismaService).
- `LeadsExtractResponse` (`leads_shared.rs`) + `LeadRowDTO` (`:453`). Drill `leads_jobs_drill_inner` (`:1623`), `ORDER BY created_at DESC` (`:1655`). `billable_contacts(contacts: &[LeadContact]) -> usize` (`leads_enrich.rs:298`). Cost extract calculé via `billable_contacts` (Cluster B).
- `claims.organization_id` dispo dans `leads_extract_inner`. `state.redis_conn` + idiome SETEX/GET.

---

## Carte des fichiers

**Créés :** `crates/neuro-api/src/handlers/leads_crm_dedup.rs` (helpers priorité + dédup) ; (NestJS) méthode ajoutée au controller existant.
**Modifiés :** `crates/neuro-lib/src/crm_webhook.rs` (`check_existing_in_crm`) ; `handlers/mod.rs` ; `handlers/leads_shared.rs` (DTOs + câblage sync + drill ORDER BY) ; `leads_export_sweeper.rs` (async) ; `crm-backend/src/leads/allax-ingest.controller.ts` (+ dto) ; `openapi.rs` ; frontend (`LeadResultBody.tsx`, `i18n`, `LeadGeneration.tsx`).

---

## Phase 1 — RA : helpers priorité + DTOs

### Task 1 : Helpers purs `priority_score` + `contactability` + module

**Files:** Create `crates/neuro-api/src/handlers/leads_crm_dedup.rs` ; Modify `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Dans `handlers/mod.rs`, ajouter `pub mod leads_crm_dedup;` près des autres `pub mod leads*`.

- [ ] **Step 2: Écrire les helpers purs + tests**

Create `crates/neuro-api/src/handlers/leads_crm_dedup.rs` :

```rust
//! Dédup contre le CRM client + priorisation ICP (V2 premium).

use crate::handlers::leads_shared::LeadContact;

/// Facteur de contactabilité d'après le statut email (Cluster B).
pub fn contactability_factor(email_status: Option<&str>) -> f32 {
    match email_status {
        Some("deliverable") => 1.0,
        Some("risky") => 0.6,
        Some("unknown") => 0.3,
        _ => 0.0, // invalid ou aucun
    }
}

/// Meilleure contactabilité parmi les contacts d'un lead.
pub fn best_contactability(contacts: &[LeadContact]) -> f32 {
    contacts.iter()
        .map(|c| contactability_factor(c.email_status.as_deref()))
        .fold(0.0_f32, f32::max)
}

/// Score de priorité ICP composite, borné 0..1. Valeurs absentes → 0.5 (neutre).
pub fn priority_score(
    intent: Option<f32>,
    industry_fit: Option<f32>,
    size_fit: Option<f32>,
    contactability: f32,
) -> f32 {
    let i = intent.unwrap_or(0.5);
    let ind = industry_fit.unwrap_or(0.5);
    let sz = size_fit.unwrap_or(0.5);
    (0.45 * i + 0.25 * ind + 0.15 * sz + 0.15 * contactability).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contactability_by_status() {
        assert_eq!(contactability_factor(Some("deliverable")), 1.0);
        assert_eq!(contactability_factor(Some("risky")), 0.6);
        assert_eq!(contactability_factor(Some("unknown")), 0.3);
        assert_eq!(contactability_factor(Some("invalid")), 0.0);
        assert_eq!(contactability_factor(None), 0.0);
    }

    #[test]
    fn priority_blends_and_clamps() {
        // tout au max → 1.0
        let p = priority_score(Some(1.0), Some(1.0), Some(1.0), 1.0);
        assert!((p - 1.0).abs() < f32::EPSILON);
        // défauts neutres (None=0.5) + contactability 0 → 0.45*.5+0.25*.5+0.15*.5+0 = 0.425
        let p2 = priority_score(None, None, None, 0.0);
        assert!((p2 - 0.425).abs() < 1e-6);
        // intent élevé pèse le plus
        let hi = priority_score(Some(1.0), Some(0.0), Some(0.0), 0.0);
        let lo = priority_score(Some(0.0), Some(1.0), Some(1.0), 0.0);
        assert!(hi > lo);
    }

    #[test]
    fn best_contactability_picks_max() {
        let mk = |s: Option<&str>| LeadContact { email_status: s.map(String::from), ..Default::default() };
        let contacts = vec![mk(Some("unknown")), mk(Some("deliverable")), mk(Some("invalid"))];
        assert_eq!(best_contactability(&contacts), 1.0);
        assert_eq!(best_contactability(&[]), 0.0);
    }
}
```

- [ ] **Step 3: Lancer les tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_crm_dedup::tests`
Expected: 3 PASS.

---

### Task 2 : DTOs `already_in_crm` + `priority_score`

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: `LeadsExtractResponse`**

Ajouter à la struct `LeadsExtractResponse` :
```rust
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub already_in_crm: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority_score: Option<f32>,
```
Initialiser `already_in_crm: None, priority_score: None,` dans la construction de `resp` (et dans tout autre site de construction de `LeadsExtractResponse`).

- [ ] **Step 2: `LeadRowDTO`**

Ajouter à la struct `LeadRowDTO` (`:453`) :
```rust
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub already_in_crm: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub priority_score: Option<f32>,
```
Compléter les sites de construction de `LeadRowDTO` (`grep -n "LeadRowDTO {" leads_shared.rs`). Si le row est construit depuis un JSONB `data`, lire `data->>'already_in_crm'` / `data->>'priority_score'` (voir Task 6 pour l'écriture côté worker/sweeper) ; sinon `None`.

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 2 — RA : appel CRM check + cache

### Task 3 : `crm_webhook::check_existing_in_crm` (neuro-lib)

**Files:** Modify `crates/neuro-lib/src/crm_webhook.rs`

- [ ] **Step 1: Ajouter la fonction d'appel HMAC**

Ajouter dans `crm_webhook.rs` (réutilise l'idiome HMAC/env de `push_to_crm`) :

```rust
/// Identifiants déjà présents dans le CRM client (réponse du check).
#[derive(Debug, Clone, Default, serde::Deserialize)]
pub struct ExistingSet {
    #[serde(default)]
    pub existing_domains: Vec<String>,
    #[serde(default)]
    pub existing_sirens: Vec<String>,
}

#[derive(serde::Serialize)]
struct CheckPayload<'a> {
    organization_id: &'a str,
    domains: &'a [String],
    sirens: &'a [String],
}

/// Interroge le CRM : quels domaines/SIREN existent déjà pour cette org ?
/// CRM non configuré / injoignable / erreur → `ExistingSet` vide (best-effort).
pub async fn check_existing_in_crm(
    organization_id: &str,
    domains: &[String],
    sirens: &[String],
) -> ExistingSet {
    let base = match std::env::var("ALLAX_CRM_WEBHOOK_URL").ok() {
        Some(u) if !u.is_empty() => u,
        _ => return ExistingSet::default(),
    };
    let secret = std::env::var("ALLAX_CRM_WEBHOOK_SECRET").unwrap_or_default();
    if secret.is_empty() { return ExistingSet::default(); }

    let payload = CheckPayload { organization_id, domains, sirens };
    let body = match serde_json::to_string(&payload) { Ok(b) => b, Err(_) => return ExistingSet::default() };

    let mut mac = match HmacSha256::new_from_slice(secret.as_bytes()) { Ok(m) => m, Err(_) => return ExistingSet::default() };
    mac.update(body.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());

    let url = format!("{}/check", base.trim_end_matches('/'));
    let client = match reqwest::Client::builder().timeout(std::time::Duration::from_secs(6)).build() {
        Ok(c) => c, Err(_) => return ExistingSet::default(),
    };
    match client.post(&url)
        .header("X-Allax-Signature", format!("sha256={}", sig))
        .header("Content-Type", "application/json")
        .body(body)
        .send().await
    {
        Ok(resp) if resp.status().is_success() => resp.json::<ExistingSet>().await.unwrap_or_default(),
        _ => ExistingSet::default(),
    }
}
```

> Vérifier que `hex`, `reqwest`, `serde_json`, `HmacSha256`/`Hmac`/`Mac`/`Sha256` sont déjà en scope dans `crm_webhook.rs` (push_to_crm les utilise). Réutiliser exactement le même schéma de signature que `push_to_crm` (header `X-Allax-Signature: sha256=<hex>`, HMAC sur le body brut).

- [ ] **Step 2: Vérifier la compilation**

Run: `cargo check -p neuro-lib`
Expected: compile (warning never used toléré jusqu'au câblage).

---

### Task 4 : Wrapper `leads_crm_dedup::check_against_crm` (cache Redis)

**Files:** Modify `crates/neuro-api/src/handlers/leads_crm_dedup.rs`

- [ ] **Step 1: Écrire le test de clé (échoue)**

Ajouter dans `mod tests` :
```rust
    #[test]
    fn crmdedup_key_namespaced() {
        assert_eq!(crmdedup_cache_key("org123", "acme.fr"), "crmdedup:org123:acme.fr");
    }
```

- [ ] **Step 2: Implémenter le wrapper**

Ajouter au module :
```rust
use crate::models::AppState;
use std::collections::HashSet;
use std::sync::Arc;
use tracing::warn;

const CRMDEDUP_TTL_SECS: usize = 24 * 3600;

fn crmdedup_cache_key(org: &str, domain: &str) -> String { format!("crmdedup:{}:{}", org, domain) }

/// Ensemble des domaines présents dans le CRM client (normalisés minuscules).
#[derive(Debug, Clone, Default)]
pub struct CrmExisting { pub domains: HashSet<String>, pub sirens: HashSet<String> }

impl CrmExisting {
    pub fn contains(&self, domain: &str, siren: Option<&str>) -> bool {
        self.domains.contains(&domain.to_lowercase())
            || siren.map(|s| self.sirens.contains(s)).unwrap_or(false)
    }
}

/// Vérifie un batch contre le CRM, avec cache Redis par domaine (TTL 1j) et
/// tolérance panne (set vide). `domains`/`sirens` en minuscules.
pub async fn check_against_crm(
    state: &Arc<AppState>,
    org_id: &str,
    domains: &[String],
    sirens: &[String],
) -> CrmExisting {
    // Appel CRM (best-effort).
    let res = neuro_lib::crm_webhook::check_existing_in_crm(org_id, domains, sirens).await;
    let existing = CrmExisting {
        domains: res.existing_domains.into_iter().map(|d| d.to_lowercase()).collect(),
        sirens: res.existing_sirens.into_iter().collect(),
    };
    // Cache best-effort des domaines positifs (pour les futurs jobs de la même org).
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        for d in &existing.domains {
            let key = crmdedup_cache_key(org_id, d);
            let res: Result<(), redis::RedisError> = redis::cmd("SETEX").arg(&key).arg(CRMDEDUP_TTL_SECS).arg("1").query_async(&mut conn).await;
            if let Err(e) = res { warn!("crmdedup: SETEX KO ({}): {}", key, e); }
        }
        let _ = &mut conn; // silence unused si boucle vide
    }
    existing
}
```

> Note : le cache ici mémorise les positifs par domaine pour observabilité/futur ; la dédup d'un job repose sur l'appel batch (autoritaire). Ne PAS prétendre lire le cache comme source unique (le CRM reste la vérité). `redis::AsyncCommands` importé localement comme dans les autres modules.

- [ ] **Step 3: Test + compilation**

Run: `cargo test -p neuro-api --bin neuro-api leads_crm_dedup::tests::crmdedup_key_namespaced`
Expected: PASS.
Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 3 — NestJS : endpoint check

### Task 5 : `POST /leads/allax-ingest/check` (crm-backend)

**Files:** Modify `crm-backend/src/leads/allax-ingest.controller.ts` (+ DTO si besoin)

- [ ] **Step 1: Lire le schéma Prisma `lead` + la résolution d'org de l'ingest**

Lire `crm-backend/src/leads/allax-ingest.controller.ts` (méthode `ingest`) pour : comment l'org est résolue (via `workspace_id` → workspace.organizationId), et les champs du modèle Prisma `lead` portant le domaine/site et le SIREN (`grep -rn "domain\|website\|siren" crm-backend/prisma/schema.prisma`). Noter les noms exacts.

- [ ] **Step 2: Ajouter la méthode `check`**

Dans `AllaxIngestController`, ajouter une méthode `@Post('check')` qui :
1. Vérifie la signature HMAC **exactement comme `ingest`** (même secret `ALLAX_WEBHOOK_SECRET`, `rawBody = JSON.stringify(body)`, `timingSafeEqual`).
2. Valide le body `{ organization_id?: string, workspace_id?: string, domains: string[], sirens: string[] }` (au moins un identifiant de scope ; cap 500 sur chaque tableau).
3. Résout l'org (mirroir de `ingest` — via `workspace_id` si c'est ce que l'ingest utilise, sinon `organization_id`).
4. Requête Prisma : `prisma.lead.findMany({ where: { <orgScope>, OR: [ { <domainField>: { in: domainsLower } }, { siren: { in: sirens } } ] }, select: { <domainField>: true, siren: true } })`.
5. Renvoie `{ existing_domains: string[], existing_sirens: string[] }` (domaines en minuscules, dédupliqués, valeurs non nulles).

Adapter les noms de champs (`<domainField>`, `siren`, scope org) au schéma RÉEL lu au Step 1. Si le modèle n'a pas de champ domaine direct (ex stocké dans un JSON `data`), utiliser le bon accès Prisma et le SIGNALER.

- [ ] **Step 3: Test unitaire NestJS (Prisma mocké)**

Ajouter (ou créer) un test alignant le style des tests existants du dossier (`*.spec.ts` s'il y en a) : signature HMAC valide + `prisma.lead.findMany` mocké renvoyant 1 lead → la réponse contient son domaine dans `existing_domains`. Si aucune infra de test n'existe dans `crm-backend`, se limiter à `cd crm-backend && bunx tsc --noEmit` (compilation) et le SIGNALER.

- [ ] **Step 4: Vérifier**

Run: `cd crm-backend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 4 — Câblage V2

### Task 6 : Sync (`leads_extract_inner`) — dédup + priority + billing

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Dédup + priority dans le bloc premium**

Dans `leads_extract_inner`, bloc `if config.is_premium`, APRÈS le Cluster D (signaux datés), insérer :

```rust
                // ── Dédup CRM + priorité ICP (Cluster E) ──
                {
                    let dom = crate::dedup::normalize_domain(&req.domain);
                    let siren_opt = company.siren.clone();
                    let sirens: Vec<String> = siren_opt.iter().cloned().collect();
                    let existing = crate::handlers::leads_crm_dedup::check_against_crm(
                        &state, &claims.organization_id, &[dom.clone()], &sirens,
                    ).await;
                    let in_crm = existing.contains(&dom, siren_opt.as_deref());
                    resp_already_in_crm = Some(in_crm);

                    let contactability = crate::handlers::leads_crm_dedup::best_contactability(&contacts);
                    resp_priority = Some(crate::handlers::leads_crm_dedup::priority_score(
                        signals.intent_score, signals.industry_fit_score, signals.size_fit_score, contactability,
                    ));
                }
```

Déclarer avant le bloc scoring : `let mut resp_already_in_crm: Option<bool> = None;` et `let mut resp_priority: Option<f32> = None;`.

- [ ] **Step 2: Comptage facturable étendu + champs réponse**

Là où `billable` est calculé (Cluster B, `let billable = ...billable_contacts(&contacts);`), remplacer par :
```rust
    let billable = if resp_already_in_crm == Some(true) {
        0
    } else {
        crate::handlers::leads_enrich::billable_contacts(&contacts)
    };
```
Dans la construction de `resp`, mettre `already_in_crm: resp_already_in_crm,` et `priority_score: resp_priority,`.

- [ ] **Step 3: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile. (`claims.organization_id` est une `String` — vérifier le type ; si `Option`, adapter.)

---

### Task 7 : Async (sweeper) + tri du drill

**Files:** Modify `crates/neuro-api/src/leads_export_sweeper.rs`, `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Dédup + priority dans le sweeper (premium)**

Dans `scan_and_score`, branche `is_premium`, après le Cluster D : calculer `already_in_crm` (via `check_against_crm` avec `org_id` du lead — la query SELECT inclut `organization_id`) et `priority_score` (depuis `result.intent_score` boosté, `result.industry_fit_score`, `result.size_fit_score`, et la contactabilité dérivée du champ email du lead JSON). Injecter dans le `merge_patch` premium :
```rust
                "already_in_crm": already_in_crm,
                "priority_score": priority_e,
```
où `already_in_crm: bool` et `priority_e: f32` sont calculés avant le `json!`. Le `organization_id` du lead est déjà SELECTé (`scan_and_score` lit `organization_id`). La contactabilité async : `contactability_factor(data.get("email_status").and_then(|v| v.as_str()))`.

- [ ] **Step 2: Tri du drill par priorité**

Dans `leads_jobs_drill_inner` (`leads_shared.rs:1623`), modifier l'`ORDER BY created_at DESC` de la requête des leads en :
```sql
ORDER BY COALESCE((data->>'priority_score')::float8, 0) DESC, created_at DESC
```
(Et mapper `already_in_crm`/`priority_score` depuis `data` lors de la construction de `LeadRowDTO`, cf. Task 2 Step 2.)

- [ ] **Step 3: Vérifier**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 5 — Surface publique

### Task 8 : OpenAPI

**Files:** Modify `crates/neuro-api/src/openapi.rs` (les champs sont sur des schémas déjà enregistrés)

- [ ] **Step 1: Vérifier**

`already_in_crm`/`priority_score` sont des champs scalaires ajoutés à `LeadsExtractResponse` et `LeadRowDTO` — déjà enregistrés dans `components(schemas(...))`. Aucun nouveau type. Confirmer par lecture qu'aucun nouveau schéma n'est requis.

Run: `cargo check -p neuro-api`
Expected: compile.

---

### Task 9 : Frontend (badge CRM + priorité) + i18n

**Files:** Modify `frontend/src/components/products/LeadResultBody.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Types TS**

Étendre `LeadExtractData` : `already_in_crm?: boolean; priority_score?: number;`.

- [ ] **Step 2: Rendu**

Si `data.already_in_crm`, afficher un badge `t('products.lead_generation.crm.already')` (teinte neutre/grisée). Si `data.priority_score != null`, afficher une jauge/score `t('products.lead_generation.crm.priority')` + la valeur en %. Réutiliser les styles existants. Aucun texte en dur.

- [ ] **Step 3: i18n FR + EN**

FR sous `products.lead_generation` :
```json
"crm": { "already": "Déjà dans votre CRM", "priority": "Priorité" }
```
EN miroir :
```json
"crm": { "already": "Already in your CRM", "priority": "Priority" }
```
Insérer dans le bloc ACTIF. Valider JSON.

- [ ] **Step 4: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur. JSON FR/EN valides.

---

### Task 10 : Page produit — argument dédup/priorité

**Files:** Modify `frontend/src/pages/products/LeadGeneration.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Section**

Ajouter une section via `t('products.lead_generation.dedup_section.*')`, ton directeurs commerciaux, sans fuite tech. Pattern cohérent.

- [ ] **Step 2: i18n FR + EN**

FR :
```json
"dedup_section": {
  "section": "ZÉRO DOUBLON",
  "title": "Ne payez jamais un contact que vous avez déjà",
  "description": "Chaque prospect est confronté à votre CRM : les doublons sont signalés et jamais facturés. Et un score de priorité classe vos leads — vous appelez les mieux notés d'abord."
}
```
EN miroir :
```json
"dedup_section": {
  "section": "ZERO DUPLICATES",
  "title": "Never pay for a contact you already have",
  "description": "Every prospect is checked against your CRM: duplicates are flagged and never billed. And a priority score ranks your leads — you call the best-scored first."
}
```

- [ ] **Step 3: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 6 — Vérification finale

### Task 11 : Revue de cohérence

- [ ] **Step 1: Compilation**

Run: `cargo check -p neuro-api && cargo check -p neuro-lib`
Expected: 0 erreur, pas de warning dead-code sur `leads_crm_dedup`/`check_existing_in_crm`.

- [ ] **Step 2: Tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_crm_dedup`
Expected: tous PASS (3 helpers + clé cache).

- [ ] **Step 3: Checklist invariants**

- [ ] V2 only : dédup + priority dans le bloc `is_premium` (sync) ET conditionné `is_premium` (async).
- [ ] sync == async : `check_against_crm` + `priority_score` dans les deux ; tri du drill.
- [ ] 4 lieux frontend : type TS + rendu `LeadResultBody` + i18n FR + EN.
- [ ] Jamais de drop : doublons conservés + flagués `already_in_crm`.
- [ ] Facturation : `already_in_crm` → billable 0 (extract) ; non-régression V1 (jamais premium).
- [ ] Dédup gracieuse : CRM absent/injoignable → `ExistingSet` vide, pas de blocage.
- [ ] Pas de config inventée : URL/secret CRM via env `crm_webhook` existante.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 endpoint CRM → Task 5 ; §5 module RA dédup → Tasks 3-4 ; §6 comportement+billing → Task 6 ; §7 priority_score → Tasks 1,6,7 ; §8 DTOs → Task 2 ; §9 câblage sync+async+drill → Tasks 6-7 ; §10 surface publique → Tasks 8-10 ; §11 tests → Tasks 1,4,5,11 ; §12 invariants → Task 11.
- **Placeholders :** aucun bloc vide. Task 5 (NestJS) dépend du schéma Prisma réel — instructions explicites de lecture + adaptation + signalement, pas un faux comportement.
- **Cohérence des types :** `contactability_factor`/`best_contactability`/`priority_score` (Task 1) utilisés Tasks 6-7 ; `ExistingSet` (Task 3) → `CrmExisting`/`check_against_crm` (Task 4) → câblage (Task 6) ; `already_in_crm`/`priority_score` DTOs (Task 2) lus par drill (Task 7) + frontend (Task 9). Header HMAC `X-Allax-Signature: sha256=` cohérent RA (Task 3) ↔ NestJS (Task 5).
- **À valider à l'exécution (signalé inline) :** type de `claims.organization_id` (String vs Option) ; schéma Prisma `lead` (champ domaine, scope org) ; sites de construction `LeadRowDTO`/`LeadsExtractResponse` ; `hex` crate dispo dans `crm_webhook.rs`.
```
