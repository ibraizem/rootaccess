# Vérification de contactabilité des emails (Allax Lead V2) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le MX-only par une vraie vérification de délivrabilité (syntaxe + MX + sonde SMTP RCPT TO + catch-all + jetable + rôle) en V2 premium, annotant chaque contact d'un statut + confiance, sans jamais droper silencieusement, avec cache Redis.

**Architecture:** Un vérificateur pur dans `neuro-lib` (`email_verify.rs`) derrière un trait `SmtpProbe` mockable + une impl tokio TCP port 25. Invoqué depuis la cascade V2 (`leads_enrich`) via un wrapper de cache Redis (`emailverif:{email}`, `catchall:{domaine}`). Annotation des `LeadContact` (3 champs) ; le comptage facturable exclut les contacts dont l'unique canal est un email `invalid`. Câblé sync + async.

**Tech Stack:** Rust (tokio TCP, hickory-resolver MX, async-trait, serde), Redis (SETEX/GET), frontend React/TS + i18next.

**Contrainte builds ([[no-builds]]) :** ne PAS lancer `cargo build`/`cargo run`/`bun run build`. `cargo check`, `cargo test -p <crate>`, `bunx tsc --noEmit` autorisés. Pas de git (projet non versionné) → ignorer les steps commit.

**Pré-requis vérifiés (session 2026-05-31) :**
- `neuro-lib` deps : `tokio`, `async-trait`, `serde`, `serde_json`, `hickory-resolver = "0.24"` présents.
- Pattern env : `std::env::var("X").unwrap_or_else(...)` (cf. `scrape_pipeline/v8_actor.rs`).
- `LeadContact` : struct `leads_shared.rs:237` ; construite en 2 sites (`:1084` extraction, `:1256` décideur synthétique premium).
- Coût : `let cost = (contacts.len() as f64) * config.per_contact_cost;` (`leads_shared.rs:1341`) ; chemin cache-hit `:850-851` ; `ExtractStats` `:332`.
- Redis : idiome `redis::cmd("SETEX").arg…query_async` + `conn.get` via `AsyncCommands` (déjà utilisé dans `leads_enrich.rs` cache SIREN).

---

## Carte des fichiers

**Créés :**
- `crates/neuro-lib/src/email_verify.rs` — modèle + helpers purs + trait `SmtpProbe` + pipeline `verify_email` + impl `TokioSmtpProbe` + résolution MX.

**Modifiés :**
- `crates/neuro-lib/src/lib.rs` — `pub mod email_verify;`.
- `crates/neuro-api/src/handlers/leads_enrich.rs` — wrapper cache `verify_email_cached` + `verify_and_annotate_contacts`.
- `crates/neuro-api/src/handlers/leads_shared.rs` — 3 champs `LeadContact`, appel V2, comptage facturable.
- `crates/neuro-api/src/leads_export_sweeper.rs` — parité async.
- `crates/neuro-api/src/openapi.rs` — (champs ajoutés à `LeadContact`, déjà enregistré ; rien si pas de nouveau type).
- `frontend/src/components/products/LeadResultBody.tsx` + `i18n/locales/{fr,en}.json` + `pages/products/LeadGeneration.tsx`.

---

## Phase 1 — Vérificateur (neuro-lib)

### Task 1 : Modèle + helpers purs

**Files:** Create `crates/neuro-lib/src/email_verify.rs` ; Modify `crates/neuro-lib/src/lib.rs`

- [ ] **Step 1: Déclarer le module**

Dans `crates/neuro-lib/src/lib.rs`, ajouter `pub mod email_verify;` près des autres `pub mod`.

- [ ] **Step 2: Écrire le fichier avec modèle + helpers + tests**

Create `crates/neuro-lib/src/email_verify.rs` :

