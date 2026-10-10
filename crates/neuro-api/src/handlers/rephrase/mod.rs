//! Endpoint `POST /v1/rephrase` — Réécriture (Write API).
//!
//! Alternative à DeepL Write : corrige grammaire + reformule. Deux entrées :
//!   - `blocking::rephrase_handler`      → JSON response unique.
//!   - `stream::rephrase_stream_handler` → Server-Sent Events.
//!
//! Les helpers métier (system prompt, normalisation, cache key, strip) vivent
//! dans `common.rs` (invariant prod-ready #6).

pub mod blocking;
pub mod common;
pub mod stream;

// `pub use *` propage aussi les types cachés générés par utoipa
// (__path_rephrase_handler et __path_rephrase_stream_handler) nécessaires
// pour que le derive `OpenApi` dans openapi.rs résolve correctement.
pub use blocking::*;
pub use stream::*;
