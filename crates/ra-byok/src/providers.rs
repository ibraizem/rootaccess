//! # Providers BYOK
//! 
//! Abstraction pour différents providers d'API externes

use serde::{Deserialize, Serialize};
use secrecy::SecretString;
use crate::error::{ByokError, ByokResult};

/// Types de providers supportés
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ProviderType {
    OpenAI,
    Anthropic,
    Cohere,
    Google,
    Mistral,
    Together,
    HuggingFace,
    Custom(String),
}

impl std::fmt::Display for ProviderType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ProviderType::OpenAI => write!(f, "openai"),
            ProviderType::Anthropic => write!(f, "anthropic"),
            ProviderType::Cohere => write!(f, "cohere"),
            ProviderType::Google => write!(f, "google"),
            ProviderType::Mistral => write!(f, "mistral"),
            ProviderType::Together => write!(f, "together"),
            ProviderType::HuggingFace => write!(f, "huggingface"),
            ProviderType::Custom(name) => write!(f, "custom:{}", name),
        }
    }
}

/// Configuration pour un provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderConfig {
    /// URL de base de l'API
    pub base_url: Option<String>,
    /// Modèle par défaut
    pub default_model: Option<String>,
    /// Timeout des requêtes en secondes
    pub timeout_seconds: Option<u64>,
    /// Rate limit personnalisé
    pub rate_limit: Option<RateLimit>,
    /// Métadonnées additionnelles
    pub metadata: serde_json::Value,
}

/// Configuration de rate limit
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RateLimit {
    /// Requêtes par minute
    pub requests_per_minute: u32,
    /// Tokens par minute
    pub tokens_per_minute: u32,
    /// Requêtes par jour
    pub requests_per_day: u32,
}

impl Default for ProviderConfig {
    fn default() -> Self {
        Self {
            base_url: None,
            default_model: None,
            timeout_seconds: Some(30),
            rate_limit: None,
            metadata: serde_json::Value::Object(serde_json::Map::new()),
        }
    }
}

/// Interface commune pour tous les providers
pub trait Provider: Send + Sync {
    /// Type de provider
    fn provider_type(&self) -> ProviderType;
    
    /// Valide une clé API
    async fn validate_key(&self, api_key: &SecretString) -> ByokResult<()>;
    
    /// Exécute une requête
    async fn execute_request(
        &self,
        api_key: &SecretString,
        request: &crate::ByokRequest,
    ) -> ByokResult<crate::ByokResponse>;
    
    /// Estime les tokens pour une requête
    fn estimate_tokens(&self, request: &crate::ByokRequest) -> u32;
    
    /// Retourne les modèles disponibles
    async fn list_models(&self, api_key: &SecretString) -> ByokResult<Vec<String>>;
    
    /// Test la connectivité
    async fn test_connection(&self, api_key: &SecretString) -> ByokResult<bool>;
}

/// Crée une instance de provider pour le type donné
pub fn create_provider(
    provider_type: ProviderType,
    config: Option<ProviderConfig>,
) -> ByokResult<Box<dyn Provider>> {
    let config = config.unwrap_or_default();
    
    match provider_type {
        ProviderType::OpenAI => Ok(Box::new(OpenAIProvider::new(config)?)),
        ProviderType::Anthropic => Ok(Box::new(AnthropicProvider::new(config)?)),
        ProviderType::Cohere => Ok(Box::new(CohereProvider::new(config)?)),
        ProviderType::Google => Ok(Box::new(GoogleProvider::new(config)?)),
        ProviderType::Mistral => Ok(Box::new(MistralProvider::new(config)?)),
        ProviderType::Together => Ok(Box::new(TogetherProvider::new(config)?)),
        ProviderType::HuggingFace => Ok(Box::new(HuggingFaceProvider::new(config)?)),
        ProviderType::Custom(_) => Err(ByokError::UnsupportedProvider(provider_type)),
    }
}

/// Provider OpenAI
pub struct OpenAIProvider {
    client: reqwest::Client,
    config: ProviderConfig,
}

impl OpenAIProvider {
    pub fn new(config: ProviderConfig) -> ByokResult<Self> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(
                config.timeout_seconds.unwrap_or(30)
            ))
            .build()
            .map_err(|e| ByokError::provider(format!("Failed to create HTTP client: {}", e)))?;

        Ok(Self { client, config })
    }
}

impl Provider for OpenAIProvider {
    fn provider_type(&self) -> ProviderType {
        ProviderType::OpenAI
    }

