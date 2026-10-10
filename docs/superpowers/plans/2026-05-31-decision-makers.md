# Décideurs nommés garantis (Allax Lead V2) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformer les `key_decision_makers` best-effort en décideurs nommés contactables : fusionner LLM pages + dirigeant INSEE, inférer le format email de la société, générer les candidats nominatifs et les vérifier via le Cluster B, annoter chaque contact-décideur.

**Architecture:** Nouveau module `leads_decision_makers` (neuro-api) avec des helpers purs (normalisation nom, split prénom/nom, patterns email, inférence, génération) + une orchestration `resolve_and_enrich` qui s'appuie sur `verify_email_cached` (Cluster B) et le dirigeant INSEE (Cluster A). Remplace la boucle inline `for dm in key_decision_makers` du bloc premium. Gating V2, parité sync/async.

**Tech Stack:** Rust (serde, async), Cluster B (`neuro_lib::email_verify` via `verify_email_cached`), frontend React/TS + i18next.

**Contrainte builds ([[no-builds]]) :** pas de `cargo build`/`run`/`bun run build` ; `cargo check`, `cargo test -p <crate>`, `bunx tsc --noEmit` autorisés. Pas de git → ignorer les steps commit.

**Pré-requis vérifiés (session 2026-05-31) :**
- `LeadContact` (`leads_shared.rs:237`) dérive `Default` + a `email/phone/role/linkedin/name/email_status/email_confidence/email_is_role`.
- Bloc premium dans `leads_extract_inner` : `value_proposition` → `for dm in score.key_decision_makers { merge/push }` (≈1255-1290) → enrich A (1292-1331) → `dork_decision_makers(&mut contacts, &company_name)` (≈1336) → `verify_and_annotate_contacts(&state, &mut contacts)` (≈1350).
- `crate::scoring::DecisionMaker { name: String, role: String, linkedin_url: Option<String>, email_guess: Option<String> }`.
- `crate::handlers::leads_enrich::verify_email_cached(state: &Arc<AppState>, email: &str) -> neuro_lib::email_verify::EmailVerification` ; `EmailVerification { status: EmailStatus, confidence: f32, is_role, is_disposable, is_catch_all, mx_found }` ; `EmailStatus { Deliverable, Risky, Invalid, Unknown }` avec `.as_str()`.
- `leads_dorking::dork_decision_makers` reste appelé après (URL LinkedIn).

---

## Carte des fichiers

**Créés :** `crates/neuro-api/src/handlers/leads_decision_makers.rs` (helpers purs + `resolve_and_enrich`).
**Modifiés :** `handlers/mod.rs` (déclaration) ; `handlers/leads_shared.rs` (champ `LeadContact.is_decision_maker` + remplacement de la boucle dm + appel) ; `leads_export_sweeper.rs` (parité async) ; `frontend/.../LeadResultBody.tsx` + `i18n/locales/{fr,en}.json` + `pages/products/LeadGeneration.tsx`.

---

## Phase 1 — Helpers purs (module `leads_decision_makers`)

### Task 1 : Normalisation nom + patterns email + génération + inférence

**Files:** Create `crates/neuro-api/src/handlers/leads_decision_makers.rs` ; Modify `crates/neuro-api/src/handlers/mod.rs`

- [ ] **Step 1: Déclarer le module**

Dans `handlers/mod.rs`, ajouter `pub mod leads_decision_makers;` près des autres `pub mod leads*`.

- [ ] **Step 2: Écrire le module (helpers purs + tests)**

Create `crates/neuro-api/src/handlers/leads_decision_makers.rs` :

