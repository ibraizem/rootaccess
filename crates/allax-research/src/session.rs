//! DTO interne consommé par les renderers PDF/PPTX.
//!
//! Stocke le **HTML déjà sanitizé** + métadonnées de session. Le caller
//! (handler `export_session_handler`) construit cet objet depuis une row
//! `research_sessions` après avoir appelé `pulldown-cmark` une fois.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct SessionForExport {
    /// Titre de la session — la query d'origine, tronquée à 200 chars pour
    /// éviter de polluer les filenames PowerPoint.
    pub title: String,

    /// HTML pré-rendu et sanitizé via ammonia. Toujours non-vide à la
    /// sortie de `new()` — si l'input est vide, remplacé par un marker.
    pub html: String,

    /// Sources citées : `(url, label)`. Ajoutées en dernière slide PPTX et
    /// en footer du PDF.
    pub sources: Vec<(String, String)>,
}

/// Marker injecté quand l'input est vide ou que la sanitization a tout retiré.
/// Public dans le module pour permettre aux tests d'asserter l'égalité exacte.
pub const EMPTY_CONTENT_MARKER: &str =
    "<p>(session sans contenu — relancer la recherche)</p>";

impl SessionForExport {
    /// Construit le DTO — le titre est tronqué à 200 caractères (Unicode chars,
    /// pas bytes) et le HTML est sanitizé via ammonia (whitelist de tags
    /// structurels uniquement). Si l'input est vide OU si la sanitization
    /// retire absolument tout (input purement scripté/stylé), `html` est
    /// remplacé par [`EMPTY_CONTENT_MARKER`] — l'invariant "html non-vide en
    /// sortie de `new`" est toujours respecté.
    pub fn new(title: String, raw_html: String, sources: Vec<(String, String)>) -> Self {
        let sanitized = if raw_html.trim().is_empty() {
            EMPTY_CONTENT_MARKER.to_string()
        } else {
            let cleaned = ammonia::Builder::default()
                .add_tags(&["h1", "h2", "h3", "h4", "ul", "ol", "li", "p", "strong",
                            "em", "code", "pre", "blockquote", "a", "br", "hr", "table",
                            "thead", "tbody", "tr", "td", "th"])
                .add_tag_attributes("a", &["href"])
                .clean(&raw_html)
                .to_string();
            if cleaned.trim().is_empty() {
                EMPTY_CONTENT_MARKER.to_string()
            } else {
                cleaned
            }
        };

        let trimmed_title = title.chars().take(200).collect::<String>();

        Self {
            title: trimmed_title,
            html: sanitized,
            sources,
        }
    }
}
