//! # Bindings Wasm Spécialisés
//! 
//! Interfaces optimisées pour GLiClass, embedders et parsers HTML

use serde::{Deserialize, Serialize};
use crate::error::{WasmHostError, WasmResult};

/// Binding pour GLiClass - Classification de texte
pub mod gliclass {
    use super::*;

    /// Requête de classification GLiClass
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ClassificationRequest {
        /// Texte à classifier
        pub text: String,
        /// Labels possibles pour classification zero-shot
        pub labels: Vec<String>,
        /// Seuil de confiance (optionnel)
        pub threshold: Option<f32>,
        /// Langue du texte (optionnel)
        pub language: Option<String>,
    }

    /// Résultat de classification GLiClass
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ClassificationResult {
        /// Scores de confiance pour chaque label
        pub scores: Vec<f32>,
        /// Label prédit (score max)
        pub predicted_label: Option<String>,
        /// Confiance maximale
        pub max_confidence: f32,
        /// Temps d'inférence en ms
        pub inference_time_ms: u64,
    }

    /// Métadonnées du modèle GLiClass
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct GLiClassMetadata {
        pub name: String,
        pub version: String,
        pub max_labels: usize,
        pub max_sequence_length: usize,
        pub supported_languages: Vec<String>,
        pub embedding_dim: usize,
    }

    impl ClassificationRequest {
        /// Crée une nouvelle requête de classification
        pub fn new(text: String, labels: Vec<String>) -> Self {
            Self {
                text,
                labels,
                threshold: Some(0.5),
                language: None,
            }
        }

        /// Définit le seuil de confiance
        pub fn with_threshold(mut self, threshold: f32) -> Self {
            self.threshold = Some(threshold);
            self
        }

        /// Définit la langue du texte
        pub fn with_language(mut self, language: String) -> Self {
            self.language = Some(language);
            self
        }

        /// Valide la requête
        pub fn validate(&self) -> WasmResult<()> {
            if self.text.is_empty() {
                return Err(WasmHostError::validation("Le texte ne peut être vide"));
            }

            if self.labels.is_empty() {
                return Err(WasmHostError::validation("Au moins un label est requis"));
            }

            if self.labels.len() > 100 {
                return Err(WasmHostError::validation("Trop de labels (max 100)"));
            }

            if let Some(threshold) = self.threshold {
                if threshold < 0.0 || threshold > 1.0 {
                    return Err(WasmHostError::validation("Le seuil doit être entre 0.0 et 1.0"));
                }
            }

            Ok(())
        }
    }

    impl ClassificationResult {
        /// Crée un nouveau résultat de classification
        pub fn new(scores: Vec<f32>, labels: Vec<String>, inference_time_ms: u64) -> Self {
            let max_confidence = scores.iter().fold(0.0, |a, &b| a.max(b));
            let max_index = scores.iter().enumerate()
                .max_by(|(_, a), (_, b)| a.partial_cmp(b).unwrap())
                .map(|(i, _)| i);

            let predicted_label = max_index
                .and_then(|i| labels.get(i))
                .cloned();

            Self {
                scores,
                predicted_label,
                max_confidence,
                inference_time_ms,
            }
        }

        /// Retourne le label prédit avec le score maximum
        pub fn get_prediction(&self) -> Option<(String, f32)> {
            self.predicted_label.as_ref()
                .map(|label| (label.clone(), self.max_confidence))
        }
    }
}

/// Binding pour Embedder Léger
pub mod embedder {
    use super::*;

    /// Requête d'embedding
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct EmbeddingRequest {
        /// Texte à embedder
        pub text: String,
        /// Mode d'embedding (optionnel)
        pub mode: Option<EmbeddingMode>,
        /// Normalisation (optionnel)
        pub normalize: Option<bool>,
    }

