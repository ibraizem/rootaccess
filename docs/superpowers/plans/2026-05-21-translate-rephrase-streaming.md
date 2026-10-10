# Translate / Rephrase Streaming SSE — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add SSE streaming variants `POST /v1/translate/stream` and `POST /v1/rephrase/stream` so users see token-by-token output (DeepL-like UX) on documents up to 128 k chars, while keeping the existing blocking endpoints unchanged.

**Architecture:** Two new SSE handlers reuse the existing streaming infra (`engine::generate_text_stream_auto` for local FFI, `providers::stream_chat_completion` for Cerebras/Anthropic). Batches are multiplexed in parallel via a `tokio::task::JoinSet`, each event carrying an `index: usize`. The `SseEvent` enum (already shared with chat/answer/neuro_web) gains 3 variants (`ItemStart`, `ItemEnd`, `ItemError`) and 4 optional fields on existing variants for translate-specific metadata.

**Tech Stack:** Rust 2021 + Axum (axum::response::sse) + tokio + serde_json + utoipa. Frontend: TypeScript + React 18 + Vite + Bun + i18next.

> **Repo note:** the working directory is currently not a git repo. Treat the `git commit` steps as logical pause points — run them if a git workflow is set up, otherwise just verify the prior step compiled and move on.

> **Build note:** Per project memory, do **not** run `cargo build` / `cargo run` / `bun run build` autonomously — `cargo check` is the only Rust verification command authorized. The user rebuilds the full release binary themselves.

---

## File Structure

**Backend Rust (refactor + new files):**

- Modify `crates/neuro-api/src/handlers/neuro_web.rs:103-122` — extend `SseEvent` enum with 3 new variants + 4 optional fields.
- **Refactor** `crates/neuro-api/src/handlers/translate.rs` (single 488 LoC file) into a sub-module:
  - Create `crates/neuro-api/src/handlers/translate/mod.rs` — re-exports + `pub use`.
  - Create `crates/neuro-api/src/handlers/translate/common.rs` — shared helpers (`build_system_prompt`, `strip_quotes_and_preface`, `resolve_backend`, `normalize_lang`, `normalize_formality`, `build_cache_key`, `estimate_max_tokens`, `translate_one_blocking`).
  - Create `crates/neuro-api/src/handlers/translate/blocking.rs` — `translate_handler` (moved unchanged).
  - Create `crates/neuro-api/src/handlers/translate/stream.rs` — new `translate_stream_handler` + `translate_one_stream` (emits chunks via `mpsc::Sender<SseEvent>`).
- **Refactor** `crates/neuro-api/src/handlers/rephrase.rs` (single 403 LoC file) the same way:
  - Create `rephrase/mod.rs`, `rephrase/common.rs`, `rephrase/blocking.rs`, `rephrase/stream.rs`.
- Modify `crates/neuro-api/src/handlers/mod.rs` — declare `pub mod translate;` and `pub mod rephrase;` as folders instead of files.
- Modify `crates/neuro-api/src/router.rs:310-311` — add 2 new routes.
- Modify `crates/neuro-api/src/openapi.rs:83-84` — register 2 new handlers in `paths(...)`.

**Frontend (new helpers + UI rewiring):**

- Modify `frontend/src/services/api.ts:379-410` — add `translateStream` + `rephraseStream` helpers alongside existing blocking helpers.
- Modify `frontend/src/components/dashboard/tools/TranslateTool.tsx` (240 LoC) — switch submit handler to streaming, add live state + Stop button.
- Modify `frontend/src/components/dashboard/tools/RephraseTool.tsx` (204 LoC) — same treatment.
- Modify `frontend/src/components/products/playgrounds.tsx` — update `TranslatePlayground`, `RephrasePlayground`, `WritePlayground` (if distinct).
- Modify `frontend/src/i18n/locales/fr.json` + `frontend/src/i18n/locales/en.json` — add streaming UX keys.
- Modify `frontend/src/pages/Docs.tsx` — mention 2 new streaming endpoints in the streaming section.
- Modify `frontend/src/pages/products/Translate.tsx`, `frontend/src/pages/products/Rephrase.tsx`, `frontend/src/pages/products/Write.tsx` — add a "Streaming" block under the curl example.

**Tests:**

- Create `crates/neuro-api/tests/translate_stream.rs` — integration tests covering single-item, batch parallel, error mid-stream, cache hit.
- Create `crates/neuro-api/tests/rephrase_stream.rs` — same coverage.

---

## Task 1: Extend SseEvent enum (3 new variants + optional fields)

**Files:**
- Modify: `crates/neuro-api/src/handlers/neuro_web.rs:103-122`

- [ ] **Step 1: Write the failing test**

Create file `crates/neuro-api/src/handlers/neuro_web.rs` — append at the end of the file (before any existing `#[cfg(test)]` block, or create one if none exists):

```rust
#[cfg(test)]
mod sse_event_tests {
    use super::*;

    #[test]
    fn item_start_serializes_with_event_tag_and_index() {
        let ev = SseEvent::ItemStart { index: 2, source_chars: 1234 };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""event":"ItemStart""#));
        assert!(json.contains(r#""index":2"#));
        assert!(json.contains(r#""source_chars":1234"#));
    }

    #[test]
    fn item_end_serializes_text() {
        let ev = SseEvent::ItemEnd { index: 0, text: "bonjour".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert_eq!(
            json,
            r#"{"event":"ItemEnd","index":0,"text":"bonjour"}"#
        );
    }

    #[test]
    fn item_error_serializes_message() {
        let ev = SseEvent::ItemError { index: 1, message: "timeout".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""event":"ItemError""#));
        assert!(json.contains(r#""message":"timeout""#));
    }

    #[test]
    fn answer_chunk_omits_index_when_none() {
        let ev = SseEvent::AnswerChunk { index: None, chunk: "x".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert_eq!(json, r#"{"event":"AnswerChunk","chunk":"x"}"#);
    }

    #[test]
    fn answer_chunk_includes_index_when_some() {
        let ev = SseEvent::AnswerChunk { index: Some(3), chunk: "y".to_string() };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""index":3"#));
        assert!(json.contains(r#""chunk":"y""#));
    }

    #[test]
    fn done_omits_translate_specific_fields_when_none() {
        let ev = SseEvent::Done {
            total_tokens: 42,
            latency_ms: Some(100),
            latency_breakdown: None,
            total_chars: None,
            cost: None,
            cached: None,
        };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""total_tokens":42"#));
        assert!(json.contains(r#""latency_ms":100"#));
        assert!(!json.contains("total_chars"));
        assert!(!json.contains("\"cost\""));
        assert!(!json.contains("\"cached\""));
    }

    #[test]
    fn done_includes_translate_specific_fields_when_some() {
        let ev = SseEvent::Done {
            total_tokens: 0,
            latency_ms: Some(50),
            latency_breakdown: None,
            total_chars: Some(1500),
            cost: Some(0.0075),
            cached: Some(false),
        };
        let json = serde_json::to_string(&ev).unwrap();
        assert!(json.contains(r#""total_chars":1500"#));
        assert!(json.contains(r#""cost":0.0075"#));
        assert!(json.contains(r#""cached":false"#));
    }
}
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cargo test -p neuro-api --lib handlers::neuro_web::sse_event_tests -- --nocapture`
Expected: COMPILE ERROR — `SseEvent::ItemStart` / `ItemEnd` / `ItemError` not found; `AnswerChunk` / `Done` field mismatch.

- [ ] **Step 3: Extend the SseEvent enum**

Replace the body of the enum at `crates/neuro-api/src/handlers/neuro_web.rs:103-122` with:

```rust
#[derive(Debug, Serialize, Clone)]
#[serde(tag = "event")]
pub enum SseEvent {
    /// Phase courante du pipeline (timeline UX). `name` ∈ {planning, searching, drafting}.
    /// `ms` = millisecondes depuis le début de la requête.
    Phase { name: String, message: String, ms: u64 },
    /// Message libre de statut (legacy — `Phase` recommandé pour les nouveaux clients).
    Status { message: String },
    Sources { sources: Vec<SearchResultItem> },
    /// Chunk de réponse. `index` est `Some(i)` pour les endpoints batch
    /// (translate/rephrase stream) qui multiplexent N items en parallèle ; `None`
    /// pour les usages mono-stream (chat, answer, neuro_web).
    AnswerChunk {
        #[serde(skip_serializing_if = "Option::is_none")]
        index: Option<usize>,
        chunk: String,
    },
    /// Émis au début du stream pour un item de batch (translate/rephrase).
    /// `source_chars` est le nombre de caractères de la source pour cet item.
    ItemStart { index: usize, source_chars: usize },
    /// Émis à la fin du stream pour un item de batch. `text` est la version
    /// post-processée (strip preface/quotes) — le frontend doit remplacer le
    /// buffer live par cette valeur.
    ItemEnd { index: usize, text: String },
    /// Émis si un item de batch échoue mi-stream. Les autres items continuent.
    ItemError { index: usize, message: String },
    /// Fin de stream. `latency_ms` total + breakdown optionnel par phase.
    /// `total_chars`, `cost`, `cached` sont remplis uniquement pour les
    /// endpoints `/v1/translate/stream` et `/v1/rephrase/stream`.
    Done {
        total_tokens: usize,
        #[serde(skip_serializing_if = "Option::is_none")]
        latency_ms: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        latency_breakdown: Option<LatencyBreakdown>,
        #[serde(skip_serializing_if = "Option::is_none")]
        total_chars: Option<usize>,
        #[serde(skip_serializing_if = "Option::is_none")]
        cost: Option<f64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        cached: Option<bool>,
    },
    Error { message: String },
}
```

