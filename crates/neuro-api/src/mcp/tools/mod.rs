//! Tools MCP — un module par tool, chacun exposant un `ToolDef` const `DEF`.
//!
//! Convention : `name` du tool = nom du module. Les modules sont enregistrés
//! dans `crate::mcp::registry::REGISTRY` dans l'ordre des endpoints facturables.

pub mod answer;
pub mod batch;
pub mod brand;
pub mod crawl;
pub mod diff;
pub mod documents_parse;
pub mod embed;
pub mod leads_extract;
pub mod map;
pub mod maps_reviews;
pub mod maps_search;
pub mod rephrase;
pub mod route_classify;
pub mod scrape;
pub mod search;
pub mod transcript;
pub mod translate;