    async fn validate_key(&self, api_key: &SecretString) -> ByokResult<()> {
        let url = self.config.base_url
            .as_ref()
            .unwrap_or(&"https://api.openai.com".to_string())
            .to_string() + "/v1/models";

        let response = self.client
            .get(&url)
            .header("Authorization", format!("Bearer {}", api_key.expose_secret()))
            .send()
            .await
            .map_err(|e| ByokError::network(e.to_string()))?;

        if response.status().is_success() {
            Ok(())
        } else {
            Err(ByokError::ProviderAuthError(
                "Invalid OpenAI API key".to_string()
            ))
        }
    }

    async fn execute_request(
        &self,
        api_key: &SecretString,
        request: &crate::ByokRequest,
    ) -> ByokResult<crate::ByokResponse> {
        let base_url = self.config.base_url
            .as_ref()
            .unwrap_or(&"https://api.openai.com".to_string());

        let url = format!("{}{}", base_url, request.endpoint);

        let mut req_builder = self.client
            .request(
                request.method.parse().unwrap_or(reqwest::Method::POST),
                &url
            )
            .header("Authorization", format!("Bearer {}", api_key.expose_secret()))
            .header("Content-Type", "application/json");

        // Ajouter les headers personnalisés
        for (key, value) in &request.headers {
            req_builder = req_builder.header(key, value);
        }

        // Ajouter le corps si présent
        if let Some(body) = &request.body {
            req_builder = req_builder.body(body.clone());
        }

        let start_time = std::time::Instant::now();
        let response = req_builder
            .send()
            .await
            .map_err(|e| ByokError::network(e.to_string()))?;

        let response_time_ms = start_time.elapsed().as_millis() as u64;
        let status_code = response.status().as_u16();

        let body = response
            .text()
            .await
            .map_err(|e| ByokError::network(e.to_string()))?;

        let success = status_code < 400;

        // Extraire les tokens utilisés depuis la réponse OpenAI
        let tokens_used = if success {
            self.extract_tokens_from_response(&body)
        } else {
            None
        };

        Ok(crate::ByokResponse {
            success,
            body: Some(body),
            headers: response.headers().iter()
                .map(|(k, v)| (k.to_string(), v.to_str().unwrap_or("").to_string()))
                .collect(),
            status_code,
            response_time_ms,
            tokens_used,
        })
    }

    fn estimate_tokens(&self, request: &crate::ByokRequest) -> u32 {
        // Estimation simple : ~4 caractères = 1 token
        if let Some(body) = &request.body {
            (body.len() as f32 / 4.0).ceil() as u32
        } else {
            0
        }
    }

    async fn list_models(&self, api_key: &SecretString) -> ByokResult<Vec<String>> {
        let url = self.config.base_url
            .as_ref()
            .unwrap_or(&"https://api.openai.com".to_string())
            .to_string() + "/v1/models";

        let response = self.client
            .get(&url)
            .header("Authorization", format!("Bearer {}", api_key.expose_secret()))
            .send()
            .await
            .map_err(|e| ByokError::network(e.to_string()))?;

        if !response.status().is_success() {
            return Err(ByokError::ProviderApiError(
                "Failed to list models".to_string()
            ));
        }

        let body = response.text().await
            .map_err(|e| ByokError::network(e.to_string()))?;

        let models_response: OpenAIModelsResponse = serde_json::from_str(&body)
            .map_err(|e| ByokError::validation(format!("Invalid models response: {}", e)))?;

        Ok(models_response.data.into_iter().map(|m| m.id).collect())
    }

    async fn test_connection(&self, api_key: &SecretString) -> ByokResult<bool> {
        self.validate_key(api_key).await.is_ok()
    }
}

impl OpenAIProvider {
    /// Extrait les tokens utilisés depuis la réponse OpenAI
    fn extract_tokens_from_response(&self, body: &str) -> Option<u32> {
        if let Ok(response) = serde_json::from_str::<serde_json::Value>(body) {
            if let Some(usage) = response.get("usage") {
                if let Some(total_tokens) = usage.get("total_tokens") {
                    return total_tokens.as_u64().map(|t| t as u32);
                }
            }
        }
        None
    }
}

/// Structures pour les réponses OpenAI
#[derive(Debug, Deserialize)]
struct OpenAIModelsResponse {
    data: Vec<OpenAIModel>,
}

#[derive(Debug, Deserialize)]
struct OpenAIModel {
    id: String,
    object: String,
    created: u64,
    owned_by: String,
}

// Implémentations similaires pour les autres providers...
// Pour l'instant, je vais créer des stubs

/// Provider Anthropic
pub struct AnthropicProvider {
    client: reqwest::Client,
    config: ProviderConfig,
}

impl AnthropicProvider {
    pub fn new(config: ProviderConfig) -> ByokResult<Self> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(
                config.timeout_seconds.unwrap_or(30)
            ))
            .build()
            .map_err(|e| ByokError::provider(format!("Failed to create HTTP client: {}", e)))?;

        Ok(Self { client, config })
    }
}