```rust
//! Résolution des décideurs (V2) : fusion LLM pages + dirigeant INSEE,
//! inférence du format email de la société, génération + vérification des
//! emails nominatifs (via Cluster B). Respecte linkedin-no-direct-scraping.

/// Translittération accents → ASCII (cohérente avec le reste du code leads).
fn deaccent(s: &str) -> String {
    s.chars().map(|c| match c {
        'à'|'â'|'ä'|'á'|'ã' => 'a', 'ç' => 'c',
        'è'|'é'|'ê'|'ë' => 'e', 'î'|'ï'|'í'|'ì' => 'i',
        'ô'|'ö'|'ó'|'ò'|'õ' => 'o', 'û'|'ü'|'ú'|'ù' => 'u',
        'ÿ' => 'y', 'ñ' => 'n', other => other,
    }).collect()
}

/// Nom normalisé pour la déduplication : minuscules + sans accents + espaces compactés.
pub fn normalize_name(name: &str) -> String {
    deaccent(&name.to_lowercase()).split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Particules ignorées en tête de nom de famille.
const PARTICLES: &[&str] = &["de", "du", "des", "le", "la", "les", "van", "von", "del"];

/// Découpe un nom complet en (prénom, nom) normalisés ASCII minuscules,
/// sans ponctuation. `None` si on ne peut pas isoler deux tokens.
pub fn split_name(name: &str) -> Option<(String, String)> {
    let cleaned: String = deaccent(&name.to_lowercase())
        .chars().map(|c| if c.is_ascii_alphabetic() || c.is_whitespace() || c == '-' { c } else { ' ' })
        .collect();
    let tokens: Vec<&str> = cleaned.split_whitespace().filter(|t| !t.is_empty()).collect();
    if tokens.len() < 2 { return None; }
    let prenom = tokens[0].replace('-', "");
    // nom = premier token de fin qui n'est pas une particule
    let nom = tokens.iter().skip(1)
        .find(|t| !PARTICLES.contains(t))
        .map(|t| t.replace('-', ""))
        .unwrap_or_else(|| tokens[tokens.len() - 1].replace('-', ""));
    if prenom.is_empty() || nom.is_empty() { return None; }
    Some((prenom, nom))
}

/// Patterns d'email d'entreprise, par fréquence décroissante FR/EN.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EmailPattern { FirstDotLast, FInitLast, First, Last, FirstLast }

pub const PATTERN_ORDER: &[EmailPattern] = &[
    EmailPattern::FirstDotLast, EmailPattern::FInitLast,
    EmailPattern::First, EmailPattern::Last, EmailPattern::FirstLast,
];

impl EmailPattern {
    /// Local-part pour ce pattern. `None` si impossible (ex prénom vide pour FInitLast).
    pub fn local(&self, prenom: &str, nom: &str) -> Option<String> {
        let l = match self {
            EmailPattern::FirstDotLast => format!("{}.{}", prenom, nom),
            EmailPattern::FInitLast => format!("{}{}", prenom.chars().next()?, nom),
            EmailPattern::First => prenom.to_string(),
            EmailPattern::Last => nom.to_string(),
            EmailPattern::FirstLast => format!("{}{}", prenom, nom),
        };
        if l.is_empty() { None } else { Some(l) }
    }
}

/// Infère le pattern d'une société à partir d'un couple (nom complet, email connu).
/// Compare le local-part de l'email aux patterns appliqués au nom.
pub fn infer_pattern(full_name: &str, known_email: &str) -> Option<EmailPattern> {
    let (prenom, nom) = split_name(full_name)?;
    let local = known_email.split('@').next()?.to_lowercase();
    let local = deaccent(&local);
    PATTERN_ORDER.iter().copied().find(|p| p.local(&prenom, &nom).as_deref() == Some(local.as_str()))
}

/// Génère les candidats `local@domain` pour un décideur. `inferred` est testé en
/// premier. Cap dur : 4 candidats, dédupliqués.
pub fn generate_candidates(full_name: &str, domain: &str, inferred: Option<EmailPattern>) -> Vec<String> {
    let Some((prenom, nom)) = split_name(full_name) else { return Vec::new(); };
    let mut order: Vec<EmailPattern> = Vec::new();
    if let Some(p) = inferred { order.push(p); }
    for p in PATTERN_ORDER { if !order.contains(p) { order.push(*p); } }
    let mut out: Vec<String> = Vec::new();
    for p in order {
        if let Some(local) = p.local(&prenom, &nom) {
            let addr = format!("{}@{}", local, domain);
            if !out.contains(&addr) { out.push(addr); }
        }
        if out.len() >= 4 { break; }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_handles_accents_and_particles() {
        assert_eq!(split_name("Jean Dupont"), Some(("jean".into(), "dupont".into())));
        assert_eq!(split_name("Hélène Côté"), Some(("helene".into(), "cote".into())));
        assert_eq!(split_name("Marc de La Tour"), Some(("marc".into(), "tour".into())));
        assert_eq!(split_name("Cher"), None);
    }

    #[test]
    fn pattern_locals() {
        assert_eq!(EmailPattern::FirstDotLast.local("jean", "dupont").as_deref(), Some("jean.dupont"));
        assert_eq!(EmailPattern::FInitLast.local("jean", "dupont").as_deref(), Some("jdupont"));
        assert_eq!(EmailPattern::First.local("jean", "dupont").as_deref(), Some("jean"));
    }

    #[test]
    fn infer_from_known_pair() {
        assert_eq!(infer_pattern("Jean Martin", "jean.martin@acme.fr"), Some(EmailPattern::FirstDotLast));
        assert_eq!(infer_pattern("Jean Martin", "jmartin@acme.fr"), Some(EmailPattern::FInitLast));
        assert_eq!(infer_pattern("Jean Martin", "info@acme.fr"), None);
    }

    #[test]
    fn generate_caps_at_four_inferred_first() {
        let c = generate_candidates("Jean Dupont", "acme.fr", Some(EmailPattern::Last));
        assert_eq!(c.len(), 4);
        assert_eq!(c[0], "dupont@acme.fr"); // inféré en premier
        assert!(c.contains(&"jean.dupont@acme.fr".to_string()));
    }

    #[test]
    fn normalize_name_dedup() {
        assert_eq!(normalize_name("Jean  DUPONT"), normalize_name("jean dupont"));
        assert_eq!(normalize_name("Hélène"), "helene");
    }
}
```