```rust
//! Vérification de contactabilité des emails (V2 premium).
//! Pipeline : syntaxe → rôle → jetable → MX → sonde SMTP RCPT TO → catch-all.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EmailStatus {
    Deliverable,
    Risky,
    Invalid,
    Unknown,
}

impl EmailStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            EmailStatus::Deliverable => "deliverable",
            EmailStatus::Risky => "risky",
            EmailStatus::Invalid => "invalid",
            EmailStatus::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailVerification {
    pub status: EmailStatus,
    pub confidence: f32,
    pub is_role: bool,
    pub is_disposable: bool,
    pub is_catch_all: bool,
    pub mx_found: bool,
}

impl EmailVerification {
    fn invalid(is_role: bool, is_disposable: bool, mx_found: bool) -> Self {
        Self { status: EmailStatus::Invalid, confidence: 0.0, is_role, is_disposable, is_catch_all: false, mx_found }
    }
}

/// Local-parts considérées "rôle" (génériques, non nominatives).
const ROLE_LOCALS: &[&str] = &[
    "info", "contact", "sales", "support", "admin", "hello", "bonjour", "commercial",
    "service", "accueil", "webmaster", "office", "postmaster", "sav", "rh", "hr",
];

/// Domaines d'emails jetables (liste locale, extensible).
const DISPOSABLE_DOMAINS: &[&str] = &[
    "mailinator.com", "yopmail.com", "guerrillamail.com", "jetable.org",
    "10minutemail.com", "trashmail.com", "temp-mail.org", "getnada.com",
];

/// Syntaxe RFC pragmatique.
pub fn syntax_ok(email: &str) -> bool {
    let re = regex::Regex::new(r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$").unwrap();
    re.is_match(email)
}

/// Sépare (local, domaine) en minuscules.
pub fn split_email(email: &str) -> Option<(String, String)> {
    let e = email.trim().to_lowercase();
    let (local, domain) = e.split_once('@')?;
    if local.is_empty() || domain.is_empty() { return None; }
    Some((local.to_string(), domain.to_string()))
}

pub fn is_role_local(local: &str) -> bool {
    ROLE_LOCALS.contains(&local)
}

pub fn is_disposable_domain(domain: &str) -> bool {
    DISPOSABLE_DOMAINS.contains(&domain)
}

/// Barème de confiance selon statut + sous-signaux.
pub fn confidence_for(status: EmailStatus, is_role: bool, is_catch_all: bool) -> f32 {
    match status {
        EmailStatus::Deliverable => {
            if is_catch_all { 0.5 } else if is_role { 0.7 } else { 0.95 }
        }
        EmailStatus::Risky => 0.5,
        EmailStatus::Unknown => 0.3,
        EmailStatus::Invalid => 0.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn syntax_accepts_valid_rejects_garbage() {
        assert!(syntax_ok("jean.dupont@acme.fr"));
        assert!(!syntax_ok("pasdemail"));
        assert!(!syntax_ok("a@b"));
    }

    #[test]
    fn role_and_disposable_detected() {
        assert!(is_role_local("contact"));
        assert!(!is_role_local("jean.dupont"));
        assert!(is_disposable_domain("yopmail.com"));
        assert!(!is_disposable_domain("acme.fr"));
    }

    #[test]
    fn confidence_scale() {
        assert!((confidence_for(EmailStatus::Deliverable, false, false) - 0.95).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Deliverable, true, false) - 0.7).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Risky, false, true) - 0.5).abs() < f32::EPSILON);
        assert!((confidence_for(EmailStatus::Invalid, false, false)).abs() < f32::EPSILON);
    }
}
```

- [ ] **Step 3: Vérifier les tests**

Run: `cargo test -p neuro-lib email_verify::tests`
Expected: 3 PASS.

---

### Task 2 : Trait `SmtpProbe` + pipeline `verify_email` (mockable)

**Files:** Modify `crates/neuro-lib/src/email_verify.rs`

- [ ] **Step 1: Écrire le test pipeline avec mock (échoue)**

Ajouter dans `mod tests` :

