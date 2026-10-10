//! MCP tool : `crawl` → `/v1/crawl`.
//!
//! Variante synchrone bornée. Limite max 50 pages pour rester one-shot ;
//! pour de plus gros volumes, utiliser l'endpoint REST `/v1/crawl/stream`
//! directement.

use crate::handlers::crawl::crawl_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, CrawlRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "crawl",
    description: "Crawle un site depuis une URL racine, suit les liens internes, retourne \
                  les pages avec contenu Markdown. Limite max 50 pages en MCP.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" },
            "max_pages": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 },
            "max_depth": { "type": "integer", "minimum": 1, "maximum": 5, "default": 2 },
            "format": {
                "type": "string",
                "enum": ["markdown", "text", "html"],
                "default": "markdown"
            },
            "keywords": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Filtre case-insensitive sur titre OU contenu (OR-logic)"
            },
            "include_patterns": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Glob d'inclusion (ex: /blog/*, /articles/*)"
            },
            "exclude_patterns": {
                "type": "array",
                "items": { "type": "string" },
                "description": "Glob d'exclusion (ex: /admin/*)"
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
        let mut args = args;
        // Clamp max_pages à 50 pour rester one-shot.
        if let Some(obj) = args.as_object_mut() {
            if let Some(mp) = obj.get_mut("max_pages") {
                if let Some(n) = mp.as_u64() {
                    if n > 50 {
                        *mp = json!(50);
                    }
                }
            }
        }
        let req: CrawlRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = crawl_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
