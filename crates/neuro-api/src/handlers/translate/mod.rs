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
pub mod stream;

// Re-export du handler et des types internes utoipa (p.ex. `__path_translate_handler`
// et `__path_translate_stream_handler`) nécessaires pour que le derive
// `#[derive(OpenApi)]` dans `openapi.rs` résolve `crate::handlers::translate::*`
// sans modifier `openapi.rs`.
pub use blocking::*;
pub use stream::*;
