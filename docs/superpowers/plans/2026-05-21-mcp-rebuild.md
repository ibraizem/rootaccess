# MCP Server Reconstruction — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reconstruire le module MCP de RootAccess pour devenir un **serveur MCP JSON-RPC 2.0 conforme à la spec officielle**, exposant **17 tools** facturables alignés 1:1 sur les endpoints `/v1/*`, avec dispatcher réel, auth/billing intégrés, et frontend synchronisé.

**Architecture:** Single endpoint `POST /v1/mcp` qui parse JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`). Un registre central de `ToolDef` (schéma + closure de dispatch) câble chaque `tool_name` vers le **handler de logique métier existant** (pas re-routage HTTP interne — appel direct des fonctions, partage du même `Claims` synthétisé depuis l'auth Bearer/API-Key déjà validée par le middleware `jwt_auth`). Billing débité via le chemin standard de chaque handler — pas de double facturation, pas de markup MCP.

**Tech Stack:** Rust 2021, axum 0.7, serde_json, JSON-RPC 2.0, Tokio. Réutilise `AppState`, `Claims`, `pricing::*`, et tous les `*_handler` existants dans `crates/neuro-api/src/handlers/`.

---

## Stratégie & conseils — la meilleure version possible

### Décisions critiques (à graver)

1. **JSON-RPC 2.0 conforme, pas REST custom.** La page front annonce déjà « JSON-RPC 2.0 » et « Compatible avec tous les clients MCP ». Sans conformité, **aucun client MCP (Claude Desktop, Cursor, Cline, etc.) ne pourra se connecter**. C'est l'unique critère qui rend la feature vendable. Notre `POST /v1/mcp/call { "tool_name": ..., "arguments": ... }` actuel n'est pas MCP, c'est une API REST déguisée.

2. **Single endpoint `POST /v1/mcp`** (Streamable HTTP transport, le transport recommandé par la spec 2025+). Pas deux endpoints séparés. Le ancien `GET /v1/mcp/tools` et `POST /v1/mcp/call` sont supprimés.

3. **17 tools, 1:1 avec les endpoints facturables one-shot.** Pas 13, pas 15. Liste figée :

   `search, scrape, crawl, map, answer, transcript, documents_parse, maps_search, maps_reviews, embed, route_classify, brand, diff, batch, translate, rephrase, leads_extract`

   **Exclus volontairement :**
   - `monitor` (CRUD config, pas un tool call naturel d'agent)
   - `leads_discover` (free, peut être ajouté plus tard sans casser la promesse)
   - `leads_jobs` async (split start/status → complexité, le sync `leads_extract` suffit pour usage agent direct)
   - Toutes les routes admin/byok/connectors (interne)

4. **Pas de markup MCP** — le tool appelle le handler interne, qui débite via `ApiLogger::log_usage` avec le même tarif que l'endpoint direct. Annonce déjà publique sur la page (« même prix que les APIs directes »).

5. **Long-running tools (`crawl`, `batch`) — décision : streaming JSON-RPC notifications.** Le protocole MCP supporte les notifications progress ; mais pour la V1, on rend `crawl` synchrone avec `limit` max 50 pages (et l'utilisateur garde `/v1/crawl/stream` pour les gros volumes hors MCP). Idem `batch` : sync avec `limit` 20 URLs. **Pas de split `start/status`** dans la V1 — moins de surface, plus simple à utiliser pour un LLM.

6. **Schémas de tools = sous-ensemble des Request structs des endpoints.** On expose les params essentiels (pas les 30 flags de `/v1/search`). Critère : ce qu'un agent LLM peut raisonnablement choisir tout seul. Tout flag avancé (`pro mode`, `denoise`, `cluster`) → `false` par défaut, non exposé.

7. **Auth héritée du middleware existant.** `route_layer(jwt_auth)` est déjà sur `/v1/*`. Le handler MCP extrait `Claims` et le passe au dispatcher. Pas de re-auth.

### Risques à éviter

- **Ne pas ré-instrumenter l'HTTP interne** (pas de `reqwest::post("http://localhost/v1/search")` depuis le dispatcher) — appel direct des fonctions `*_handler` après désérialisation des params en `Request` struct.
- **Ne pas inventer un fichier de config tools** — registre statique dans le code, comme tous les routes. Cf. mémoire `no-invented-config-files`.
- **Ne pas mentionner la stack interne** dans les `description` des tools (pas de « obscura », « spider », « oul-c », etc.). Cf. mémoire `no-internal-tech-leaks`.
- **Ne pas livrer 17 tools avec 14 stubs.** Soit les 17 tous câblés, soit on réduit le périmètre dès le départ. Cf. mémoire `no-stubs-disguised-as-features`.
- **Pas de mention « WIP », « bientôt », « partiel »** côté page front. Cf. mémoire `no-fake-features`.

### Cohérence cross-layer obligatoire (CLAUDE.md invariant 21)

À la fin du plan, **6 sources doivent dire exactement 17 tools** :
- `crates/neuro-api/src/mcp/registry.rs` (la liste)
- `crates/neuro-api/src/openapi.rs` (schemas OpenAPI tools)
- `frontend/src/pages/products/MCP.tsx` (hero, grille, curl)
- `frontend/src/data/docs/fr/mcp.ts` + `en/mcp.ts`
- `frontend/src/i18n/locales/fr.json` + `en.json`
- `CLAUDE.md` (section MCP si elle existe — ou ajout)

### Approche de livraison recommandée

**Subagent-driven** : Chaque tool est ~30 LoC quasi-identique (schéma + 5 lignes de dispatch + 1 test). Mais le **dispatcher + JSON-RPC layer** (Tasks 1-6) est le cœur architectural — à faire inline avec revue serrée. Une fois ce squelette validé, les 17 tools peuvent être batch-implémentés en une session inline (Tasks 7-23), ou délégués à un subagent qui itère sur le template.

**Ma reco : inline executing-plans pour tout, en deux checkpoints :**
- Checkpoint 1 après Task 6 (squelette JSON-RPC + 1 tool de référence) → valider que `tools/list` et `tools/call search` répondent correctement avec Claude Desktop ou un curl JSON-RPC.
- Checkpoint 2 après Task 23 (les 16 autres tools) → test exhaustif manuel via MCP Inspector.

---

## File Structure

```
crates/neuro-api/src/mcp/
├── mod.rs                 # Re-exports + route registration
├── jsonrpc.rs             # Types JSON-RPC 2.0 (Request, Response, Error, Notification)
├── protocol.rs            # Handlers MCP : initialize, tools/list, tools/call (dispatcher central)
├── registry.rs            # ToolDef struct + REGISTRY: liste statique des 17 tools
├── tools/
│   ├── mod.rs             # Re-exports tools
│   ├── search.rs          # 1 fichier par tool : schéma + dispatch closure
│   ├── scrape.rs
│   ├── crawl.rs
│   ├── map.rs
│   ├── answer.rs
│   ├── transcript.rs
│   ├── documents_parse.rs
│   ├── maps_search.rs
│   ├── maps_reviews.rs
│   ├── embed.rs
│   ├── route_classify.rs
│   ├── brand.rs
│   ├── diff.rs
│   ├── batch.rs
│   ├── translate.rs
│   ├── rephrase.rs
│   └── leads_extract.rs
└── tests.rs               # Tests d'intégration JSON-RPC bout-en-bout
```

Frontend :
```
frontend/src/pages/products/MCP.tsx         # Hero + grille tools (17, hardcoded) + curl JSON-RPC
frontend/src/data/docs/{fr,en}/mcp.ts       # Doc longue : protocole, config clients, tools détaillés
frontend/src/i18n/locales/{fr,en}.json      # Clés products.mcp.*
```

Router :
```
crates/neuro-api/src/router.rs              # Supprimer routes GET/POST tools/call legacy ; ajouter POST /v1/mcp unique
```

---

## Task 1: Types JSON-RPC 2.0

**Files:**
- Create: `crates/neuro-api/src/mcp/jsonrpc.rs`
- Test: `crates/neuro-api/src/mcp/jsonrpc.rs` (tests unitaires inline `#[cfg(test)] mod tests`)

- [ ] **Step 1: Écrire les tests de sérialisation**

```rust
// crates/neuro-api/src/mcp/jsonrpc.rs

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn request_deserialises_with_string_id() {
        let raw = r#"{"jsonrpc":"2.0","id":"abc","method":"tools/list","params":{}}"#;
        let req: JsonRpcRequest = serde_json::from_str(raw).unwrap();
        assert_eq!(req.id, Some(JsonRpcId::Str("abc".into())));
        assert_eq!(req.method, "tools/list");
    }

    #[test]
    fn request_deserialises_with_int_id() {
        let raw = r#"{"jsonrpc":"2.0","id":42,"method":"initialize","params":{}}"#;
        let req: JsonRpcRequest = serde_json::from_str(raw).unwrap();
        assert_eq!(req.id, Some(JsonRpcId::Num(42)));
    }

    #[test]
    fn response_success_serialises_correctly() {
        let resp = JsonRpcResponse::success(JsonRpcId::Num(1), json!({"ok": true}));
        let s = serde_json::to_string(&resp).unwrap();
        assert_eq!(
            s,
            r#"{"jsonrpc":"2.0","id":1,"result":{"ok":true}}"#
        );
    }

    #[test]
    fn response_error_uses_standard_code() {
        let resp = JsonRpcResponse::error(
            Some(JsonRpcId::Num(1)),
            JsonRpcError::method_not_found("foo"),
        );
        let v = serde_json::to_value(&resp).unwrap();
        assert_eq!(v["error"]["code"], -32601);
    }
}
```

- [ ] **Step 2: Run tests, expected FAIL (types non définis)**

```bash
cargo test -p neuro-api --lib mcp::jsonrpc -- --nocapture
```

Expected: erreur de compilation `cannot find type JsonRpcRequest`.

- [ ] **Step 3: Implémenter les types**

```rust
// crates/neuro-api/src/mcp/jsonrpc.rs
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum JsonRpcId {
    Str(String),
    Num(i64),
}

#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    #[serde(rename = "jsonrpc")]
    pub version: String,
    pub id: Option<JsonRpcId>,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcResponse {
    pub jsonrpc: &'static str,
    pub id: Option<JsonRpcId>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcError {
    pub code: i32,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<Value>,
}

impl JsonRpcResponse {
    pub fn success(id: JsonRpcId, result: Value) -> Self {
        Self {
            jsonrpc: "2.0",
            id: Some(id),
            result: Some(result),
            error: None,
        }
    }

    pub fn error(id: Option<JsonRpcId>, error: JsonRpcError) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: None,
            error: Some(error),
        }
    }
}

impl JsonRpcError {
    pub fn parse_error() -> Self {
        Self { code: -32700, message: "Parse error".into(), data: None }
    }
    pub fn invalid_request(msg: impl Into<String>) -> Self {
        Self { code: -32600, message: msg.into(), data: None }
    }
    pub fn method_not_found(method: impl Into<String>) -> Self {
        Self { code: -32601, message: format!("Method not found: {}", method.into()), data: None }
    }
    pub fn invalid_params(msg: impl Into<String>) -> Self {
        Self { code: -32602, message: msg.into(), data: None }
    }
    pub fn internal_error(msg: impl Into<String>) -> Self {
        Self { code: -32603, message: msg.into(), data: None }
    }
    pub fn tool_error(msg: impl Into<String>) -> Self {
        Self { code: -32000, message: msg.into(), data: None }
    }
}
```

- [ ] **Step 4: Run tests, expected PASS**

```bash
cargo test -p neuro-api --lib mcp::jsonrpc -- --nocapture
```

Expected: 4 tests pass.

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/mcp/jsonrpc.rs
git commit -m "feat(mcp): add JSON-RPC 2.0 types for MCP protocol"
```

---

## Task 2: Tool registry — struct ToolDef + REGISTRY statique

**Files:**
- Create: `crates/neuro-api/src/mcp/registry.rs`
- Create: `crates/neuro-api/src/mcp/tools/mod.rs` (vide pour l'instant : `pub mod search;` ajouté Task 7)
- Modify: `crates/neuro-api/src/mcp/mod.rs` (re-exports)

- [ ] **Step 1: Écrire le test du registry**

```rust
// crates/neuro-api/src/mcp/registry.rs

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_is_not_empty() {
        // À la fin de la livraison ce sera 17. Pendant le dev on tolère >= 1.
        assert!(!REGISTRY.is_empty(), "MCP registry must have at least one tool");
    }

    #[test]
    fn all_tool_names_are_unique() {
        let mut names: Vec<&str> = REGISTRY.iter().map(|t| t.name).collect();
        names.sort_unstable();
        let len_before = names.len();
        names.dedup();
        assert_eq!(names.len(), len_before, "duplicate tool names in REGISTRY");
    }

    #[test]
    fn tool_descriptions_have_no_internal_tech_leaks() {
        let forbidden = ["obscura", "spider", "candle", "BGE", "websurfx", "oul-c",
                         "llama.cpp", "ra-pilot", "chromiumoxide", "chromey",
                         "GGUF", "FFI", "mtmd", "webclaw", "neuro-worker", "neuro-lib"];
        for tool in REGISTRY.iter() {
            for term in &forbidden {
                assert!(
                    !tool.description.to_lowercase().contains(&term.to_lowercase()),
                    "Tool {} description leaks internal tech: {}", tool.name, term
                );
            }
        }
    }
}
```

- [ ] **Step 2: Run tests, expected FAIL (REGISTRY non défini)**

```bash
cargo test -p neuro-api --lib mcp::registry -- --nocapture
```

- [ ] **Step 3: Implémenter le registry**

```rust
// crates/neuro-api/src/mcp/registry.rs
use crate::auth::Claims;
use crate::models::AppState;
use serde_json::Value;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

/// Closure boxée qui exécute un tool : reçoit l'état applicatif + claims d'auth
/// + arguments JSON-RPC, retourne le résultat à sérialiser en JSON-RPC result,
/// ou une erreur user-facing (pas de leak interne).
pub type ToolDispatcher = fn(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>>;

pub struct ToolDef {
    pub name: &'static str,
    pub description: &'static str,
    pub input_schema: fn() -> Value,
    pub dispatch: ToolDispatcher,
}

/// Registre statique des tools MCP exposés. Doit rester aligné 1:1 avec les
/// endpoints facturables one-shot — cf. plan 2026-05-21-mcp-rebuild.md.
pub const REGISTRY: &[ToolDef] = &[
    // Rempli au fur et à mesure : Task 7 → search, Tasks 8-23 → les 16 autres.
];
```

> Note: `pub const REGISTRY: &[ToolDef]` impose que `ToolDef` soit composé de
> types `const`-compatibles (function pointers, &'static str, pas de closures
> capturantes). C'est volontaire : la liste est figée à la compilation, pas de
> fichier de config externe.

- [ ] **Step 4: Modifier `mcp/mod.rs` pour re-exporter**

Remplacer le contenu actuel de `crates/neuro-api/src/mcp/mod.rs` par :

```rust
//! RootAccess MCP (Model Context Protocol) — serveur JSON-RPC 2.0.
//!
//! Expose les APIs RootAccess via le protocole MCP officiel, compatible avec
//! tous les clients MCP (Claude Desktop, Cursor, Cline, etc.).
//!
//! Transport : Streamable HTTP (single endpoint POST /v1/mcp).

pub mod jsonrpc;
pub mod protocol;
pub mod registry;
pub mod tools;

pub use protocol::mcp_handler;
```

(Le `mcp_handler` sera défini en Task 3.)

- [ ] **Step 5: `cargo check`**

```bash
cargo check -p neuro-api
```

Expected: PASS (REGISTRY vide accepté, tools::mod vide accepté).

- [ ] **Step 6: Commit**

```bash
git add crates/neuro-api/src/mcp/registry.rs crates/neuro-api/src/mcp/mod.rs crates/neuro-api/src/mcp/tools/mod.rs
git commit -m "feat(mcp): add ToolDef + static REGISTRY skeleton"
```

---

## Task 3: Protocol dispatcher — handlers `initialize` / `tools/list` / `tools/call`

**Files:**
- Create: `crates/neuro-api/src/mcp/protocol.rs`

- [ ] **Step 1: Écrire les tests du dispatcher**

```rust
// crates/neuro-api/src/mcp/protocol.rs

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mcp::jsonrpc::{JsonRpcId, JsonRpcRequest};
    use serde_json::json;

    #[test]
    fn initialize_returns_protocol_version_and_capabilities() {
        let result = handle_initialize(json!({}));
        assert_eq!(result["protocolVersion"], "2024-11-05");
        assert!(result["capabilities"]["tools"].is_object());
        assert_eq!(result["serverInfo"]["name"], "rootaccess");
    }

    #[test]
    fn tools_list_returns_all_registry_tools() {
        let result = handle_tools_list();
        let tools = result["tools"].as_array().unwrap();
        assert_eq!(tools.len(), crate::mcp::registry::REGISTRY.len());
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
}
```

- [ ] **Step 2: Run tests, expected FAIL**

```bash
cargo test -p neuro-api --lib mcp::protocol -- --nocapture
```

- [ ] **Step 3: Implémenter `protocol.rs`**

```rust
// crates/neuro-api/src/mcp/protocol.rs
use crate::auth::Claims;
use crate::mcp::jsonrpc::{JsonRpcError, JsonRpcId, JsonRpcRequest, JsonRpcResponse};
use crate::mcp::registry::REGISTRY;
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
        "notifications/initialized" => {
            // Notification client→serveur post-initialize. Pas de réponse attendue.
            return Json(JsonRpcResponse {
                jsonrpc: "2.0",
                id: None,
                result: None,
                error: None,
            });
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

    // Format MCP standard pour content : array of { type, text|data }.
    Ok(json!({
        "content": [
            { "type": "text", "text": serde_json::to_string(&raw).unwrap_or_default() }
        ],
        "isError": false,
        "structuredContent": raw,
    }))
}
```

- [ ] **Step 4: Run tests, expected PASS**

```bash
cargo test -p neuro-api --lib mcp::protocol -- --nocapture
```

- [ ] **Step 5: Commit**

```bash
git add crates/neuro-api/src/mcp/protocol.rs
git commit -m "feat(mcp): add JSON-RPC dispatcher (initialize/tools.list/tools.call)"
```

---

## Task 4: Câbler la route `POST /v1/mcp` + supprimer routes legacy

**Files:**
- Modify: `crates/neuro-api/src/router.rs:337-338`
- Modify: `crates/neuro-api/src/openapi.rs` (retirer `list_tools_handler` / `call_tool_handler`, ajouter `mcp_handler`)

- [ ] **Step 1: Modifier router.rs**

Remplacer dans `crates/neuro-api/src/router.rs` :

```rust
        .route("/v1/mcp/tools", get(crate::mcp::list_tools_handler))
        .route("/v1/mcp/call", post(crate::mcp::call_tool_handler))
```

par :

```rust
        .route("/v1/mcp", post(crate::mcp::mcp_handler))
```

- [ ] **Step 2: Mettre à jour openapi.rs**

Localiser les références à `mcp::list_tools_handler` et `mcp::call_tool_handler` dans `crates/neuro-api/src/openapi.rs` et les remplacer par `mcp::protocol::mcp_handler`. Retirer aussi `McpCallRequest` du tableau `components(schemas(...))` s'il y est référencé.

- [ ] **Step 3: `cargo check`**

```bash
cargo check -p neuro-api
```

Expected: PASS. Toute référence résiduelle à `list_tools_handler`/`call_tool_handler` doit être nettoyée.

- [ ] **Step 4: Commit**

```bash
git add crates/neuro-api/src/router.rs crates/neuro-api/src/openapi.rs
git commit -m "feat(mcp): replace legacy REST endpoints with single POST /v1/mcp"
```

---

## Task 5: Tool de référence — `search`

**Files:**
- Create: `crates/neuro-api/src/mcp/tools/search.rs`
- Modify: `crates/neuro-api/src/mcp/tools/mod.rs`
- Modify: `crates/neuro-api/src/mcp/registry.rs` (ajouter la const dans REGISTRY)

- [ ] **Step 1: Écrire le test du tool**

```rust
// crates/neuro-api/src/mcp/tools/search.rs

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn schema_is_valid_json_schema() {
        let schema = input_schema();
        assert_eq!(schema["type"], "object");
        assert!(schema["properties"]["query"].is_object());
        assert!(schema["required"].as_array().unwrap().iter().any(|v| v == "query"));
    }

    #[test]
    fn schema_rejects_internal_terms() {
        let schema_str = serde_json::to_string(&input_schema()).unwrap().to_lowercase();
        for term in ["websurfx", "obscura", "spider", "ddg"] {
            assert!(!schema_str.contains(term), "schema leaks: {}", term);
        }
    }

    #[test]
    fn args_to_request_maps_required_fields() {
        let args = json!({ "query": "weather paris", "limit": 5 });
        let req = args_to_request(args).unwrap();
        assert_eq!(req.query, "weather paris");
    }

    #[test]
    fn args_to_request_rejects_missing_query() {
        let args = json!({});
        assert!(args_to_request(args).is_err());
    }
}
```

- [ ] **Step 2: Run tests, expected FAIL**

```bash
cargo test -p neuro-api --lib mcp::tools::search -- --nocapture
```

- [ ] **Step 3: Implémenter `search.rs`**

```rust
// crates/neuro-api/src/mcp/tools/search.rs
//! MCP tool : web_search → /v1/search.
use crate::auth::Claims;
use crate::handlers::search::{search_handler, SearchRequest};
use crate::mcp::registry::ToolDef;
use crate::models::AppState;
use axum::extract::State;
use axum::Json;
use serde_json::{json, Value};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

pub const DEF: ToolDef = ToolDef {
    name: "search",
    description: "Recherche web multi-source avec cache. Retourne titre, URL, snippet \
                  et score de pertinence pour chaque résultat. Supporte filtres : \
                  type (general/news/academic), pays, fraîcheur.",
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
            "country": { "type": "string", "description": "ISO 3166-1 alpha-2 (ex: FR, US)" },
            "freshness": {
                "type": "string",
                "enum": ["day", "week", "month", "year"],
                "description": "Filtre temporel"
            },
            "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 }
        },
        "required": ["query"]
    })
}

pub fn args_to_request(args: Value) -> Result<SearchRequest, String> {
    let query = args
        .get("query")
        .and_then(|v| v.as_str())
        .ok_or("query field is required")?
        .to_string();
    let search_type = args
        .get("search_type")
        .and_then(|v| v.as_str())
        .unwrap_or("general")
        .to_string();
    let country = args
        .get("country")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let freshness = args
        .get("freshness")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let limit = args
        .get("limit")
        .and_then(|v| v.as_u64())
        .map(|n| n as u32);

    // SearchRequest a probablement d'autres champs Optional/Default — utiliser
    // ..Default::default() si le derive est présent, sinon les énumérer
    // explicitement à None/false.
    Ok(SearchRequest {
        query,
        search_type,
        country,
        freshness,
        limit,
        ..Default::default()
    })
}

pub fn dispatch(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>> {
    Box::pin(async move {
        let req = args_to_request(args)?;
        let result = search_handler(State(state), claims, Json(req))
            .await
            .map_err(|e| e.to_string())?;
        Ok(serde_json::to_value(result.0).map_err(|e| e.to_string())?)
    })
}
```

> **Note** : si `SearchRequest` n'a pas `#[derive(Default)]`, ajouter le derive
> (et vérifier qu'aucun champ ne casse un default sensible) — c'est une
> modification cosmétique mais nécessaire. Si impossible, énumérer chaque
> champ Optional à `None` ici. Sub-task implicite : `cargo check` te dira
> immédiatement quels champs sont obligatoires.

- [ ] **Step 4: Enregistrer dans tools/mod.rs et registry.rs**

Modifier `crates/neuro-api/src/mcp/tools/mod.rs` :

```rust
pub mod search;
```

Modifier `crates/neuro-api/src/mcp/registry.rs`, remplacer le `REGISTRY` vide par :

```rust
pub const REGISTRY: &[ToolDef] = &[
    crate::mcp::tools::search::DEF,
];
```

- [ ] **Step 5: Run tests, expected PASS**

```bash
cargo test -p neuro-api --lib mcp -- --nocapture
```

Expected: tous les tests mcp passent. Le test `registry_is_not_empty` est satisfait. Le test `all_tool_names_are_unique` aussi.

- [ ] **Step 6: Test bout-en-bout manuel (curl JSON-RPC)**

L'utilisateur lance `cargo run -p neuro-api --release` (rappel : ne pas lancer le build sans permission — proposer à l'utilisateur). Une fois le serveur up :

```bash
# 1. initialize
curl -X POST http://localhost:3000/v1/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

# 2. tools/list
curl -X POST http://localhost:3000/v1/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# 3. tools/call → search
curl -X POST http://localhost:3000/v1/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search","arguments":{"query":"openai gpt-5 release"}}}'
```

Expected:
- `initialize` → `result.protocolVersion = "2024-11-05"`, capabilities.tools présent.
- `tools/list` → `result.tools = [{ name: "search", ... }]` (1 tool pour l'instant).
- `tools/call` → `result.structuredContent` contient les résultats search, et `credits_remaining` de l'org a baissé de `SEARCH_EUR` (0.001 EUR).

- [ ] **Step 7: Commit**

```bash
git add crates/neuro-api/src/mcp/tools/search.rs crates/neuro-api/src/mcp/tools/mod.rs crates/neuro-api/src/mcp/registry.rs
git commit -m "feat(mcp): wire 'search' tool end-to-end via JSON-RPC dispatcher"
```

**⛳ CHECKPOINT 1 — Validation architecturale.** Le squelette JSON-RPC est complet et 1 tool route correctement. **Avant Task 6**, valider avec MCP Inspector (https://github.com/modelcontextprotocol/inspector) ou Claude Desktop que `initialize` → `tools/list` → `tools/call search` fonctionne dans un vrai client MCP.

---

## Tasks 6-21: les 16 autres tools

**Pattern identique à Task 5 pour chacun.** Pour chaque tool ci-dessous : créer le fichier `crates/neuro-api/src/mcp/tools/<name>.rs`, écrire les 4 tests (schema valid, no leak, args→request mapping, missing required rejected), implémenter `DEF` + `input_schema()` + `args_to_request()` + `dispatch()`, ajouter `pub mod <name>;` dans `tools/mod.rs`, ajouter `crate::mcp::tools::<name>::DEF,` dans `REGISTRY`, run tests, commit.

**Définitions consolidées** (à expanser sur le pattern Task 5) :

### Task 6: `scrape` → /v1/scrape (`SCRAPE_EUR` 0.0005)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "scrape",
    description: "Extrait le contenu propre (Markdown + JSON-LD + Open Graph) d'une page web. \
                  Contourne les anti-bots, gère SPA via fallback rendu JS. Retourne markdown, \
                  metadata, links.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" },
            "render_js": { "type": "boolean", "default": false,
                "description": "Force le rendu JS (plus lent, pour SPA pures)" }
        },
        "required": ["url"]
    })
}
// args_to_request → crate::handlers::scrape::ScrapeRequest
// dispatch → crate::handlers::scrape::scrape_handler
```

### Task 7: `crawl` → /v1/crawl (`CRAWL_PER_PAGE_EUR` 0.0005/page)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "crawl",
    description: "Crawle un site depuis une URL racine, suit les liens internes, retourne \
                  une liste de pages avec contenu Markdown. Limite max 50 pages en MCP \
                  (utiliser l'API directe /v1/crawl/stream pour de plus gros volumes).",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 },
            "max_depth": { "type": "integer", "minimum": 1, "maximum": 5, "default": 2 }
        },
        "required": ["url"]
    })
}
// args_to_request → CrawlRequest avec limit clampé à 50
// dispatch → crawl_handler (NOT crawl_stream_handler — on veut un retour synchrone)
```

### Task 8: `map` → /v1/map (`MAP_EUR` 0.001/site)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "map",
    description: "Liste toutes les URLs d'un site (sitemap + crawl léger), sans extraire \
                  le contenu. Idéal pour comprendre l'arborescence avant de scraper.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 5000, "default": 500 }
        },
        "required": ["url"]
    })
}
```

### Task 9: `answer` → /v1/answer (`ANSWER_STANDARD_FAST_EUR` 0.0035 par défaut)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "answer",
    description: "Génère une réponse IA sourcée à partir d'une question, en utilisant \
                  recherche web temps réel + RAG. Retourne réponse + sources avec URL et titre.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string", "description": "Question utilisateur" },
            "depth": {
                "type": "string",
                "enum": ["fast", "balanced", "deep"],
                "default": "fast",
                "description": "Profondeur de la recherche RAG"
            }
        },
        "required": ["query"]
    })
}
// dispatch → answer_handler (mode non-streaming)
```

### Task 10: `transcript` → /v1/transcript (`TRANSCRIPT_EUR` 0.0015)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "transcript",
    description: "Extrait la transcription textuelle d'une vidéo YouTube. Retourne segments \
                  avec timestamps + langue détectée.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "description": "URL YouTube ou ID vidéo" },
            "lang": { "type": "string", "description": "Code langue préféré (ex: fr, en)" }
        },
        "required": ["url"]
    })
}
```

### Task 11: `documents_parse` → /v1/documents/parse (`DOCUMENTS_EUR` 0.002)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "documents_parse",
    description: "Parse un PDF, DOCX, XLSX, PPTX ou autre document bureautique vers \
                  texte structuré + tables + metadata. Accepte URL distante ou contenu base64.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri", "description": "URL du document" },
            "format_hint": {
                "type": "string",
                "enum": ["pdf", "docx", "xlsx", "pptx", "auto"],
                "default": "auto"
            }
        },
        "required": ["url"]
    })
}
```

### Task 12: `maps_search` → /v1/maps/search (`MAPS_PER_POI_EUR` 0.005/POI)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "maps_search",
    description: "Recherche de POI géolocalisés (commerces, lieux, services). Retourne \
                  nom, adresse, coordonnées, téléphone, site web, note, horaires.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string", "description": "Recherche (ex: boulangerie paris 11)" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 100, "default": 20 }
        },
        "required": ["query"]
    })
}
```

### Task 13: `maps_reviews` → /v1/maps/reviews (`MAPS_PER_REVIEW_EUR` 0.001/review)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "maps_reviews",
    description: "Récupère les avis publics d'un POI (note, texte, date, auteur). \
                  Accepte un identifiant POI ou une URL.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "poi_id": { "type": "string", "description": "Identifiant POI ou URL" },
            "limit": { "type": "integer", "minimum": 1, "maximum": 200, "default": 50 }
        },
        "required": ["poi_id"]
    })
}
```

### Task 14: `embed` → /v1/embed (`EMBED_PER_1K_TOKENS_EUR` 0.0001/1k tokens)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "embed",
    description: "Génère des embeddings vectoriels (1024-dim multilingue) pour des textes. \
                  Accepte 1 à N textes en batch. Utile pour search sémantique, clustering, RAG.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "texts": {
                "type": "array",
                "items": { "type": "string" },
                "minItems": 1,
                "maxItems": 100
            }
        },
        "required": ["texts"]
    })
}
```

### Task 15: `route_classify` → /v1/route/classify (`ROUTE_EUR` 0.0001)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "route_classify",
    description: "Classifie une requête utilisateur dans une taxonomie fournie (zero-shot). \
                  Retourne la catégorie la plus probable + scores. Utile pour router des \
                  intentions vers des workflows.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "query": { "type": "string" },
            "labels": {
                "type": "array",
                "items": { "type": "string" },
                "minItems": 2,
                "maxItems": 50
            }
        },
        "required": ["query", "labels"]
    })
}
```

### Task 16: `brand` → /v1/brand (`BRAND_EUR` 0.003)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "brand",
    description: "Extrait l'identité visuelle d'un site : logo, couleurs principales, fonts, \
                  description, social links. Retourne brand_kit JSON.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri" }
        },
        "required": ["url"]
    })
}
```

### Task 17: `diff` → /v1/diff (`DIFF_EUR` 0.004)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "diff",
    description: "Compare deux versions d'une page web (deux URLs ou deux snapshots) et \
                  retourne les changements sémantiques : sections ajoutées, supprimées, modifiées.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url_a": { "type": "string", "format": "uri" },
            "url_b": { "type": "string", "format": "uri" }
        },
        "required": ["url_a", "url_b"]
    })
}
```

### Task 18: `batch` → /v1/batch (`BATCH_PER_SUCCESS_EUR` 0.002 par URL succès)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "batch",
    description: "Scrape une liste d'URLs en parallèle. Retourne un array de résultats \
                  (markdown + metadata) ou erreur par URL. Limite max 20 URLs en MCP.",
    input_schema, dispatch,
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
            }
        },
        "required": ["urls"]
    })
}
```

### Task 19: `translate` → /v1/translate (`TRANSLATE_PER_1K_CHARS_EUR` 0.005/1k chars)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "translate",
    description: "Traduit du texte d'une langue source vers une langue cible. Détection \
                  automatique de la source si non précisée.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "text": { "type": "string" },
            "target_lang": { "type": "string", "description": "Code ISO 639-1 (fr, en, es...)" },
            "source_lang": { "type": "string", "description": "Auto si omis" }
        },
        "required": ["text", "target_lang"]
    })
}
```

### Task 20: `rephrase` → /v1/rephrase (`REPHRASE_PER_1K_CHARS_EUR` 0.005/1k chars)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "rephrase",
    description: "Reformule un texte selon un ton ou un style cible (formal, casual, concise, \
                  expanded, etc.). Conserve le sens, change la voix.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "text": { "type": "string" },
            "tone": {
                "type": "string",
                "enum": ["formal", "casual", "concise", "expanded", "neutral"],
                "default": "neutral"
            }
        },
        "required": ["text"]
    })
}
```

### Task 21: `leads_extract` → /v1/leads/extract (`LEADS_PER_CONTACT_EUR` 0.002 par contact)

```rust
pub const DEF: ToolDef = ToolDef {
    name: "leads_extract",
    description: "Extrait les contacts professionnels (email, téléphone, rôle) à partir \
                  d'une URL de site corporate ou d'un nom de société. Pipeline composé : \
                  sitemap → pages pertinentes → extraction.",
    input_schema, dispatch,
};
pub fn input_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "url": { "type": "string", "format": "uri",
                "description": "URL du site de l'entreprise" },
            "max_contacts": { "type": "integer", "minimum": 1, "maximum": 50, "default": 10 }
        },
        "required": ["url"]
    })
}
```

**Pour chaque task 6-21 :** mêmes 7 steps que Task 5 (test → fail → implement → register → test pass → curl manuel → commit).

---

## Task 22: Tests d'intégration JSON-RPC end-to-end

**Files:**
- Create: `crates/neuro-api/src/mcp/tests.rs`

- [ ] **Step 1: Écrire les tests d'intégration**

```rust
// crates/neuro-api/src/mcp/tests.rs
//! Tests d'intégration JSON-RPC bout-en-bout.
//!
//! Lance le router complet en TestApp, envoie des requêtes JSON-RPC,
//! vérifie le format des réponses.

#[cfg(test)]
mod tests {
    use crate::mcp::jsonrpc::{JsonRpcResponse, JsonRpcId};
    use crate::mcp::protocol::{handle_initialize, handle_tools_list, MCP_PROTOCOL_VERSION};
    use serde_json::json;

    #[test]
    fn registry_has_exactly_17_tools() {
        assert_eq!(
            crate::mcp::registry::REGISTRY.len(),
            17,
            "MCP registry must expose exactly 17 tools (cf. plan)"
        );
    }

    #[test]
    fn all_expected_tools_are_present() {
        let names: Vec<&str> = crate::mcp::registry::REGISTRY.iter().map(|t| t.name).collect();
        let expected = [
            "search", "scrape", "crawl", "map", "answer", "transcript",
            "documents_parse", "maps_search", "maps_reviews", "embed",
            "route_classify", "brand", "diff", "batch", "translate",
            "rephrase", "leads_extract",
        ];
        for name in expected {
            assert!(names.contains(&name), "missing tool: {}", name);
        }
    }

    #[test]
    fn initialize_response_shape_is_mcp_compliant() {
        let r = handle_initialize(json!({}));
        assert_eq!(r["protocolVersion"], MCP_PROTOCOL_VERSION);
        assert!(r["capabilities"].is_object());
        assert!(r["capabilities"]["tools"].is_object());
        assert!(r["serverInfo"]["name"].is_string());
        assert!(r["serverInfo"]["version"].is_string());
    }

    #[test]
    fn tools_list_response_has_required_fields() {
        let r = handle_tools_list();
        let tools = r["tools"].as_array().expect("tools must be array");
        assert_eq!(tools.len(), 17);
        for t in tools {
            assert!(t["name"].is_string(), "tool missing name");
            assert!(t["description"].is_string(), "tool missing description");
            assert!(t["inputSchema"].is_object(), "tool missing inputSchema");
            assert_eq!(t["inputSchema"]["type"], "object");
        }
    }
}
```

- [ ] **Step 2: Run tests, expected PASS**

```bash
cargo test -p neuro-api --lib mcp::tests -- --nocapture
```

- [ ] **Step 3: Commit**

```bash
git add crates/neuro-api/src/mcp/tests.rs
git commit -m "test(mcp): add end-to-end JSON-RPC integration tests"
```

---

## Task 23: Frontend — refresh `MCP.tsx`

**Files:**
- Modify: `frontend/src/pages/products/MCP.tsx`

- [ ] **Step 1: Aligner le chiffre (17) partout sur la page**

Dans `frontend/src/pages/products/MCP.tsx` :

1. Ligne 38 (hero description) : remplacer « les 13 APIs RootAccess » par `t('products.mcp.hero.description', 'Expose les 17 APIs RootAccess (search, scrape, maps, answer, documents, route, translate, rephrase, brand, diff, batch, embed, leads…) à tous les clients MCP-compatibles. Une config JSON, accès complet.')`.

2. Ligne 41 (feature check) : `t('products.mcp.hero.features.tools', '17 tools natifs')`.

3. Ligne 97 (section title) : `/// 17 TOOLS EXPOSÉS`.

4. Lignes 102-105 (grille) : remplacer la liste hardcodée par :

```tsx
{[
    'search', 'scrape', 'crawl', 'map',
    'answer', 'transcript', 'documents_parse',
    'maps_search', 'maps_reviews',
    'embed', 'route_classify',
    'brand', 'diff', 'batch',
    'translate', 'rephrase',
    'leads_extract',
].map((toolName) => ( /* ... */ ))}
```

5. Ligne 189 (curl exemple) : « Retourne le schéma JSON-RPC des 17 tools exposés. »

6. **Refondre `MCP_CONFIG` et `RAW_CURL`** pour utiliser le vrai endpoint JSON-RPC `POST /v1/mcp` :

```tsx
const MCP_CONFIG = `{
  "mcpServers": {
    "rootaccess": {
      "url": "https://api.rootaccess.ai/v1/mcp",
      "transport": "streamable-http",
      "headers": { "Authorization": "Bearer $ROOTACCESS_TOKEN" }
    }
  }
}`;

