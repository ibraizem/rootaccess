//! Tests d'intégration JSON-RPC bout-en-bout du serveur MCP.

#[cfg(test)]
mod tests {
    use crate::mcp::protocol::{handle_initialize, handle_tools_list, MCP_PROTOCOL_VERSION};
    use crate::mcp::registry::REGISTRY;
    use serde_json::json;

    #[test]
    fn registry_has_exactly_17_tools() {
        assert_eq!(
            REGISTRY.len(),
            17,
            "MCP registry must expose exactly 17 tools (cf. plan 2026-05-21-mcp-rebuild.md)"
        );
    }

    #[test]
    fn all_expected_tools_are_present() {
        let names: Vec<&str> = REGISTRY.iter().map(|t| t.name).collect();
        let expected = [
            "search",
            "scrape",
            "crawl",
            "map",
            "answer",
            "transcript",
            "documents_parse",
            "maps_search",
            "maps_reviews",
            "embed",
            "route_classify",
            "brand",
            "diff",
            "batch",
            "translate",
            "rephrase",
            "leads_extract",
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

    #[test]
    fn all_input_schemas_are_object_typed() {
        for tool in REGISTRY.iter() {
            let schema = (tool.input_schema)();
            assert_eq!(
                schema["type"], "object",
                "tool {} has non-object inputSchema",
                tool.name
            );
            assert!(
                schema["properties"].is_object(),
                "tool {} missing properties",
                tool.name
            );
        }
    }
}