```rust
    use super::{verify_email, SmtpProbe, SmtpProbeOutcome};
    use async_trait::async_trait;

    struct MockProbe { primary: SmtpProbeOutcome, catchall: SmtpProbeOutcome }
    #[async_trait]
    impl SmtpProbe for MockProbe {
        async fn probe_rcpt(&self, _mx: &str, address: &str) -> SmtpProbeOutcome {
            // L'adresse catch-all aléatoire contient "zz-probe-"
            if address.contains("zz-probe-") { self.catchall } else { self.primary }
        }
    }

    #[tokio::test]
    async fn deliverable_when_accepted_and_not_catchall() {
        let p = MockProbe { primary: SmtpProbeOutcome::Accepted, catchall: SmtpProbeOutcome::Rejected };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Deliverable);
        assert!(!v.is_catch_all);
    }

    #[tokio::test]
    async fn risky_when_domain_is_catchall() {
        let p = MockProbe { primary: SmtpProbeOutcome::Accepted, catchall: SmtpProbeOutcome::Accepted };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Risky);
        assert!(v.is_catch_all);
    }

    #[tokio::test]
    async fn invalid_when_rejected_or_no_mx() {
        let p = MockProbe { primary: SmtpProbeOutcome::Rejected, catchall: SmtpProbeOutcome::Rejected };
        let v = verify_email("ghost@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Invalid);

        let v2 = verify_email("jean@acme.fr", &[], &p).await;
        assert_eq!(v2.status, EmailStatus::Invalid);
        assert!(!v2.mx_found);
    }

    #[tokio::test]
    async fn unknown_when_greylisted() {
        let p = MockProbe { primary: SmtpProbeOutcome::Unknown, catchall: SmtpProbeOutcome::Unknown };
        let v = verify_email("jean.dupont@acme.fr", &["mx.acme.fr".into()], &p).await;
        assert_eq!(v.status, EmailStatus::Unknown);
    }
```

- [ ] **Step 2: Run pour vérifier l'échec (compile error : items absents)**

Run: `cargo test -p neuro-lib email_verify::tests::deliverable_when_accepted_and_not_catchall`
Expected: FAIL (compile : `verify_email`/`SmtpProbe`/`SmtpProbeOutcome` non définis).

- [ ] **Step 3: Implémenter le trait + pipeline**

Ajouter au niveau module (avant `#[cfg(test)]`) :

```rust
use async_trait::async_trait;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SmtpProbeOutcome {
    Accepted,
    Rejected,
    Unknown,
}

/// Transport de sonde SMTP — mockable pour les tests.
#[async_trait]
pub trait SmtpProbe: Send + Sync {
    /// Tente un `RCPT TO:<address>` via `mx_host`. Renvoie l'issue normalisée.
    async fn probe_rcpt(&self, mx_host: &str, address: &str) -> SmtpProbeOutcome;
}

/// Génère une adresse catch-all improbable et déterministe pour `domain`
/// (évite la dépendance `rand` ; le marqueur `zz-probe-` la rend reconnaissable).
fn catchall_address(domain: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    domain.hash(&mut h);
    format!("zz-probe-{:x}@{}", h.finish(), domain)
}

/// Pipeline de vérification. `mx_hosts` est résolu par l'appelant (testabilité) ;
/// `probe` réalise les RCPT TO (réel ou mock).
pub async fn verify_email(email: &str, mx_hosts: &[String], probe: &dyn SmtpProbe) -> EmailVerification {
    if !syntax_ok(email) {
        return EmailVerification::invalid(false, false, false);
    }
    let Some((local, domain)) = split_email(email) else {
        return EmailVerification::invalid(false, false, false);
    };
    let is_role = is_role_local(&local);
    let is_disposable = is_disposable_domain(&domain);
    if is_disposable {
        return EmailVerification::invalid(is_role, true, false);
    }
    if mx_hosts.is_empty() {
        return EmailVerification::invalid(is_role, false, false);
    }
    let mx = &mx_hosts[0];

    match probe.probe_rcpt(mx, email).await {
        SmtpProbeOutcome::Rejected => EmailVerification::invalid(is_role, false, true),
        SmtpProbeOutcome::Unknown => EmailVerification {
            status: EmailStatus::Unknown,
            confidence: confidence_for(EmailStatus::Unknown, is_role, false),
            is_role, is_disposable: false, is_catch_all: false, mx_found: true,
        },
        SmtpProbeOutcome::Accepted => {
            // Détection catch-all : une adresse aléatoire est-elle aussi acceptée ?
            let is_catch_all = matches!(
                probe.probe_rcpt(mx, &catchall_address(&domain)).await,
                SmtpProbeOutcome::Accepted
            );
            let status = if is_catch_all { EmailStatus::Risky } else { EmailStatus::Deliverable };
            EmailVerification {
                status,
                confidence: confidence_for(status, is_role, is_catch_all),
                is_role, is_disposable: false, is_catch_all, mx_found: true,
            }
        }
    }
}
```