    /// Modes d'embedding disponibles
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub enum EmbeddingMode {
        /// Embedding sémantique standard
        Semantic,
        /// Embedding pour recherche
        Search,
        /// Embedding pour classification
        Classification,
        /// Embedding pour clustering
        Clustering,
    }

    /// Résultat d'embedding
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct EmbeddingResult {
        /// Vecteur d'embedding
        pub embedding: Vec<f32>,
        /// Dimension du vecteur
        pub dimension: usize,
        /// Temps d'inférence en ms
        pub inference_time_ms: u64,
        /// Mode utilisé
        pub mode: EmbeddingMode,
    }

    /// Métadonnées du modèle d'embedding
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct EmbedderMetadata {
        pub name: String,
        pub version: String,
        pub embedding_dim: usize,
        pub max_sequence_length: usize,
        pub supported_modes: Vec<EmbeddingMode>,
        pub vocabulary_size: usize,
    }

    impl EmbeddingRequest {
        /// Crée une nouvelle requête d'embedding
        pub fn new(text: String) -> Self {
            Self {
                text,
                mode: Some(EmbeddingMode::Semantic),
                normalize: Some(true),
            }
        }

        /// Définit le mode d'embedding
        pub fn with_mode(mut self, mode: EmbeddingMode) -> Self {
            self.mode = Some(mode);
            self
        }

        /// Active/désactive la normalisation
        pub fn with_normalization(mut self, normalize: bool) -> Self {
            self.normalize = Some(normalize);
            self
        }

        /// Valide la requête
        pub fn validate(&self) -> WasmResult<()> {
            if self.text.is_empty() {
                return Err(WasmHostError::validation("Le texte ne peut être vide"));
            }

            if self.text.len() > 8192 { // 8KB max
                return Err(WasmHostError::validation("Texte trop long (max 8KB)"));
            }

            Ok(())
        }
    }

    impl EmbeddingResult {
        /// Crée un nouveau résultat d'embedding
        pub fn new(embedding: Vec<f32>, mode: EmbeddingMode, inference_time_ms: u64) -> Self {
            let dimension = embedding.len();
            
            Self {
                embedding,
                dimension,
                inference_time_ms,
                mode,
            }
        }

        /// Calcule la similarité cosinus avec un autre embedding
        pub fn cosine_similarity(&self, other: &[f32]) -> f32 {
            if self.embedding.len() != other.len() {
                return 0.0;
            }

            let dot_product: f32 = self.embedding.iter()
                .zip(other.iter())
                .map(|(a, b)| a * b)
                .sum();

            let norm_a: f32 = self.embedding.iter()
                .map(|x| x * x)
                .sum::<f32>()
                .sqrt();

            let norm_b: f32 = other.iter()
                .map(|x| x * x)
                .sum::<f32>()
                .sqrt();

            if norm_a == 0.0 || norm_b == 0.0 {
                0.0
            } else {
                dot_product / (norm_a * norm_b)
            }
        }
    }
}

/// Binding pour Parser HTML
pub mod html_parser {
    use super::*;

    /// Requête de parsing HTML
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ParseRequest {
        /// Contenu HTML à parser
        pub html: String,
        /// Mode d'extraction
        pub extraction_mode: ExtractionMode,
        /// Éléments à extraire (optionnel)
        pub selectors: Option<Vec<String>>,
        /// Options de parsing
        pub options: Option<ParseOptions>,
    }

    /// Modes d'extraction disponibles
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub enum ExtractionMode {
        /// Extraction du texte brut
        Text,
        /// Extraction structurée (titres, paragraphes, listes)
        Structured,
        /// Extraction des métadonnées (title, description, etc.)
        Metadata,
        /// Extraction des liens
        Links,
        /// Extraction des images
        Images,
        /// Extraction complète (JSON)
        Full,
    }

