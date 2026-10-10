//! MCP tool : `rephrase` → `/v1/rephrase`.
//!
//! Comme answer, `rephrase_handler` retourne un `axum::Response` (capable de
//! SSE) ; on extrait le body après exécution synchrone.

use crate::handlers::rephrase::rephrase_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, RephraseRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "rephrase",
    description: "Réécrit un texte selon un style et un ton cible. Corrige grammaire et \
                  fluidité, ou simplifie/condense selon le style demandé. Supporte batch.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "text": {
                "oneOf": [
                    { "type": "string" },
                    { "type": "array", "items": { "type": "string" } }
                ]
            },
            "target_lang": { "type": "string", "default": "auto",
                "description": "Langue cible (même que source si 'auto')" },
            "style": {
                "type": "string",
                "enum": ["default", "academic", "business", "casual", "simple", "concise"],
                "default": "default"
            },
            "tone": {
                "type": "string",
                "enum": ["default", "enthusiastic", "friendly", "confident", "diplomatic"],
                "default": "default"
            }
        },
        "required": ["text"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: RephraseRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = rephrase_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("rephrase handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
