//! MCP tool : `scrape` → `/v1/scrape`.
use crate::handlers::scrape::scrape_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, ScrapeRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "scrape",
    description: "Extrait le contenu propre d'une page web (Markdown par défaut, ou \
                  text/html). Inclut metadata et données structurées (Open Graph, \
                  JSON-LD). Contourne les anti-bots avec option `stealth`.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" },
            "format": {
                "type": "string",
                "enum": ["markdown", "text", "html"],
                "default": "markdown"
            },
            "main_content_only": { "type": "boolean", "default": true,
                "description": "Supprime nav/footer/pub" },
            "include_images": { "type": "boolean", "default": false },
            "include_links": { "type": "boolean", "default": false },
            "stealth": { "type": "boolean", "default": false,
                "description": "Active le rendu JS pour SPA et anti-bots forts" },
            "proxy_country": { "type": "string",
                "description": "Code pays ISO 3166-1 alpha-2 pour proxy résidentiel" }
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
        let req: ScrapeRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = scrape_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
