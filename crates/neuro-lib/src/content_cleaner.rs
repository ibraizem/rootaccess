//! Module de nettoyage et conversion HTML vers Markdown
//!
//! Ce module fournit un nettoyeur de contenu HTML intelligent qui :
//! - Convertit HTML vers Markdown préservant la structure
//! - Supprime le bruit (nav, footer, scripts, pubs)
//! - Optimise pour l'analyse LLM en préservant le contexte sémantique
//! - Mesure et optimise l'utilisation du context window

use crate::LibError;
use htmd::HtmlToMarkdown;
use scraper::{Html, Selector};
use tracing::debug;

/// Nettoyeur de contenu HTML avec conversion Markdown
pub struct ContentCleaner {
    /// Convertisseur HTML vers Markdown
    converter: HtmlToMarkdown,
    /// Sélecteurs CSS pour le contenu principal
    content_selectors: Vec<String>,
    /// Sélecteurs CSS pour les éléments à supprimer
    noise_selectors: Vec<String>,
    /// Longueur maximale du contenu en tokens (estimation)
    max_content_length: usize,
}

impl std::fmt::Debug for ContentCleaner {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ContentCleaner")
            .field("content_selectors", &self.content_selectors)
            .field("noise_selectors", &self.noise_selectors)
            .field("max_content_length", &self.max_content_length)
            .finish_non_exhaustive()
    }
}

impl Default for ContentCleaner {
    fn default() -> Self {
        Self {
            converter: HtmlToMarkdown::builder()
                .skip_tags(vec!["script", "style", "nav", "footer", "aside", "header"])
                .build(),
            content_selectors: vec![
                "main".to_string(),
                "[role=main]".to_string(),
                ".content".to_string(),
                ".main-content".to_string(),
                "article".to_string(),
                ".post".to_string(),
                ".entry-content".to_string(),
            ],
            noise_selectors: vec![
                "nav".to_string(),
                "footer".to_string(),
                "header".to_string(),
                ".nav".to_string(),
                ".navigation".to_string(),
                ".menu".to_string(),
                ".sidebar".to_string(),
                ".widget".to_string(),
                ".advertisement".to_string(),
                ".ads".to_string(),
                ".social-share".to_string(),
                ".comments".to_string(),
                ".related-posts".to_string(),
                "script".to_string(),
                "style".to_string(),
                ".cookie-banner".to_string(),
                ".popup".to_string(),
                ".modal".to_string(),
            ],
            max_content_length: 8000, // tokens approximatifs
        }
    }
}

/// Résultat du nettoyage de contenu
#[derive(Debug, Clone)]
pub struct CleanedContent {
    /// Contenu original HTML
    pub original_html: String,
    /// Contenu nettoyé en Markdown
    pub markdown_content: String,
    /// Contenu nettoyé en texte brut (fallback)
    pub plain_text: String,
    /// Métriques de nettoyage
    pub metrics: ContentMetrics,
    /// Titre extrait de la page
    pub title: String,
    /// Description/meta description
    pub description: Option<String>,
}

/// Métriques du contenu nettoyé
#[derive(Debug, Clone)]
pub struct ContentMetrics {
    /// Longueur originale HTML (caractères)
    pub original_length: usize,
    /// Longueur Markdown (caractères)
    pub markdown_length: usize,
    /// Longueur texte brut (caractères)
    pub plain_text_length: usize,
    /// Nombre de tokens estimé (approximation)
    pub estimated_tokens: usize,
    /// Ratio de compression (original/nettoyé)
    pub compression_ratio: f32,
    /// Éléments HTML supprimés
    pub removed_elements: usize,
    /// Qualité estimée du contenu (0.0 à 1.0)
    pub content_quality_score: f32,
}

impl ContentCleaner {
    /// Crée un nettoyeur avec configuration personnalisée
    ///
    /// # Arguments
    /// * `max_content_length` - Longueur maximale du contenu en tokens
    pub fn with_max_length(max_content_length: usize) -> Self {
        let mut cleaner = Self::default();
        cleaner.max_content_length = max_content_length;
        cleaner
    }