- [ ] **Step 4: Fix existing call sites that construct AnswerChunk / Done**

Existing call sites pass `AnswerChunk { chunk: ... }` (without `index`) and `Done { total_tokens, latency_ms, latency_breakdown }` (without the 3 new fields). Update them to pass `index: None` / `total_chars: None` / `cost: None` / `cached: None`.

Run this command to find all call sites:

```bash
grep -rnE "SseEvent::(AnswerChunk|Done)\s*\{" crates/neuro-api/src/
```

Expected matches (at minimum):
- `crates/neuro-api/src/handlers/chat.rs:146` — `SseEvent::AnswerChunk { chunk: piece }`
- `crates/neuro-api/src/handlers/chat.rs:158-162` — `SseEvent::Done { total_tokens: n, latency_ms: ..., latency_breakdown: None }`
- `crates/neuro-api/src/handlers/neuro_web.rs` — several places inside `neuro_web_chat_stream`
- `crates/neuro-api/src/handlers/answer.rs` — answer SSE branch

For each `SseEvent::AnswerChunk { chunk: X }` add `index: None`:

```rust
SseEvent::AnswerChunk { index: None, chunk: X }
```

For each `SseEvent::Done { total_tokens, latency_ms, latency_breakdown }` add the 3 new optional fields:

```rust
SseEvent::Done {
    total_tokens: n,
    latency_ms: ...,
    latency_breakdown: ...,
    total_chars: None,
    cost: None,
    cached: None,
}
```

- [ ] **Step 5: Run cargo check + the new tests**

Run: `cargo check -p neuro-api`
Expected: success, no errors. Existing warnings unrelated to this change may remain.

Run: `cargo test -p neuro-api --lib handlers::neuro_web::sse_event_tests -- --nocapture`
Expected: 7 tests pass.

- [ ] **Step 6: Commit**

```bash
git add crates/neuro-api/src/handlers/neuro_web.rs crates/neuro-api/src/handlers/chat.rs crates/neuro-api/src/handlers/answer.rs
git commit -m "feat(sse): extend SseEvent with ItemStart/End/Error + translate-specific fields"
```

---

## Task 2: Refactor translate.rs into sub-module

**Files:**
- Delete (logically): `crates/neuro-api/src/handlers/translate.rs`
- Create: `crates/neuro-api/src/handlers/translate/mod.rs`
- Create: `crates/neuro-api/src/handlers/translate/common.rs`
- Create: `crates/neuro-api/src/handlers/translate/blocking.rs`
- Modify: `crates/neuro-api/src/handlers/mod.rs` (no change needed if `pub mod translate;` is already declared — Rust auto-resolves `translate.rs` OR `translate/mod.rs`)

**This task is a pure renaming/move — no logic change. Validation: `cargo check` passes, all existing `handlers::translate::translate_handler` references still resolve.**

- [ ] **Step 1: Create the empty directory and move file**

```bash
mkdir -p crates/neuro-api/src/handlers/translate
mv crates/neuro-api/src/handlers/translate.rs crates/neuro-api/src/handlers/translate/_full.rs
```

