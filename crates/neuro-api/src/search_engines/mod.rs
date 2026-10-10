//! Multi-engine search — engines gratuits (DDG, Google Lite, Bing).
//!
//! Chaque engine est un scraper HTML indépendant, sans API key.
//! La cascade est orchestrée par `WebSearchClient` dans `search_engine.rs`.

pub mod ddg_fetch;
pub mod google;
pub mod bing;
pub mod route_memory;

pub use ddg_fetch::DdgFetchClient;
pub use google::GoogleSearchClient;
pub use bing::BingSearchClient;
pub use route_memory::{SearchRouteMemory, SearchTier, RedisSearchRouteMemory};