const RAW_CURL = `# 1. Handshake (initialize)
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

# 2. Lister les 17 tools disponibles
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# 3. Invoquer un tool
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "maps_search",
      "arguments": { "query": "boulangerie paris 11", "limit": 10 }
    }
  }'

# Billing : prix identique aux APIs directes, débité du wallet de l'organisation.`;
```

- [ ] **Step 2: Test visuel**

L'utilisateur lance `cd frontend && bun run dev`, va sur `/product/mcp`, vérifie : 17 affiché partout, grille à 17 cases, curl JSON-RPC affiché.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/products/MCP.tsx
git commit -m "fix(frontend): align /product/mcp on 17 JSON-RPC tools"
```

---

## Task 24: Frontend i18n — clés FR + EN

**Files:**
- Modify: `frontend/src/i18n/locales/fr.json`
- Modify: `frontend/src/i18n/locales/en.json`

- [ ] **Step 1: Ajouter/mettre à jour les clés**

Ouvrir `frontend/src/i18n/locales/fr.json`, localiser le bloc `products.mcp.*` et synchroniser :

```json
"products": {
  "mcp": {
    "hero": {
      "badge": "MODEL CONTEXT PROTOCOL",
      "line1": "BRANCHE ROOTACCESS",
      "line2": "DANS N'IMPORTE QUEL LLM",
      "description": "Expose les 17 APIs RootAccess (search, scrape, maps, answer, documents, route, translate, rephrase, brand, diff, batch, embed, leads…) à tous les clients MCP-compatibles. Une config JSON, accès complet.",
      "features": {
        "tools": "17 tools natifs",
        "compat": "Compat tous clients MCP",
        "no_sdk": "Sans install SDK"
      }
    },
    "config": { "title": "2 lignes pour connecter" },
    "tools":  { "title": "Chaque API comme un tool MCP" },
    "compat": {
      "title": "Compatible avec tous les clients MCP",
      "assistants": "Assistants IA desktop",
      "assistants_desc": "support MCP natif via config JSON",
      "ides": "IDE augmentés IA",
      "ides_desc": "config via .mcp.json projet",
      "extensions": "Extensions éditeur",
      "extensions_desc": "VS Code, JetBrains, Neovim",
      "agents": "Agents standalone",
      "agents_desc": "SDK MCP Python / Node / Rust"
    },
    "cta": {
      "start": "OBTENIR UNE CLÉ API",
      "docs": "GUIDE D'INTÉGRATION"
    },
    "bottom_cta": {
      "title": "Un protocole, tous les tools.",
      "button": "COMMENCER GRATUITEMENT"
    }
  }
}
```