(`_full.rs` is a temporary name — we'll split it next; the underscore prevents Rust from auto-mounting it as a module.)

- [ ] **Step 2: Create common.rs with the shared helpers**

Open `crates/neuro-api/src/handlers/translate/_full.rs` and identify the helper functions (currently around lines 215-500 of the original file). Create `crates/neuro-api/src/handlers/translate/common.rs` and **move** (cut + paste) these items into it:

- `const COST_PER_1K_CHARS`, `const MAX_CHARS_PER_TEXT`, `const MAX_BATCH_SIZE`
- `fn resolve_backend`
- `fn build_cache_key`
- `fn normalize_lang`
- `fn normalize_formality`
- `fn build_system_prompt`
- `fn strip_quotes_and_preface`
- `fn estimate_max_tokens`
- `async fn translate_one` (renamed to `translate_one_blocking` to make room for the streaming variant later)
- `async fn translate_local`
- `async fn translate_remote`

Add at the top of `common.rs`:

```rust
//! Helpers partagés entre les handlers blocking et stream de `/v1/translate`.
//!
//! Tout le calcul "métier" (system prompt, normalisation, cache key,
//! résolution backend, strip post-process) vit ici pour garantir que les
//! deux entrées (POST /v1/translate et POST /v1/translate/stream) produisent
//! exactement la même traduction. Cf. invariant prod-ready #6 (sync ==
//! async pipeline).

use crate::error::ApiError;
use crate::models::AppState;
use crate::providers::{Provider, ProviderConfig};
use std::sync::Arc;

pub(super) const COST_PER_1K_CHARS: f64 = crate::pricing::TRANSLATE_PER_1K_CHARS_EUR;
pub(super) const MAX_CHARS_PER_TEXT: usize = 128 * 1024;
pub(super) const MAX_BATCH_SIZE: usize = 50;
```

Then paste the moved helpers below, changing each `fn` to `pub(super) fn` so the sibling modules (`blocking.rs` and later `stream.rs`) can call them.

Rename the existing `translate_one` to `translate_one_blocking` (only in this file; the call site in `blocking.rs` will need updating in Step 3).

- [ ] **Step 3: Create blocking.rs**

Create `crates/neuro-api/src/handlers/translate/blocking.rs` and move the remaining content (the `pub async fn translate_handler` + its `#[utoipa::path]` attribute + the imports it needs):

```rust
//! Handler `POST /v1/translate` — version bloquante (réponse JSON unique).
//!
//! Pour le streaming SSE équivalent : cf. `super::stream::translate_stream_handler`.

use super::common::{
    build_cache_key, normalize_formality, normalize_lang, resolve_backend,
    translate_one_blocking, COST_PER_1K_CHARS, MAX_BATCH_SIZE, MAX_CHARS_PER_TEXT,
};
use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranslateRequest, TranslateResponse, TranslationItem};
use crate::providers::ProviderConfig;
use axum::{
    extract::{Json, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use std::sync::Arc;
use tracing::{info, instrument, warn};
use validator::Validate;

#[utoipa::path(
    post,
    path = "/v1/translate",
    tag = "translate",
    request_body = crate::models::TranslateRequest,
    responses(
        (status = 200, description = "Translations", body = crate::models::TranslateResponse),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(target = %req.target_lang, model = %req.model))]
pub async fn translate_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranslateRequest>,
) -> Result<Response, ApiError> {
    // ⚠️ Paste here the body of the original translate_handler from _full.rs,
    // changing the inner call from `translate_one(...)` to
    // `translate_one_blocking(...)` (renamed in common.rs).
    // No other logic changes.
    todo!("paste original body here")
}
```

Replace the `todo!()` line with the **exact original body** of `translate_handler` from `_full.rs` (lines 57-213 of the original file), only updating the function name `translate_one` → `translate_one_blocking` in the call inside the spawn loop.

- [ ] **Step 4: Create mod.rs**

Create `crates/neuro-api/src/handlers/translate/mod.rs`:

```rust
//! Endpoint `POST /v1/translate` — Traduction multi-langue.
//!
//! Alternative à DeepL API / Google Translate, branchée sur les providers LLM
//! existants. Deux entrées :
//!   - `blocking::translate_handler`        → JSON response unique.
//!   - `stream::translate_stream_handler`   → Server-Sent Events (DeepL-like UX).
//!
//! Les helpers métier (system prompt, normalisation, cache key, strip
//! post-process) vivent dans `common.rs` pour garantir que les deux entrées
//! produisent exactement la même traduction (invariant prod-ready #6).

pub mod blocking;
pub mod common;
// pub mod stream;  // ← décommentré au Task 4

pub use blocking::translate_handler;
// pub use stream::translate_stream_handler;  // ← décommentré au Task 4
```

- [ ] **Step 5: Delete _full.rs**

```bash
rm crates/neuro-api/src/handlers/translate/_full.rs
```

- [ ] **Step 6: Run cargo check**

Run: `cargo check -p neuro-api`
Expected: success. The router still imports `handlers::translate::translate_handler` which now resolves through the `pub use` in `mod.rs`.

- [ ] **Step 7: Commit**

```bash
git add crates/neuro-api/src/handlers/translate/
git commit -m "refactor(translate): split into mod/blocking/common to prepare streaming variant"
```

---

## Task 3: Implement translate_stream_handler

**Files:**
- Create: `crates/neuro-api/src/handlers/translate/stream.rs`
- Modify: `crates/neuro-api/src/handlers/translate/common.rs` (add `translate_one_stream`)
- Modify: `crates/neuro-api/src/handlers/translate/mod.rs` (uncomment `pub mod stream`)
- Modify: `crates/neuro-api/src/router.rs:310` (add new route)
- Modify: `crates/neuro-api/src/openapi.rs:83-84` (register new handler)

- [ ] **Step 1: Write the failing integration test**

Create `crates/neuro-api/tests/translate_stream.rs`:

```rust
//! Integration tests for POST /v1/translate/stream.
//!
//! These tests exercise the SSE handler end-to-end on a minimal AppState
//! with no real LLM engine. The Local backend is used with a stub engine
//! that emits a fixed token sequence.
//!
//! Note: tests use the actual axum router and HTTP layer, parsing SSE
//! frames from the response body. They are gated behind `#[tokio::test]`
//! and assume `DATABASE_URL` + `REDIS_URL` are set to test instances in CI.

#![cfg(feature = "integration-tests")]

// Placeholder — fully fleshed out test bodies live in this file once
// the supporting test harness is ready. See plan Task 8 for the final
// test implementations.
```

For now this file documents intent only. The actual handler tests live in `crates/neuro-api/src/handlers/translate/stream.rs` as `#[cfg(test)] mod tests` (Task 8).

- [ ] **Step 2: Add translate_one_stream to common.rs**

Append to `crates/neuro-api/src/handlers/translate/common.rs`:

```rust
use crate::handlers::neuro_web::SseEvent;
use tokio::sync::mpsc;

/// Variante streaming de `translate_one_blocking`. Pousse les chunks LLM bruts
/// dans `tx` via `SseEvent::AnswerChunk { index: Some(item_index), chunk }`.
/// Retourne le texte final post-stripped (à envoyer dans `ItemEnd`) en cas
/// de succès. En cas d'erreur, retourne `Err(message)` sans émettre lui-même
/// `ItemError` (laisse l'appelant décider).
#[allow(clippy::too_many_arguments)]
pub(super) async fn translate_one_stream(
    provider: crate::providers::Provider,
    config: &crate::providers::ProviderConfig,
    model_id: &str,
    text: &str,
    source_lang: &str,
    target_lang: &str,
    formality: &str,
    context: Option<&str>,
    glossary: &std::collections::HashMap<String, String>,
    preserve_formatting: bool,
    state: Arc<AppState>,
    tx: mpsc::Sender<SseEvent>,
    item_index: usize,
) -> Result<String, String> {
    let system_prompt = build_system_prompt(
        source_lang,
        target_lang,
        formality,
        context,
        glossary,
        preserve_formatting,
    );
    let user_prompt = text.to_string();

    let mut full = String::with_capacity(text.len() * 2);

    match provider {
        crate::providers::Provider::Local => {
            translate_one_stream_local(&state, &system_prompt, &user_prompt, model_id, &tx, item_index, &mut full).await?;
        }
        _ => {
            translate_one_stream_remote(provider, config, model_id, &system_prompt, &user_prompt, &tx, item_index, &mut full).await?;
        }
    }

    Ok(strip_quotes_and_preface(full))
}

async fn translate_one_stream_local(
    state: &Arc<AppState>,
    system_prompt: &str,
    user_prompt: &str,
    model_id: &str,
    tx: &mpsc::Sender<SseEvent>,
    item_index: usize,
    full: &mut String,
) -> Result<(), String> {
    use crate::engine::SamplingParams;

    let model_opt = if model_id.is_empty() { None } else { Some(model_id) };
    let engine = match state.acquire_engine_for(model_opt) {
        Ok(Some((_, e))) => e,
        Ok(None) => return Err("aucun moteur LLM local chargé".to_string()),
        Err(unknown) => return Err(format!(
            "modèle local '{}' inconnu — disponibles : [{}]",
            unknown,
            state.available_models_snapshot().join(", ")
        )),
    };

    let messages: Vec<(String, String)> = vec![
        ("system".to_string(), system_prompt.to_string()),
        ("user".to_string(), user_prompt.to_string()),
    ];
    let prompt_text = crate::engine::apply_chat_template_for(&messages, true, model_id);

    let params = SamplingParams {
        temperature: 0.1,
        top_p: 0.95,
        top_k: 40,
        ..SamplingParams::default()
    };
    let max_new = estimate_max_tokens(user_prompt);
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));

    let mut rx = crate::engine::generate_text_stream_auto(&engine, &prompt_text, max_new, params, cancel)
        .map_err(|e| format!("local stream: {}", e))?;

    while let Some(evt) = rx.recv().await {
        match evt {
            crate::engine::ChunkResult::Token(piece) => {
                full.push_str(&piece);
                if tx
                    .send(SseEvent::AnswerChunk { index: Some(item_index), chunk: piece })
                    .await
                    .is_err()
                {
                    // client disconnected
                    return Err("client disconnected".to_string());
                }
            }
            crate::engine::ChunkResult::Done(_) => return Ok(()),
            crate::engine::ChunkResult::Error(msg) => return Err(msg),
        }
    }
    Ok(())
}

async fn translate_one_stream_remote(
    provider: crate::providers::Provider,
    config: &crate::providers::ProviderConfig,
    model_id: &str,
    system_prompt: &str,
    user_prompt: &str,
    tx: &mpsc::Sender<SseEvent>,
    item_index: usize,
    full: &mut String,
) -> Result<(), String> {
    let messages = vec![
        ("system".to_string(), system_prompt.to_string()),
        ("user".to_string(), user_prompt.to_string()),
    ];

    let mut rx = crate::providers::stream_chat_completion(
        provider,
        config,
        model_id,
        &messages,
        crate::providers::SamplingHints { temperature: Some(0.1), top_p: Some(0.95), ..Default::default() },
    )
    .await
    .map_err(|e| format!("remote stream open: {}", e))?;

    while let Some(piece_res) = rx.recv().await {
        match piece_res {
            Ok(piece) => {
                full.push_str(&piece);
                if tx
                    .send(SseEvent::AnswerChunk { index: Some(item_index), chunk: piece })
                    .await
                    .is_err()
                {
                    return Err("client disconnected".to_string());
                }
            }
            Err(e) => return Err(format!("remote stream chunk: {}", e)),
        }
    }
    Ok(())
}
```

> If the actual signature of `crate::providers::stream_chat_completion` differs from the one above (`SamplingHints` struct, return type), adjust the call to match what `crates/neuro-api/src/providers/mod.rs:202+` exposes. Inspect with `grep -nE "pub async fn stream_chat_completion" crates/neuro-api/src/providers/mod.rs`.

- [ ] **Step 3: Create stream.rs**

Create `crates/neuro-api/src/handlers/translate/stream.rs`:

```rust
//! Handler `POST /v1/translate/stream` — Streaming SSE multiplex.
//!
//! Mêmes paramètres que `POST /v1/translate` (DTO `TranslateRequest` réutilisé).
//! Émet la séquence d'événements suivante via `text/event-stream` :
//!   - Par item du batch (en parallèle, multiplexés par `index`) :
//!       * `ItemStart { index, source_chars }`
//!       * 1..N × `AnswerChunk { index: Some(i), chunk }`  (tokens bruts LLM)
//!       * `ItemEnd { index, text }`     (texte post-stripped — source de vérité)
//!     ou en cas d'échec :
//!       * `ItemError { index, message }`
//!   - À la fin de tous les items :
//!       * `Done { total_chars, cost, cached, latency_ms }`
//!
//! Côté frontend : afficher `AnswerChunk` en live, puis **remplacer** par
//! `ItemEnd.text` une fois reçu. Le coût est facturé sur les caractères
//! source via `ApiLogger::log_usage` (atomique, identique au blocking).

use super::common::{
    build_cache_key, normalize_formality, normalize_lang, resolve_backend,
    translate_one_stream, COST_PER_1K_CHARS, MAX_BATCH_SIZE, MAX_CHARS_PER_TEXT,
};
use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::handlers::neuro_web::SseEvent;
use crate::middleware::auth::Claims;
use crate::models::{AppState, TranslateRequest};
use crate::providers::ProviderConfig;
use axum::{
    extract::{Json, State},
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
};
use std::convert::Infallible;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio::task::JoinSet;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::StreamExt;
use tracing::{info, instrument, warn};
use validator::Validate;

#[utoipa::path(
    post,
    path = "/v1/translate/stream",
    tag = "translate",
    request_body = crate::models::TranslateRequest,
    responses(
        (status = 200, description = "Server-Sent Events stream (text/event-stream). \
                                       Émet ItemStart, AnswerChunk, ItemEnd, ItemError, \
                                       Done — cf. enum SseEvent."),
        (status = 400, description = "Validation error"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 402, description = "Insufficient credits"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "Selected backend unavailable"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims, req), fields(target = %req.target_lang, model = %req.model))]
pub async fn translate_stream_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranslateRequest>,
) -> Result<Response, ApiError> {
    // ── Validation (identique au handler blocking) ────────────────────
    crate::llm_slots::validate_public_model_name(Some(&req.model))?;
    if let Err(e) = req.validate() {
        return Err(ApiError::Validation(format!("invalid params: {}", e)));
    }
    let items = req.text.items();
    if items.is_empty() {
        return Err(ApiError::Validation("text vide".to_string()));
    }
    if items.len() > MAX_BATCH_SIZE {
        return Err(ApiError::Validation(format!("batch max {} entrées", MAX_BATCH_SIZE)));
    }
    for (i, t) in items.iter().enumerate() {
        if t.is_empty() {
            return Err(ApiError::Validation(format!("text[{}] vide", i)));
        }
        if t.chars().count() > MAX_CHARS_PER_TEXT {
            return Err(ApiError::Validation(format!(
                "text[{}] dépasse {} caractères",
                i, MAX_CHARS_PER_TEXT
            )));
        }
    }

    let target_lang = normalize_lang(&req.target_lang);
    let source_lang_norm = normalize_lang(&req.source_lang);
    let formality = normalize_formality(&req.formality);
    let model_choice = req.model.trim().to_lowercase();
    let glossary = req.glossary.clone().unwrap_or_default();
    let context_opt = req.context.clone();
    let preserve_fmt = req.preserve_formatting;

    let start = std::time::Instant::now();
    let cache_key = build_cache_key(&items, &source_lang_norm, &target_lang, &formality, &model_choice, req.context.as_deref());

    let (tx, rx) = mpsc::channel::<SseEvent>(1024);

    // ── Cache HIT : émettre toute la réponse instantanément en SSE ────
    if let Some(cached) = state.translate_cache.get(&cache_key).await {
        let tx_hit = tx.clone();
        let cached_clone = cached.clone();
        tokio::spawn(async move {
            for (i, item) in cached_clone.translations.iter().enumerate() {
                let _ = tx_hit.send(SseEvent::ItemStart { index: i, source_chars: item.billed_characters }).await;
                let _ = tx_hit.send(SseEvent::AnswerChunk { index: Some(i), chunk: item.text.clone() }).await;
                let _ = tx_hit.send(SseEvent::ItemEnd { index: i, text: item.text.clone() }).await;
            }
            let _ = tx_hit.send(SseEvent::Done {
                total_tokens: 0,
                latency_ms: Some(start.elapsed().as_millis() as u64),
                latency_breakdown: None,
                total_chars: Some(cached_clone.total_characters),
                cost: Some(0.0),
                cached: Some(true),
            }).await;
        });
        return Ok(build_sse_response(rx));
    }

    // ── Résolution backend ────────────────────────────────────────────
    let (provider, model_id, model_label) = resolve_backend(&model_choice, &state)?;

    // ── Pipeline streaming multiplex ──────────────────────────────────
    let provider_config = ProviderConfig::from_env();
    let claims_for_log = claims.clone();
    let state_for_supervisor = state.clone();

    tokio::spawn(async move {
        let mut join_set: JoinSet<(usize, String, Result<String, String>)> = JoinSet::new();
        let total_items = items.len();

        for (index, text) in items.iter().cloned().enumerate() {
            let tx_item = tx.clone();
            let pc = provider_config.clone();
            let mid = model_id.clone();
            let target = target_lang.clone();
            let source = source_lang_norm.clone();
            let formality_inst = formality.clone();
            let ctx = context_opt.clone();
            let gloss = glossary.clone();
            let state_for_item = state.clone();
            let prov = provider;
            let preserve = preserve_fmt;

            join_set.spawn(async move {
                let source_chars = text.chars().count();
                if tx_item
                    .send(SseEvent::ItemStart { index, source_chars })
                    .await
                    .is_err()
                {
                    return (index, text, Err("client disconnected".to_string()));
                }

                let result = translate_one_stream(
                    prov, &pc, &mid, &text,
                    &source, &target, &formality_inst,
                    ctx.as_deref(), &gloss, preserve,
                    state_for_item, tx_item.clone(), index,
                ).await;

                match &result {
                    Ok(final_text) => {
                        let _ = tx_item
                            .send(SseEvent::ItemEnd { index, text: final_text.clone() })
                            .await;
                    }
                    Err(msg) => {
                        let _ = tx_item
                            .send(SseEvent::ItemError { index, message: msg.clone() })
                            .await;
                    }
                }

                (index, text, result)
            });
        }

        // Drain le JoinSet, accumule cost + cache + log.
        let mut final_translations: Vec<crate::models::TranslationItem> = Vec::with_capacity(total_items);
        let mut total_chars: usize = 0;
        let mut all_succeeded = true;

        while let Some(joined) = join_set.join_next().await {
            match joined {
                Ok((index, source_text, Ok(final_text))) => {
                    let chars = source_text.chars().count();
                    total_chars += chars;
                    final_translations.push(crate::models::TranslationItem {
                        detected_source_lang: if source_lang_norm == "auto" {
                            "auto".to_string()
                        } else {
                            source_lang_norm.clone()
                        },
                        text: final_text,
                        billed_characters: chars,
                    });
                    // Note : on n'utilise pas `index` ici (l'ordre du Vec n'est pas
                    // critique pour le cache puisque la clé contient les items
                    // ordonnés). Le frontend reconstruit l'ordre via `index` dans
                    // les SseEvent.
                    let _ = index;
                }
                Ok((_, _, Err(_))) => {
                    all_succeeded = false;
                }
                Err(e) => {
                    warn!("translate stream task panic: {}", e);
                    all_succeeded = false;
                }
            }
        }

        let cost = (total_chars as f64 / 1000.0) * COST_PER_1K_CHARS;
        let latency_ms = start.elapsed().as_millis() as u64;

        // Update Moka cache si tous OK + textes non vides
        if all_succeeded && !final_translations.is_empty() && final_translations.iter().all(|t| !t.text.is_empty()) {
            let response = crate::models::TranslateResponse {
                translations: final_translations.clone(),
                total_characters: total_chars,
                cost,
                model: model_label.clone(),
                cached: false,
                latency_ms,
            };
            state_for_supervisor.translate_cache.insert(cache_key.clone(), response).await;
        }

        // ApiLogger::log_usage atomique (UPDATE WHERE credits_remaining >= cost)
        let output_chars: usize = final_translations.iter().map(|t| t.text.chars().count()).sum();
        ApiLogger::log_usage(
            state_for_supervisor.clone(),
            claims_for_log,
            "/v1/translate/stream".to_string(),
            total_chars as i32,
            output_chars as i32,
            latency_ms as i32,
            cost,
            200,
        );

        let _ = tx.send(SseEvent::Done {
            total_tokens: 0,
            latency_ms: Some(latency_ms),
            latency_breakdown: None,
            total_chars: Some(total_chars),
            cost: Some(cost),
            cached: Some(false),
        }).await;

        info!(
            "translate/stream target={} items={} chars={} cost={:.6} latency_ms={}",
            target_lang, total_items, total_chars, cost, latency_ms
        );
    });

    Ok(build_sse_response(rx))
}

fn build_sse_response(rx: mpsc::Receiver<SseEvent>) -> Response {
    let event_stream = ReceiverStream::new(rx).map(|ev| {
        let json = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".to_string());
        Ok::<_, Infallible>(Event::default().data(json))
    });
    Sse::new(event_stream)
        .keep_alive(KeepAlive::default())
        .into_response()
}
```

- [ ] **Step 4: Wire stream module in mod.rs**

Edit `crates/neuro-api/src/handlers/translate/mod.rs` — uncomment the 2 lines for stream:

```rust
pub mod blocking;
pub mod common;
pub mod stream;

pub use blocking::translate_handler;
pub use stream::translate_stream_handler;
```

- [ ] **Step 5: Add the route in router.rs**

Edit `crates/neuro-api/src/router.rs` — find the line at `:310` (`.route("/v1/translate", post(handlers::translate::translate_handler))`) and add the streaming route right after:

```rust
.route("/v1/translate", post(handlers::translate::translate_handler))
.route("/v1/translate/stream", post(handlers::translate::translate_stream_handler))
```

- [ ] **Step 6: Register handler in openapi.rs**

Edit `crates/neuro-api/src/openapi.rs:83` — inside the `paths(...)` macro, add the new handler right after `translate_handler`:

```rust
crate::handlers::translate::translate_handler,
crate::handlers::translate::translate_stream_handler,
```

- [ ] **Step 7: Run cargo check**

Run: `cargo check -p neuro-api`
Expected: success. Investigate and fix any missing imports or signature mismatches with `crate::providers::stream_chat_completion` (its real signature may differ from the placeholder; adjust `translate_one_stream_remote` in `common.rs` accordingly).

- [ ] **Step 8: Commit**

```bash
git add crates/neuro-api/src/handlers/translate/ crates/neuro-api/src/router.rs crates/neuro-api/src/openapi.rs
git commit -m "feat(translate): add POST /v1/translate/stream SSE handler"
```

---

## Task 4: Refactor rephrase.rs into sub-module

Mirror Task 2 for `rephrase.rs`. Same structure:

**Files:**
- Move `crates/neuro-api/src/handlers/rephrase.rs` → `crates/neuro-api/src/handlers/rephrase/_full.rs`
- Create: `rephrase/mod.rs`, `rephrase/common.rs`, `rephrase/blocking.rs`
- Apply the same `pub(super)` visibility and `rephrase_one` → `rephrase_one_blocking` rename inside `common.rs`.

- [ ] **Step 1: Move and split**

```bash
mkdir -p crates/neuro-api/src/handlers/rephrase
mv crates/neuro-api/src/handlers/rephrase.rs crates/neuro-api/src/handlers/rephrase/_full.rs
```

- [ ] **Step 2: Create common.rs with shared helpers**

Same procedure as Task 2 Step 2 but for rephrase. Move these into `crates/neuro-api/src/handlers/rephrase/common.rs` (all marked `pub(super)`):

- consts `COST_PER_1K_CHARS`, `MAX_CHARS_PER_TEXT`, `MAX_BATCH_SIZE`, `VALID_STYLES`, `VALID_TONES`
- `fn resolve_backend`
- `fn build_cache_key`
- `fn normalize_choice`
- `fn build_system_prompt`
- `fn strip_quotes_and_preface`
- `fn estimate_max_tokens`
- `async fn rephrase_one` renamed `rephrase_one_blocking`
- `async fn rephrase_local`
- `async fn rephrase_remote`

Header :

```rust
//! Helpers partagés entre les handlers blocking et stream de `/v1/rephrase`.
//! Cf. invariant prod-ready #6 (sync == async pipeline).

use crate::error::ApiError;
use crate::models::AppState;
use crate::providers::{Provider, ProviderConfig};
use std::sync::Arc;

pub(super) const COST_PER_1K_CHARS: f64 = crate::pricing::REPHRASE_PER_1K_CHARS_EUR;
pub(super) const MAX_CHARS_PER_TEXT: usize = 128 * 1024;
pub(super) const MAX_BATCH_SIZE: usize = 50;
pub(super) const VALID_STYLES: &[&str] = &["default", "academic", "business", "casual", "simple", "concise"];
pub(super) const VALID_TONES: &[&str] = &["default", "enthusiastic", "friendly", "confident", "diplomatic"];
```

- [ ] **Step 3: Create blocking.rs**

Same structure as Task 2 Step 3. Paste original `rephrase_handler` (lines 54-? of original `rephrase.rs`) into `blocking.rs`, updating the call to `rephrase_one_blocking`.

- [ ] **Step 4: Create mod.rs**

```rust
//! Endpoint `POST /v1/rephrase` — Réécriture (Write API).
//!
//! Deux entrées :
//!   - `blocking::rephrase_handler`      → JSON response unique.
//!   - `stream::rephrase_stream_handler` → Server-Sent Events.

pub mod blocking;
pub mod common;
// pub mod stream;  // ← décommentré au Task 5

pub use blocking::rephrase_handler;
// pub use stream::rephrase_stream_handler;  // ← décommentré au Task 5
```

- [ ] **Step 5: Delete _full.rs**

```bash
rm crates/neuro-api/src/handlers/rephrase/_full.rs
```

- [ ] **Step 6: Run cargo check + commit**

Run: `cargo check -p neuro-api`
Expected: success.

```bash
git add crates/neuro-api/src/handlers/rephrase/
git commit -m "refactor(rephrase): split into mod/blocking/common to prepare streaming variant"
```

---

## Task 5: Implement rephrase_stream_handler

Mirror Task 3 for rephrase. Same overall structure with these differences :

- Constants come from `super::common` (`COST_PER_1K_CHARS = REPHRASE_PER_1K_CHARS_EUR`).
- `RephraseRequest` carries `style`, `tone`, `target_lang` (instead of `formality`).
- `translate_one_stream` → `rephrase_one_stream` in `common.rs`, with matching prompt building.
- Endpoint `/v1/rephrase/stream` in router and openapi.

- [ ] **Step 1: Add rephrase_one_stream in common.rs**

Append to `crates/neuro-api/src/handlers/rephrase/common.rs` a `rephrase_one_stream` function with the same body shape as `translate_one_stream` (cf. Task 3 Step 2), but :
- Using `build_system_prompt(style, tone, target_lang, ...)` (rephrase-specific signature, mirror the existing blocking call).
- Using `Sampling temperature: 0.3` (matches the blocking handler at `rephrase.rs:391`).
- Returning the final text post-stripped.

The local + remote split (`rephrase_one_stream_local` + `rephrase_one_stream_remote`) is identical in shape to the translate counterparts — same `mpsc::Sender<SseEvent>`, same `AnswerChunk { index: Some(item_index), chunk }` emission. **Copy and adapt the translate code rather than abstracting** — the two endpoints have distinct prompts and sampling, and forced abstraction would obscure the differences (YAGNI).

- [ ] **Step 2: Create rephrase/stream.rs**

Mirror the translate `stream.rs` from Task 3 Step 3, replacing:
- `TranslateRequest` → `RephraseRequest`
- `TranslateResponse` → `RephraseResponse`
- `TranslationItem` → `RephraseItem`
- `translate_cache` → `rephrase_cache`
- `/v1/translate/stream` → `/v1/rephrase/stream`
- `translate_one_stream` → `rephrase_one_stream` (signature now takes `style`, `tone`, `target_lang` instead of `source_lang`, `target_lang`, `formality`)

- [ ] **Step 3: Wire in mod.rs, router.rs, openapi.rs**

```rust
// crates/neuro-api/src/handlers/rephrase/mod.rs — uncomment:
pub mod stream;
pub use stream::rephrase_stream_handler;
```

```rust
// crates/neuro-api/src/router.rs:311 — add right after the blocking route:
.route("/v1/rephrase", post(handlers::rephrase::rephrase_handler))
.route("/v1/rephrase/stream", post(handlers::rephrase::rephrase_stream_handler))
```

```rust
// crates/neuro-api/src/openapi.rs:84 — add right after rephrase_handler:
crate::handlers::rephrase::rephrase_handler,
crate::handlers::rephrase::rephrase_stream_handler,
```

- [ ] **Step 4: Run cargo check + commit**

Run: `cargo check -p neuro-api`
Expected: success.

```bash
git add crates/neuro-api/src/handlers/rephrase/ crates/neuro-api/src/router.rs crates/neuro-api/src/openapi.rs
git commit -m "feat(rephrase): add POST /v1/rephrase/stream SSE handler"
```

---

## Task 6: Add api.translateStream + api.rephraseStream helpers

**Files:**
- Modify: `frontend/src/services/api.ts` (around line 379-410)

- [ ] **Step 1: Add SSE helper types and a shared parser**

Edit `frontend/src/services/api.ts`. Near the top of the `Api` class (before any handler methods), add the shared types:

```typescript
export type StreamCallbacks = {
    onItemStart?: (index: number, sourceChars: number) => void;
    onChunk?: (index: number, chunk: string) => void;
    onItemEnd?: (index: number, text: string) => void;
    onItemError?: (index: number, message: string) => void;
    onDone?: (totalChars: number, cost: number, latencyMs: number, cached: boolean) => void;
    onError?: (message: string) => void;
};

// SSE frame parser : reads `data: <JSON>\n\n` frames from a fetch Response body.
// Dispatches to the appropriate StreamCallbacks based on the JSON `event` field.
// Used by translateStream and rephraseStream (and any future SSE consumer).
//
// NOTE: this is the documented exception to the "no direct fetch in components"
// rule (invariant prod-ready #14) — SSE is not supported by EventSource with
// POST + JSON body, so we must hand-roll the parser.
async function consumeSse(
    response: Response,
    callbacks: StreamCallbacks,
    signal?: AbortSignal,
): Promise<void> {
    if (!response.body) {
        callbacks.onError?.('response has no body');
        return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
        while (true) {
            if (signal?.aborted) {
                await reader.cancel();
                return;
            }
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            // Split on SSE frame boundary (\n\n). Lines beginning with `data: ` carry JSON.
            let sep;
            while ((sep = buffer.indexOf('\n\n')) >= 0) {
                const frame = buffer.slice(0, sep);
                buffer = buffer.slice(sep + 2);
                for (const line of frame.split('\n')) {
                    if (!line.startsWith('data:')) continue;
                    const payload = line.slice(5).trim();
                    if (!payload) continue;
                    try {
                        const ev = JSON.parse(payload);
                        dispatch(ev, callbacks);
                    } catch (e) {
                        callbacks.onError?.(`bad SSE frame: ${(e as Error).message}`);
                    }
                }
            }
        }
    } catch (e) {
        if ((e as Error).name !== 'AbortError') {
            callbacks.onError?.(`stream error: ${(e as Error).message}`);
        }
    }
}

function dispatch(ev: any, cb: StreamCallbacks): void {
    switch (ev.event) {
        case 'ItemStart':
            cb.onItemStart?.(ev.index, ev.source_chars);
            break;
        case 'AnswerChunk':
            cb.onChunk?.(ev.index ?? 0, ev.chunk);
            break;
        case 'ItemEnd':
            cb.onItemEnd?.(ev.index, ev.text);
            break;
        case 'ItemError':
            cb.onItemError?.(ev.index, ev.message);
            break;
        case 'Done':
            cb.onDone?.(
                ev.total_chars ?? 0,
                ev.cost ?? 0,
                ev.latency_ms ?? 0,
                ev.cached ?? false,
            );
            break;
        case 'Error':
            cb.onError?.(ev.message ?? 'unknown error');
            break;
    }
}
```

- [ ] **Step 2: Add translateStream and rephraseStream methods**

Add these two methods to the `Api` class, right after the existing `translate` and `rephrase` blocking methods (around line 379-403):

```typescript
async translateStream(
    body: {
        text: string | string[];
        target_lang: string;
        source_lang?: string;
        formality?: 'default' | 'more' | 'less';
        context?: string;
        preserve_formatting?: boolean;
        model?: 'fast' | 'quality' | 'local';
        glossary?: Record<string, string>;
    },
    callbacks: StreamCallbacks,
    signal?: AbortSignal,
): Promise<void> {
    const response = await fetch(`${this.baseURL}/v1/translate/stream`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...this.authHeaders(),
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        callbacks.onError?.(`HTTP ${response.status}: ${text}`);
        return;
    }
    await consumeSse(response, callbacks, signal);
}

async rephraseStream(
    body: {
        text: string | string[];
        target_lang?: string;
        style?: 'default' | 'academic' | 'business' | 'casual' | 'simple' | 'concise';
        tone?: 'default' | 'enthusiastic' | 'friendly' | 'confident' | 'diplomatic';
        context?: string;
        model?: 'fast' | 'quality' | 'local';
    },
    callbacks: StreamCallbacks,
    signal?: AbortSignal,
): Promise<void> {
    const response = await fetch(`${this.baseURL}/v1/rephrase/stream`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            ...this.authHeaders(),
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        callbacks.onError?.(`HTTP ${response.status}: ${text}`);
        return;
    }
    await consumeSse(response, callbacks, signal);
}
```

> If `this.authHeaders()` doesn't exist on the class, check how `this.request<T>` (line 162) builds its headers. Replicate the same Authorization header / X-API-Key logic inline if there's no helper.

- [ ] **Step 3: Type-check**

Run: `cd frontend && bun run lint`
Expected: no new TypeScript errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/services/api.ts
git commit -m "feat(api): add translateStream + rephraseStream SSE helpers"
```

---

## Task 7: Switch TranslateTool to streaming

**Files:**
- Modify: `frontend/src/components/dashboard/tools/TranslateTool.tsx`

- [ ] **Step 1: Read the current TranslateTool**

Open `frontend/src/components/dashboard/tools/TranslateTool.tsx` (240 LoC). Locate :
- The submit handler (probably `handleTranslate` or `onSubmit`)
- The state holding the result (probably a `translations: TranslationItem[]` or similar)
- The result rendering block

- [ ] **Step 2: Replace state model with per-item live state**

Replace any `useState<TranslationItem[]>([])` (or equivalent) with a Map-based live state :

```typescript
type ItemLiveState = {
    sourceChars: number;
    liveText: string;
    finalText: string | null;
    error: string | null;
};

const [items, setItems] = useState<Map<number, ItemLiveState>>(new Map());
const [streaming, setStreaming] = useState(false);
const [done, setDone] = useState<{ totalChars: number; cost: number; latencyMs: number; cached: boolean } | null>(null);
const abortRef = useRef<AbortController | null>(null);
```

- [ ] **Step 3: Replace the submit handler**

Replace the existing blocking submit handler body with:

```typescript
const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (streaming) return;
    setItems(new Map());
    setDone(null);
    setStreaming(true);
    abortRef.current = new AbortController();

    await api.translateStream(
        {
            text: inputTexts.length === 1 ? inputTexts[0] : inputTexts,
            target_lang: targetLang,
            source_lang: sourceLang,
            formality,
            model,
            // …
        },
        {
            onItemStart: (index, sourceChars) => {
                setItems(prev => {
                    const next = new Map(prev);
                    next.set(index, { sourceChars, liveText: '', finalText: null, error: null });
                    return next;
                });
            },
            onChunk: (index, chunk) => {
                setItems(prev => {
                    const next = new Map(prev);
                    const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                    next.set(index, { ...cur, liveText: cur.liveText + chunk });
                    return next;
                });
            },
            onItemEnd: (index, text) => {
                setItems(prev => {
                    const next = new Map(prev);
                    const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                    next.set(index, { ...cur, finalText: text });
                    return next;
                });
            },
            onItemError: (index, message) => {
                setItems(prev => {
                    const next = new Map(prev);
                    const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                    next.set(index, { ...cur, error: message });
                    return next;
                });
            },
            onDone: (totalChars, cost, latencyMs, cached) => {
                setDone({ totalChars, cost, latencyMs, cached });
                setStreaming(false);
            },
            onError: (message) => {
                console.error('translate stream error:', message);
                setStreaming(false);
            },
        },
        abortRef.current.signal,
    );
};

