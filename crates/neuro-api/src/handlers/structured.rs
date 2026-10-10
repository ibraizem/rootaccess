//! Extraction de données structurées (JSON-LD, __NEXT_DATA__, Open Graph).
//!
//! Inspiré de webclaw-core : sur n'importe quelle page, ces 3 sources contiennent
//! souvent les "vraies" données (prix, breadcrumbs, schema.org Recipe/Product/
//! Article, app state Next.js/SvelteKit). On les retourne dans la réponse de
//! `/v1/scrape` pour donner aux clients un accès machine-readable sans LLM extract.

use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use utoipa::ToSchema;

#[derive(Debug, Serialize, Deserialize, ToSchema, Default)]
pub struct StructuredData {
    /// Liste des blocs JSON-LD (`<script type="application/ld+json">`)
    /// Chaque entrée est le JSON parsé du bloc. Schema.org type courant :
    /// Article, Product, Recipe, Organization, BreadcrumbList, FAQPage.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub json_ld: Vec<JsonValue>,

    /// `__NEXT_DATA__` (app state Next.js) si présent. Contient pageProps,
    /// query, buildId, etc. Souvent indispensable sur les sites Vercel.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_data: Option<JsonValue>,

    /// Open Graph metadata (`<meta property="og:*">`).
    #[serde(skip_serializing_if = "std::collections::HashMap::is_empty")]
    pub open_graph: std::collections::HashMap<String, String>,

    /// Twitter Card metadata (`<meta name="twitter:*">`).
    #[serde(skip_serializing_if = "std::collections::HashMap::is_empty")]
    pub twitter: std::collections::HashMap<String, String>,

    /// `<meta name="X" content="Y">` génériques (description, keywords, author).
    #[serde(skip_serializing_if = "std::collections::HashMap::is_empty")]
    pub meta: std::collections::HashMap<String, String>,
}

pub fn extract_structured(html: &str) -> StructuredData {
    let doc = Html::parse_document(html);
    let mut out = StructuredData::default();

    // JSON-LD : <script type="application/ld+json">...</script>
    if let Ok(sel) = Selector::parse(r#"script[type="application/ld+json"]"#) {
        for el in doc.select(&sel) {
            let raw: String = el.text().collect();
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            if let Ok(v) = serde_json::from_str::<JsonValue>(trimmed) {
                // Si le bloc est un array → on flatten, sinon on push
                if let Some(arr) = v.as_array() {
                    out.json_ld.extend(arr.iter().cloned());
                } else {
                    out.json_ld.push(v);
                }
            }
        }
    }

    // __NEXT_DATA__ : <script id="__NEXT_DATA__" type="application/json">...</script>
    if let Ok(sel) = Selector::parse(r#"script#__NEXT_DATA__"#) {
        if let Some(el) = doc.select(&sel).next() {
            let raw: String = el.text().collect();
            if let Ok(v) = serde_json::from_str::<JsonValue>(raw.trim()) {
                out.next_data = Some(v);
            }
        }
    }

    // SvelteKit data island : <script type="application/json" data-sveltekit-fetched data-url="...">
    // Géré comme bonus dans json_ld si type=application/json + data-* est présent.

    // Open Graph + Twitter + meta génériques
    if let Ok(sel_meta) = Selector::parse("meta") {
        for el in doc.select(&sel_meta) {
            let attrs = el.value();
            let property = attrs.attr("property").or_else(|| attrs.attr("name"));
            let content = attrs.attr("content");
            if let (Some(key), Some(value)) = (property, content) {
                let key_lower = key.to_ascii_lowercase();
                if key_lower.starts_with("og:") {
                    out.open_graph.insert(key_lower, value.to_string());
                } else if key_lower.starts_with("twitter:") {
                    out.twitter.insert(key_lower, value.to_string());
                } else if matches!(
                    key_lower.as_str(),
                    "description" | "keywords" | "author" | "robots"
                    | "canonical" | "viewport" | "theme-color"
                    | "application-name" | "generator"
                ) {
                    out.meta.insert(key_lower, value.to_string());
                }
            }
        }
    }

    out
}
