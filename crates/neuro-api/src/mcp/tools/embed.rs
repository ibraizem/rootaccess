//! MCP tool : `embed` → `/v1/embed`.
use crate::handlers::embed::{embed_handler, EmbedRequest};
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "embed",
    description: "Génère des embeddings vectoriels multilingues pour un texte ou un \
                  batch de textes (max 100). Utile pour search sémantique, clustering, \
                  RAG.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "input": {
                "oneOf": [
                    { "type": "string", "description": "Texte unique" },
                    {
                        "type": "array",
                        "items": { "type": "string" },
                        "minItems": 1,
                        "maxItems": 100,
                        "description": "Batch de textes"
                    }
                ]
            }
        },
        "required": ["input"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: EmbedRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = embed_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