    /// Options de parsing HTML
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ParseOptions {
        /// Nettoyer le HTML (supprimer scripts, styles)
        pub sanitize: Option<bool>,
        /// Préserver la structure des titres
        pub preserve_headings: Option<bool>,
        /// Extraire les attributs data-*
        pub extract_data_attributes: Option<bool>,
        /// Limiter la taille du résultat
        pub max_length: Option<usize>,
    }

    /// Résultat du parsing HTML
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ParseResult {
        /// Données extraites (format dépend du mode)
        pub data: serde_json::Value,
        /// Statistiques du parsing
        pub stats: ParseStats,
        /// Temps de parsing en ms
        pub parse_time_ms: u64,
        /// Mode utilisé
        pub mode: ExtractionMode,
    }

    /// Statistiques du parsing
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct ParseStats {
        /// Taille originale du HTML
        pub original_size: usize,
        /// Nombre d'éléments parsés
        pub elements_count: usize,
        /// Nombre de liens trouvés
        pub links_count: usize,
        /// Nombre d'images trouvées
        pub images_count: usize,
        /// Taille du résultat
        pub result_size: usize,
    }

    /// Métadonnées du parser HTML
    #[derive(Debug, Clone, Serialize, Deserialize)]
    pub struct HtmlParserMetadata {
        pub name: String,
        pub version: String,
        pub supported_modes: Vec<ExtractionMode>,
        pub max_html_size: usize,
        pub supported_selectors: Vec<String>,
    }

    impl ParseRequest {
        /// Crée une nouvelle requête de parsing
        pub fn new(html: String, mode: ExtractionMode) -> Self {
            Self {
                html,
                extraction_mode: mode,
                selectors: None,
                options: None,
            }
        }

        /// Définit les sélecteurs CSS
        pub fn with_selectors(mut self, selectors: Vec<String>) -> Self {
            self.selectors = Some(selectors);
            self
        }

        /// Définit les options de parsing
        pub fn with_options(mut self, options: ParseOptions) -> Self {
            self.options = Some(options);
            self
        }

        /// Valide la requête
        pub fn validate(&self) -> WasmResult<()> {
            if self.html.is_empty() {
                return Err(WasmHostError::validation("Le HTML ne peut être vide"));
            }

            if self.html.len() > 1024 * 1024 { // 1MB max
                return Err(WasmHostError::validation("HTML trop volumineux (max 1MB)"));
            }

            if let Some(selectors) = &self.selectors {
                if selectors.len() > 50 {
                    return Err(WasmHostError::validation("Trop de sélecteurs (max 50)"));
                }
            }

            Ok(())
        }
    }

    impl ParseResult {
        /// Crée un nouveau résultat de parsing
        pub fn new(
            data: serde_json::Value,
            mode: ExtractionMode,
            stats: ParseStats,
            parse_time_ms: u64,
        ) -> Self {
            Self {
                data,
                stats,
                parse_time_ms,
                mode,
            }
        }

        /// Extrait le texte brut du résultat
        pub fn extract_text(&self) -> Option<String> {
            match &self.data {
                serde_json::Value::String(text) => Some(text.clone()),
                serde_json::Value::Object(obj) => {
                    obj.get("text")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                }
                _ => None,
            }
        }

        /// Extrait les métadonnées du résultat
        pub fn extract_metadata(&self) -> Option<serde_json::Value> {
            match &self.data {
                serde_json::Value::Object(obj) => {
                    if obj.contains_key("title") || obj.contains_key("description") {
                        Some(serde_json::Value::Object(obj.clone()))
                    } else {
                        None
                    }
                }
                _ => None,
            }
        }
    }
}

impl Default for ParseOptions {
    fn default() -> Self {
        Self {
            sanitize: Some(true),
            preserve_headings: Some(true),
            extract_data_attributes: Some(false),
            max_length: Some(100_000), // 100KB max
        }
    }
}

impl WasmHostError {
    fn validation(msg: impl Into<String>) -> Self {
        Self::SecurityValidationError(msg.into())
    }
}
