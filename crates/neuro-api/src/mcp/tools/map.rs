//! MCP tool : `map` → `/v1/map`.
use crate::handlers::map::map_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, MapRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "map",
    description: "Liste les URLs d'un site (sitemap + crawl léger), sans extraire le \
                  contenu. Idéal pour comprendre l'arborescence avant de scraper.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "domain_url": { "type": "string", "format": "uri" },
            "url_limit": { "type": "integer", "minimum": 1, "maximum": 5000, "default": 500 },
            "max_depth": { "type": "integer", "minimum": 1, "maximum": 10, "default": 2 },
            "search_filter": { "type": "string",
                "description": "Sous-chaîne à matcher dans les URLs retournées" },
            "include_subdomains": { "type": "boolean", "default": false },
            "ignore_sitemap": { "type": "boolean", "default": false }
        },
        "required": ["domain_url"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: MapRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = map_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