- [ ] **Step 3: Lancer les tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_decision_makers::tests`
Expected: 5 PASS.

---

## Phase 2 — Orchestration

### Task 2 : `resolve_and_enrich`

**Files:** Modify `crates/neuro-api/src/handlers/leads_decision_makers.rs`

- [ ] **Step 1: Ajouter le helper de domaine email + test**

Ajouter au module + dans `mod tests` :

```rust
use crate::handlers::leads_shared::LeadContact;

/// Domaine email cible : domaine le plus fréquent parmi les emails des contacts,
/// sinon le domaine de repli (prospect), nettoyé (scheme/www/chemin retirés).
pub fn pick_email_domain(contacts: &[LeadContact], fallback: &str) -> String {
    use std::collections::HashMap;
    let mut counts: HashMap<String, usize> = HashMap::new();
    for c in contacts {
        if let Some(email) = c.email.as_deref() {
            if let Some(dom) = email.split('@').nth(1) {
                *counts.entry(dom.to_lowercase()).or_default() += 1;
            }
        }
    }
    if let Some((dom, _)) = counts.into_iter().max_by_key(|(_, n)| *n) {
        return dom;
    }
    // Fallback : normaliser le domaine prospect.
    let f = fallback.trim().to_lowercase();
    let f = f.strip_prefix("https://").or_else(|| f.strip_prefix("http://")).unwrap_or(&f);
    let f = f.strip_prefix("www.").unwrap_or(f);
    f.split(['/', '?', '#']).next().unwrap_or(f).to_string()
}
```

Test :
```rust
    fn contact_with_email(email: Option<&str>) -> LeadContact {
        LeadContact { email: email.map(String::from), ..Default::default() }
    }

    #[test]
    fn email_domain_prefers_known_then_fallback() {
        let cs = vec![contact_with_email(Some("a@acme.fr")), contact_with_email(Some("b@acme.fr")), contact_with_email(None)];
        assert_eq!(pick_email_domain(&cs, "https://www.other.com/x"), "acme.fr");
        assert_eq!(pick_email_domain(&[], "https://www.other.com/x"), "other.com");
    }
```

Run: `cargo test -p neuro-api --bin neuro-api leads_decision_makers::tests::email_domain_prefers_known_then_fallback`
Expected: PASS.

- [ ] **Step 2: Implémenter `resolve_and_enrich`**

Ajouter au module :

```rust
use crate::models::AppState;
use crate::scoring::DecisionMaker;
use neuro_lib::email_verify::EmailStatus;
use std::sync::Arc;
use tracing::info;

/// Infère le pattern email de la société depuis un contact ayant (nom, email).
fn infer_company_pattern(contacts: &[LeadContact]) -> Option<EmailPattern> {
    for c in contacts {
        if let (Some(name), Some(email)) = (c.name.as_deref(), c.email.as_deref()) {
            if let Some(p) = infer_pattern(name, email) {
                return Some(p);
            }
        }
    }
    None
}

/// Trouve l'index d'un contact par nom normalisé.
fn find_by_name(contacts: &[LeadContact], name: &str) -> Option<usize> {
    let target = normalize_name(name);
    contacts.iter().position(|c| c.name.as_deref().map(normalize_name) == Some(target.clone()))
}

