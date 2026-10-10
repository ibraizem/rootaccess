use axum::{
    extract::{Path, Query, Request, State},
    Json,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::info;
use sqlx::types::Uuid;
use validator::Validate;

use crate::{
    error::{ApiError, ApiResult},
    middleware::auth::Claims,
    state::AppState,
};

#[derive(Deserialize, Validate)]
pub struct CreateSearchRequest {
    #[validate(length(min = 2, max = 200, message = "Query must be between 2 and 200 characters"))]
    pub query: String,
    #[validate(length(max = 100, message = "City must be at most 100 characters"))]
    pub city: Option<String>,
    #[validate(length(max = 100, message = "Activity must be at most 100 characters"))]
    pub activity: Option<String>,
    #[validate(range(min = 1, max = 500, message = "max_leads must be between 1 and 500"))]
    pub max_leads: Option<i32>,
}

#[derive(Serialize, Deserialize)]
pub struct SearchResponse {
    pub id: Uuid,
    pub query: String,
    pub city: Option<String>,
    pub activity: Option<String>,
    pub status: String,
    pub total_leads_found: i32,
    pub credits_consumed: i32,
    pub created_at: String,
}

#[derive(Deserialize)]
pub struct PaginationQuery {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_limit")]
    pub limit: u32,
    pub status: Option<String>,
    pub activity: Option<String>,
    pub date_from: Option<chrono::DateTime<Utc>>,
    pub date_to: Option<chrono::DateTime<Utc>>,
}

fn default_page() -> u32 { 1 }
fn default_limit() -> u32 { 50 }

#[derive(Serialize)]
pub struct PaginatedResponse<T> {
    pub data: Vec<T>,
    pub total: u64,
    pub next_cursor: Option<String>,
    pub has_more: bool,
}

/// Create a new search
/// Requires authentication (JWT middleware applies this)
pub async fn create_search(
    State(state): State<Arc<AppState>>,
    claims: crate::middleware::auth::Claims,
    Json(body): Json<CreateSearchRequest>,
) -> ApiResult<Json<SearchResponse>> {
    // Validate request
    if let Err(errors) = body.validate() {
        return Err(ApiError::from_validation_errors(errors));
    }

    let org_id = claims.organization_id.clone();
    let user_id = claims.user_id.clone();

    info!(
        "Creating search for org {}: '{}' in {:?}",
        org_id, body.query, body.city
    );

    let credits_required = calculate_credits(body.max_leads.unwrap_or(50));

    let org = sqlx::query_as::<_, (i32,)>(
        "SELECT credits_remaining FROM organizations WHERE id = $1"
    )
    .bind(org_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let credits_remaining = org.map(|o| o.0).unwrap_or(0);

    if credits_remaining < credits_required {
        return Err(ApiError::Forbidden);
    }

    let search_id = Uuid::new_v4();
    let now = Utc::now();

    sqlx::query(
        r#"
        INSERT INTO searches (id, organization_id, user_id, query, city, activity, status, total_leads_found, credits_consumed, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, 'pending', 0, $7, $8)
        "#,
    )
    .bind(search_id)
    .bind(org_id.clone())
    .bind(user_id)
    .bind(&body.query)
    .bind(&body.city)
    .bind(&body.activity)
    .bind(credits_required)
    .bind(now)
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    sqlx::query(
        "UPDATE organizations SET credits_remaining = credits_remaining - $1 WHERE id = $2"
    )
    .bind(credits_required)
    .bind(org_id.clone())
    .execute(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let job = serde_json::json!({
        "type": "search",
        "search_id": search_id,
        "organization_id": org_id,
        "query": body.query,
        "city": body.city,
        "activity": body.activity,
        "max_leads": body.max_leads.unwrap_or(50),
        "attempt": 1,
        "max_attempts": 3,
    });

    let mut conn = state.redis_conn.clone();
    let _: () = redis::cmd("LPUSH")
        .arg("search:jobs")
        .arg(job.to_string())
        .query_async(&mut conn)
        .await
        .map_err(ApiError::Redis)?;

    Ok(Json(SearchResponse {
        id: search_id,
        query: body.query,
        city: body.city,
        activity: body.activity,
        status: "pending".to_string(),
        total_leads_found: 0,
        credits_consumed: credits_required,
        created_at: now.to_rfc3339(),
    }))
}

/// List searches for the authenticated organization
/// Requires authentication
pub async fn list_searches(
    State(state): State<Arc<AppState>>,
    Query(pagination): Query<PaginationQuery>,
    req: Request,
) -> ApiResult<Json<PaginatedResponse<SearchResponse>>> {
    // Extract claims from request extensions
    let claims = req.extensions()
        .get::<Claims>()
        .ok_or(ApiError::Unauthorized)?;

    let org_id = claims.organization_id.clone();

    // Validate pagination parameters
    if pagination.limit == 0 || pagination.limit > 100 {
        return Err(ApiError::BadRequest("Limit must be between 1 and 100".to_string()));
    }

    if pagination.page == 0 {
        return Err(ApiError::BadRequest("Page must be greater than 0".to_string()));
    }

    let offset = (pagination.page - 1) * pagination.limit;

    // Build WHERE clause dynamically
    let mut where_conditions = vec!["organization_id = $1".to_string()];
    let mut param_index = 2;

    if let Some(ref status) = pagination.status {
        where_conditions.push(format!("status = ${}", param_index));
        param_index += 1;
    }

    if let Some(ref activity) = pagination.activity {
        where_conditions.push(format!("activity LIKE ${}", param_index));
        param_index += 1;
    }

    if pagination.date_from.is_some() {
        where_conditions.push(format!("created_at >= ${}", param_index));
        param_index += 1;
    }

    if pagination.date_to.is_some() {
        where_conditions.push(format!("created_at <= ${}", param_index));
        param_index += 1;
    }

    let where_clause = where_conditions.join(" AND ");

    // Get total count first
    let count_query = format!("SELECT COUNT(*) FROM searches WHERE {}", where_clause);
    let mut count_sql = sqlx::query_as::<_, (i64,)>(&count_query).bind(org_id.clone());

    if let Some(ref status) = pagination.status {
        count_sql = count_sql.bind(status);
    }
    if let Some(ref activity) = pagination.activity {
        count_sql = count_sql.bind(format!("%{}%", activity));
    }
    if let Some(date_from) = pagination.date_from {
        count_sql = count_sql.bind(date_from);
    }
    if let Some(date_to) = pagination.date_to {
        count_sql = count_sql.bind(date_to);
    }

    let (total_count,) = count_sql
        .fetch_one(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;

    // Get paginated results
    let data_query = format!(
        r#"
        SELECT id, query, city, activity, status, total_leads_found, credits_consumed, created_at
        FROM searches
        WHERE {}
        ORDER BY created_at DESC
        LIMIT ${} OFFSET ${}
        "#,
        where_clause, param_index, param_index + 1
    );

    let mut data_sql = sqlx::query_as::<_, (Uuid, String, Option<String>, Option<String>, String, i32, i32, chrono::DateTime<Utc>)>(&data_query)
        .bind(org_id.clone());

    if let Some(ref status) = pagination.status {
        data_sql = data_sql.bind(status);
    }
    if let Some(ref activity) = pagination.activity {
        data_sql = data_sql.bind(format!("%{}%", activity));
    }
    if let Some(date_from) = pagination.date_from {
        data_sql = data_sql.bind(date_from);
    }
    if let Some(date_to) = pagination.date_to {
        data_sql = data_sql.bind(date_to);
    }

    data_sql = data_sql.bind(pagination.limit as i64).bind(offset as i64);

    let searches = data_sql
        .fetch_all(&state.db_pool)
        .await
        .map_err(ApiError::Database)?;

    // Convert to response format
    let data: Vec<SearchResponse> = searches
        .into_iter()
        .map(|(id, query, city, activity, status, total_leads_found, credits_consumed, created_at)| {
            SearchResponse {
                id,
                query,
                city,
                activity,
                status,
                total_leads_found,
                credits_consumed,
                created_at: created_at.to_rfc3339(),
            }
        })
        .collect();

    // Calculate pagination metadata
    let total_pages = ((total_count as f64) / (pagination.limit as f64)).ceil() as u32;
    let has_more = pagination.page < total_pages;

    let response = PaginatedResponse {
        data,
        total: total_count as u64,
        next_cursor: None, // Not using cursor pagination
        has_more,
    };

    Ok(Json(response))
}

/// Get a specific search by ID
/// Requires authentication and ownership
pub async fn get_search(
    State(state): State<Arc<AppState>>,
    Path(id): Path<Uuid>,
    req: Request,
) -> ApiResult<Json<SearchResponse>> {
    // Extract claims from request extensions
    let claims = req.extensions()
        .get::<Claims>()
        .ok_or(ApiError::Unauthorized)?;
    
    let org_id = claims.organization_id.clone();

    let search = sqlx::query_as::<_, (Uuid, String, Option<String>, Option<String>, String, i32, i32, chrono::DateTime<Utc>)>(
        r#"
        SELECT id, query, city, activity, status, total_leads_found, credits_consumed, created_at
        FROM searches
        WHERE id = $1 AND organization_id = $2
        "#,
    )
    .bind(id)
    .bind(org_id.clone())
    .fetch_optional(&state.db_pool)
    .await
    .map_err(ApiError::Database)?;

    let (id, query, city, activity, status, total_leads_found, credits_consumed, created_at) = 
        search.ok_or(ApiError::NotFound)?;

    Ok(Json(SearchResponse {
        id,
        query,
        city,
        activity,
        status,
        total_leads_found,
        credits_consumed,
        created_at: created_at.to_rfc3339(),
    }))
}

fn calculate_credits(max_leads: i32) -> i32 {
    max_leads
}
