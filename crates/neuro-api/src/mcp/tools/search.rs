//! MCP tool : `search` → `/v1/search`.
use crate::handlers::search::search_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, SearchRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "search",
    description: "Recherche web multi-source avec cache. Retourne titre, URL, snippet \
                  et score de pertinence. Supporte filtres : type (general/news/academic), \
                  pays, fraîcheur, langue.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string", "description": "Requête de recherche" },
            "search_type": {
                "type": "string",
                "enum": ["general", "news", "academic"],
                "default": "general"
            },
            "country": { "type": "string", "description": "ISO 3166-1 alpha-2 (ex: fr, us)" },
            "lang": { "type": "string", "description": "Code langue (fr, en, es...)" },
            "freshness": {
                "type": "string",
                "enum": ["hour", "day", "week", "month", "year"]
            },
            "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 }
        },
        "required": ["query"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: SearchRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = search_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_has_query_required() {
        let s = input_schema();
        assert_eq!(s["type"], "object");
        let required = s["required"].as_array().unwrap();
        assert!(required.iter().any(|v| v == "query"));
    }

    #[test]
    fn schema_does_not_leak_internals() {
        let s = serde_json::to_string(&input_schema()).unwrap().to_lowercase();
        for term in ["websurfx", "obscura", "spider", "candle"] {
            assert!(!s.contains(term));
        }
    }
}
