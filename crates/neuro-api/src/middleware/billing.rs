use axum::{
    extract::{Request, State},
    middleware::Next,
    response::{IntoResponse, Response},
    http::StatusCode,
};
use std::sync::Arc;
use tracing::{error, warn};

use crate::{
    middleware::auth::Claims,
    state::AppState,
    error::ApiError,
};

/// Middleware Verify Balance (Stripe Pay-As-You-Go)
///
/// Ce layer est injecté avant l'exécution du handler applicatif.
/// Les requêtes GET/HEAD/OPTIONS sont exonérées (lecture seule — pas de
/// consommation de crédit). Seuls les verbes d'écriture (POST, PUT, PATCH,
/// DELETE) déclenchent la vérification de solde.
/// Il sécurise la ligne de crédit de l'utilisateur : si le solde est <= 0,
/// l'appel est court-circuité avec un HTTP 402 (Payment Required).
pub async fn check_credits(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    // Les requêtes en lecture seule ne consomment pas de crédit.
    let method = req.method();
    if method == axum::http::Method::GET
        || method == axum::http::Method::HEAD
        || method == axum::http::Method::OPTIONS
    {
        return next.run(req).await;
    }

    // 1. Récupérer les claims validés du JWT / API Key
    let claims = match req.extensions().get::<Claims>() {
        Some(c) => c,
        None => return ApiError::Unauthorized.into_response(),
    };

    // 2. Vérification DB via L1 Cache (Moka)
    let claims_org_id = claims.organization_id.clone();

    // Garde-fou : un JWT sans workspace_id donne organization_id="" côté
    // claims. Pas la peine d'aller chercher en DB — diagnostique immédiat.
    if claims_org_id.trim().is_empty() {
        warn!(
            "Billing middleware: claims.organization_id vide (user_id={}). \
             JWT CRM sans workspaceId, ou utilisateur sans workspace assigné. \
             Renvoi 401 explicite.",
            claims.user_id
        );
        return ApiError::Auth(
            "Workspace manquant dans le JWT — l'utilisateur n'a pas de workspace actif.".to_string()
        ).into_response();
    }

    let credits_remaining = match state.billing_cache.get(&claims_org_id).await {
        Some(credits) => credits,
        None => {
            let credits_record = sqlx::query!(
                "SELECT credits_remaining FROM organizations WHERE id = $1",
                claims_org_id
            )
            .fetch_optional(&state.db_pool)
            .await;

            match credits_record {
                Ok(Some(org)) => {
                    // Update cache
                    let credits = org.credits_remaining.unwrap_or(0.0);
                    state.billing_cache.insert(claims_org_id, credits).await;
                    credits
                },
                Ok(None) => {
                    // L'org du JWT n'existe pas en DB RA — typique d'un user
                    // CRM dont le workspace n'a pas encore été synchronisé
                    // dans `organizations`. Renvoie 402 explicite (pas 500)
                    // pour que le frontend puisse afficher un message clair.
                    warn!(
                        "Billing middleware: organization_id='{}' (user_id={}) \
                         introuvable dans `organizations`. Workspace CRM \
                         non synchronisé ?",
                        claims_org_id, claims.user_id
                    );
                    let body = serde_json::json!({
                        "error": "402",
                        "message": "Workspace non provisionné. Contactez le support pour activer ce workspace côté billing.",
                        "organization_id": claims_org_id,
                    });
                    return (StatusCode::PAYMENT_REQUIRED, axum::Json(body)).into_response();
                }
                Err(e) => {
                    // Erreur DB réelle (connexion, schema, etc.) — différenciée
                    // du cas Ok(None) pour faciliter le diagnostic prod.
                    error!(
                        "Billing middleware: SQL error sur SELECT credits_remaining \
                         (organization_id='{}', user_id={}): {:?}",
                        claims_org_id, claims.user_id, e
                    );
                    return ApiError::Database(e).into_response();
                }
            }
        }
    };

    if credits_remaining <= 0.0 {
        // Rate Limiting métier
        warn!("Organization {} out of credits.", claims.organization_id.clone());
        
        let body = serde_json::json!({
            "error": "402",
            "message": "Fonds insuffisants. Veuillez recharger votre solde depuis le Dashboard.",
        });
        
        return (
            StatusCode::PAYMENT_REQUIRED,
            axum::Json(body)
        ).into_response();
    }

    // 3. Poursuite si Ok
    next.run(req).await
}
