# Cache d'enrichissement par SIREN (Redis) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mémoriser dans Redis, par SIREN, les candidats issus des sources scrapées Tier 2 (pappers/societe.com/pjpro/datalegal) pour éviter de re-scraper la même entreprise entre prospects/jobs, en gardant INSEE ré-appliqué frais.

**Architecture:** Dans `leads_enrich::enrich_company`, le fan-out Tier 2 est désormais encapsulé. Quand un SIREN est connu, on tente d'abord `GET enrich:siren:{siren}` dans Redis ; sur hit on réutilise les candidats cachés (zéro fetch ra-pilot), sur miss on lance le fan-out puis on `SETEX` les candidats avec TTL 30 jours. INSEE (Tier 1) reste calculé à chaque appel (local, instantané, autoritaire) → jamais servi périmé. Sans SIREN, pas de cache (clé impossible).

**Tech Stack:** Rust, `redis` (MultiplexedConnection déjà sur `AppState.redis_conn`), serde JSON.

**Contrainte builds ([[no-builds]]) :** ne PAS lancer `cargo build`/`cargo run`. `cargo check` + `cargo test -p neuro-api --bin neuro-api <filtre>` autorisés. Pas de git (projet non versionné) → ignorer les steps commit.

**Pré-requis vérifiés (session 2026-05-31) :**
- `AppState.redis_conn: redis::aio::MultiplexedConnection` (`models.rs:36`).
- Idiome écriture : `redis::cmd("SETEX").arg(key).arg(ttl_secs).arg(json).query_async(&mut conn).await` (`cache.rs:80`).
- Idiome lecture : `conn.get::<_, Option<String>>(&key).await` via `use redis::AsyncCommands;` (`cache.rs:106`).
- Le fan-out Tier 2 actuel est dans `enrich_company` (`leads_enrich.rs`), gardé par `if missing_key_fields(&merged)`.
- `FieldCandidate` dérive aujourd'hui `Debug, Clone` uniquement → doit devenir sérialisable.

---

## Carte des fichiers

**Modifié :** `crates/neuro-api/src/handlers/leads_enrich.rs` (seul fichier touché).

---

## Task 1 : Rendre `FieldCandidate` sérialisable

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Écrire le test de round-trip JSON (échoue tant que les derives manquent)**

Ajouter dans le `mod tests` existant :

```rust
    #[test]
    fn field_candidate_roundtrips_json() {
        let c = FieldCandidate { field: "siren".into(), value: "552100554".into(), source: "pappers".into(), confidence: 0.85 };
        let json = serde_json::to_string(&c).unwrap();
        let back: FieldCandidate = serde_json::from_str(&json).unwrap();
        assert_eq!(back.value, "552100554");
        assert_eq!(back.source, "pappers");
        assert!((back.confidence - 0.85).abs() < f32::EPSILON);
    }
```

- [ ] **Step 2: Ajouter les derives serde**

Remplacer l'attribut de `FieldCandidate` :

```rust
#[derive(Debug, Clone)]
pub struct FieldCandidate {
```

par :

```rust
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FieldCandidate {
```