/// Résout et enrichit les décideurs. Fusionne LLM + dirigeant INSEE, marque
/// `is_decision_maker`, infère le pattern, génère + vérifie les emails nominatifs.
pub async fn resolve_and_enrich(
    state: &Arc<AppState>,
    contacts: &mut Vec<LeadContact>,
    llm_dms: Vec<DecisionMaker>,
    insee_dirigeant: Option<String>,
    fallback_domain: &str,
) {
    // 1) Unifier les décideurs : (name, role, linkedin, email_guess).
    let mut dms: Vec<(String, String, Option<String>, Option<String>)> =
        llm_dms.into_iter().map(|d| (d.name, d.role, d.linkedin_url, d.email_guess)).collect();
    if let Some(dir) = insee_dirigeant.filter(|s| !s.trim().is_empty()) {
        let norm = normalize_name(&dir);
        // INSEE prime : si déjà présent par nom, on force le rôle "Dirigeant".
        if let Some(existing) = dms.iter_mut().find(|(n, _, _, _)| normalize_name(n) == norm) {
            existing.1 = "Dirigeant".to_string();
        } else {
            dms.push((dir, "Dirigeant".to_string(), None, None));
        }
    }

    // 2) Fusion dans contacts + marquage is_decision_maker.
    for (name, role, linkedin, email_guess) in &dms {
        match find_by_name(contacts, name) {
            Some(i) => {
                let c = &mut contacts[i];
                c.is_decision_maker = true;
                if c.role.is_none() { c.role = Some(role.clone()); }
                if c.linkedin.is_none() { c.linkedin = linkedin.clone(); }
                if c.email.is_none() { c.email = email_guess.clone(); }
            }
            None => {
                contacts.push(LeadContact {
                    name: Some(name.clone()),
                    role: Some(role.clone()),
                    linkedin: linkedin.clone(),
                    email: email_guess.clone(),
                    source_url: fallback_domain.to_string(),
                    is_decision_maker: true,
                    ..Default::default()
                });
            }
        }
    }

    // 3) Inférence du pattern + domaine email.
    let pattern = infer_company_pattern(contacts);
    let domain = pick_email_domain(contacts, fallback_domain);

    // 4) Pour chaque décideur sans email vérifié deliverable : générer + vérifier.
    let dm_names: Vec<String> = dms.iter().map(|(n, _, _, _)| n.clone()).collect();
    for name in dm_names {
        let Some(idx) = find_by_name(contacts, &name) else { continue; };
        // Déjà un email deliverable confirmé ? on ne touche pas.
        if contacts[idx].email_status.as_deref() == Some("deliverable") { continue; }

        let candidates = generate_candidates(&name, &domain, pattern);
        if candidates.is_empty() { continue; }

        let mut chosen: Option<(String, neuro_lib::email_verify::EmailVerification)> = None;
        for cand in &candidates {
            let v = crate::handlers::leads_enrich::verify_email_cached(state, cand).await;
            match v.status {
                EmailStatus::Deliverable => { chosen = Some((cand.clone(), v)); break; }
                _ if v.is_catch_all => { chosen = Some((cand.clone(), v)); break; } // catch-all : garder le 1er (canonique), risky
                _ => continue,
            }
        }
        if let Some((addr, v)) = chosen {
            let c = &mut contacts[idx];
            c.email = Some(addr);
            c.email_status = Some(v.status.as_str().to_string());
            c.email_confidence = Some(v.confidence);
            c.email_is_role = Some(v.is_role);
        }
    }

    let dm_count = contacts.iter().filter(|c| c.is_decision_maker).count();
    info!("decision_makers: {} décideur(s) résolu(s)", dm_count);
}
```

- [ ] **Step 2b: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (un warning "never used" sur `resolve_and_enrich` toléré jusqu'au câblage Task 4).

---

## Phase 3 — Champ + câblage

### Task 3 : Champ `LeadContact.is_decision_maker`

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter le champ**

Dans la struct `LeadContact`, ajouter avant la fermeture `}` :

```rust
    /// `true` si ce contact est un décideur résolu (v2 premium).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub is_decision_maker: bool,