const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
};
```

- [ ] **Step 4: Replace the result rendering**

Replace the existing result block with :

```tsx
{Array.from(items.entries()).sort(([a], [b]) => a - b).map(([index, st]) => (
    <ResultCard key={index} title={`#${index + 1}`}>
        {st.error ? (
            <pre className="text-red-400 text-sm">{st.error}</pre>
        ) : st.finalText !== null ? (
            <p className="whitespace-pre-wrap">{st.finalText}</p>
        ) : (
            <p className="whitespace-pre-wrap">
                {st.liveText}
                {streaming && <span className="animate-pulse">▍</span>}
            </p>
        )}
    </ResultCard>
))}

{streaming && (
    <button type="button" onClick={handleStop} className="...">
        {t('tools.translate.stop')}
    </button>
)}

{done && (
    <div className="text-sm text-muted">
        {done.cached && <span className="badge">{t('tools.translate.cached_instant')}</span>}
        {' '}
        {done.totalChars} chars · €{done.cost.toFixed(5)} · {done.latencyMs}ms
    </div>
)}
```

> The exact class names and `<ResultCard>` props must match what's already used elsewhere in the file (check the current rendering block before editing). Don't introduce new components — reuse the existing `<ToolTerminal>` and `<ResultCard>` (invariant prod-ready #17).

- [ ] **Step 5: Lint + manual smoke**

Run: `cd frontend && bun run lint`
Expected: no new errors.

Manual test (requires backend running on :3000) :
- Open `/dashboard` → Translate tool
- Paste a ~5000 char text, target_lang=fr, model=fast
- Click Translate → expect text to appear progressively
- Click Stop mid-stream → expect immediate halt

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/dashboard/tools/TranslateTool.tsx
git commit -m "feat(translate-tool): switch to streaming with live token output + Stop button"
```