Idem en EN dans `en.json` (traduire `hero.description` : « Expose the 17 RootAccess APIs… to any MCP-compatible client. One JSON config, full access. »).

- [ ] **Step 2: Commit**

```bash
git add frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
git commit -m "i18n(mcp): align FR+EN keys on 17-tool MCP server"
```

---

## Task 25: Docs `/docs/mcp` — FR + EN

**Files:**
- Modify: `frontend/src/data/docs/fr/mcp.ts`
- Modify: `frontend/src/data/docs/en/mcp.ts`

- [ ] **Step 1: Refondre le contenu doc**

Le contenu doit couvrir :
1. **Quick start** : config JSON pour Claude Desktop / Cursor / Cline, avec le single endpoint `POST /v1/mcp`.
2. **Protocole** : JSON-RPC 2.0, transport Streamable HTTP, séquence `initialize` → `tools/list` → `tools/call`.
3. **17 tools détaillés** : pour chaque tool, description longue, schéma d'arguments, exemple JSON-RPC, prix.
4. **Billing** : pas de markup MCP, le débit suit le tarif de l'endpoint sous-jacent.
5. **Auth** : Bearer token / X-API-Key — mêmes mécaniques que les APIs directes.
6. **Erreurs** : codes JSON-RPC standard (-32700 parse, -32601 method, -32602 params, -32000 tool error, ...).