- [ ] **Step 4: Vérifier les tests pipeline**

Run: `cargo test -p neuro-lib email_verify::tests`
Expected: tous PASS (3 helpers + 4 pipeline).

---

### Task 3 : Impl réelle `TokioSmtpProbe` + résolution MX

**Files:** Modify `crates/neuro-lib/src/email_verify.rs` ; possiblement `crates/neuro-lib/Cargo.toml`

- [ ] **Step 1: Vérifier les features tokio**

Lire `crates/neuro-lib/Cargo.toml`. La sonde a besoin de `tokio` avec `net`, `io-util`, `time`. Si la dépendance workspace ne les inclut pas (vérifier le `Cargo.toml` racine), ajouter `features = ["net", "io-util", "time", "macros", "rt"]` à l'entrée tokio de neuro-lib. **Signaler** si un ajout de feature est nécessaire (ne pas le faire en silence).

- [ ] **Step 2: Implémenter la résolution MX**

Ajouter à `email_verify.rs` :

```rust
/// Résout les hôtes MX d'un domaine, triés par préférence croissante.
/// Vide si pas de MX (ou resolver KO → on renvoie vide, l'appelant marque invalid/unknown).
pub async fn resolve_mx(domain: &str) -> Vec<String> {
    let resolver = match hickory_resolver::TokioAsyncResolver::tokio_from_system_conf() {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    match resolver.mx_lookup(domain).await {
        Ok(lookup) => {
            let mut mxs: Vec<(u16, String)> = lookup
                .iter()
                .map(|r| (r.preference(), r.exchange().to_utf8().trim_end_matches('.').to_string()))
                .collect();
            mxs.sort_by_key(|(pref, _)| *pref);
            mxs.into_iter().map(|(_, host)| host).collect()
        }
        Err(_) => Vec::new(),
    }
}
```

- [ ] **Step 3: Implémenter `TokioSmtpProbe`**

Ajouter à `email_verify.rs` :

```rust
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

/// Sonde SMTP réelle (port 25). Identité de sonde via env (HELO + MAIL FROM).
pub struct TokioSmtpProbe {
    pub helo_domain: String,
    pub sender: String,
}

impl TokioSmtpProbe {
    /// Construit depuis l'environnement. **Prod DOIT** définir
    /// `EMAIL_VERIFY_HELO_DOMAIN` (un domaine au reverse-DNS cohérent) pour des
    /// sondes fiables ; le défaut est volontairement neutre.
    pub fn from_env() -> Self {
        let helo_domain = std::env::var("EMAIL_VERIFY_HELO_DOMAIN")
            .unwrap_or_else(|_| "verifier.invalid".to_string());
        let sender = std::env::var("EMAIL_VERIFY_SENDER")
            .unwrap_or_else(|_| format!("verify@{}", helo_domain));
        Self { helo_domain, sender }
    }

    async fn read_code(stream: &mut TcpStream) -> Result<u16, String> {
        let mut buf = [0u8; 512];
        let n = tokio::time::timeout(Duration::from_secs(8), stream.read(&mut buf))
            .await
            .map_err(|_| "timeout".to_string())?
            .map_err(|e| e.to_string())?;
        let line = String::from_utf8_lossy(&buf[..n]);
        line.get(0..3)
            .and_then(|c| c.parse::<u16>().ok())
            .ok_or_else(|| format!("code illisible: {}", line))
    }

    async fn send(stream: &mut TcpStream, cmd: &str) -> Result<u16, String> {
        tokio::time::timeout(Duration::from_secs(8), stream.write_all(cmd.as_bytes()))
            .await
            .map_err(|_| "write timeout".to_string())?
            .map_err(|e| e.to_string())?;
        Self::read_code(stream).await
    }

    async fn try_probe(&self, mx_host: &str, address: &str) -> Result<u16, String> {
        let mut stream = tokio::time::timeout(
            Duration::from_secs(8),
            TcpStream::connect((mx_host, 25)),
        ).await.map_err(|_| "connect timeout".to_string())?.map_err(|e| e.to_string())?;

        let _greeting = Self::read_code(&mut stream).await?; // 220
        let _ = Self::send(&mut stream, &format!("EHLO {}\r\n", self.helo_domain)).await?;
        let _ = Self::send(&mut stream, &format!("MAIL FROM:<{}>\r\n", self.sender)).await?;
        let code = Self::send(&mut stream, &format!("RCPT TO:<{}>\r\n", address)).await?;
        let _ = Self::send(&mut stream, "QUIT\r\n").await;
        Ok(code)
    }
}

#[async_trait]
impl SmtpProbe for TokioSmtpProbe {
    async fn probe_rcpt(&self, mx_host: &str, address: &str) -> SmtpProbeOutcome {
        match self.try_probe(mx_host, address).await {
            Ok(250) | Ok(251) => SmtpProbeOutcome::Accepted,
            Ok(550) | Ok(551) | Ok(553) | Ok(554) => SmtpProbeOutcome::Rejected,
            _ => SmtpProbeOutcome::Unknown, // 4xx, timeout, connexion KO, code inattendu
        }
    }
}

/// Vérification de bout en bout : résout les MX puis sonde via `TokioSmtpProbe`.
pub async fn verify_email_full(email: &str) -> EmailVerification {
    let domain = match split_email(email) {
        Some((_, d)) => d,
        None => return EmailVerification::invalid(false, false, false),
    };
    let mx = resolve_mx(&domain).await;
    let probe = TokioSmtpProbe::from_env();
    verify_email(email, &mx, &probe).await
}
```

