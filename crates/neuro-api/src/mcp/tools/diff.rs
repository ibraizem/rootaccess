//! MCP tool : `diff` → `/v1/diff`.
use crate::handlers::diff::{diff_handler, DiffRequest};
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "diff",
    description: "Compare deux versions d'une page web (URL courante vs URL précédente \
                  ou contenu markdown précédent). Retourne les changements sémantiques : \
                  sections ajoutées, supprimées, modifiées.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri", "description": "URL à snapshoter maintenant" },
            "previous_url": { "type": "string", "format": "uri",
                "description": "URL d'un snapshot précédent (mode 1)" },
            "previous_content": { "type": "string",
                "description": "Contenu markdown précédent (mode 2)" }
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
        let req: DiffRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = diff_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
