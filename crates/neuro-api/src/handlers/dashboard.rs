//! Handler des statistiques du dashboard
//!
//! Ce module fournit l'endpoint pour récupérer les métriques
//! et statistiques d'utilisation d'une organisation dans RootAccess.

use axum::{
    extract::{Request, State, Extension},
    Json,
};
use chrono::{Datelike, Utc};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::{
    error::{ApiError, ApiResult},
    middleware::auth::Claims,
    state::AppState,
};

#[derive(Deserialize)]
pub struct UpdateOrgRequest {
    pub name: String,
}

pub async fn update_org_settings(
    State(state): State<Arc<AppState>>,
    Extension(claims): Extension<Claims>,
    Json(payload): Json<UpdateOrgRequest>,
) -> ApiResult<Json<()>> {

    if payload.name.trim().is_empty() {
        return Err(ApiError::BadRequest("Le nom ne peut pas être vide".into()));
    }

    sqlx::query(
        "UPDATE organizations SET name = $1, updated_at = NOW() WHERE id = $2"
    )
    .bind(payload.name)
    .bind(claims.organization_id.clone())
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    Ok(Json(()))
}

/// Statistiques du dashboard pour une organisation
///
/// Structure contenant toutes les métriques importantes pour
/// le tableau de bord d'une organisation RootAccess.
#[derive(Serialize, Deserialize)]
pub struct DashboardStats {
    /// Nombre de recherches effectuées ce mois-ci
    pub searches_this_month: i64,
    /// Nombre total de requêtes (tous temps)
    pub total_requests: i64,
    /// Crédits restants dans l'organisation
    pub credits_remaining: f64,
    /// Crédits totaux alloués à l'organisation
    pub credits_total: f64,
    /// Dernières recherches effectuées (max 5)
    pub recent_searches: Vec<RecentSearch>,
    /// Tendances mensuelles (6 derniers mois)
    pub monthly_trend: Vec<MonthlyData>,
}

/// Recherche récente affichée dans le dashboard
///
/// Résumé d'une recherche pour affichage rapide
/// dans l'interface utilisateur.
#[derive(Serialize, Deserialize)]
pub struct RecentSearch {
    /// ID unique de la recherche
    pub id: String,
    /// Terme de recherche utilisé
    pub query: String,
    /// Ville ciblée (optionnel)
    pub city: Option<String>,
    /// Statut actuel de la recherche
    pub status: String,
    /// Nombre de tokens consommés
    pub total_tokens_consumed: i32,
    /// Date de création au format RFC3339
    pub created_at: String,
}

/// Données mensuelles pour les graphiques de tendance
///
/// Statistiques agrégées par mois pour visualisation
/// des tendances d'utilisation.
#[derive(Serialize, Deserialize)]
pub struct MonthlyData {
    /// Nom du mois (ex: "Dec 2023")
    pub month: String,
    /// Nombre de recherches ce mois-là
    pub searches: i64,
    /// Volume consommé ce mois-là (Tokens)
    pub tokens: i64,
}