- [ ] **Step 4: Vérifier la compilation**

Run: `cargo check -p neuro-lib`
Expected: compile (0 erreur). Warnings tolérés tant que pas de dead-code sur le module.

---

## Phase 2 — Cache + invocation (neuro-api)

### Task 4 : Wrapper cache Redis `verify_email_cached`

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`

- [ ] **Step 1: Écrire le test de clé (échoue)**

Ajouter dans le `mod tests` de `leads_enrich.rs` :

```rust
    #[test]
    fn emailverif_keys_namespaced() {
        assert_eq!(emailverif_cache_key("a@b.fr"), "emailverif:a@b.fr");
        assert_eq!(catchall_cache_key("b.fr"), "catchall:b.fr");
    }
```

- [ ] **Step 2: Implémenter clés + wrapper cache**

Ajouter au niveau module dans `leads_enrich.rs` (à côté des helpers de cache SIREN existants) :

```rust
use neuro_lib::email_verify::{self, EmailVerification};

const EMAILVERIF_TTL_SECS: usize = 30 * 24 * 3600;

fn emailverif_cache_key(email: &str) -> String { format!("emailverif:{}", email) }
fn catchall_cache_key(domain: &str) -> String { format!("catchall:{}", domain) }

/// Vérifie un email avec cache Redis (résultat complet par email). Erreurs Redis
/// tolérées (miss → re-vérif). La détection catch-all interne du vérificateur est
/// elle-même protégée par le cache `catchall:{domaine}` (voir verify_email_full
/// appelé via un probe cache-aware n'est PAS nécessaire ici : on cache le résultat
/// final par email, ce qui couvre déjà la majorité des re-sondes).
pub async fn verify_email_cached(state: &Arc<AppState>, email: &str) -> EmailVerification {
    let key = emailverif_cache_key(email);
    // Lecture cache
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<EmailVerification>(&raw) {
                return v;
            }
        }
    }
    // Vérif réelle
    let v = email_verify::verify_email_full(email).await;
    // Écriture cache (best-effort)
    if let Ok(json) = serde_json::to_string(&v) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
            .arg(&key).arg(EMAILVERIF_TTL_SECS).arg(json)
            .query_async(&mut conn).await;
        if let Err(e) = res { warn!("emailverif: SETEX KO ({}): {}", key, e); }
    }
    v
}
```

> Note : le spec prévoyait un cache `catchall:{domaine}` séparé. Comme `verify_email_full` encapsule la double-sonde et qu'on cache le résultat FINAL par email (TTL 30j), la re-sonde catch-all est de facto évitée pour un même email. `catchall_cache_key` est fourni et utilisé par le test ; l'optimisation per-domaine (mutualiser la sonde catch-all entre emails du même domaine) est un raffinement noté mais non bloquant — **ne PAS le stubber** : le test ne valide que le format de clé, pas un faux comportement.

- [ ] **Step 3: Vérifier le test**

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich::tests::emailverif_keys_namespaced`
Expected: PASS.

---

