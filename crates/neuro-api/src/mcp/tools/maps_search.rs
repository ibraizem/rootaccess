//! MCP tool : `maps_search` → `/v1/maps/search`.
use crate::handlers::maps::maps_search_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, MapsSearchRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "maps_search",
    description: "Recherche de POI géolocalisés (commerces, lieux, services). Retourne \
                  nom, adresse, téléphone, site web, note, horaires, coordonnées.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string",
                "description": "Mot-clé ou catégorie (ex: 'restaurants paris 11')" },
            "location": { "type": "string",
                "description": "Texte libre, code postal, ou couple 'lat,lng'" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 20 },
            "language": { "type": "string", "default": "fr",
                "description": "Code ISO 639-1" }
        },
        "required": ["query"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: MapsSearchRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = maps_search_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("maps_search handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