(chemins serde pleinement qualifiés pour ne dépendre d'aucun `use` ; si `use serde::{Serialize, Deserialize};` existe déjà en tête de fichier, la forme courte est acceptable.)

- [ ] **Step 3: Vérifier le test**

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich::tests::field_candidate_roundtrips_json`
Expected: PASS.

---

## Task 2 : Helpers de cache Redis + clé

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Écrire le test du format de clé (échoue)**

Ajouter dans `mod tests` :

```rust
    #[test]
    fn cache_key_is_namespaced_by_siren() {
        assert_eq!(enrich_cache_key("552100554"), "enrich:siren:552100554");
    }
```

- [ ] **Step 2: Implémenter clé + helpers**

Ajouter au niveau module (les imports `AppState`, `Arc`, `warn` existent déjà — réutilise-les) :

```rust
/// TTL du cache d'enrichissement Tier 2 : 30 jours (données légales stables).
const ENRICH_CACHE_TTL_SECS: usize = 30 * 24 * 3600;

/// Clé Redis des candidats Tier 2 mis en cache pour un SIREN.
fn enrich_cache_key(siren: &str) -> String {
    format!("enrich:siren:{}", siren)
}

/// Lit les candidats Tier 2 cachés pour un SIREN. Toute erreur Redis/désérial
/// est tolérée (retourne `None` → on refera le fan-out).
async fn cache_get_tier2(state: &Arc<AppState>, siren: &str) -> Option<Vec<FieldCandidate>> {
    use redis::AsyncCommands;
    let mut conn = state.redis_conn.clone();
    let key = enrich_cache_key(siren);
    let raw: Option<String> = conn.get(&key).await.ok().flatten();
    raw.and_then(|s| serde_json::from_str(&s).ok())
}

/// Stocke les candidats Tier 2 d'un SIREN avec TTL. Best-effort : un échec
/// Redis ne casse pas l'enrichissement (on log et on continue).
async fn cache_set_tier2(state: &Arc<AppState>, siren: &str, candidates: &[FieldCandidate]) {
    let key = enrich_cache_key(siren);
    let json = match serde_json::to_string(candidates) {
        Ok(j) => j,
        Err(e) => { warn!("enrich: cache serialize KO: {}", e); return; }
    };
    let mut conn = state.redis_conn.clone();
    let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
        .arg(&key)
        .arg(ENRICH_CACHE_TTL_SECS)
        .arg(json)
        .query_async(&mut conn)
        .await;
    if let Err(e) = res {
        warn!("enrich: cache SETEX KO ({}): {}", key, e);
    }
}
```

- [ ] **Step 3: Vérifier le test de clé**

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich::tests::cache_key_is_namespaced_by_siren`
Expected: PASS.

---

## Task 3 : Extraire le fan-out Tier 2 dans un helper

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Ajouter le helper `run_external_sources`**

Ajouter au niveau module :

```rust
/// Lance le fan-out parallèle des sources externes et aplatit leurs candidats.
async fn run_external_sources(state: &Arc<AppState>, input: &EnrichInput) -> Vec<FieldCandidate> {
    let sources = leads_enrich_sources::external_sources();
    let futs = sources.iter().map(|src| {
        let input_ref = input;
        async move {
            match src.fetch(input_ref, &state.search_client).await {
                Ok(c) => c,
                Err(e) => { warn!("enrich: source {} KO: {}", src.name(), e); Vec::new() }
            }
        }
    });
    futures::future::join_all(futs).await.into_iter().flatten().collect()
}
```

- [ ] **Step 2: Vérifier la compilation (helper non encore appelé → warning unused toléré à ce stade)**

Run: `cargo check -p neuro-api`
Expected: compile (un warning `function is never used` pour `run_external_sources` est attendu et disparaîtra en Task 4).

---

## Task 4 : Brancher le cache dans la cascade Tier 2

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Remplacer le bloc Tier 2 de `enrich_company`**

Le bloc actuel ressemble à (fan-out inline qui `candidates.extend(...)`):

```rust
    // ── Tier 2 : fan-out conditionnel ──
    let mut merged = merge_candidates(candidates.clone());
    if missing_key_fields(&merged) {
        let mut input_t2 = input.clone();
        if input_t2.siren.is_none() { input_t2.siren = known_siren.clone(); }
        let sources = leads_enrich_sources::external_sources();
        let futs = sources.iter().map(|src| {
            let input_ref = &input_t2;
            async move {
                let name = src.name();
                match src.fetch(input_ref, &state.search_client).await {
                    Ok(c) => Some((name.to_string(), c)),
                    Err(e) => { warn!("enrich: source {} KO: {}", name, e); None }
                }
            }
        });
        for (name, cands) in futures::future::join_all(futs).await.into_iter().flatten() {
            if !cands.is_empty() && !sources_used.iter().any(|s| *s == name) {
                sources_used.push(name);
            }
            candidates.extend(cands);
        }
        merged = merge_candidates(candidates);
    }
```

Le REMPLACER intégralement par la version cache-aware :

```rust
    // ── Tier 2 : fan-out conditionnel, avec cache Redis par SIREN ──
    let mut merged = merge_candidates(candidates.clone());
    if missing_key_fields(&merged) {
        let mut input_t2 = input.clone();
        if input_t2.siren.is_none() { input_t2.siren = known_siren.clone(); }

        // Si le SIREN est connu, on mémorise/réutilise les candidats Tier 2
        // (la partie coûteuse = ra-pilot). Sinon, fan-out sans cache.
        let tier2: Vec<FieldCandidate> = match known_siren.as_deref() {
            Some(siren) => match cache_get_tier2(state, siren).await {
                Some(cached) => cached,
                None => {
                    let fresh = run_external_sources(state, &input_t2).await;
                    cache_set_tier2(state, siren, &fresh).await;
                    fresh
                }
            },
            None => run_external_sources(state, &input_t2).await,
        };

        for c in &tier2 {
            if !sources_used.iter().any(|s| *s == c.source) {
                sources_used.push(c.source.clone());
            }
        }
        candidates.extend(tier2);
        merged = merge_candidates(candidates);
    }
```

> Note comportementale (à documenter dans le commentaire) : on cache AUSSI un résultat vide (`[]`). C'est un cache négatif voulu — un SIREN qui ne donne rien sur les sources externes ne sera pas re-scrapé pendant 30 jours.

- [ ] **Step 2: Vérifier compilation + tous les tests du module**

Run: `cargo check -p neuro-api`
Expected: 0 erreur, 0 warning (le `run_external_sources` est maintenant utilisé).

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich`
Expected: tous les tests `leads_enrich::tests::*` PASS (merge ×2, fuzzy, round-trip JSON, cache key).

---

## Task 5 : Vérification finale

- [ ] **Step 1: Check global propre**

Run: `cargo check -p neuro-api`
Expected: `Finished`, aucun `error`, aucun warning `never used/never read` sur `leads_enrich`.

- [ ] **Step 2: Smoke test cache Redis (manuel, optionnel)**

Comme `neuro-api` est un binaire (pas de lib), il n'y a pas de test d'intégration Rust hébergeable. Vérification manuelle après un rebuild applicatif :
- Lancer deux fois `/v2/leads/extract` sur deux prospects partageant le même SIREN (ou le même prospect avec `use_dedup=false`).
- `redis-cli KEYS 'enrich:siren:*'` doit montrer la clé ; `redis-cli TTL enrich:siren:<siren>` ≈ 2592000s.
- Le 2e appel ne doit PAS relancer de fetch ra-pilot externe (vérifiable dans les logs `enrich: source … KO/HIT`).

- [ ] **Step 3: Checklist cohérence**

- [ ] `FieldCandidate` sérialisable (utilisé par le cache).
- [ ] Cache partagé API sync + worker async : `enrich_company` est commun aux deux → le cache profite aux deux automatiquement (aucune divergence sync/async).
- [ ] INSEE (Tier 1) toujours recalculé hors cache → pas de donnée autoritaire périmée.
- [ ] Erreurs Redis tolérées (get→None, set→log) : une panne Redis dégrade en re-fetch, ne casse pas l'enrichissement.
- [ ] Pas de SIREN → pas de mise en cache (clé impossible), comportement inchangé.

---

## Auto-revue du plan (effectuée)

- **Couverture :** sérialisation (Task 1), store Redis + clé + TTL 30j (Task 2), refactor fan-out (Task 3), branchement cache hit/miss + cache négatif (Task 4), vérif + invariants (Task 5).
- **Décisions respectées :** store = Redis (`enrich:siren:{siren}`, TTL 30j) ; portée = candidats Tier 2 uniquement, INSEE frais.
- **Cohérence des types :** `FieldCandidate` (Task 1) consommé par `cache_get/set_tier2` (Task 2) et `run_external_sources` (Task 3), tous appelés dans le bloc Tier 2 (Task 4). `known_siren: Option<String>` déjà présent dans `enrich_company`. `state.redis_conn`/`state.search_client` confirmés sur `AppState`.
- **Placeholders :** aucun — tout le code est fourni verbatim.