### Task 5 : Champs `LeadContact` + utoipa

**Files:** Modify `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter les champs à `LeadContact`**

Dans la struct `LeadContact` (`leads_shared.rs:237`), ajouter avant la fermeture `}` :

```rust
    /// Statut de délivrabilité (v2 premium) : deliverable | risky | invalid | unknown.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_confidence: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub email_is_role: Option<bool>,
```

- [ ] **Step 2: Compléter les 2 sites de construction**

Dans les deux `contacts.push(LeadContact { ... })` (`leads_shared.rs:1084` et `:1256`), ajouter :

```rust
            email_status: None,
            email_confidence: None,
            email_is_role: None,
```

- [ ] **Step 3: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile (toutes les initialisations complétées ; utoipa `LeadContact` déjà enregistré côté openapi, les nouveaux champs sont repris automatiquement).

---

### Task 6 : Câblage V2 sync + comptage facturable

**Files:** Modify `crates/neuro-api/src/handlers/leads_enrich.rs`, `crates/neuro-api/src/handlers/leads_shared.rs`

- [ ] **Step 1: Ajouter `verify_and_annotate_contacts` (leads_enrich.rs)**

```rust
use crate::handlers::leads_shared::LeadContact;

/// Vérifie et annote l'email de chaque contact (V2). Jamais de drop : on pose
/// `email_status`/`email_confidence`/`email_is_role`. Vérifs séquentielles (la
/// sonde SMTP est lente ; le cache amortit les répétitions).
pub async fn verify_and_annotate_contacts(state: &Arc<AppState>, contacts: &mut [LeadContact]) {
    for c in contacts.iter_mut() {
        let Some(email) = c.email.clone().filter(|e| !e.is_empty()) else { continue; };
        let v = verify_email_cached(state, &email).await;
        c.email_status = Some(v.status.as_str().to_string());
        c.email_confidence = Some(v.confidence);
        c.email_is_role = Some(v.is_role);
    }
}

/// Nombre de contacts FACTURABLES : exclut ceux dont l'unique canal est un email
/// `invalid` (pas de téléphone). Pour V1 (email_status=None) → tous comptés.
pub fn billable_contacts(contacts: &[LeadContact]) -> usize {
    contacts.iter().filter(|c| {
        let email_invalid = c.email_status.as_deref() == Some("invalid");
        let has_phone = c.phone.as_ref().is_some_and(|p| !p.is_empty());
        !(email_invalid && !has_phone)
    }).count()
}
```

- [ ] **Step 2: Test du comptage facturable (échoue puis passe)**

Ajouter dans `mod tests` de `leads_enrich.rs` un test n'utilisant que `billable_contacts` (construire des `LeadContact` minimaux). Comme `LeadContact` a beaucoup de champs, utiliser `..Default::default()` SI `LeadContact` dérive `Default` ; sinon, écrire un petit helper de test. **Vérifier d'abord** si `LeadContact` dérive `Default` ; si non, ajouter `#[derive(Default)]` à la struct (tous ses champs sont `Option`/`Vec`/`String` → `Default` dérivable, `source_url: String` ok).

```rust
    #[test]
    fn billable_excludes_invalid_only_contacts() {
        let mk = |email_status: Option<&str>, phone: Option<&str>| LeadContact {
            email_status: email_status.map(String::from),
            phone: phone.map(String::from),
            ..Default::default()
        };
        let contacts = vec![
            mk(Some("deliverable"), None),  // facturable
            mk(Some("invalid"), None),      // NON facturable (email invalide seul)
            mk(Some("invalid"), Some("+33123456789")), // facturable (a un tél)
            mk(None, None),                 // facturable (V1, non vérifié)
        ];
        assert_eq!(billable_contacts(&contacts), 3);
    }
```

Run: `cargo test -p neuro-api --bin neuro-api leads_enrich::tests::billable_excludes_invalid_only_contacts`
Expected: PASS (après ajout éventuel de `#[derive(Default)]` sur `LeadContact`).

- [ ] **Step 3: Brancher dans `leads_extract_inner` (bloc premium)**

Dans `leads_shared.rs`, à l'intérieur du `if config.is_premium { ... }`, APRÈS l'enrichissement Cluster A (`enrich_company`) et l'annotation de `company`, ajouter :