/// Récupère les statistiques du dashboard pour l'organisation authentifiée
///
/// Compile toutes les métriques importantes pour le tableau de bord :
/// crédits, recherches du mois, tendances mensuelles.
///
/// # Arguments
/// * `state` - État partagé de l'application
/// * `req` - Requête HTTP contenant les claims utilisateur
///
/// # Retourne
/// Statistiques complètes du dashboard en JSON
///
/// # Authentification
/// Requiert un token JWT valide avec claims d'organisation
///
/// # Métriques incluses
/// - **Recherches ce mois** : Comptage des recherches créées ce mois
/// - **Requêtes totales** : Total des exécutions RootAccess
/// - **Crédits** : Restants et total alloué
/// - **Recherches récentes** : 5 dernières recherches
/// - **Tendances mensuelles** : 6 derniers mois avec graphiques
///
/// # Performance
/// Effectue plusieurs requêtes SQL optimisées avec index
/// sur les tables searches et leads.
pub async fn get_dashboard_stats(
    State(state): State<Arc<AppState>>,
    req: Request,
) -> ApiResult<Json<DashboardStats>> {
    // Extraction des claims utilisateur depuis les extensions
    let claims = req
        .extensions()
        .get::<Claims>()
        .ok_or(ApiError::Unauthorized)?;

    let org_id = claims.organization_id.clone();

    // Récupération des crédits de l'organisation
    let org = sqlx::query_as::<_, (Option<f64>, Option<f64>)>(
        "SELECT credits_remaining, credits_total FROM organizations WHERE id = $1"
    )
    .bind(org_id.clone())
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let (credits_remaining, credits_total) = (org.0.unwrap_or(0.0), org.1.unwrap_or(0.0));

    // Comptage des recherches ce mois-ci
    let start_of_month = Utc::now().with_day(1).unwrap()
        .with_time(chrono::NaiveTime::from_hms_opt(0, 0, 0).unwrap()).unwrap();
    let searches_this_month = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM api_logs WHERE organization_id = $1 AND created_at >= $2"
    )
    .bind(org_id.clone())
    .bind(start_of_month)
    .fetch_one(&state.db_pool)
    .await
    .unwrap_or(0);

    // Comptage total des requêtes API globales
    let total_requests = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM api_logs WHERE organization_id = $1"
    )
    .bind(org_id.clone())
    .fetch_one(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    // Récupération des 5 appels API les plus récents
    let recent_calls = sqlx::query_as::<_, (sqlx::types::Uuid, String, String, String, i32, chrono::DateTime<Utc>)>(
        r#"
        SELECT id, 
               endpoint as query, 
               'RootAccess' as city, 
               status_code::text as status, 
               (input_tokens + output_tokens) as total_tokens_consumed, 
               created_at
        FROM api_logs
        WHERE organization_id = $1
        ORDER BY created_at DESC
        LIMIT 5
        "#,
    )
    .bind(org_id.clone())
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default();

    let recent_searches: Vec<RecentSearch> = recent_calls
        .into_iter()
        .map(|(id, query, city, status, total_tokens_consumed, created_at)| RecentSearch {
            id: id.to_string(),
            query,
            city: Some(city),
            status,
            total_tokens_consumed,
            created_at: created_at.to_rfc3339(),
        })
        .collect();

    // Calcul des tendances mensuelles (6 derniers mois)
    let mut monthly_trend = Vec::new();
    for i in (0..6).rev() {
        let month_start = Utc::now()
            .checked_sub_months(chrono::Months::new(i))
            .unwrap_or_else(Utc::now)
            .with_day(1)
            .unwrap()
            .with_time(chrono::NaiveTime::from_hms_opt(0, 0, 0).unwrap()).unwrap();

        let month_end = if i == 0 {
            Utc::now()
        } else {
            month_start
                .checked_add_months(chrono::Months::new(1))
                .unwrap_or_else(Utc::now)
        };

        // Comptage des appels API ce mois-là
        let month_searches = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM api_logs WHERE organization_id = $1 AND created_at >= $2 AND created_at < $3"
        )
        .bind(org_id.clone())
        .bind(month_start)
        .bind(month_end)
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

        // Affichage des tokens consommés (Volume)
        let month_tokens = sqlx::query_scalar::<_, i64>(
            "SELECT COALESCE(SUM(input_tokens + output_tokens), 0) FROM api_logs WHERE organization_id = $1 AND created_at >= $2 AND created_at < $3"
        )
        .bind(org_id.clone())
        .bind(month_start)
        .bind(month_end)
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

        let month_name = month_start.format("%b %Y").to_string();

        monthly_trend.push(MonthlyData {
            month: month_name,
            searches: month_searches,
            tokens: month_tokens,
        });
    }

    Ok(Json(DashboardStats {
        searches_this_month,
        total_requests,
        credits_remaining,
        credits_total,
        recent_searches,
        monthly_trend,
    }))
}
