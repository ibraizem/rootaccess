//! Gestion d'erreurs pour l'API RootAccess
//!
//! Ce module définit les types d'erreurs unifiés de l'API avec conversion
//! automatique en réponses HTTP structurées.

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use validator::ValidationErrors;

/// Erreurs unifiées de l'API RootAccess
///
/// Cette enum centralise tous les types d'erreurs possibles dans l'API,
/// avec conversion automatique en réponses HTTP appropriées.
/// Utilise `thiserror` pour les messages d'erreur descriptifs.
#[derive(Error, Debug)]
pub enum ApiError {
    /// Erreur de base de données (SQLx)
    #[error("Erreur base de données: {0}")]
    Database(#[from] sqlx::Error),

    /// Erreur HTTP externe
    #[error("Erreur HTTP externe: {0}")]
    Http(String),

    /// Erreur Redis
    #[error("Erreur Redis: {0}")]
    Redis(#[from] redis::RedisError),

    /// Erreur d'authentification
    #[error("Erreur d'authentification: {0}")]
    Auth(String),

    /// Erreur de validation des données
    #[error("Erreur de validation: {0}")]
    Validation(String),

    /// Ressource non trouvée
    #[error("Non trouvé: {0}")]
    NotFound(String),

    /// Accès non autorisé (token invalide/expiré)
    #[error("Non autorisé")]
    Unauthorized,

    /// Accès interdit (permissions insuffisantes)
    #[error("Interdit")]
    Forbidden,

    /// Requête malformée
    #[error("Mauvaise requête: {0}")]
    BadRequest(String),

    /// Erreur interne du serveur
    #[error("Erreur interne du serveur")]
    Internal,

    /// Erreur de service tiers (Websurfx, Scraping)
    #[error("Service externe indisponible: {0}")]
    ExternalService(String),

    /// Erreur lors de l'inférence LLM
    #[error("Erreur inférence: {0}")]
    Inference(String),

    /// Erreur de scraping (contenu non trouvé ou format inattendu)
    #[error("Erreur de scraping: {0}")]
    Scraping(String),

    /// Erreur de parsing (JSON, XML malformé)
    #[error("Erreur de parsing: {0}")]
    Parse(String),

    /// Trop de requêtes (rate limit / backpressure)
    #[error("Trop de requêtes: {message}")]
    RateLimited { retry_after_secs: u64, message: String },
}

/// Structure de réponse d'erreur JSON
///
/// Format standardisé pour toutes les réponses d'erreur HTTP,
/// compatible avec les besoins des clients frontend.
#[derive(Serialize)]
struct ErrorResponse {
    /// Code d'erreur HTTP (ex: "404")
    error: String,
    /// Message d'erreur descriptif
    message: String,
    /// Détails des erreurs de validation (optionnel)
    #[serde(skip_serializing_if = "Option::is_none")]
    validation_errors: Option<Vec<ValidationErrorDetail>>,
}

/// Détail d'une erreur de validation
///
/// Structure pour les erreurs de validation détaillées,
/// incluant le champ et le message d'erreur.
#[derive(Serialize, Deserialize)]
struct ValidationErrorDetail {
    /// Nom du champ en erreur
    field: String,
    /// Message d'erreur pour ce champ
    message: String,
}

impl ApiError {
    /// Crée une erreur de validation depuis les erreurs du validateur
    ///
    /// Convertit les erreurs de validation `validator` en erreur API structurée,
    /// avec détails par champ pour faciliter le debugging côté client.
    ///
    /// # Arguments
    /// * `errors` - Erreurs de validation du crate `validator`
    ///
    /// # Retourne
    /// Erreur API de type `Validation` avec détails JSON
    pub fn from_validation_errors(errors: ValidationErrors) -> Self {
        let details: Vec<ValidationErrorDetail> = errors
            .field_errors()
            .iter()
            .flat_map(|(field, field_errors)| {
                field_errors.iter().map(|e| ValidationErrorDetail {
                    field: field.to_string(),
                    message: e.message.as_ref().map(|m| m.to_string()).unwrap_or_else(|| "Valeur invalide".to_string()),
                })
            })
            .collect();

        ApiError::Validation(serde_json::to_string(&details).unwrap_or_default())
    }
}

impl From<neuro_lib::LibError> for ApiError {
    fn from(err: neuro_lib::LibError) -> Self {
        match err {
            neuro_lib::LibError::Http(e) => ApiError::Http(e.to_string()),
            neuro_lib::LibError::Scraping(msg) => ApiError::Scraping(msg),
            neuro_lib::LibError::Parse(msg) => ApiError::Parse(msg),
            neuro_lib::LibError::Io(_e) => ApiError::Internal,
            neuro_lib::LibError::Json(e) => ApiError::Parse(e.to_string()),
            neuro_lib::LibError::RateLimit(msg) => ApiError::ExternalService(format!("Rate limit: {}", msg)),
            neuro_lib::LibError::Regex(e) => ApiError::Parse(e.to_string()),
        }
    }
}

impl From<reqwest::Error> for ApiError {
    fn from(err: reqwest::Error) -> Self {
        ApiError::Http(err.to_string())
    }
}

/// Conversion automatique en réponse HTTP
///
/// Implémente le trait `IntoResponse` d'Axum pour conversion automatique
/// des erreurs API en réponses HTTP avec codes de statut appropriés.
///
/// # Codes HTTP utilisés
/// - `500` : Erreurs base de données, Redis, erreurs internes
/// - `401` : Authentification échouée
/// - `403` : Permissions insuffisantes
/// - `404` : Ressource non trouvée
/// - `400` : Requête malformée ou validation échouée
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let mut retry_after: Option<u64> = None;
        let (status, error_message, validation_errors): (StatusCode, String, Option<Vec<ValidationErrorDetail>>) = match self {
            ApiError::Database(ref e) => {
                // Log le détail interne (visible serveur uniquement) — la réponse
                // client reste générique pour ne pas leak le schema DB.
                tracing::error!("🗄️  sqlx::Error détaillé : {e:?}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Erreur de base de données interne".to_string(), None)
            },
            ApiError::Http(ref e) => {
                tracing::error!("🌐 HTTP error détaillé : {e}");
                (StatusCode::BAD_GATEWAY, "Erreur de communication réseau".to_string(), None)
            },
            ApiError::Redis(ref e) => {
                tracing::error!("🔴 Redis error détaillé : {e:?}");
                (StatusCode::INTERNAL_SERVER_ERROR, "Erreur de cache système".to_string(), None)
            },
            ApiError::Auth(msg) => (StatusCode::UNAUTHORIZED, msg.clone(), None),
            ApiError::Validation(msg) => {
                let details: Option<Vec<ValidationErrorDetail>> = serde_json::from_str(&msg).ok();
                // Si le message est un JSON structuré de validation errors, on garde
                // le libellé générique + les détails parsés. Sinon, on expose le
                // message brut (ex: "Modèle 'xxx' invalide", "text[0] vide") pour
                // que le client puisse debugger sans deviner.
                let display_message = if details.is_some() {
                    "Données invalides".to_string()
                } else {
                    msg.clone()
                };
                (StatusCode::BAD_REQUEST, display_message, details)
            }
            ApiError::NotFound(msg) => (StatusCode::NOT_FOUND, msg.clone(), None),
            ApiError::Unauthorized => (StatusCode::UNAUTHORIZED, "Non autorisé".to_string(), None),
            ApiError::Forbidden => (StatusCode::FORBIDDEN, "Accès refusé".to_string(), None),
            ApiError::BadRequest(msg) => (StatusCode::BAD_REQUEST, msg.clone(), None),
            ApiError::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "Erreur interne du serveur".to_string(), None),
            ApiError::ExternalService(_) => (StatusCode::BAD_GATEWAY, "Service externe indisponible".to_string(), None),
            ApiError::Inference(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg.clone(), None),
            ApiError::Scraping(msg) => (StatusCode::BAD_GATEWAY, msg.clone(), None),
            ApiError::Parse(_) => (StatusCode::INTERNAL_SERVER_ERROR, "Erreur de traitement des données".to_string(), None),
            ApiError::RateLimited { retry_after_secs, message } => {
                retry_after = Some(retry_after_secs);
                (StatusCode::TOO_MANY_REQUESTS, message, None)
            }
        };

        if status.is_server_error() {
            tracing::error!("API Error ({}): {}", status, error_message);
        } else {
            tracing::warn!("API Warning ({}): {}", status, error_message);
        }

        let body = Json(ErrorResponse {
            error: status.as_u16().to_string(),
            message: error_message,
            validation_errors,
        });

        let mut resp = (status, body).into_response();
        if let Some(retry_after_secs) = retry_after {
            resp.headers_mut().insert(
                axum::http::header::RETRY_AFTER,
                axum::http::HeaderValue::from_str(&retry_after_secs.to_string()).unwrap(),
            );
        }
        resp
    }
}

/// Type de résultat unifié pour toutes les opérations API
///
/// Alias pratique pour `Result<T, ApiError>` utilisé partout dans l'API.
pub type ApiResult<T> = Result<T, ApiError>;