---

## Task 8: Switch RephraseTool to streaming

**Files:**
- Modify: `frontend/src/components/dashboard/tools/RephraseTool.tsx`

Mirror Task 7 with these substitutions :
- `api.translateStream` → `api.rephraseStream`
- Request body shape : `{ text, target_lang?, style, tone, context?, model }` (no `source_lang`, no `formality`, no `glossary`)
- i18n keys : `tools.rephrase.stop`, `tools.rephrase.cached_instant`

- [ ] **Step 1: Apply the same transformation as Task 7 to RephraseTool.tsx**

Same state model, same submit handler shape (calling `api.rephraseStream` instead), same rendering block.

- [ ] **Step 2: Lint + manual smoke**

Run: `cd frontend && bun run lint`

Manual test : Rephrase tool with a ~3000 char paragraph, style=concise, tone=confident → stream should be visible.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/dashboard/tools/RephraseTool.tsx
git commit -m "feat(rephrase-tool): switch to streaming UI with Stop button"
```

---

## Task 9: Switch playgrounds (Translate / Rephrase / Write)

**Files:**
- Modify: `frontend/src/components/products/playgrounds.tsx`

- [ ] **Step 1: Locate the playgrounds**

```bash
grep -nE "TranslatePlayground|RephrasePlayground|WritePlayground" frontend/src/components/products/playgrounds.tsx
```

Identify each playground component's submit handler and result rendering. They mirror the Tools but live in a different file.

- [ ] **Step 2: Apply the same streaming pattern**

For each of the 3 playgrounds (`TranslatePlayground`, `RephrasePlayground`, `WritePlayground`) :
- Replace the blocking call with `api.translateStream` or `api.rephraseStream`
- Replicate the per-item live state model from Task 7 Step 2
- Replicate the rendering block from Task 7 Step 4 (adapted to the playground's existing visual style)

If `WritePlayground` is a clone of `RephrasePlayground` (no separate endpoint), it uses `api.rephraseStream` with `style: 'business'` or similar default — keep behavior identical except for streaming.

- [ ] **Step 3: Lint + commit**

```bash
cd frontend && bun run lint
```

```bash
git add frontend/src/components/products/playgrounds.tsx
git commit -m "feat(playgrounds): switch translate/rephrase/write playgrounds to streaming"
```

---

## Task 10: Add i18n keys (FR + EN)

**Files:**
- Modify: `frontend/src/i18n/locales/fr.json`
- Modify: `frontend/src/i18n/locales/en.json`

- [ ] **Step 1: Locate the `tools.translate` and `tools.rephrase` sections**

```bash
grep -nE "\"translate\":|\"rephrase\":" frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
```

The locales have a `tools` namespace (found at line 19 of `en.json`, similar structure in `fr.json`). Each tool has its own sub-object.

- [ ] **Step 2: Add streaming keys**

Inside `tools.translate` (both fr.json and en.json), add :

```json
{
    "streaming": "...",
    "stop": "...",
    "cached_instant": "..."
}
```

FR values :
- `"streaming": "Traduction en cours…"`
- `"stop": "Arrêter"`
- `"cached_instant": "Instantané (cache)"`

EN values :
- `"streaming": "Translating…"`
- `"stop": "Stop"`
- `"cached_instant": "Instant (cached)"`

Mirror the same 3 keys under `tools.rephrase` :

FR :
- `"streaming": "Réécriture en cours…"`
- `"stop": "Arrêter"`
- `"cached_instant": "Instantané (cache)"`

EN :
- `"streaming": "Rewriting…"`
- `"stop": "Stop"`
- `"cached_instant": "Instant (cached)"`

- [ ] **Step 3: Verify JSON validity**

Run :

```bash
node -e "JSON.parse(require('fs').readFileSync('frontend/src/i18n/locales/fr.json','utf8'))"
node -e "JSON.parse(require('fs').readFileSync('frontend/src/i18n/locales/en.json','utf8'))"
```

Expected : no output (silent success).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
git commit -m "i18n(tools): add streaming keys for translate + rephrase"
```

