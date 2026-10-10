//! MCP tool : `batch` → `/v1/batch`.
use crate::handlers::batch::{batch_handler, BatchRequest};
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "batch",
    description: "Scrape une liste d'URLs en parallèle (retry automatique). Retourne un \
                  array de résultats (markdown + metadata) ou erreur par URL. \
                  Limite max 20 URLs en MCP.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "urls": {
                "type": "array",
                "items": { "type": "string", "format": "uri" },
                "minItems": 1,
                "maxItems": 20
            },
            "format": {
                "type": "string",
                "enum": ["markdown", "text", "html"],
                "default": "markdown"
            }
        },
        "required": ["urls"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let mut args = args;
        // Clamp urls à 20 max pour rester one-shot.
        if let Some(obj) = args.as_object_mut() {
            if let Some(urls) = obj.get_mut("urls") {
                if let Some(arr) = urls.as_array_mut() {
                    if arr.len() > 20 {
                        arr.truncate(20);
                    }
                }
            }
        }
        let req: BatchRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = batch_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