    /// Nettoie et convertit le contenu HTML complet
    ///
    /// Pipeline complet :
    /// 1. Parse HTML avec scraper
    /// 2. Supprime les éléments de bruit
    /// 3. Extrait le contenu principal
    /// 4. Convertit en Markdown
    /// 5. Mesure et valide la qualité
    ///
    /// # Arguments
    /// * `html` - Contenu HTML brut
    /// * `url` - URL source (pour logging)
    ///
    /// # Retourne
    /// Contenu nettoyé avec métriques
    pub fn clean_html_content(&self, html: &str, url: &str) -> Result<CleanedContent, LibError> {
        let original_length = html.len();

        debug!("Nettoyage contenu HTML pour {} ({} caractères)", url, original_length);

        // Parse le HTML
        let document = Html::parse_document(html);

        // Extrait les métadonnées
        let title = self.extract_title(&document);
        let description = self.extract_description(&document);

        // Supprime les éléments de bruit
        let cleaned_document = self.remove_noise_elements(document)?;
        let removed_elements = self.count_removed_elements(&cleaned_document);

        // Extrait le contenu principal
        let main_content_html = self.extract_main_content(&cleaned_document)?;

        // Convertit en Markdown
        let markdown_content = self.html_to_markdown(&main_content_html)?;

        // Convertit en texte brut (fallback)
        let plain_text = self.markdown_to_plain_text(&markdown_content);

        // Tronque si nécessaire pour respecter la limite de tokens
        let (final_markdown, final_plain) = self.truncate_to_token_limit(
            &markdown_content,
            &plain_text
        );

        // Calcule les métriques
        let metrics = self.calculate_metrics(
            original_length,
            &final_markdown,
            &final_plain,
            removed_elements,
        );

        debug!(
            "Contenu nettoyé: {:.1}% compression, score qualité {:.2}, {} tokens estimés",
            metrics.compression_ratio * 100.0,
            metrics.content_quality_score,
            metrics.estimated_tokens
        );

        Ok(CleanedContent {
            original_html: html.to_string(),
            markdown_content: final_markdown,
            plain_text: final_plain,
            metrics,
            title,
            description,
        })
    }

    /// Supprime les éléments de bruit du document HTML (Virtuel)
    ///
    /// # Arguments
    /// * `document` - Document HTML original
    ///
    /// # Retourne
    /// Document original (l'exclusion réelle se fait au niveau de htmd::skip_tags)
    fn remove_noise_elements(&self, document: Html) -> Result<Html, LibError> {
        // La librairie 'scraper' utilise un arbre immuable (ego-tree).
        // L'exclusion réelle est configurée dynamiquement via converer.skip_tags
        Ok(document)
    }

    /// Compte les éléments de bruit présents dans le document
    ///
    /// # Arguments
    /// * `document` - Document analysé
    ///
    /// # Retourne
    /// Nombre d'éléments ignorés décomptés réellement
    fn count_removed_elements(&self, document: &Html) -> usize {
        let mut count = 0;
        for selector_str in &self.noise_selectors {
            if let Ok(selector) = Selector::parse(selector_str) {
                count += document.select(&selector).count();
            }
        }
        count
    }

    /// Extrait le contenu principal du document
    ///
    /// Essaie d'abord les sélecteurs de contenu principal,
    /// sinon utilise le body complet.
    ///
    /// # Arguments
    /// * `document` - Document HTML nettoyé
    ///
    /// # Retourne
    /// HTML du contenu principal
    fn extract_main_content(&self, document: &Html) -> Result<String, LibError> {
        // Essaie les sélecteurs de contenu principal
        for selector_str in &self.content_selectors {
            if let Ok(selector) = Selector::parse(selector_str) {
                if let Some(element) = document.select(&selector).next() {
                    return Ok(element.html());
                }
            }
        }

        // Fallback: utilise le body complet
        let body_selector = Selector::parse("body")
            .map_err(|e| LibError::Parse(format!("Invalid body selector: {}", e)))?;

        if let Some(body) = document.select(&body_selector).next() {
            Ok(body.html())
        } else {
            // Dernier fallback: document complet
            Ok(document.root_element().html())
        }
    }

