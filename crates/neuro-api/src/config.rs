//! Configuration du serveur API Neuro
//!
//! Ce module définit la structure de configuration chargée depuis
//! les variables d'environnement avec validation et valeurs par défaut.

use anyhow::{Context, Result};
use secrecy::Secret;
use std::path::Path;
use tracing::{info, warn};

/// Configuration principale de l'application API
///
/// Contient tous les paramètres nécessaires au fonctionnement du serveur.
/// Les secrets sont protégés en mémoire via `Secret<String>`.
#[derive(Clone, Debug)]
pub struct AppConfig {
    pub database_url: Secret<String>,
    pub redis_url: String,
    pub jwt_secret: Secret<String>,
    pub stripe_secret_key: Secret<String>,
    pub stripe_webhook_secret: Secret<String>,
    pub sentry_dsn: Option<Secret<String>>,
    pub port: u16,
    pub database_pool_size: u32,
    pub model_path: String,
    pub draft_model_path: Option<String>,
    pub tokenizer_path: String,
    /// Chemin vers le `mmproj.gguf` (vision encoder + projector) à associer
    /// au modèle texte. Si `None`, on tente l'auto-détection : un fichier
    /// `*-mmproj.gguf` à côté de `MODEL_PATH`, sinon vision désactivée.
    pub mmproj_path: Option<String>,
    /// Chemin vers le binaire llama-tts (oul-c)
    pub tts_bin_path: String,
    /// Chemin vers le GGUF du modèle TTS (OuteTTS fine-tuné)
    pub tts_model_path: String,
    /// Chemin vers le GGUF du decodeur WavTokenizer
    pub tts_wavtokenizer_path: String,
}

