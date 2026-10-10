//! Registre statique des tools MCP exposés par RootAccess.
//!
//! La liste doit rester alignée 1:1 sur les endpoints facturables one-shot.
//! Toute modification ici impose une mise à jour synchrone de :
//! - `frontend/src/pages/products/MCP.tsx`
//! - `frontend/src/data/docs/{fr,en}/mcp.ts`
//! - `frontend/src/i18n/locales/{fr,en}.json`
//! - `CLAUDE.md` (section MCP)

use crate::middleware::auth::Claims;
use crate::models::AppState;
use serde_json::Value;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

/// Closure boxée qui exécute un tool : reçoit l'état applicatif + claims
/// d'auth + arguments JSON-RPC, retourne le résultat à sérialiser en JSON-RPC
/// `result`, ou une erreur user-facing (pas de leak interne).
pub type ToolDispatcher = fn(
    state: Arc<AppState>,
    claims: Claims,
    args: Value,
) -> Pin<Box<dyn Future<Output = Result<Value, String>> + Send>>;

/// Définition d'un tool MCP. Construit en `const` pour la `REGISTRY` statique :
/// pas de closures capturantes, uniquement des function pointers et `&'static str`.
pub struct ToolDef {
    pub name: &'static str,
    pub description: &'static str,
    pub input_schema: fn() -> Value,
    pub dispatch: ToolDispatcher,
}

/// Registre statique. 17 tools alignés 1:1 sur les endpoints facturables.
pub const REGISTRY: &[ToolDef] = &[
    crate::mcp::tools::search::DEF,
    crate::mcp::tools::scrape::DEF,
    crate::mcp::tools::crawl::DEF,
    crate::mcp::tools::map::DEF,
    crate::mcp::tools::answer::DEF,
    crate::mcp::tools::transcript::DEF,
    crate::mcp::tools::documents_parse::DEF,
    crate::mcp::tools::maps_search::DEF,
    crate::mcp::tools::maps_reviews::DEF,
    crate::mcp::tools::embed::DEF,
    crate::mcp::tools::route_classify::DEF,
    crate::mcp::tools::brand::DEF,
    crate::mcp::tools::diff::DEF,
    crate::mcp::tools::batch::DEF,
    crate::mcp::tools::translate::DEF,
    crate::mcp::tools::rephrase::DEF,
    crate::mcp::tools::leads_extract::DEF,
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_has_exactly_17_tools() {
        assert_eq!(REGISTRY.len(), 17);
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
        let forbidden = [
            "obscura",
            "spider",
            "candle",
            "websurfx",
            "oul-c",
            "llama.cpp",
            "ra-pilot",
            "chromiumoxide",
            "chromey",
            "GGUF",
            "mtmd",
            "webclaw",
            "neuro-worker",
            "neuro-lib",
            "BGE-m3",
        ];
        for tool in REGISTRY.iter() {
            let desc_lower = tool.description.to_lowercase();
            for term in &forbidden {
                assert!(
                    !desc_lower.contains(&term.to_lowercase()),
                    "Tool {} description leaks internal tech: {}",
                    tool.name,
                    term
                );
            }
        }
    }
}
