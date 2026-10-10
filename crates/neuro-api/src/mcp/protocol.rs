//! Dispatcher JSON-RPC 2.0 du serveur MCP RootAccess.
//!
//! Méthodes exposées :
//! - `initialize` — handshake capabilities (protocol version 2024-11-05)
//! - `tools/list` — énumération des tools disponibles
//! - `tools/call` — invocation d'un tool avec arguments
//! - `notifications/initialized` — notification client (no response)

use crate::mcp::jsonrpc::{JsonRpcError, JsonRpcId, JsonRpcRequest, JsonRpcResponse};
use crate::mcp::registry::REGISTRY;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use axum::{extract::State, Json};
use serde_json::{json, Value};
use std::sync::Arc;

/// Version du protocole MCP supportée. Cf. https://modelcontextprotocol.io/.
pub const MCP_PROTOCOL_VERSION: &str = "2024-11-05";

#[utoipa::path(
    post,
    path = "/v1/mcp",
    tag = "mcp",
    request_body(
        content = serde_json::Value,
        description = "Requête JSON-RPC 2.0 conforme à la spec MCP \
                       (méthodes : initialize, tools/list, tools/call)",
    ),
    responses(
        (status = 200, description = "Réponse JSON-RPC 2.0 (result ou error)"),
        (status = 401, description = "Authentification manquante ou invalide"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
pub async fn mcp_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    body: axum::body::Bytes,
) -> Json<JsonRpcResponse> {
    let req = match parse_request(&body) {
        Ok(r) => r,
        Err(e) => return Json(JsonRpcResponse::error(None, e)),
    };

    let id = req.id.clone();

    let result: Result<Value, JsonRpcError> = match req.method.as_str() {
        "initialize" => Ok(handle_initialize(req.params)),
        "tools/list" => Ok(handle_tools_list()),
        "tools/call" => handle_tools_call(state, claims, req.params).await,
        "notifications/initialized" | "notifications/cancelled" => {
            return Json(JsonRpcResponse::empty());
        }
        other => Err(JsonRpcError::method_not_found(other)),
    };

    match result {
        Ok(v) => Json(JsonRpcResponse::success(
            id.unwrap_or(JsonRpcId::Num(0)),
            v,
        )),
        Err(e) => Json(JsonRpcResponse::error(id, e)),
    }
}

pub fn parse_request(bytes: &[u8]) -> Result<JsonRpcRequest, JsonRpcError> {
    let req: JsonRpcRequest =
        serde_json::from_slice(bytes).map_err(|_| JsonRpcError::parse_error())?;
    if req.version != "2.0" {
        return Err(JsonRpcError::invalid_request(
            "jsonrpc field must be \"2.0\"",
        ));
    }
    Ok(req)
}

pub fn handle_initialize(_params: Value) -> Value {
    json!({
        "protocolVersion": MCP_PROTOCOL_VERSION,
        "capabilities": {
            "tools": { "listChanged": false }
        },
        "serverInfo": {
            "name": "rootaccess",
            "version": env!("CARGO_PKG_VERSION")
        }
    })
}

pub fn handle_tools_list() -> Value {
    let tools: Vec<Value> = REGISTRY
        .iter()
        .map(|t| {
            json!({
                "name": t.name,
                "description": t.description,
                "inputSchema": (t.input_schema)(),
            })
        })
        .collect();
    json!({ "tools": tools })
}

pub async fn handle_tools_call(
    state: Arc<AppState>,
    claims: Claims,
    params: Value,
) -> Result<Value, JsonRpcError> {
    let name = params
        .get("name")
        .and_then(|v| v.as_str())
        .ok_or_else(|| JsonRpcError::invalid_params("missing 'name' field"))?;
    let arguments = params
        .get("arguments")
        .cloned()
        .unwrap_or_else(|| json!({}));

    let tool = REGISTRY
        .iter()
        .find(|t| t.name == name)
        .ok_or_else(|| JsonRpcError::invalid_params(format!("unknown tool: {}", name)))?;

    let raw = (tool.dispatch)(state, claims, arguments)
        .await
        .map_err(JsonRpcError::tool_error)?;

    // Format MCP standard pour le contenu de réponse.
    let text = serde_json::to_string(&raw).unwrap_or_default();
    Ok(json!({
        "content": [
            { "type": "text", "text": text }
        ],
        "isError": false,
        "structuredContent": raw,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initialize_returns_protocol_version_and_capabilities() {
        let result = handle_initialize(json!({}));
        assert_eq!(result["protocolVersion"], MCP_PROTOCOL_VERSION);
        assert!(result["capabilities"]["tools"].is_object());
        assert_eq!(result["serverInfo"]["name"], "rootaccess");
    }

    #[test]
    fn tools_list_returns_all_registry_tools() {
        let result = handle_tools_list();
        let tools = result["tools"].as_array().unwrap();
        assert_eq!(tools.len(), REGISTRY.len());
        if !tools.is_empty() {
            assert!(tools[0]["name"].is_string());
            assert!(tools[0]["inputSchema"].is_object());
        }
    }

    #[test]
    fn parse_error_for_invalid_json() {
        let bytes = b"not json";
        let resp = parse_request(bytes);
        assert!(resp.is_err());
        assert_eq!(resp.unwrap_err().code, -32700);
    }

    #[test]
    fn parse_error_for_wrong_jsonrpc_version() {
        let bytes = br#"{"jsonrpc":"1.0","id":1,"method":"tools/list","params":{}}"#;
        let resp = parse_request(bytes);
        assert!(resp.is_err());
        assert_eq!(resp.unwrap_err().code, -32600);
    }
}
