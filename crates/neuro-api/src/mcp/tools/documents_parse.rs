//! MCP tool : `documents_parse` → `/v1/documents/parse`.
use crate::handlers::documents::documents_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, DocumentRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "documents_parse",
    description: "Extrait le texte structuré d'un document distant (PDF, HTML, texte). \
                  Détection automatique du type via Content-Type + magic bytes. \
                  Retourne markdown + metadata.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri", "description": "URL du document" },
            "format": {
                "type": "string",
                "enum": ["markdown", "text"],
                "default": "markdown"
            }
        },
        "required": ["url"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: DocumentRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = documents_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