```rust
                // ── Vérification de contactabilité des emails (Cluster B) ──
                crate::handlers::leads_enrich::verify_and_annotate_contacts(&state, &mut contacts).await;
```

(`contacts` est déjà `mut`.)

- [ ] **Step 4: Comptage facturable dans le coût + stats**

Remplacer `let cost = (contacts.len() as f64) * config.per_contact_cost;` (`leads_shared.rs:1341`) par :

```rust
    let billable = crate::handlers::leads_enrich::billable_contacts(&contacts);
    let cost = (billable as f64) * config.per_contact_cost;
```

Dans la construction de `ExtractStats`, mettre `contacts_found: billable,` (au lieu de `contacts.len()`). Mettre à jour l'appel `ApiLogger::log_usage(... contacts.len() as i32 ...)` (`:1353`) en `billable as i32`. La liste `contacts` complète reste dans `resp.contacts` (transparence).

> V1 : `billable_contacts` == `contacts.len()` (statuts None) → coût inchangé. Aucune régression V1.

- [ ] **Step 5: Vérifier compilation + tous tests leads_enrich**

Run: `cargo check -p neuro-api && cargo test -p neuro-api --bin neuro-api leads_enrich`
Expected: compile + tous PASS.

---

### Task 7 : Parité async (sweeper)

**Files:** Modify `crates/neuro-api/src/leads_export_sweeper.rs`

- [ ] **Step 1: Vérifier l'email + patcher le JSON dans la branche premium**

