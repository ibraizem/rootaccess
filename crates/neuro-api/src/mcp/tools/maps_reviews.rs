//! MCP tool : `maps_reviews` → `/v1/maps/reviews`.
use crate::handlers::maps::maps_reviews_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, MapsReviewsRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "maps_reviews",
    description: "Récupère les avis publics d'un POI : note, texte, date, auteur, \
                  réponse propriétaire. Utilise l'URL canonique retournée par `maps_search`.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "google_url": { "type": "string", "format": "uri",
                "description": "URL canonique du POI (champ `google_url` de maps_search)" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 20 }
        },
        "required": ["google_url"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: MapsReviewsRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = maps_reviews_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("maps_reviews handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
