use std::sync::Arc;
use crate::{
    state::AppState,
    middleware::auth::Claims,
};
use sqlx::types::Uuid;
use tracing::warn;

pub struct ApiLogger;

impl ApiLogger {
    /// Enregistre asynchrone (Zero-Cost abstraction pour le client) la consommation exacte d'un endpoint
    #[allow(clippy::too_many_arguments)]
    pub fn log_usage(
        state: Arc<AppState>,
        claims: Claims,
        endpoint: String,
        input_tokens: i32,
        output_tokens: i32,
        latency_ms: i32,
        cost: f64,
        status_code: i32,
    ) {
        let org_id: String = claims.organization_id;
        let api_key_id: Option<Uuid> = claims.api_key_id;

        // Skip silencieux pour les visiteurs anonymes (routes /public/*) — le
        // middleware injecte un Claims dont org_id est vide. On ne veut
        // ni FK violation sur `organizations`, ni log de coût pour la démo.
        if org_id.is_empty() {
            return;
        }

        tokio::spawn(async move {
            // 1. Déduction SOTA des crédits du Wallet
            // Si c'est un call gratuit (0 cost), on ne fait qu'un enregistrement log
            if cost > 0.0 {
                let deduct_result = sqlx::query(
                    "UPDATE organizations
                     SET credits_remaining = credits_remaining - $1
                     WHERE id = $2 AND credits_remaining >= $1"
                )
                .bind(cost) // Conversion simple (si le backend gère en FLOAT pour des coûts d'APIs micro centimés)
                .bind(org_id.clone())
                .execute(&state.db_pool)
                .await;

                if let Err(e) = deduct_result {
                    warn!("Échec de déduction du portefeuille pour l'Org {}: {}", org_id, e);
                }
            }

            // 2. Traçabilité (Dashboard API)
            let log_result = sqlx::query(
                r#"
                INSERT INTO api_logs 
                (organization_id, api_key_id, endpoint, input_tokens, output_tokens, latency_ms, cost, status_code)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                "#
            )
            .bind(org_id.clone())
            .bind(api_key_id)
            .bind(endpoint)
            .bind(input_tokens)
            .bind(output_tokens)
            .bind(latency_ms)
            .bind(cost)
            .bind(status_code)
            .execute(&state.db_pool)
            .await;

            if let Err(e) = log_result {
                warn!("Échec de l'enregistrement de l'ApiLog: {}", e);
            }
        });
    }
}
