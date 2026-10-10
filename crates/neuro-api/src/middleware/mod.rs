//! Middlewares pour l'API Neuro Leads
//!
//! Ce module regroupe tous les middlewares utilisés dans l'API
//! pour la sécurité, monitoring et optimisation des performances.

/// Middleware d'authentification JWT
///
/// Valide les tokens JWT et injecte les claims utilisateur
/// dans les extensions de requête pour les handlers suivants.
pub mod auth;

/// Validation JWT via JWKS — bridge auth Allax CRM (better-auth) → RA.
///
/// Branché au pipeline middleware en priorité sur HS256 quand `JWT_JWKS_URL`
/// est défini (cf. `middleware/auth.rs` + `state.jwks_client`).
pub mod auth_jwks;

/// Middleware de métriques personnalisées
///
/// Collecte des métriques détaillées sur les requêtes HTTP
/// (durée, statut, endpoints) pour monitoring et optimisation.
#[allow(dead_code)]
pub mod metrics;

/// Middleware de limitation de taux
///
/// Protège l'API contre les abus en limitant les requêtes
/// par adresse IP et par utilisateur authentifié.
pub mod rate_limit_lua;

/// Middleware de gestion de la facturation
///
/// Gère la consommation de crédits et la facturation des utilisateurs
/// pour les services de l'API.
pub mod billing;

pub mod admin_guard;

/// Middleware kill-switch admin par endpoint `/v1/*`.
///
/// Vérifie la clé Redis `admin:api:<endpoint>:enabled` (cache Moka 5s).
/// Si l'admin a toggled OFF un endpoint, retourne **503** avec body explicite
/// sans toucher au handler ni débiter de crédits.
pub mod api_enabled;

/// Middleware `Idempotency-Key` (à la Stripe).
///
/// Cache la réponse JSON 2xx 24h en Redis, scopée par
/// `(organization_id, method, path, key)`. Les retries portant la même
/// clé reçoivent la réponse cachée sans réexécuter le handler ni
/// re-débiter les crédits.
pub mod idempotency;

/// Métriques Prometheus spécifiques au pipeline d'inférence (compteurs et
/// histogrammes per-provider/per-phase, exposés sur `/metrics`).
pub mod inference_metrics;

/// Gate combiné pour les routes `/public/*` (démos sans auth) : injection
/// Claims anonymes + rate-limit IP strict (cf. `public_demo.rs`).
pub mod public_demo;
