//! MCP tool : `transcript` → `/v1/transcript`.
use crate::handlers::transcript::transcript_handler;
use crate::mcp::registry::ToolDef;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranscriptRequest};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "transcript",
    description: "Extrait la transcription textuelle d'une vidéo YouTube. Retourne \
                  segments avec timestamps + langue détectée.",
    input_schema,
    dispatch,
};

pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "video_url": { "type": "string", "description": "URL YouTube complète" },
            "lang": { "type": "string", "description": "Code langue préféré (fr, en...)" }
        },
        "required": ["video_url"]
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req: TranscriptRequest = serde_json::from_value(args)
            .map_err(|e| format!("invalid arguments: {}", e))?;
        let resp = transcript_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        serde_json::to_value(&resp.0).map_err(|e| e.to_string())
    })
}