Inspirer du style de `frontend/src/data/docs/fr/rate-limits.ts` pour le format.

- [ ] **Step 2: Commit**

```bash
git add frontend/src/data/docs/fr/mcp.ts frontend/src/data/docs/en/mcp.ts
git commit -m "docs(mcp): document JSON-RPC 2.0 server with 17 tools"
```

---

## Task 26: CLAUDE.md — section MCP + invariants

**Files:**
- Modify: `CLAUDE.md` (ajouter section MCP entre Architecture et Workflow, ou enrichir l'existante)

- [ ] **Step 1: Documenter le serveur MCP**

Ajouter une section :

```markdown
## MCP server — JSON-RPC 2.0 (17 tools)

`POST /v1/mcp` est un serveur MCP officiel (Streamable HTTP transport, protocol
version 2024-11-05), conforme à https://modelcontextprotocol.io/.

**Méthodes exposées :** `initialize`, `tools/list`, `tools/call`, `notifications/initialized`.

**17 tools** mappés 1:1 sur les endpoints facturables one-shot :
`search, scrape, crawl, map, answer, transcript, documents_parse, maps_search,
maps_reviews, embed, route_classify, brand, diff, batch, translate, rephrase,
leads_extract`.

**Invariants MCP :**
- Le registre `crates/neuro-api/src/mcp/registry.rs::REGISTRY` est source de
  vérité unique. Ajout d'un tool = ajout dans REGISTRY + module dans `tools/`
  + maj de `frontend/src/pages/products/MCP.tsx` + i18n + docs MCP, dans la
  **même PR**.
- Pas de markup tarifaire MCP — le tool appelle directement le handler interne,
  qui débite via le chemin standard.
- Aucun tool ne doit mentionner la stack interne (cf. invariant 10).
- Le test `registry_has_exactly_17_tools` doit passer ; modifier le chiffre
  implique modifier toutes les sources (cf. invariant 21).
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add MCP server section + invariants to CLAUDE.md"
```

---

## Self-Review checklist (à exécuter avant ouverture PR)

1. **`cargo check -p neuro-api`** PASS.
2. **`cargo test -p neuro-api --lib mcp`** PASS (tous les tests : jsonrpc, protocol, tools::*, tests).
3. **`grep -r "list_tools_handler\|call_tool_handler\|McpCallRequest" crates/`** → 0 résultat (legacy purgé).
4. **`grep -n "17" frontend/src/pages/products/MCP.tsx`** → toutes les occurrences cohérentes.
5. **MCP Inspector** (https://github.com/modelcontextprotocol/inspector) se connecte à `http://localhost:3000/v1/mcp` avec auth Bearer et liste 17 tools.
6. **Claude Desktop** ou Cursor avec la config `MCP_CONFIG` du curl section voit les tools et peut en invoquer un (`search`) avec billing débité côté backend.
7. **`cd frontend && bun run lint`** PASS.
8. **Pas de hardcoded text non-i18n** dans MCP.tsx (`grep -nE '>[A-Z][a-zà-ÿ]' frontend/src/pages/products/MCP.tsx` ne montre que des éléments fonctionnels).
9. **CLAUDE.md** mentionne MCP server + section invariants.
10. **`cargo tree -p neuro-api -i native-tls`** → 0 résultat (BoringSSL piège inchangé).

---

## Anti-checklist (red flags qui invalident la livraison)

- ❌ Un tool dans REGISTRY mais avec `dispatch` qui retourne `Err("not implemented")`.
- ❌ Le frontend affiche `13`, `15` OU `17` selon la section (incohérence visible).
- ❌ Le curl exemple n'est pas JSON-RPC 2.0 (pas de champ `jsonrpc: "2.0"`).
- ❌ Un test passe parce qu'il vérifie `REGISTRY.len() >= 1` au lieu de `== 17`.
- ❌ La page `/product/mcp` mentionne `corpus_query` ou `write` (tools sans endpoint).
- ❌ Un tool description contient « obscura », « spider », « candle », etc.
- ❌ Le billing débite 2× (une fois par le handler, une fois par le wrapper MCP).
- ❌ `/v1/mcp/tools` ou `/v1/mcp/call` répondent encore (legacy non purgé).