impl AppConfig {
    /// Crée une configuration depuis les variables d'environnement
    ///
    /// # SOTA Features
    /// - Gestion sécurisée des secrets (zeroize/debugging masked)
    /// - Support dotenvy automatique si non chargé
    /// - Fail Fast sur les variables critiques
    pub fn from_env() -> Result<Self> {
        // Chargement .env si présent (ignore erreur si absent)
        let _ = dotenvy::dotenv();

        let database_url = get_env_secret("DATABASE_URL")?;
        let stripe_secret_key = std::env::var("STRIPE_SECRET_KEY")
            .map(Secret::new)
            .unwrap_or_else(|_| {
                warn!(
                    "⚠️  STRIPE_SECRET_KEY manquant. Mode 'Bypass' activé (Paiements désactivés)."
                );
                Secret::new("sk_test_bypassed".to_string())
            });

        let stripe_webhook_secret = std::env::var("STRIPE_WEBHOOK_SECRET")
            .map(Secret::new)
            .unwrap_or_else(|_| {
                warn!("⚠️  STRIPE_WEBHOOK_SECRET manquant. Webhooks désactivés.");
                Secret::new("whsec_bypassed".to_string())
            });

        // Gestion JWT Secret avec validation stricte
        let jwt_secret = match std::env::var("JWT_SECRET") {
            Ok(s) => {
                if s.len() < 32 {
                    if cfg!(debug_assertions) {
                        warn!(
                            "⚠️  JWT_SECRET est très court (< 32 chars). Sécurité faible en DEV."
                        );
                    } else {
                        return Err(anyhow::anyhow!(
                            "🔴 CRITIQUE PROD: JWT_SECRET doit avoir au minimum 32 caractères. Actuellement: {} chars",
                            s.len()
                        ));
                    }
                }
                Secret::new(s)
            }
            Err(_) => {
                if cfg!(debug_assertions) {
                    let s = generate_random_secret();
                    warn!("⚠️  JWT_SECRET non défini. Génération d'un secret DEV (64 chars aléatoires).");
                    Secret::new(s)
                } else {
                    return Err(anyhow::anyhow!(
                        "🔴 CRITIQUE PROD: JWT_SECRET est obligatoire en production"
                    ));
                }
            }
        };

        let mut config = Self {
            database_url,
            redis_url: std::env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://localhost:6379".to_string()),
            jwt_secret,
            stripe_secret_key,
            stripe_webhook_secret,
            sentry_dsn: std::env::var("SENTRY_DSN").ok().map(Secret::new),
            port: match std::env::var("PORT") {
                Ok(p) => match p.parse::<u16>() {
                    Ok(port) => port,
                    Err(_) => {
                        warn!("⚠️  PORT invalide ('{}'), fallback à 3000", p);
                        3000
                    }
                },
                Err(_) => 3000,
            },
            database_pool_size: std::env::var("DATABASE_POOL_SIZE")
                .ok()
                .and_then(|p| p.parse().ok())
                .unwrap_or(50),

            model_path: std::env::var("MODEL_PATH")
                .unwrap_or_else(|_| "models/web/baguettotron_v10.aic".to_string()),

            draft_model_path: std::env::var("DRAFT_MODEL_PATH").ok(),

            tokenizer_path: std::env::var("TOKENIZER_PATH")
                .unwrap_or_else(|_| "models/web/tokenizer.json".to_string()),

            mmproj_path: std::env::var("MMPROJ_PATH").ok().filter(|s| !s.is_empty()),

            tts_bin_path: resolve_tts_path(
                std::env::var("TTS_BIN_PATH").ok(),
                "third_party/oul-c/build/bin/llama-tts",
            ),

            tts_model_path: resolve_tts_path(
                std::env::var("TTS_MODEL_PATH").ok(),
                "models/darija-tts-q8_0.gguf",
            ),

            tts_wavtokenizer_path: resolve_tts_path(
                std::env::var("TTS_WAVTOKENIZER_PATH").ok(),
                "models/wavtokenizer-large-75-f16.gguf",
            ),
        };

        // Auto-détection mmproj : si MMPROJ_PATH absent, on cherche un
        // fichier `<model>-mmproj.gguf` ou `mmproj.gguf` à côté du model.
        if config.mmproj_path.is_none() {
            use std::path::Path;
            let model = Path::new(&config.model_path);
            if let Some(parent) = model.parent() {
                let stem = model.file_stem().and_then(|s| s.to_str()).unwrap_or("");
                let candidates = [
                    parent.join(format!("{stem}-mmproj.gguf")),
                    parent.join(format!("{stem}.mmproj.gguf")),
                    parent.join("mmproj.gguf"),
                ];
                for c in candidates {
                    if c.exists() {
                        info!("📷 mmproj auto-détecté : {}", c.display());
                        config.mmproj_path = Some(c.to_string_lossy().into_owned());
                        break;
                    }
                }
            }
        }

        #[cfg(debug_assertions)]
        {
            use std::path::Path;
            if !Path::new(&config.model_path).exists() {
                warn!("⚠️  MODEL_PATH inexistant: '{}'", config.model_path);
            }
            if !Path::new(&config.tokenizer_path).exists() {
                warn!("⚠️  TOKENIZER_PATH inexistant: '{}'", config.tokenizer_path);
            }
            if let Some(ref draft) = config.draft_model_path {
                if !Path::new(draft).exists() {
                    warn!(
                        "⚠️  DRAFT_MODEL_PATH inexistant: '{}'. Speculative decoding désactivé.",
                        draft
                    );
                }
            }

            if std::env::var("CONFIG_VERBOSE").is_ok() {
                info!("🔍 Config détaillée (DEV): database_url=[REDACTED], redis_url={}",
                    config.redis_url);
            }
        }

        info!("🔧 Configuration chargée : {}", config.sanitized_display());
        Ok(config)
    }

    /// Affiche une version sécurisée de la config (secrets masqués)
    pub fn sanitized_display(&self) -> String {
        format!(
            "AppConfig {{ port: {}, db_pool: {}, model: '{}', tokenizer: '{}', tts_model: '{}', jwt: [REDACTED], stripe: [REDACTED] }}",
            self.port, self.database_pool_size, self.model_path, self.tokenizer_path, self.tts_model_path
        )
    }
}

// Helpers

/// Résout un chemin TTS : si relatif, le rend absolu depuis la racine du projet.
fn resolve_tts_path(env_val: Option<String>, default: &str) -> String {
    let raw = env_val.unwrap_or_else(|| default.to_string());
    let p = Path::new(&raw);
    if p.is_absolute() {
        return raw;
    }
    // CARGO_MANIFEST_DIR = crates/neuro-api → monter de 2 niveaux pour la racine
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(Path::parent)
        .expect("CARGO_MANIFEST_DIR should be 2 levels deep");
    root.join(&raw).to_string_lossy().into_owned()
}

fn get_env_secret(key: &str) -> Result<Secret<String>> {
    std::env::var(key)
        .map(Secret::new)
        .with_context(|| format!("Variable d'environnement obligatoire manquante: {}", key))
}

fn generate_random_secret() -> String {
    use rand::distributions::Alphanumeric;
    use rand::Rng;

    rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(64)
        .map(char::from)
        .collect()
}
