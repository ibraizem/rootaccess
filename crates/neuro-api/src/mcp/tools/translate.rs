//! MCP tool : `translate` → `/v1/translate`.
//!
//! `translate_handler` retourne un `axum::Response` (capable de SSE) ; on
//! extrait le body après exécution synchrone.

use crate::handlers::translate::translate_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranslateRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "translate",
    description: "Traduit du texte d'une langue source vers une langue cible. Détection \
                  automatique de la source si non précisée. Supporte batch (array de \
                  textes). Préserve formatage et casse.",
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
                ],
                "description": "Texte unique ou batch"
            },
            "target_lang": { "type": "string",
                "description": "Code langue cible (ISO 639-1, ex: en, fr, de, EN-US, PT-BR)" },
            "source_lang": { "type": "string", "default": "auto" },
            "formality": {
                "type": "string",
                "enum": ["default", "more", "less"],
                "default": "default"
            },
            "context": { "type": "string",
                "description": "Contexte additionnel non traduit pour désambiguïsation" },
            "preserve_formatting": { "type": "boolean", "default": true }
        },
        "required": ["text", "target_lang"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: TranslateRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = translate_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("translate handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