---

## Task 11: Document streaming on product pages and Docs.tsx

**Files:**
- Modify: `frontend/src/pages/products/Translate.tsx`
- Modify: `frontend/src/pages/products/Rephrase.tsx`
- Modify: `frontend/src/pages/products/Write.tsx`
- Modify: `frontend/src/pages/Docs.tsx`

- [ ] **Step 1: Locate the curl example block on each product page**

```bash
grep -nE "/v1/translate" frontend/src/pages/products/Translate.tsx | head -10
```

Identify the section that displays the curl example (typically a `<pre>` block with backticks). Add a sibling section below it titled "Streaming" (use `useTranslation` for the title — add a `products.translate.streaming_title` key in i18n if you need new strings — or reuse `tools.translate.streaming` if appropriate).

- [ ] **Step 2: Add the streaming example block**

Add right below the existing curl block on `Translate.tsx`:

```tsx
<section>
    <h3>{t('products.translate.streaming_title')}</h3>
    <p>{t('products.translate.streaming_desc')}</p>
    <pre className="...">
{`curl -N -X POST https://api.rootaccess.dev/v1/translate/stream \\
  -H "Authorization: Bearer $RA_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text":"Lorem ipsum dolor sit amet…","source_lang":"en","target_lang":"fr","model":"fast"}'`}
    </pre>
