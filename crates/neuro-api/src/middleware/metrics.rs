//! Middleware de métriques personnalisées
//!
//! Ce module fournit un middleware pour collecter des métriques
//! détaillées sur les requêtes HTTP : durée, codes de statut,
//! endpoints utilisés, etc.

use axum::{extract::Request, middleware::Next, response::Response};
use std::time::Instant;
use tracing::{info, warn};

/// Middleware de métriques personnalisées
///
/// Collecte des métriques détaillées sur chaque requête :
/// - Durée de traitement
/// - Code de statut HTTP
/// - Endpoint appelé
/// - Type de requête (GET, POST, etc.)
///
/// Les métriques sont loggées pour analyse et monitoring.
pub async fn metrics_middleware(req: Request, next: Next) -> Response {
    let start = Instant::now();

    // Extraire les informations de la requête
    let method = req.method().clone();
    let uri = req.uri().clone();
    let path = uri.path().to_string();
    let query = uri.query().unwrap_or("").to_string();

    // Traiter la requête
    let response = next.run(req).await;

    // Calculer la durée
    let duration = start.elapsed();
    let duration_ms = duration.as_millis();
    let duration_us = duration.as_micros();

    // Extraire le code de statut
    let status = response.status();

    // Informations sur l'utilisateur si disponible
    let user_info = response
        .extensions()
        .get::<crate::middleware::auth::Claims>()
        .map(|claims| format!("user:{}", claims.user_id.clone()))
        .unwrap_or_else(|| "anonymous".to_string());

    // Log des métriques structurées
    if status.is_success() {
        info!(
            method = %method,
            path = %path,
            query = %query,
            status = %status.as_u16(),
            duration_ms = %duration_ms,
            duration_us = %duration_us,
            user = %user_info,
            "Request completed successfully"
        );
    } else if status.is_client_error() {
        warn!(
            method = %method,
            path = %path,
            query = %query,
            status = %status.as_u16(),
            duration_ms = %duration_ms,
            duration_us = %duration_us,
            user = %user_info,
            "Client error response"
        );
    } else if status.is_server_error() {
        warn!(
            method = %method,
            path = %path,
            query = %query,
            status = %status.as_u16(),
            duration_ms = %duration_ms,
            duration_us = %duration_us,
            user = %user_info,
            "Server error response"
        );
    }

    // Ajouter des headers de métriques à la réponse
    let mut response = response;
    let headers = response.headers_mut();

    // Header personnalisé avec la durée de traitement
    if let Ok(duration_header) = axum::http::HeaderValue::from_str(&format!("{}ms", duration_ms)) {
        headers.insert(
            axum::http::HeaderName::from_static("x-processing-time"),
            duration_header,
        );
    }

    response
}

/// Fonctions utilitaires pour les métriques
pub mod utils {
    use std::time::{Duration, Instant};

    /// Structure pour mesurer la durée d'une opération
    pub struct Timer {
        start: Instant,
        label: String,
    }

    impl Timer {
        /// Crée un nouveau timer avec un label
        pub fn new(label: impl Into<String>) -> Self {
            Self {
                start: Instant::now(),
                label: label.into(),
            }
        }

        /// Termine le timer et log la durée
        pub fn finish(self) {
            let elapsed = self.start.elapsed();
            tracing::info!(
                label = %self.label,
                duration_ms = %elapsed.as_millis(),
                "Operation completed"
            );
        }

        /// Retourne la durée écoulée sans terminer le timer
        pub fn elapsed(&self) -> Duration {
            self.start.elapsed()
        }
    }

    /// Mesure la durée d'une opération asynchrone
    pub async fn measure_async<F, Fut, T>(label: &str, f: F) -> T
    where
        F: FnOnce() -> Fut,
        Fut: std::future::Future<Output = T>,
    {
        let timer = Timer::new(label);
        let result = f().await;
        timer.finish();
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_timer() {
        let timer = utils::Timer::new("test_operation");
        tokio::time::sleep(tokio::time::Duration::from_millis(10)).await;
        let elapsed = timer.elapsed();
        assert!(elapsed >= tokio::time::Duration::from_millis(10));
    }
}
