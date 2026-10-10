#![allow(unused_imports)]
//! Utilitaires partagés pour l'API Neuro
//!
//! Ce module centralise les utilitaires utilisés par plusieurs handlers:
//! - `tokens`: Comptage précis de tokens (neuro-llm)
//! - `sanitize`: Protection XSS (ammonia)
//! - `cache_keys`: Génération de clés de cache déterministes
//! - `rate_limits`: Configuration des limites par endpoint
//! - `retry`: Retry avec backoff exponentiel

pub mod tokens;
pub mod sanitize;
pub mod cache_keys;
pub mod rate_limits;
pub mod retry;
pub mod think_filter;

// Re-exports pour faciliter les imports
pub use tokens::{count_input_tokens, count_output_tokens};
pub use sanitize::{sanitize_html, sanitize_markdown, sanitize_for_llm};
pub use cache_keys::search_cache_key;
pub use rate_limits::EndpointRateLimits;
pub use retry::{default_retry_strategy, with_retry, with_retry_and_timeout};
pub use think_filter::{strip_think_tags, ScratchpadStripper, ThinkStripper};
