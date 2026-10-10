use axum::{
    extract::{State, Json},
    http::{StatusCode, HeaderMap},
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use stripe::{
    CheckoutSession, CheckoutSessionMode, Client, CreateCheckoutSession, CreateCheckoutSessionLineItems,
    CreateBillingPortalSession, CustomerId, BillingPortalSession, EventType, Webhook, EventObject, Expandable
};
use std::str::FromStr;
use secrecy::ExposeSecret;

use crate::{
    error::{ApiError, ApiResult},
    middleware::auth::Claims,
    state::AppState,
};

// DTOs
#[derive(Debug, Serialize)]
pub struct CheckoutResponse {
    pub url: String,
}

#[derive(Debug, Deserialize)]
pub struct CreatePortalRequest {
    pub return_url: String,
}

#[derive(Debug, Serialize)]
pub struct PortalResponse {
    pub url: String,
}

// Nouveau: Pay-As-You-Go (Ajout de fonds)
#[derive(Debug, Deserialize)]
pub struct AddFundsRequest {
    pub amount_usd: u32, // Montant en dollars ($10, $50, etc.)
    pub success_url: String,
    pub cancel_url: String,
}

/// Crée une session portail client Stripe (gestion factures, moyens de paiement)
pub async fn create_portal_session(
    State(state): State<Arc<AppState>>,
    req: axum::extract::Extension<Claims>,
    Json(payload): Json<CreatePortalRequest>,
) -> ApiResult<Json<PortalResponse>> {
    let secret_key = state.config.stripe_secret_key.expose_secret();

    // BYPASS: Si Stripe n'est pas configuré
    if secret_key == "sk_test_bypassed" {
        return Err(ApiError::ExternalService("Stripe is disabled in this environment (Bypass Mode).".into()));
    }

    let client = Client::new(secret_key);

    // 1. Récupérer le Customer ID
    let org: (Option<String>,) = sqlx::query_as(
        "SELECT stripe_customer_id FROM organizations WHERE id = $1"
    )
    .bind(req.organization_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or(ApiError::NotFound("Organisation non trouvée".into()))?;

    let (stripe_customer_id,) = org;
    let cust_id_str = stripe_customer_id.ok_or(ApiError::BadRequest("Aucun abonnement actif".into()))?;
    let customer_id = CustomerId::from_str(&cust_id_str).map_err(|_| ApiError::BadRequest("Invalid Customer ID".into()))?;

    // 2. Créer session portail
    let mut params = CreateBillingPortalSession::new(customer_id);
    params.return_url = Some(&payload.return_url);

    let session = BillingPortalSession::create(&client, params)
        .await
        .map_err(|e| ApiError::ExternalService(format!("Stripe Error: {}", e)))?;

    Ok(Json(PortalResponse {
        url: session.url,
    }))
}

/// Crée une session Checkout Stripe pour ajouter des fonds (Pay-As-You-Go)
pub async fn create_add_funds_session(
    State(state): State<Arc<AppState>>,
    req: axum::extract::Extension<Claims>,
    Json(payload): Json<AddFundsRequest>,
) -> ApiResult<Json<CheckoutResponse>> {
    let secret_key = state.config.stripe_secret_key.expose_secret();
    if secret_key == "sk_test_bypassed" {
        return Err(ApiError::ExternalService("Stripe is disabled (Bypass).".into()));
    }
    
    // Minimum $2
    if payload.amount_usd < 2 {
        return Err(ApiError::BadRequest("Le montant minimum est de $2".into()));
    }

    let client = Client::new(secret_key);

    // Récupérer le Customer ID
    let org: (Option<String>, String) = sqlx::query_as(
        "SELECT stripe_customer_id, email FROM organizations 
         JOIN users ON users.organization_id = organizations.id 
         WHERE organizations.id = $1 AND users.id = $2"
    )
    .bind(req.organization_id.clone())
    .bind(req.user_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?
    .ok_or(ApiError::NotFound("Org / User non trouvée".into()))?;

    let (stripe_customer_id, email) = org;

    let mut params = CreateCheckoutSession::new();
    params.mode = Some(CheckoutSessionMode::Payment); // Paiement Unique SOTA
    params.success_url = Some(&payload.success_url);
    params.cancel_url = Some(&payload.cancel_url);
    
    if let Some(cust_id) = stripe_customer_id {
        params.customer = Some(CustomerId::from_str(&cust_id).unwrap());
    } else {
        params.customer_email = Some(&email);
        params.customer_creation = Some(stripe::CheckoutSessionCustomerCreation::Always);
    } // On force la création du Customer pour le Webhook

    // Facturation ad-hoc "Achat de Crédits RootAccess"
    params.line_items = Some(vec![CreateCheckoutSessionLineItems {
        price_data: Some(stripe::CreateCheckoutSessionLineItemsPriceData {
            currency: stripe::Currency::USD,
            unit_amount: Some((payload.amount_usd * 100) as i64), // en centimes
            product_data: Some(stripe::CreateCheckoutSessionLineItemsPriceDataProductData {
                name: "Crédits RootAccess (Neuro API)".to_string(),
                description: Some("Recharge Pay-As-You-Go pour l'API SaaS".to_string()),
                ..Default::default()
            }),
            ..Default::default()
        }),
        quantity: Some(1),
        ..Default::default()
    }]);

    // Métadonnées hyper pointues pour accréditer les fonds lors du Webhook
    params.metadata = Some(std::collections::HashMap::from([
        ("org_id".to_string(), req.organization_id.to_string()),
        ("credits_purchased".to_string(), payload.amount_usd.to_string()),
    ]));

    let session = CheckoutSession::create(&client, params)
        .await
        .map_err(|e| ApiError::ExternalService(format!("Stripe Error: {}", e)))?;

    Ok(Json(CheckoutResponse {
        url: session.url.ok_or(ApiError::ExternalService("No URL".into()))?,
    }))
}

/// Webhook Stripe pour synchroniser les changements d'état
pub async fn webhook_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: String,
) -> ApiResult<StatusCode> {
    let secret_key = state.config.stripe_webhook_secret.expose_secret();

    // BYPASS: Si Webhook non configuré, on ignore silencieusement
    if secret_key == "whsec_bypassed" {
        return Ok(StatusCode::OK);
    }
    
    let sig_header = headers.get("Stripe-Signature").and_then(|h| h.to_str().ok()).unwrap_or("");
    
    let event = Webhook::construct_event(&body, sig_header, secret_key)
        .map_err(|_| ApiError::BadRequest("Invalid Webhook Signature".into()))?;

    match event.type_ {
        EventType::CheckoutSessionCompleted => {
            if let EventObject::CheckoutSession(session) = event.data.object {
                handle_checkout_completed(&state, session).await?;
            }
        },
        _ => {} // On ignore les autres événements (modèle PAYG pur, pas d'abonnement)
    }

    Ok(StatusCode::OK)
}

async fn handle_checkout_completed(state: &Arc<AppState>, session: CheckoutSession) -> ApiResult<()> {
    // Lors d'un achat de fond réussi, extraire les métadonnées (org_id, quantite)
    if let Some(metadata) = session.metadata {
        if let Some(org_id_str) = metadata.get("org_id") {
            if let Some(credits_purchased_str) = metadata.get("credits_purchased") {
                if let (Ok(org_id), Ok(amount)) = (sqlx::types::Uuid::from_str(org_id_str), credits_purchased_str.parse::<i32>()) {
                    
                    // On enregistre également l'ID customer s'il vient d'être généré
                    // par le customer_creation = "always"
                    let cust_id_opt = match &session.customer {
                        Some(Expandable::Id(id)) => Some(id.to_string()),
                        Some(Expandable::Object(c)) => Some(c.id.to_string()),
                        None => None,
                    };

                    match cust_id_opt {
                        Some(stripe_customer_id) => {
                            sqlx::query(
                                "UPDATE organizations 
                                 SET credits_remaining = credits_remaining + $1,
                                     credits_total = credits_total + $1,
                                     stripe_customer_id = COALESCE(stripe_customer_id, $2)
                                 WHERE id = $3"
                            )
                            .bind(amount)
                            .bind(stripe_customer_id)
                            .bind(org_id.clone())
                            .execute(&state.db_pool)
                            .await
                            .map_err(ApiError::Database)?;
                        }
                        None => {
                            sqlx::query(
                                "UPDATE organizations 
                                 SET credits_remaining = credits_remaining + $1,
                                     credits_total = credits_total + $1
                                 WHERE id = $2"
                            )
                            .bind(amount)
                            .bind(org_id.clone())
                            .execute(&state.db_pool)
                            .await
                            .map_err(ApiError::Database)?;
                        }
                    }
                    tracing::info!("✅ Webhook Stripe: {} Crédits ajoutés à l'org {}", amount, org_id);
                }
            }
        }
    }
    
    Ok(())
}