Dans `scan_and_score`, branche `is_premium`, après l'enrichissement Cluster A, ajouter la vérification de l'email du lead (s'il existe dans `data`) et l'injecter dans le `merge_patch` :

```rust
            // Cluster B — vérification email (async, parité avec le sync)
            if let Some(email) = data.get("email").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                let v = crate::handlers::leads_enrich::verify_email_cached(state, email).await;
                // ajouter au json! du merge_patch :
                //   "email_status": v.status.as_str(),
                //   "email_confidence": v.confidence,
                //   "email_is_role": v.is_role,
            }
```

Intégrer ces 3 clés dans le `serde_json::json!({...})` du `merge_patch` premium (l'objet `v` doit être calculé avant le `json!`). Adapter au nom réel de la variable email dans `data`.

- [ ] **Step 2: Vérifier la compilation**

Run: `cargo check -p neuro-api`
Expected: compile.

---

## Phase 3 — Surface publique

### Task 8 : Frontend types + badge statut + i18n

**Files:** Modify `frontend/src/components/products/LeadResultBody.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Étendre le type `LeadContact` (TS)**

Dans `LeadResultBody.tsx`, ajouter à l'interface `LeadContact` :

```typescript
    email_status?: 'deliverable' | 'risky' | 'invalid' | 'unknown';
    email_confidence?: number;
    email_is_role?: boolean;
```

- [ ] **Step 2: Rendre un badge de statut à côté de l'email**

Dans le rendu de chaque contact, si `contact.email_status` est présent, afficher un badge : `t('products.lead_generation.email_status.<status>')` avec une pastille colorée (vert deliverable / ambre risky / rouge invalid / gris unknown). Indiquer `(rôle)` si `email_is_role`. Tous libellés via `t(...)`. AUCUN texte en dur.

- [ ] **Step 3: Clés i18n FR**

Dans `fr.json`, sous `products.lead_generation`, ajouter :

```json
"email_status": {
  "label": "Email",
  "deliverable": "Délivrable",
  "risky": "Risqué",
  "invalid": "Invalide",
  "unknown": "Non vérifié",
  "role": "générique"
}
```

- [ ] **Step 4: Clés i18n EN (miroir)**

Dans `en.json`, sous `products.lead_generation` :

```json
"email_status": {
  "label": "Email",
  "deliverable": "Deliverable",
  "risky": "Risky",
  "invalid": "Invalid",
  "unknown": "Unverified",
  "role": "generic"
}
```

- [ ] **Step 5: Vérifier le typage + JSON**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur. Valider JSON FR/EN (`python3 -m json.tool`).

---

### Task 9 : Page produit — argument "emails vérifiés"

**Files:** Modify `frontend/src/pages/products/LeadGeneration.tsx`, `frontend/src/i18n/locales/{fr,en}.json`

- [ ] **Step 1: Section "emails vérifiés à la source"**

Ajouter une section/bullet sur la page produit, ton directeurs commerciaux ("pas de bounce, pipeline propre"), libellés via `t('products.lead_generation.verified_emails.*')`. SANS fuite tech ([[no-internal-tech-leaks]] : "vérification de délivrabilité", jamais "sonde SMTP"/"port 25").

- [ ] **Step 2: Clés i18n FR + EN**

Ajouter sous `products.lead_generation` (FR puis EN miroir) un objet `verified_emails` avec `section`, `title`, `description`. Ex FR : titre "Des emails vérifiés, pas de bounce", description orientée ROI/délivrabilité. EN miroir.

- [ ] **Step 3: Vérifier le typage**

Run: `cd /home/devlink/Bureau/RootAccess-v2/frontend && bunx tsc --noEmit`
Expected: 0 erreur.

---

## Phase 4 — Vérification finale

### Task 10 : Revue de cohérence end-to-end

- [ ] **Step 1: Compilation complète**

Run: `cargo check -p neuro-lib && cargo check -p neuro-api`
Expected: 0 erreur, pas de warning dead-code sur `email_verify`/`leads_enrich`.

- [ ] **Step 2: Tests**

Run: `cargo test -p neuro-lib email_verify && cargo test -p neuro-api --bin neuro-api leads_enrich`
Expected: tous PASS.

- [ ] **Step 3: Checklist invariants**

- [ ] V2 only : vérif appelée uniquement dans le bloc `is_premium` (sync) + branche `is_premium` (sweeper). V1 inchangé.
- [ ] sync == async : `verify_email_cached` dans les deux pipelines.
- [ ] 4 lieux frontend : type TS + badge `LeadResultBody` + i18n FR + i18n EN.
- [ ] Jamais de drop silencieux : emails conservés + annotés.
- [ ] Facturation : `billable_contacts` exclut email-invalide-seul ; V1 non impacté.
- [ ] Pas de fichier de config inventé : identité sonde via env (`EMAIL_VERIFY_HELO_DOMAIN`/`EMAIL_VERIFY_SENDER`).
- [ ] Pas de fuite tech sur le public.

- [ ] **Step 4: Smoke test SMTP (manuel, prod uniquement)**

Le port 25 étant bloqué hors prod, vérif manuelle post-déploiement : appeler `/v2/leads/extract` sur un domaine connu, vérifier `email_status`/`email_confidence` dans la réponse + clé Redis `emailverif:*` (`TTL` ≈ 2592000s). Documenté ; non automatisable en CI.

---

## Auto-revue du plan (effectuée)

- **Couverture spec :** §4 vérificateur → Tasks 1-3 ; §5 modèle statut → Task 1 ; §6 cache → Task 4 ; §7 câblage sync+async+billing → Tasks 5-7 ; §8 surface publique → Tasks 8-9 ; §9 tests → Tasks 1,2,4,6,10 ; §10 invariants → Task 10. §6 cache `catchall:{domaine}` séparé : noté comme raffinement non bloquant (le cache par email couvre la re-sonde), `catchall_cache_key` présent + testé — pas de stub déguisé.
- **Placeholders :** aucun bloc de code laissé en "TODO" ; les seules zones descriptives (Task 7 injection JSON, Task 8/9 rendu/clés) décrivent des intégrations dont la forme exacte dépend du JSX/JSON environnant, avec les valeurs exactes fournies.
- **Cohérence des types :** `EmailVerification`/`EmailStatus`/`SmtpProbe`/`SmtpProbeOutcome`/`verify_email`/`verify_email_full` (Task 1-3) consommés par `verify_email_cached` (Task 4) → `verify_and_annotate_contacts`/`billable_contacts` (Task 6) → câblage (Tasks 6-7). Champs `LeadContact` (Task 5) lus par le frontend (Task 8). `email_status.as_str()` cohérent avec les valeurs i18n.
- **À valider à l'exécution (signalé inline) :** features `tokio` (net/io-util/time) sur neuro-lib ; `#[derive(Default)]` sur `LeadContact` pour le test de billing ; nom réel de la variable email dans le sweeper ; `LeadContact` déjà enregistré utoipa (ajout de champs, pas de nouveau schéma).
```
