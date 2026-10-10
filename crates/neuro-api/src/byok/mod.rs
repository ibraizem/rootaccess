//! BYOK (Bring Your Own Key) — clés API tierces apportées par les users.
//!
//! Permet à un user du tier BYOK d'enregistrer sa propre clé fournisseur
//! (OpenAI / Anthropic / Cerebras). Au moment d'un `/v1/answer`, le routeur
//! détecte le provider cible, lookup la clé BYOK active du user, la déchiffre
//! et l'injecte dans l'appel HTTP au lieu d'utiliser la clé du serveur.
//!
//! ## Sécurité
//!
//! - Master key 32 bytes chargée depuis `BYOK_ENCRYPTION_KEY` (hex 64 chars).
//! - Si absente au boot : feature désactivée, INSERT renvoie 503.
//! - Chiffrement AES-256-GCM, nonce 12 bytes random par clé.
//! - Soft delete : `revoked_at` set au DELETE, audit trail préservé.
//!
//! ## Surface publique
//!
//! - `EncryptionKey::from_env()` — charge la master key au boot.
//! - `ByokStorage::register / lookup / revoke / list` — opérations SQL.
//! - `ByokKey::{provider, decrypt_with}` — entité retournée par les queries.
//!
//! ## Flow `/v1/answer` avec BYOK
//!
//! ```text
//! answer_handler
//!   ↓ provider = Provider::detect(req.model)
//!   ↓ if provider != Local && state.byok_encryption_key.is_some()
//!   ↓
//! ByokStorage::lookup_active(user_id, provider)
//!   ↓ found?
//!   ├─ Some(key) → key.decrypt_with(master) → SecretString
//!   │     ↓ stream_chat_completion_mm(..., override_key: Some(secret))
//!   │     ↓ billing : routing_fee_eur (0.0) — passerelle pure, gratuit
//!   └─ None     → fallback clé serveur, billing tier Standard/Pro normal
//! ```

pub mod encryption;
pub mod storage;

pub use encryption::EncryptionKey;
pub use storage::{ByokStorage, ByokError};

/// Routing fee facturé par requête quand l'utilisateur apporte sa propre clé.
/// (Le coût d'inférence est supporté par le compte fournisseur du user.)
///
/// Réexport stable depuis `crate::pricing` — source de vérité unique.
pub const BYOK_ROUTING_FEE_EUR: f64 = crate::pricing::ANSWER_BYOK_ROUTING_FEE_EUR;

#[cfg(test)]
mod cost_tests {
    use super::*;
    use crate::providers::Provider;

    #[test]
    fn byok_returns_routing_fee_regardless_of_provider() {
        assert_eq!(answer_cost_eur(&Provider::Cerebras, "x", true), BYOK_ROUTING_FEE_EUR);
        assert_eq!(answer_cost_eur(&Provider::OpenAI, "x", true), BYOK_ROUTING_FEE_EUR);
        assert_eq!(answer_cost_eur(&Provider::Anthropic, "x", true), BYOK_ROUTING_FEE_EUR);
        assert_eq!(answer_cost_eur(&Provider::Groq, "x", true), BYOK_ROUTING_FEE_EUR);
        assert_eq!(answer_cost_eur(&Provider::Google, "x", true), BYOK_ROUTING_FEE_EUR);
        // Local + BYOK = aussi routing fee (cas limite, pas attendu mais cohérent).
        assert_eq!(answer_cost_eur(&Provider::Local, "ra_rapide", true), BYOK_ROUTING_FEE_EUR);
    }

    #[test]
    fn byok_routing_is_free() {
        assert_eq!(BYOK_ROUTING_FEE_EUR, 0.0);
    }

    #[test]
    fn local_ra_rapide_uses_standard_fast_tier() {
        assert_eq!(answer_cost_eur(&Provider::Local, "ra_rapide", false), 0.002);
    }

    #[test]
    fn local_ra_equilibre_uses_standard_web_tier() {
        assert_eq!(answer_cost_eur(&Provider::Local, "ra_equilibre", false), 0.0025);
    }

    #[test]
    fn local_unknown_model_defaults_to_fast_tier() {
        // Tout autre nom local fallback sur le tarif fast (équivalent défaut).
        assert_eq!(answer_cost_eur(&Provider::Local, "anything-else", false), 0.002);
    }

