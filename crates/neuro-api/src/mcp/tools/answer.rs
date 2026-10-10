//! MCP tool : `answer` → `/v1/answer`.
//!
//! Le handler `answer_handler` retourne un `axum::Response` (capable de SSE
//! streaming) ; on force `stream: false` pour obtenir du JSON, puis on extrait
//! le body et on le repackage en `Value`.

use crate::handlers::answer::answer_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AnswerRequest, AppState};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "answer",
    description: "Génère une réponse IA sourcée à partir d'une question, en utilisant \
                  recherche web temps réel + RAG. Retourne réponse Markdown + sources \
                  avec URL et titre. Profondeur configurable (fast/balanced/deep).",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string", "description": "Question utilisateur" },
            "depth": {
                "type": "string",
                "enum": ["fast", "balanced", "deep"],
                "description": "Profondeur RAG (fast = 1 query × 3 sources, \
                                deep = 5-8 sub-queries × 5-10 sources × 2 rounds)"
            },
            "search_type": {
                "type": "string",
                "enum": ["general", "news", "finance", "academic"],
                "default": "general"
            },
            "country": { "type": "string", "description": "Code pays ISO (fr, us, de...)" },
            "language": { "type": "string", "default": "auto" },
            "format": {
                "type": "string",
                "enum": ["markdown", "html", "json"],
                "default": "markdown"
            },
            "include_citations": { "type": "boolean", "default": true }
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
        let mut args = args;
        if let Some(obj) = args.as_object_mut() {
            obj.insert("stream".to_string(), json!(false));
        }
        let req: AnswerRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;

        let resp = answer_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;

        let (parts, body) = resp.into_parts();
        if !parts.status.is_success() {
            return Err(format!("answer handler returned status {}", parts.status));
        }
        let bytes = axum::body::to_bytes(body, usize::MAX)
            .await
            .map_err(|e| format!("failed to read response body: {}", e))?;
        serde_json::from_slice(&bytes).map_err(|e| format!("invalid response body: {}", e))
    })
}