```

- [ ] **Step 2: Compléter les 2 sites de construction existants**

Dans les `contacts.push(LeadContact { ... })` (≈1091 et ≈1266), ajouter `is_decision_maker: false,`. (Le dérive `Default` couvre `..Default::default()` ailleurs, mais ces 2 sites listent les champs explicitement → les compléter.)

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile. (utoipa `LeadContact` déjà enregistré ; nouveau champ repris automatiquement. `bool` est `ToSchema`.)

---

### Task 4 : Remplacer la boucle dm + brancher `resolve_and_enrich` (sync)

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Supprimer la boucle inline `for dm in score.key_decision_makers`**

Dans le bloc `if config.is_premium`, repérer le bloc qui commence par `for dm in score.key_decision_makers {` et se termine à la fermeture de cette boucle (juste avant le commentaire `// ── Enrichissement firmographique V2`). SUPPRIMER toute cette boucle (la fusion sera faite par `resolve_and_enrich`). Conserver l'assignation `company.value_proposition = score.value_proposition;` qui la précède.

> Important : `score.key_decision_makers` sera désormais consommé par `resolve_and_enrich` (Step 2), donc ne pas le déplacer/cloner avant. Si le borrow-checker se plaint (score partiellement déplacé), récupérer la liste dans une variable AVANT le bloc enrich : `let llm_dms = std::mem::take(&mut score.key_decision_makers);` (rendre `score` mut si nécessaire), puis la passer à `resolve_and_enrich`.

- [ ] **Step 2: Appeler `resolve_and_enrich` après l'enrichissement A**

Juste APRÈS le bloc `// ── Enrichissement firmographique V2 (Spec 1) ──` (après `enrichment_block = Some(block);` et la fermeture `}`), et AVANT le dorking LinkedIn, insérer :

```rust
                // ── Décideurs nommés garantis (Cluster C) ──
                crate::handlers::leads_decision_makers::resolve_and_enrich(
                    &state,
                    &mut contacts,
                    llm_dms,
                    company.dirigeant.clone(),
                    &req.domain,
                ).await;
```

(`llm_dms` = la liste récupérée au Step 1. `company.dirigeant` est peuplé par l'enrich A juste au-dessus.)

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile. Le dorking LinkedIn et `verify_and_annotate_contacts` (B) restent appelés après — les emails de décideurs déjà vérifiés sont en cache (B), donc la passe B ne re-sonde pas.

- [ ] **Step 4: Vérifier l'absence de régression de comptage**

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich::tests::billable_excludes_invalid_only_contacts`
Expected: PASS (la logique de billing du Cluster B est inchangée).

---

### Task 5 : Parité async (sweeper)

**Files:** Modify `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: Appeler la résolution décideurs côté async**

Dans `scan_and_score`, branche `is_premium`, le pipeline async travaille sur un lead JSON unique (pas une liste de `LeadContact`). La résolution décideurs sur un seul lead JSON n'a pas de `contacts` à enrichir de la même façon. **Décision (documentée) :** côté async, on n'a pas de structure `Vec<LeadContact>` ; on se limite à garantir le dirigeant INSEE comme décideur dans le `merge_patch` (déjà couvert par l'enrichissement A qui pose `dirigeant`), et on **ne** lance **pas** la génération d'emails de décideurs en async (pas de liste de contacts multi-décideurs dans ce chemin).

Ajouter, dans le `serde_json::json!` du `merge_patch` premium, une clé reflétant que le dirigeant est un décideur si présent :

```rust
                "dirigeant_is_decision_maker": enrichment.fields.get("dirigeant").is_some(),
```

> Note honnête : l'async opère lead-par-lead sur du JSON, pas sur `Vec<LeadContact>` ; la résolution multi-décideurs + génération d'emails est une capacité du chemin SYNC (`/v2/leads/extract`). Le chemin async garantit le dirigeant INSEE (déjà fait par A) et le signale. Ce n'est PAS un stub masqué : c'est une différence assumée de forme de données entre sync (contacts structurés) et async (lead JSON agrégé). Si une parité complète est requise plus tard, elle nécessitera de restructurer le payload async — hors périmètre de ce cluster.

- [ ] **Step 2: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 4 — Surface publique

### Task 6 : Frontend badge "Décideur" + i18n

**Files:** Modify `frontend/src/components/products/LeadResultBody.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Étendre le type `LeadContact` (TS)**

Ajouter à l'interface `LeadContact` : `is_decision_maker?: boolean;`

- [ ] **Step 2: Afficher le badge**

Dans le rendu d'un contact, si `contact.is_decision_maker`, afficher un badge `t('products.lead_generation.decision_maker.badge')` (style accent, distinct du badge statut email du Cluster B). Réutiliser les classes de badge existantes. AUCUN texte en dur.

- [ ] **Step 3: Clés i18n FR + EN**

`fr.json` sous `products.lead_generation` :
```json
"decision_maker": { "badge": "Décideur" }
```
`en.json` (miroir) :
```json
"decision_maker": { "badge": "Decision-maker" }
```
Insérer dans le bloc ACTIF (celui avec `hero`/`enrichment`/`email_status`). Valider le JSON.

- [ ] **Step 4: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur. JSON FR/EN valides.

---

### Task 7 : Page produit — argument décideurs

**Files:** Modify `frontend/src/pages/products/LeadGeneration.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Section "le bon interlocuteur"**

Ajouter une section/bullet (ton directeurs commerciaux), libellés via `t('products.lead_generation.decision_makers_section.*')`, sans fuite tech. Pattern cohérent avec les sections existantes (ex `premium_enrichment`).

- [ ] **Step 2: Clés i18n FR + EN**

FR sous `products.lead_generation` :
```json
"decision_makers_section": {
  "section": "DÉCIDEURS",
  "title": "Le bon interlocuteur, avec son email vérifié",
  "description": "On identifie les dirigeants et décideurs de chaque entreprise, on reconstitue leur email professionnel nominatif et on le vérifie avant livraison. Vos commerciaux parlent à la bonne personne, du premier coup."
}
```
EN miroir :
```json
"decision_makers_section": {
  "section": "DECISION-MAKERS",
  "title": "The right person, with a verified email",
  "description": "We identify each company's directors and decision-makers, reconstruct their nominative work email and verify it before delivery. Your reps reach the right person on the first try."
}
```

- [ ] **Step 3: Vérifier**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 5 — Vérification finale

### Task 8 : Revue de cohérence

- [ ] **Step 1: Compilation**

Run: `cargo check -p neuro-api`
Expected: 0 erreur, pas de warning dead-code sur `leads_decision_makers`.

- [ ] **Step 2: Tests**

Run: `cargo test -p neuro-api --bin neuro-api leads_decision_makers && cargo test -p neuro-api --bin neuro-api leads_enrich`
Expected: tous PASS (6 `leads_decision_makers` + 8 `leads_enrich`).

- [ ] **Step 3: Checklist invariants**

- [ ] V2 only : résolution appelée uniquement dans le bloc `is_premium`.
- [ ] sync : `resolve_and_enrich` câblé ; async : dirigeant INSEE garanti (différence de forme documentée, pas un stub masqué).
- [ ] 4 lieux frontend : type TS + badge `LeadResultBody` + i18n FR + EN.
- [ ] Jamais de drop : décideurs sans email conservés + annotés.
- [ ] [[linkedin-no-direct-scraping]] : URL via dorking uniquement, aucune requête linkedin.com ajoutée.
- [ ] Cap SMTP : 4 candidats max/décideur, arrêt au 1er deliverable, cache B réutilisé.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 sources unifiées → Task 2 (resolve_and_enrich, fusion LLM+INSEE) ; §5 inférence/génération/vérif → Tasks 1-2 ; §6 annotation+is_decision_maker → Tasks 2-3 ; §7 câblage sync+async → Tasks 4-5 ; §8 surface publique → Tasks 6-7 ; §9 tests → Tasks 1-2,8 ; §10 invariants → Task 8.
- **Placeholders :** aucun bloc de code laissé vide. Task 5 documente honnêtement la différence sync/async (forme de données), conforme à no-stubs (pas de faux comportement).
- **Cohérence des types :** `EmailPattern`/`split_name`/`generate_candidates`/`infer_pattern`/`normalize_name`/`pick_email_domain` (Task 1-2) utilisés par `resolve_and_enrich` (Task 2) ; `verify_email_cached`→`EmailVerification`/`EmailStatus` (Cluster B) ; `DecisionMaker` (scoring) ; `LeadContact.is_decision_maker` (Task 3) lu par le frontend (Task 6). `score.key_decision_makers` consommé via `std::mem::take` (Task 4) cohérent avec la suppression de la boucle.
- **À valider à l'exécution (signalé inline) :** mut sur `score` pour `std::mem::take` ; emplacement exact de la boucle dm à supprimer ; `LeadContact` a bien `Default` (vérifié, ajouté au Cluster B).
```