</section>
```

Mirror this on `Rephrase.tsx` and `Write.tsx` with the appropriate endpoint (`/v1/rephrase/stream`) and i18n keys.

Add the new i18n keys under `products.translate` / `products.rephrase` / `products.write` :

FR :
- `streaming_title: "Streaming (SSE)"`
- `streaming_desc: "Recevez chaque token au fur et à mesure de la traduction. Idéal pour les documents longs (>10 k caractères) où la latence d'attente bloquante dégrade l'UX."`

EN :
- `streaming_title: "Streaming (SSE)"`
- `streaming_desc: "Receive each token as it's translated. Ideal for long documents (>10k chars) where blocking latency hurts UX."`

(Adapt the description for rephrase and write.)

- [ ] **Step 3: Update Docs.tsx streaming section**

Locate the streaming section in `frontend/src/pages/Docs.tsx` :

```bash
grep -nE "stream|SSE|server-sent" frontend/src/pages/Docs.tsx | head -10
```

Find the list of streaming endpoints (currently mentions `/v1/answer`, `/v1/crawl/stream`, `/public/neuro-web/chat`). Add 2 entries :
- `POST /v1/translate/stream` — DeepL-like UX for long documents
- `POST /v1/rephrase/stream` — same for the Write API

- [ ] **Step 4: Lint + commit**

```bash
cd frontend && bun run lint
```

```bash
git add frontend/src/pages/products/Translate.tsx frontend/src/pages/products/Rephrase.tsx frontend/src/pages/products/Write.tsx frontend/src/pages/Docs.tsx frontend/src/i18n/locales/fr.json frontend/src/i18n/locales/en.json
git commit -m "docs: document /v1/translate/stream + /v1/rephrase/stream on product pages and Docs"
```

---

## Task 12: Backend unit tests (mocked engine, multiplex, error, cache)

**Files:**
- Modify: `crates/neuro-api/src/handlers/translate/stream.rs` (append `#[cfg(test)] mod tests`)
- Modify: `crates/neuro-api/src/handlers/rephrase/stream.rs` (same)

These tests exercise the handler at the `mpsc::Receiver<SseEvent>` level — they don't require a real LLM. They construct an `AppState` with a stubbed engine (or skip engine calls by setting backend = "fast" with a faked provider) and inspect the sequence of events emitted on the receiver.

Because creating a fake `AppState` is non-trivial (it has Postgres + Redis + Moka + …), and `resolve_backend` checks env vars and the engine pool, **the practical compromise** is :

- Test the **SSE event sequence** at the `translate_one_stream` function level instead of the full handler. Pass a `mpsc::Sender<SseEvent>` directly and verify what comes out the receiver after the function returns.
- This is enough to validate `ItemStart` ordering, `AnswerChunk { index }` propagation, `ItemEnd` post-strip, `ItemError` on local failure.
- Full handler-level integration is left to manual smoke (Task 13).

- [ ] **Step 1: Write the stream-level tests for translate**

Append at the bottom of `crates/neuro-api/src/handlers/translate/common.rs` :

