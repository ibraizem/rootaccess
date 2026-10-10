//! Cross-org deduplication des domaines de leads.
//!
//! Pendant l'extraction de leads (`/v1/leads/extract` ou worker `neuro-worker`),
//! avant un nouveau scrape coûteux, on consulte la table `leads_global` :
//!   - si le domaine a déjà été scrapé par une autre org → on retourne la
//!     payload cachée sans re-scraper (économie infra + facturation honnête)
//!   - sinon → on indique au caller qu'il doit scraper, puis on persiste
//!     le résultat via `record_scrape()` pour bénéficier au prochain hit
//!
//! Le hash `sha256(normalize(domain))` sert de PK déterministe — pas de
//! fuzzy match (volontaire : éviter les faux positifs cross-org).
//!
//! ## Anti-leak : ce qu'on NE fait PAS
//!
//! - On NE révèle JAMAIS à un org A quelles autres orgs ont vu un domaine
//! - On NE retourne JAMAIS la liste des `organization_id` qui ont seen
//! - `distinct_orgs` est exposé comme **compteur agrégé** (sans identité)
//! - Cache cross-tenant = data flow lu+écrit en partagé, mais l'utilisateur
//!   final ne voit que sa propre vue (intra-org `leads`)
//!
//! ## Quand re-scraper même si cache ?
//!
//! Le caller passe un `max_age_secs` (typique : 30 jours). Si
//! `NOW() - last_seen_at > max_age` ou si `refresh_after IS NOT NULL AND
//! NOW() > refresh_after`, on retourne `DedupHit::Stale` et le caller
//! déclenche un re-scrape qui mettra à jour la row.

mod normalize;
mod store;

pub use normalize::normalize_domain;
pub use store::{check_or_insert, record_scrape, DedupHit, DedupResult};

use sha2::{Digest, Sha256};

/// Hash déterministe d'un domaine normalisé (sha256 → 32 bytes).
///
/// Utilisé comme PK de `leads_global.domain_hash`. Le caller doit toujours
/// passer par `normalize_domain()` d'abord :
///
/// ```ignore
/// let h = hash_domain(&normalize_domain("https://www.Stripe.com/about"));
/// // h == hash_domain(&normalize_domain("stripe.com"))
/// ```
pub fn hash_domain(normalized_domain: &str) -> Vec<u8> {
    let mut hasher = Sha256::new();
    hasher.update(normalized_domain.as_bytes());
    hasher.finalize().to_vec()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hash_is_stable_across_calls() {
        let a = hash_domain("stripe.com");
        let b = hash_domain("stripe.com");
        assert_eq!(a, b);
        assert_eq!(a.len(), 32);
    }

    #[test]
    fn hash_differs_per_domain() {
        let a = hash_domain("stripe.com");
        let b = hash_domain("notion.so");
        assert_ne!(a, b);
    }
}
