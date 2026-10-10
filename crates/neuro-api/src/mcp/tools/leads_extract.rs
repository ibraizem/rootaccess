//! MCP tool : `leads_extract` → `/v1/leads/extract`.
use crate::handlers::leads::{leads_extract_handler, LeadsExtractRequest};
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "leads_extract",
    description: "Extrait les contacts professionnels (email, téléphone, profils sociaux) \
                  à partir du site web d'une entreprise. Pipeline composé : sitemap → \
                  ranking des pages pertinentes → scraping → extraction.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "domain": { "type": "string", "format": "uri",
                "description": "URL ou domaine racine de l'entreprise (https:// requis)" },
            "contact_types": {
                "type": "array",
                "items": {
                    "type": "string",
                    "enum": ["email", "phone", "linkedin", "siret"]
                },
                "description": "Types de contacts à privilégier (filtre l'output)"
            },
            "max_pages_to_crawl": { "type": "integer", "minimum": 1, "maximum": 30,
                "default": 8,
                "description": "Pages crawlées après ranking" },
            "country": { "type": "string",
                "description": "Code pays ISO 3166-1 alpha-2 pour proxy résidentiel" }
        },
        "required": ["domain"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: LeadsExtractRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = leads_extract_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
