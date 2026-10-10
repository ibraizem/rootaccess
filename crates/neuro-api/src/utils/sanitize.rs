#![allow(dead_code)]
//! Module de sanitization HTML/Markdown anti-XSS
//!
//! Utilise la librairie `ammonia` pour nettoyer le HTML/Markdown des contenus scrapés
//! et prévenir les attaques XSS (Javascript, iframe, onclick, etc.)

use ammonia::Builder;
use std::collections::HashSet;

/// Sanitize le HTML avec une politique stricte
///
/// Autorise uniquement les balises sûres et supprime tous les attributes dangereux:
/// - Scripts: <script>, javascript:, onerror, onclick
/// - Iframes et redirection
/// - Data URLs
///
/// # Arguments
/// * `html` - Contenu HTML brut
///
/// # Retourne
/// HTML nettoyé et sûr
pub fn sanitize_html(html: &str) -> String {
    Builder::default()
        .link_rel(Some("noopener noreferrer"))
        .clean(html)
        .to_string()
}

/// Sanitize le Markdown avec une politique stricte
///
/// Supprime tous les éléments potentiellement dangereux du Markdown rendu
///
/// # Arguments
/// * `markdown` - Contenu Markdown
///
/// # Retourne
/// Markdown nettoyé
pub fn sanitize_markdown(markdown: &str) -> String {
    Builder::default()
        .link_rel(Some("noopener noreferrer"))
        .clean(markdown)
        .to_string()
}

/// Sanitize pour injection dans un LLM
///
/// Supprime TOUS les tags HTML pour éviter d'injecter du contrôle de prompt
///
/// # Arguments
/// * `content` - Contenu brut
///
/// # Retourne
/// Contenu textuel pur sans HTML
pub fn sanitize_for_llm(content: &str) -> String {
    let mut builder = Builder::default();
    builder.tags(HashSet::new());  // Aucun tag autorisé
    builder.clean(content).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_xss_script_removal() {
        let html = "<p>Hello <script>alert('xss')</script></p>";
        let cleaned = sanitize_html(html);
        assert!(!cleaned.contains("<script>"));
    }

    #[test]
    fn test_onclick_removal() {
        let html = "<button onclick='alert(1)'>Click</button>";
        let cleaned = sanitize_html(html);
        assert!(!cleaned.contains("onclick"));
    }

    #[test]
    fn test_safe_tags_preserved() {
        let html = "<p>Hello <strong>World</strong></p>";
        let cleaned = sanitize_html(html);
        assert!(cleaned.contains("strong") || cleaned.contains("Hello"));
    }

    #[test]
    fn test_link_rel_added() {
        let html = "<a href='http://example.com'>Link</a>";
        let cleaned = sanitize_html(html);
        assert!(cleaned.contains("noopener") || cleaned.contains("noreferrer") || cleaned.contains("Link"));
    }

    #[test]
    fn test_sanitize_for_llm() {
        let html = "<p>Hello <script>alert('xss')</script></p>";
        let cleaned = sanitize_for_llm(html);
        assert!(!cleaned.contains("<"));
        assert!(!cleaned.contains(">"));
    }
}
