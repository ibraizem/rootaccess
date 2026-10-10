//! MCP tool : `route_classify` → `/v1/route/classify`.
//!
//! `route_handler` retourne `impl IntoResponse` (pas `Result`) — on convertit
//! en `Response` via le trait `IntoResponse`, puis on extrait le body.

use crate::handlers::route::{route_handler, RouteRequest};
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, response::IntoResponse, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "route_classify",
    description: "Classifie une requête utilisateur dans une taxonomie fournie (zero-shot \
                  via embeddings). Retourne la cible la plus proche + score cosine. \
                  Utile pour router des intentions vers des workflows.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string", "description": "Texte à classifier" },
            "targets": {
                "type": "array",
                "items": { "type": "string" },
                "minItems": 2,
                "maxItems": 50,
                "description": "Liste des labels candidats"
            },
            "threshold": {
                "type": "number",
                "minimum": 0.0,
                "maximum": 1.0,
                "default": 0.5,
                "description": "Score cosine minimum pour considérer une cible valide"
            }
        },
        "required": ["query", "targets"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: RouteRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = route_handler(State(state), claims, Json(req))
            .await
            .into_response();

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("route handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