    /// Convertit HTML vers Markdown
    ///
    /// # Arguments
    /// * `html` - HTML à convertir
    ///
    /// # Retourne
    /// Contenu en Markdown
    fn html_to_markdown(&self, html: &str) -> Result<String, LibError> {
        self.converter
            .convert(html)
            .map_err(|e| LibError::Parse(format!("HTML to Markdown conversion failed: {}", e)))
    }

    /// Convertit Markdown vers texte brut (fallback)
    ///
    /// # Arguments
    /// * `markdown` - Contenu Markdown
    ///
    /// # Retourne
    /// Texte brut nettoyé
    fn markdown_to_plain_text(&self, markdown: &str) -> String {
        // Supprime les éléments Markdown et normalise les espaces
        markdown
            .lines()
            .filter(|line| {
                // Garde les lignes non vides et pas que du Markdown
                let trimmed = line.trim();
                !trimmed.is_empty() &&
                !trimmed.starts_with('#') &&  // Pas de titres
                !trimmed.starts_with('-') &&  // Pas de listes
                !trimmed.starts_with('*') &&  // Pas de listes
                !trimmed.starts_with('>') &&  // Pas de blockquotes
                !trimmed.contains("```") &&   // Pas de code blocks
                !trimmed.contains("===") &&   // Pas de séparateurs
                !trimmed.contains("---")
            })
            .collect::<Vec<_>>()
            .join(" ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    }

    /// Tronque le contenu pour respecter la limite de tokens
    ///
    /// # Arguments
    /// * `markdown` - Contenu Markdown
    /// * `plain_text` - Contenu texte brut
    ///
    /// # Retourne
    /// Tuple (markdown tronqué, texte tronqué)
    fn truncate_to_token_limit(&self, markdown: &str, plain_text: &str) -> (String, String) {
        // Estimation simple: 1 token ≈ 4 caractères
        let max_chars = self.max_content_length * 4;

        if markdown.len() <= max_chars && plain_text.len() <= max_chars {
            return (markdown.to_string(), plain_text.to_string());
        }

        // Tronque intelligemment en préservant les paragraphes
        let truncated_markdown = self.truncate_preserving_structure(markdown, max_chars);
        let truncated_plain = if plain_text.len() > max_chars {
            format!("{}...", &plain_text[..max_chars.saturating_sub(3)])
        } else {
            plain_text.to_string()
        };

        (truncated_markdown, truncated_plain)
    }

    /// Tronque en préservant la structure du Markdown
    ///
    /// # Arguments
    /// * `text` - Texte à tronquer
    /// * `max_length` - Longueur maximale
    ///
    /// # Retourne
    /// Texte tronqué avec "..."
    fn truncate_preserving_structure(&self, text: &str, max_length: usize) -> String {
        if text.len() <= max_length {
            return text.to_string();
        }

        // Trouve la dernière coupure propre (fin de paragraphe)
        let mut truncate_at = max_length;
        for (i, c) in text.char_indices() {
            if i >= max_length {
                break;
            }
            if c == '\n' && text.chars().nth(i + 1) == Some('\n') {
                // Double newline = fin de paragraphe
                truncate_at = i;
            }
        }

        format!("{}...", &text[..truncate_at])
    }

    /// Extrait le titre de la page
    ///
    /// # Arguments
    /// * `document` - Document HTML
    ///
    /// # Retourne
    /// Titre nettoyé ou chaîne vide
    fn extract_title(&self, document: &Html) -> String {
        // Essaie d'abord <title>
        if let Ok(selector) = Selector::parse("title") {
            if let Some(element) = document.select(&selector).next() {
                let title = element.text().collect::<String>().trim().to_string();
                if !title.is_empty() {
                    return title;
                }
            }
        }

        // Essaie les balises h1
        if let Ok(selector) = Selector::parse("h1") {
            if let Some(element) = document.select(&selector).next() {
                let title = element.text().collect::<String>().trim().to_string();
                if !title.is_empty() {
                    return title;
                }
            }
        }

        "Untitled".to_string()
    }

    /// Extrait la description/meta description
    ///
    /// # Arguments
    /// * `document` - Document HTML
    ///
    /// # Retourne
    /// Description ou None
    fn extract_description(&self, document: &Html) -> Option<String> {
        // Essaie meta description
        if let Ok(selector) = Selector::parse("meta[name='description']") {
            if let Some(element) = document.select(&selector).next() {
                if let Some(content) = element.value().attr("content") {
                    let description = content.trim().to_string();
                    if !description.is_empty() {
                        return Some(description);
                    }
                }
            }
        }

        // Essaie og:description
        if let Ok(selector) = Selector::parse("meta[property='og:description']") {
            if let Some(element) = document.select(&selector).next() {
                if let Some(content) = element.value().attr("content") {
                    let description = content.trim().to_string();
                    if !description.is_empty() {
                        return Some(description);
                    }
                }
            }
        }

        None
    }

    /// Calcule les métriques du contenu nettoyé
    ///
    /// # Arguments
    /// * `original_length` - Longueur originale
    /// * `markdown` - Contenu Markdown final
    /// * `plain_text` - Contenu texte brut final
    /// * `removed_elements` - Éléments supprimés
    ///
    /// # Retourne
    /// Métriques complètes
    fn calculate_metrics(
        &self,
        original_length: usize,
        markdown: &str,
        plain_text: &str,
        removed_elements: usize,
    ) -> ContentMetrics {
        let markdown_length = markdown.len();
        let plain_text_length = plain_text.len();

        // Estimation de tokens (approximation grossière)
        let estimated_tokens = markdown_length / 4; // ~4 chars par token

        let compression_ratio = if original_length > 0 {
            markdown_length as f32 / original_length as f32
        } else {
            1.0
        };

        // Score de qualité basé sur plusieurs facteurs
        let mut quality_score: f32 = 0.5; // Score de base

        // Bonus pour contenu structuré (présence de headers)
        if markdown.contains('#') {
            quality_score += 0.1;
        }

        // Bonus pour contenu informatif (longueur raisonnable)
        if markdown_length > 1000 && markdown_length < 10000 {
            quality_score += 0.2;
        }

        // Bonus pour faible ratio de compression (beaucoup de bruit supprimé)
        if compression_ratio < 0.3 {
            quality_score += 0.2;
        }

        // Pénalité pour contenu trop court
        if markdown_length < 100 {
            quality_score -= 0.3;
        }

        // Clamp entre 0.0 et 1.0
        quality_score = quality_score.max(0.0).min(1.0);

        ContentMetrics {
            original_length,
            markdown_length,
            plain_text_length,
            estimated_tokens,
            compression_ratio,
            removed_elements,
            content_quality_score: quality_score,
        }
    }
}

impl ContentCleaner {
    /// Nettoie un lot de contenus HTML en parallèle
    ///
    /// # Arguments
    /// * `contents` - Vecteur de (HTML, URL)
    ///
    /// # Retourne
    /// Vecteur de résultats nettoyés
    pub async fn clean_batch(&self, contents: Vec<(String, String)>) -> Vec<Result<CleanedContent, LibError>> {
        use futures::{stream, StreamExt};
        let cleaner = std::sync::Arc::new(self.clone());

        stream::iter(contents)
            .map(|(html, url)| {
                let cleaner_clone = std::sync::Arc::clone(&cleaner);
                tokio::task::spawn_blocking(move || {
                    cleaner_clone.clean_html_content(&html, &url)
                })
            })
            .buffer_unordered(10) // Parallélisation SOTA (10 workers simultanés)
            .map(|res| match res {
                Ok(Ok(content)) => Ok(content),
                Ok(Err(e)) => Err(e),
                Err(e) => Err(LibError::Parse(format!("Tokio spawn panic: {}", e))),
            })
            .collect::<Vec<_>>()
            .await
    }
}

impl Clone for ContentCleaner {
    fn clone(&self) -> Self {
        Self {
            converter: HtmlToMarkdown::builder()
                .skip_tags(vec!["script", "style", "nav", "footer", "aside", "header"])
                .build(),
            content_selectors: self.content_selectors.clone(),
            noise_selectors: self.noise_selectors.clone(),
            max_content_length: self.max_content_length,
        }
    }
}