    #[test]
    fn remote_providers_without_byok_use_pro_tier() {
        assert_eq!(answer_cost_eur(&Provider::Cerebras, "any", false), 0.0050);
        assert_eq!(answer_cost_eur(&Provider::OpenAI, "any", false), 0.0050);
        assert_eq!(answer_cost_eur(&Provider::Anthropic, "any", false), 0.0050);
        assert_eq!(answer_cost_eur(&Provider::Groq, "any", false), 0.0050);
        assert_eq!(answer_cost_eur(&Provider::Google, "any", false), 0.0050);
    }

    #[test]
    fn byok_routing_fee_is_cheaper_than_pro_tier() {
        let pro_cost = answer_cost_eur(&Provider::Cerebras, "any", false);
        let byok_cost = answer_cost_eur(&Provider::Cerebras, "any", true);
        assert!(byok_cost < pro_cost, "BYOK doit être moins cher que Pro");
        assert_eq!(byok_cost, 0.0, "BYOK est gratuit");
    }
}

/// Tarif `/v1/answer` selon le provider, le modèle et l'utilisation BYOK.
///
/// - `used_byok = true` → passerelle gratuite (`BYOK_ROUTING_FEE_EUR = 0.0` — l'user paie son provider, pas RootAccess)
/// - Provider::Local + model="ra_equilibre" → tier Standard web (0,0025 €)
/// - Provider::Local (autre modèle) → tier Standard fast (0,002 €)
/// - Cerebras / OpenAI / Anthropic / Groq / Google → tier Pro (0,0050 €) — coût provider distant inclus
pub fn answer_cost_eur(
    provider: &crate::providers::Provider,
    model: &str,
    used_byok: bool,
) -> f64 {
    if used_byok {
        return BYOK_ROUTING_FEE_EUR;
    }
    match provider {
        crate::providers::Provider::Local => {
            if model == "ra_equilibre" {
                crate::pricing::ANSWER_STANDARD_WEB_EUR
            } else {
                crate::pricing::ANSWER_STANDARD_FAST_EUR
            }
        }
        crate::providers::Provider::Cerebras
        | crate::providers::Provider::OpenAI
        | crate::providers::Provider::Anthropic
        | crate::providers::Provider::Groq
        | crate::providers::Provider::Google => crate::pricing::ANSWER_PRO_EUR,
    }
}

/// Lance un task tokio qui rafraîchit la gauge `ra_byok_keys_active_total`
/// toutes les 60s. Le task vit pour toute la durée du process.
///
/// Idempotent côté Prometheus : `set()` écrase la valeur précédente. Si la
/// table `byok_provider_keys` n'existe pas (migration non appliquée), le query
/// log un warn et la gauge reste à 0 — pas de crash.
pub fn spawn_active_keys_scraper(state: std::sync::Arc<crate::models::AppState>) {
    use std::time::Duration;
    use tokio::time::interval;

    tokio::spawn(async move {
        let mut tick = interval(Duration::from_secs(60));
        // Premier tick immédiat pour ne pas laisser la gauge à 0 pendant 60s au boot.
        loop {
            tick.tick().await;

            let rows: Result<Vec<(String, i64)>, _> = sqlx::query_as(
                "SELECT provider, COUNT(*)::BIGINT \
                 FROM byok_provider_keys \
                 WHERE revoked_at IS NULL \
                 GROUP BY provider",
            )
            .fetch_all(&state.db_pool)
            .await;

            match rows {
                Ok(counts) => {
                    // Reset les 3 providers connus à 0 d'abord (au cas où il n'y a plus
                    // aucune clé pour un provider donné → la gauge doit redescendre).
                    for p in ["cerebras", "openai", "anthropic"] {
                        crate::middleware::inference_metrics::BYOK_KEYS_ACTIVE
                            .with_label_values(&[p])
                            .set(0.0);
                    }
                    for (provider, count) in counts {
                        crate::middleware::inference_metrics::BYOK_KEYS_ACTIVE
                            .with_label_values(&[provider.as_str()])
                            .set(count as f64);
                    }
                }
                Err(e) => {
                    // Si la table n'existe pas (migration manquante), warn une seule
                    // fois suffit ; on retombera au prochain tick si la migration arrive.
                    tracing::warn!("BYOK active keys scraper: query failed ({}). Skipping tick.", e);
                }
            }
        }
    });
}