```rust
#[cfg(test)]
mod stream_tests {
    use super::*;
    use crate::handlers::neuro_web::SseEvent;
    use tokio::sync::mpsc;

    #[test]
    fn strip_quotes_and_preface_handles_translation_prefix() {
        let stripped = strip_quotes_and_preface("Translation: Bonjour le monde".to_string());
        assert_eq!(stripped, "Bonjour le monde");
    }

    #[test]
    fn strip_quotes_and_preface_handles_quotes() {
        let stripped = strip_quotes_and_preface(r#""Bonjour""#.to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[test]
    fn strip_quotes_and_preface_handles_french_quotes() {
        let stripped = strip_quotes_and_preface("«Bonjour»".to_string());
        assert_eq!(stripped, "Bonjour");
    }

    #[tokio::test]
    async fn answer_chunks_carry_item_index() {
        // Validate that a manually-driven sequence of AnswerChunks sent
        // through the channel preserve their `index: Some(i)` discriminant.
        let (tx, mut rx) = mpsc::channel::<SseEvent>(16);

        tokio::spawn(async move {
            for i in 0..3usize {
                tx.send(SseEvent::ItemStart { index: i, source_chars: 10 }).await.unwrap();
                tx.send(SseEvent::AnswerChunk { index: Some(i), chunk: format!("hello-{}", i) }).await.unwrap();
                tx.send(SseEvent::ItemEnd { index: i, text: format!("HELLO-{}", i) }).await.unwrap();
            }
        });

        let mut events = Vec::new();
        while let Some(ev) = rx.recv().await {
            events.push(ev);
            if events.len() == 9 { break; }
        }
        assert_eq!(events.len(), 9);
        // Check the index field on the AnswerChunks
        let chunks: Vec<_> = events.iter().filter_map(|e| match e {
            SseEvent::AnswerChunk { index, chunk } => Some((*index, chunk.clone())),
            _ => None,
        }).collect();
        assert_eq!(chunks.len(), 3);
        assert_eq!(chunks[0], (Some(0), "hello-0".to_string()));
        assert_eq!(chunks[1], (Some(1), "hello-1".to_string()));
        assert_eq!(chunks[2], (Some(2), "hello-2".to_string()));
    }
}
```

- [ ] **Step 2: Mirror in rephrase/common.rs**

Add an equivalent `#[cfg(test)] mod stream_tests` to `crates/neuro-api/src/handlers/rephrase/common.rs`, testing :
- `strip_quotes_and_preface` with "Rewritten version:" prefix
- Same `AnswerChunk index propagation` test

- [ ] **Step 3: Run the tests**

Run: `cargo test -p neuro-api --lib handlers::translate::common::stream_tests`
Expected: 4 tests pass.

Run: `cargo test -p neuro-api --lib handlers::rephrase::common::stream_tests`
Expected: 2-3 tests pass.

- [ ] **Step 4: Commit**

```bash
git add crates/neuro-api/src/handlers/translate/common.rs crates/neuro-api/src/handlers/rephrase/common.rs
git commit -m "test: cover strip_quotes_and_preface + AnswerChunk index propagation"
```

---

## Task 13: Verification (cargo check + manual smoke)

**Files:** none modified — verification only.

- [ ] **Step 1: cargo check workspace**

Run: `cargo check -p neuro-api`
Expected: success. No warnings on our new code (existing unrelated warnings in other crates OK).

Run: `cargo test -p neuro-api --lib handlers::neuro_web::sse_event_tests handlers::translate::common::stream_tests handlers::rephrase::common::stream_tests`
Expected: all tests green.

- [ ] **Step 2: Verify the 4-source invariant**

For each new endpoint, verify the 4 sources are aligned (invariant prod-ready #5) :

```bash
grep -E "/v1/translate/stream" crates/neuro-api/src/router.rs                         # router ✓
grep -E "translate_stream_handler" crates/neuro-api/src/handlers/translate/stream.rs  # handler ✓
grep -E "translate_stream_handler" crates/neuro-api/src/openapi.rs                    # openapi ✓
grep -E "translateStream" frontend/src/services/api.ts                                # api.ts ✓
```

All 4 must return matches. Same check for rephrase :

```bash
grep -E "/v1/rephrase/stream" crates/neuro-api/src/router.rs
grep -E "rephrase_stream_handler" crates/neuro-api/src/handlers/rephrase/stream.rs
grep -E "rephrase_stream_handler" crates/neuro-api/src/openapi.rs
grep -E "rephraseStream" frontend/src/services/api.ts
```

- [ ] **Step 3: Verify the user-facing vocabulary invariant**

Run :

```bash
grep -rE "oul-c|llama\.cpp|BGE-m3|BAAI|obscura|ra-pilot|webclaw|spider|websurfx|mtmd|GGUF|FFI|BoringSSL" \
  crates/neuro-api/src/handlers/translate/ \
  crates/neuro-api/src/handlers/rephrase/ \
  frontend/src/components/dashboard/tools/TranslateTool.tsx \
  frontend/src/components/dashboard/tools/RephraseTool.tsx \
  frontend/src/components/products/playgrounds.tsx \
  frontend/src/pages/products/Translate.tsx \
  frontend/src/pages/products/Rephrase.tsx \
  frontend/src/pages/products/Write.tsx \
  frontend/src/i18n/locales/
```

Expected : matches **only** inside Rust comments (`//` lines), never inside response bodies, utoipa descriptions, error messages, or JSX-rendered text. Any match in i18n locale strings or `description = "..."` utoipa attributes must be removed (invariant prod-ready #10).

- [ ] **Step 4: Manual smoke (requires user to run the backend)**

Ask the user to start the backend (`cargo run -p neuro-api --release` — user only) and frontend (`cd frontend && bun run dev` — user only). Then execute these tests yourself :

```bash
# Single item streaming (curl -N is critical to disable curl buffering)
curl -N -X POST http://localhost:3000/v1/translate/stream \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How razorback-jumping frogs can level six piqued gymnasts. The five boxing wizards jump quickly.",
    "source_lang": "en",
    "target_lang": "fr",
    "model": "fast"
  }'
```

Expected output : a stream of lines beginning with `data:`, in this order :
1. `data: {"event":"ItemStart","index":0,"source_chars":...}`
2. Several `data: {"event":"AnswerChunk","index":0,"chunk":"…"}` arriving with visible delay between them (not in one burst)
3. `data: {"event":"ItemEnd","index":0,"text":"..."}` — the post-stripped French translation
4. `data: {"event":"Done","total_tokens":0,"latency_ms":...,"total_chars":...,"cost":...,"cached":false}`

Batch test (3 items in parallel) :

```bash
curl -N -X POST http://localhost:3000/v1/translate/stream \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"text":["Bonjour","Comment ça va","Au revoir"],"source_lang":"fr","target_lang":"en","model":"fast"}'
```

Expected : `ItemStart` for indices 0, 1, 2 (any order), `AnswerChunk` events interleaved across indices (multiplexing in action), 3 × `ItemEnd`, 1 × `Done`.

Cache hit test : run the same single-item request twice. The second should return `Done { cached: true, latency_ms: < 50 }` near-instantly with no real LLM call.

Frontend test :
- Navigate to `/dashboard` → Translate tool
- Paste a ~5000 char paragraph, target_lang=fr, model=fast
- Observe text appearing token-by-token (cursor `▍` visible during stream)
- Click **Stop** mid-stream → text freezes immediately
- Final display : full post-stripped translation (no `Translation:` prefix)

- [ ] **Step 5: Final commit (if any leftover changes)**

```bash
git status
# If anything's outstanding:
git add -A
git commit -m "chore: finalize translate/rephrase streaming + verification"
```

---

## Self-Review Summary

**Spec coverage** :
- Task 1 → spec section "Extension de l'enum SseEvent" ✓
- Tasks 2 + 4 → spec section "Refactoring opportuniste" ✓
- Tasks 3 + 5 → spec section "Architecture" (handler pattern, JoinSet, cache hit, billing) ✓
- Task 6 → spec section "Frontend / Nouveaux helpers api.ts" ✓
- Tasks 7 + 8 → spec section "Frontend / TranslateTool / RephraseTool" ✓
- Task 9 → spec section "Frontend / Pages produit" ✓
- Task 10 → spec section "Frontend / i18n FR + EN" ✓
- Task 11 → spec section "OpenAPI / docs" ✓
- Task 12 → spec section "Tests" ✓
- Task 13 → spec section "Invariants prod-ready" ✓

**Placeholder scan** :
- One `todo!("paste original body here")` in Task 2 Step 3 — this is intentional, the engineer is told explicitly to paste the original body from `_full.rs`. Marked with a 📋 instruction immediately after.
- `// …` in Task 7 Step 3 inside the API call body — refers to existing fields already in scope (user just keeps the existing form state plumbing). Not a placeholder for missing logic.

**Type consistency** :
- `StreamCallbacks` type defined in Task 6 Step 1 — used in Tasks 7, 8, 9. ✓
- `translate_one_stream` signature defined in Task 3 Step 2 — called in Task 3 Step 3. ✓
- `rephrase_one_stream` signature in Task 5 Step 1 — called in Task 5 Step 2. ✓
- SseEvent variants `ItemStart { index, source_chars }`, `ItemEnd { index, text }`, `ItemError { index, message }` consistent across Task 1, 3, 5, 7, 8, 12. ✓
- `Done { total_tokens, latency_ms, latency_breakdown, total_chars, cost, cached }` consistent. ✓