impl Provider for AnthropicProvider {
    fn provider_type(&self) -> ProviderType {
        ProviderType::Anthropic
    }

    async fn validate_key(&self, api_key: &SecretString) -> ByokResult<()> {
        // TODO: implémenter validation Anthropic
        Ok(())
    }

    async fn execute_request(
        &self,
        _api_key: &SecretString,
        _request: &crate::ByokRequest,
    ) -> ByokResult<crate::ByokResponse> {
        // TODO: implémenter exécution Anthropic
        Ok(crate::ByokResponse::success("{}".to_string()))
    }

    fn estimate_tokens(&self, request: &crate::ByokRequest) -> u32 {
        if let Some(body) = &request.body {
            (body.len() as f32 / 4.0).ceil() as u32
        } else {
            0
        }
    }

    async fn list_models(&self, _api_key: &SecretString) -> ByokResult<Vec<String>> {
        Ok(vec!["claude-3-sonnet-20240229".to_string()])
    }

    async fn test_connection(&self, api_key: &SecretString) -> ByokResult<bool> {
        self.validate_key(api_key).await.is_ok()
    }
}

/// Provider Cohere
pub struct CohereProvider {
    client: reqwest::Client,
    config: ProviderConfig,
}

impl CohereProvider {
    pub fn new(config: ProviderConfig) -> ByokResult<Self> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(
                config.timeout_seconds.unwrap_or(30)
            ))
            .build()
            .map_err(|e| ByokError::provider(format!("Failed to create HTTP client: {}", e)))?;

        Ok(Self { client, config })
    }
}

impl Provider for CohereProvider {
    fn provider_type(&self) -> ProviderType {
        ProviderType::Cohere
    }

    async fn validate_key(&self, _api_key: &SecretString) -> ByokResult<()> {
        // TODO: implémenter validation Cohere
        Ok(())
    }

    async fn execute_request(
        &self,
        _api_key: &SecretString,
        _request: &crate::ByokRequest,
    ) -> ByokResult<crate::ByokResponse> {
        // TODO: implémenter exécution Cohere
        Ok(crate::ByokResponse::success("{}".to_string()))
    }

    fn estimate_tokens(&self, request: &crate::ByokRequest) -> u32 {
        if let Some(body) = &request.body {
            (body.len() as f32 / 4.0).ceil() as u32
        } else {
            0
        }
    }

    async fn list_models(&self, _api_key: &SecretString) -> ByokResult<Vec<String>> {
        Ok(vec!["command".to_string(), "command-nightly".to_string()])
    }

    async fn test_connection(&self, api_key: &SecretString) -> ByokResult<bool> {
        self.validate_key(api_key).await.is_ok()
    }
}

// Stub implementations pour les autres providers
macro_rules! stub_provider {
    ($name:ident, $provider_type:ident) => {
        pub struct $name {
            client: reqwest::Client,
            config: ProviderConfig,
        }

        impl $name {
            pub fn new(config: ProviderConfig) -> ByokResult<Self> {
                let client = reqwest::Client::builder()
                    .timeout(std::time::Duration::from_secs(
                        config.timeout_seconds.unwrap_or(30)
                    ))
                    .build()
                    .map_err(|e| ByokError::provider(format!("Failed to create HTTP client: {}", e)))?;

                Ok(Self { client, config })
            }
        }

        impl Provider for $name {
            fn provider_type(&self) -> ProviderType {
                ProviderType::$provider_type
            }

            async fn validate_key(&self, _api_key: &SecretString) -> ByokResult<()> {
                Ok(())
            }

            async fn execute_request(
                &self,
                _api_key: &SecretString,
                _request: &crate::ByokRequest,
            ) -> ByokResult<crate::ByokResponse> {
                Ok(crate::ByokResponse::success("{}".to_string()))
            }

            fn estimate_tokens(&self, request: &crate::ByokRequest) -> u32 {
                if let Some(body) = &request.body {
                    (body.len() as f32 / 4.0).ceil() as u32
                } else {
                    0
                }
            }

            async fn list_models(&self, _api_key: &SecretString) -> ByokResult<Vec<String>> {
                Ok(vec!["default-model".to_string()])
            }

            async fn test_connection(&self, api_key: &SecretString) -> ByokResult<bool> {
                self.validate_key(api_key).await.is_ok()
            }
        }
    };
}

stub_provider!(GoogleProvider, Google);
stub_provider!(MistralProvider, Mistral);
stub_provider!(TogetherProvider, Together);
stub_provider!(HuggingFaceProvider, HuggingFace);
