//! `ScrapePipeline` — single source of truth pour le scrape côté Rust.
//!
//! Cf. CLAUDE.md section "Refactor planifié — ScrapePipeline unifié".

pub mod bfs;
pub mod browser_profile;
pub mod content_verifier;
pub mod error;
pub mod fetch_url;
pub mod routing_memory;
pub mod v8_actor;
pub mod v8_fetcher;

pub use bfs::{discover, BfsOptions, DiscoveredPage};
pub use browser_profile::BrowserProfile;
pub use content_verifier::ContentVerifier;
pub use error::ScrapeError;
pub use fetch_url::{FetchMode, FetchResult, FetchStrategy, FetchTier, ScrapePipeline};
pub use routing_memory::{NoopRouteMemory, RouteMemory};
pub use v8_actor::{SessionId, V8Config, V8Manager};
pub use v8_fetcher::V8Fetcher;
