//! # Routeur Intelligent BYOK
//! 
//! Logique de routage avec cascade fallback et intention-aware

use std::collections::HashMap;
use uuid::Uuid;
use serde::{Deserialize, Serialize};
use tracing::{info, warn, debug};
use crate::error::{ByokError, ByokResult};
use crate::providers::ProviderType;

/// Décision de routage pour une requête
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RouteDecision {
    /// Utiliser le module Wasm local
    UseWasm {
        module: String,
        confidence: f32,
        reason: String,
    },
    /// Utiliser le runtime Neuro local
    UseNeuroRuntime {
        model_id: String,
        confidence: f32,
        reason: String,
    },
    /// Utiliser la clé BYOK externe
    UseByok {
        provider: ProviderType,
        key_id: Uuid,
        confidence: f32,
        reason: String,
    },
    /// Quota dépassé
    QuotaExceeded,
    /// Aucun backend disponible
    NoBackendAvailable,
    /// Erreur de routage
    RoutingError(String),
}

impl RouteDecision {
    /// Retourne la confiance de la décision
    pub fn confidence(&self) -> f32 {
        match self {
            RouteDecision::UseWasm { confidence, .. } => *confidence,
            RouteDecision::UseNeuroRuntime { confidence, .. } => *confidence,
            RouteDecision::UseByok { confidence, .. } => *confidence,
            RouteDecision::QuotaExceeded => 0.0,
            RouteDecision::NoBackendAvailable => 0.0,
            RouteDecision::RoutingError(_) => 0.0,
        }
    }

    /// Vérifie si la décision est un succès
    pub fn is_success(&self) -> bool {
        matches!(
            self,
            RouteDecision::UseWasm { .. } |
            RouteDecision::UseNeuroRuntime { .. } |
            RouteDecision::UseByok { .. }
        )
    }
}

/// Politique de routage
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoutingPolicy {
    /// Préférence de backend (ordre de priorité)
    pub backend_preference: Vec<BackendType>,
    /// Seuil de confiance minimum
    pub min_confidence: f32,
    /// Priorité coût (true = préférer moins cher)
    pub cost_priority: bool,
    /// Priorité latence (true = préférer plus rapide)
    pub latency_priority: bool,
    /// Priorité confidentialité (true = préférer local)
    pub privacy_priority: bool,
    /// Limites par provider
    pub provider_limits: HashMap<ProviderType, ProviderLimit>,
}

/// Types de backend disponibles
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BackendType {
    Wasm,
    NeuroRuntime,
    Byok,
}

/// Limites spécifiques à un provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderLimit {
    /// Coût maximum par requête (en crédits)
    pub max_cost_per_request: u32,
    /// Latence maximum (en ms)
    pub max_latency_ms: u32,
    /// Requêtes maximum par heure
    pub max_requests_per_hour: u32,
    /// Tokens maximum par heure
    pub max_tokens_per_hour: u32,
}

impl Default for RoutingPolicy {
    fn default() -> Self {
        Self {
            backend_preference: vec![
                BackendType::Wasm,
                BackendType::NeuroRuntime,
                BackendType::Byok,
            ],
            min_confidence: 0.5,
            cost_priority: true,
            latency_priority: true,
            privacy_priority: false,
            provider_limits: HashMap::new(),
        }
    }
}

/// Routeur intelligent BYOK
pub struct ByokRouter {
    policy: RoutingPolicy,
    intention_analyzer: IntentionAnalyzer,
}

impl ByokRouter {
    /// Crée un nouveau routeur avec politique par défaut
    pub fn new() -> Self {
        Self::with_policy(RoutingPolicy::default())
    }

    /// Crée un routeur avec politique personnalisée
    pub fn with_policy(policy: RoutingPolicy) -> Self {
        Self {
            policy,
            intention_analyzer: IntentionAnalyzer::new(),
        }
    }

    /// Prend une décision de routage pour une requête
    pub async fn decide(
        &self,
        user_id: Uuid,
        request: &crate::ByokRequest,
    ) -> ByokResult<RouteDecision> {
        info!("🚦 Analyse routage pour utilisateur {} (endpoint: {})", user_id, request.endpoint);

        // Analyser l'intention de la requête
        let intention = self.intention_analyzer.analyze(request).await?;

        debug!("Intention détectée: {:?}", intention);

        // Évaluer les options de routage
        let options = self.evaluate_routing_options(user_id, request, &intention).await?;

        // Sélectionner la meilleure option selon la politique
        let decision = self.select_best_option(options, &intention)?;

        info!("🎯 Décision routage: {:?}", decision);
        Ok(decision)
    }

    /// Évalue toutes les options de routage possibles
    async fn evaluate_routing_options(
        &self,
        user_id: Uuid,
        request: &crate::ByokRequest,
        intention: &RequestIntention,
    ) -> ByokResult<Vec<RoutingOption>> {
        let mut options = Vec::new();

        // Option Wasm
        if let Some(wasm_option) = self.evaluate_wasm_option(request, intention).await? {
            options.push(wasm_option);
        }

        // Option Neuro-Runtime
        if let Some(neuro_option) = self.evaluate_neuro_option(request, intention).await? {
            options.push(neuro_option);
        }

        // Option BYOK
        if let Some(byok_option) = self.evaluate_byok_option(user_id, request, intention).await? {
            options.push(byok_option);
        }

        Ok(options)
    }

    /// Évalue l'option Wasm
    async fn evaluate_wasm_option(
        &self,
        request: &crate::ByokRequest,
        intention: &RequestIntention,
    ) -> ByokResult<Option<RoutingOption>> {
        // Vérifier si un module Wasm peut gérer cette requête
        let module_name = match intention.task_type {
            TaskType::Classification => "gliclass",
            TaskType::Embedding => "embedder-light",
            TaskType::Parsing => "parser-html",
            _ => return Ok(None),
        };

        // Estimer la confiance du Wasm
        let confidence = self.calculate_wasm_confidence(request, intention);

        if confidence < self.policy.min_confidence {
            return Ok(None);
        }

        let option = RoutingOption {
            backend_type: BackendType::Wasm,
            confidence,
            estimated_cost: 1, // Très faible coût pour Wasm
            estimated_latency: 50, // 50ms typique
            privacy_score: 1.0, // Maximum pour local
            details: RoutingDetails::Wasm {
                module: module_name.to_string(),
            },
        };

        Ok(Some(option))
    }

    /// Évalue l'option Neuro-Runtime
    async fn evaluate_neuro_option(
        &self,
        request: &crate::ByokRequest,
        intention: &RequestIntention,
    ) -> ByokResult<Option<RoutingOption>> {
        // Vérifier si Neuro-Runtime a un modèle approprié
        let model_id = self.find_suitable_neuro_model(intention)?;

        let confidence = self.calculate_neuro_confidence(request, intention);
        let cost = self.estimate_neuro_cost(request, model_id);
        let latency = self.estimate_neuro_latency(request, model_id);

        if confidence < self.policy.min_confidence {
            return Ok(None);
        }

        let option = RoutingOption {
            backend_type: BackendType::NeuroRuntime,
            confidence,
            estimated_cost: cost,
            estimated_latency: latency,
            privacy_score: 0.8, // Bon pour local serveur
            details: RoutingDetails::NeuroRuntime {
                model_id: model_id.to_string(),
            },
        };

        Ok(Some(option))
    }

    /// Évalue l'option BYOK
    async fn evaluate_byok_option(
        &self,
        user_id: Uuid,
        request: &crate::ByokRequest,
        intention: &RequestIntention,
    ) -> ByokResult<Option<RoutingOption>> {
        // Vérifier si l'utilisateur a une clé pour ce provider
        // TODO: implémenter vérification réelle des clés utilisateur
        let has_key = true; // Simulation

        if !has_key {
            return Ok(None);
        }

        let confidence = self.calculate_byok_confidence(request, intention);
        let cost = self.estimate_byok_cost(request);
        let latency = self.estimate_byok_latency(request);

        if confidence < self.policy.min_confidence {
            return Ok(None);
        }

        let option = RoutingOption {
            backend_type: BackendType::Byok,
            confidence,
            estimated_cost: cost,
            estimated_latency: latency,
            privacy_score: 0.3, // Plus faible pour externe
            details: RoutingDetails::Byok {
                provider: request.provider,
                key_id: Uuid::new_v4(), // TODO: récupérer vraie clé
            },
        };

        Ok(Some(option))
    }

    /// Sélectionne la meilleure option selon la politique
    fn select_best_option(
        &self,
        mut options: Vec<RoutingOption>,
        intention: &RequestIntention,
    ) -> ByokResult<RouteDecision> {
        if options.is_empty() {
            return Ok(RouteDecision::NoBackendAvailable);
        }

        // Trier selon la politique
        self.sort_options_by_policy(&mut options);

        // Prendre la meilleure option
        let best_option = options.remove(0);

        // Convertir en RouteDecision
        let decision = match best_option.details {
            RoutingDetails::Wasm { module } => RouteDecision::UseWasm {
                module,
                confidence: best_option.confidence,
                reason: format!("Meilleure option: score {:.2}", best_option.confidence),
            },
            RoutingDetails::NeuroRuntime { model_id } => RouteDecision::UseNeuroRuntime {
                model_id,
                confidence: best_option.confidence,
                reason: format!("Meilleure option: score {:.2}", best_option.confidence),
            },
            RoutingDetails::Byok { provider, key_id } => RouteDecision::UseByok {
                provider,
                key_id,
                confidence: best_option.confidence,
                reason: format!("Meilleure option: score {:.2}", best_option.confidence),
            },
        };

        Ok(decision)
    }

    /// Trie les options selon la politique de routage
    fn sort_options_by_policy(&self, options: &mut Vec<RoutingOption>) {
        options.sort_by(|a, b| {
            // Calculer un score composite selon la politique
            let score_a = self.calculate_option_score(a);
            let score_b = self.calculate_option_score(b);

            score_b.partial_cmp(&score_a).unwrap_or(std::cmp::Ordering::Equal)
        });
    }

    /// Calcule le score d'une option selon la politique
    fn calculate_option_score(&self, option: &RoutingOption) -> f32 {
        let mut score = option.confidence;

        // Ajuster selon les priorités
        if self.policy.cost_priority {
            score *= 1.0 / (1.0 + option.estimated_cost as f32 / 100.0);
        }

        if self.policy.latency_priority {
            score *= 1.0 / (1.0 + option.estimated_latency as f32 / 1000.0);
        }

        if self.policy.privacy_priority {
            score *= option.privacy_score;
        }

        score
    }

    // Méthodes utilitaires (simulations pour l'instant)
    fn calculate_wasm_confidence(&self, _request: &crate::ByokRequest, intention: &RequestIntention) -> f32 {
        match intention.task_type {
            TaskType::Classification => 0.9,
            TaskType::Embedding => 0.8,
            TaskType::Parsing => 0.95,
            _ => 0.3,
        }
    }

    fn calculate_neuro_confidence(&self, _request: &crate::ByokRequest, intention: &RequestIntention) -> f32 {
        match intention.task_type {
            TaskType::Generation => 0.95,
            TaskType::Classification => 0.85,
            TaskType::Embedding => 0.9,
            _ => 0.7,
        }
    }

    fn calculate_byok_confidence(&self, _request: &crate::ByokRequest, intention: &RequestIntention) -> f32 {
        match intention.task_type {
            TaskType::Generation => 0.98,
            TaskType::Classification => 0.8,
            _ => 0.75,
        }
    }

    fn find_suitable_neuro_model(&self, intention: &RequestIntention) -> ByokResult<&str> {
        match intention.task_type {
            TaskType::Generation => Ok("llm-generatif"),
            TaskType::Classification => Ok("classifier-neuro"),
            TaskType::Embedding => Ok("embedder-neuro"),
            _ => Err(ByokError::routing("Aucun modèle Neuro approprié")),
        }
    }

    fn estimate_neuro_cost(&self, _request: &crate::ByokRequest, _model_id: &str) -> u32 {
        10 // Coût moyen pour Neuro-Runtime
    }

    fn estimate_neuro_latency(&self, _request: &crate::ByokRequest, _model_id: &str) -> u32 {
        200 // Latence moyenne pour Neuro-Runtime
    }

    fn estimate_byok_cost(&self, request: &crate::ByokRequest) -> u32 {
        // Coût estimé selon le provider
        match request.provider {
            ProviderType::OpenAI => 50,
            ProviderType::Anthropic => 60,
            ProviderType::Cohere => 40,
            _ => 30,
        }
    }

    fn estimate_byok_latency(&self, _request: &crate::ByokRequest) -> u32 {
        300 // Latence moyenne pour API externes
    }
}

/// Option de routage évaluée
#[derive(Debug, Clone)]
struct RoutingOption {
    backend_type: BackendType,
    confidence: f32,
    estimated_cost: u32,
    estimated_latency: u32,
    privacy_score: f32,
    details: RoutingDetails,
}

/// Détails spécifiques au backend
#[derive(Debug, Clone)]
enum RoutingDetails {
    Wasm { module: String },
    NeuroRuntime { model_id: String },
    Byok { provider: ProviderType, key_id: Uuid },
}

/// Analyseur d'intention des requêtes
pub struct IntentionAnalyzer;

impl IntentionAnalyzer {
    pub fn new() -> Self {
        Self
    }

    /// Analyse l'intention d'une requête
    pub async fn analyze(&self, request: &crate::ByokRequest) -> ByokResult<RequestIntention> {
        // Analyse simple basée sur l'endpoint et le corps
        let task_type = self.detect_task_type(request);
        let complexity = self.estimate_complexity(request);
        let sensitivity = self.estimate_sensitivity(request);

        Ok(RequestIntention {
            task_type,
            complexity,
            sensitivity,
            confidence: 0.8, // TODO: calculer confiance réelle
        })
    }

    fn detect_task_type(&self, request: &crate::ByokRequest) -> TaskType {
        if request.endpoint.contains("chat") || request.endpoint.contains("completions") {
            TaskType::Generation
        } else if request.endpoint.contains("classify") || request.endpoint.contains("moderation") {
            TaskType::Classification
        } else if request.endpoint.contains("embed") {
            TaskType::Embedding
        } else if request.endpoint.contains("parse") || request.endpoint.contains("extract") {
            TaskType::Parsing
        } else {
            TaskType::Unknown
        }
    }

    fn estimate_complexity(&self, request: &crate::ByokRequest) -> Complexity {
        let body_size = request.body.as_ref().map(|b| b.len()).unwrap_or(0);
        
        if body_size > 10000 {
            Complexity::High
        } else if body_size > 1000 {
            Complexity::Medium
        } else {
            Complexity::Low
        }
    }

    fn estimate_sensitivity(&self, request: &crate::ByokRequest) -> Sensitivity {
        // Analyse simple du contenu pour détecter la sensibilité
        let body = request.body.as_ref().unwrap_or(&String::new());
        
        if body.contains("password") || body.contains("secret") || body.contains("token") {
            Sensitivity::High
        } else if body.contains("personal") || body.contains("private") {
            Sensitivity::Medium
        } else {
            Sensitivity::Low
        }
    }
}

/// Intention détectée pour une requête
#[derive(Debug, Clone)]
pub struct RequestIntention {
    pub task_type: TaskType,
    pub complexity: Complexity,
    pub sensitivity: Sensitivity,
    pub confidence: f32,
}

/// Types de tâches détectées
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskType {
    Generation,
    Classification,
    Embedding,
    Parsing,
    Unknown,
}

/// Niveau de complexité
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Complexity {
    Low,
    Medium,
    High,
}

/// Niveau de sensibilité
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Sensitivity {
    Low,
    Medium,
    High,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_routing_decision_confidence() {
        let decision = RouteDecision::UseWasm {
            module: "test".to_string(),
            confidence: 0.8,
            reason: "test".to_string(),
        };

        assert_eq!(decision.confidence(), 0.8);
        assert!(decision.is_success());
    }

    #[tokio::test]
    async fn test_intention_analyzer() {
        let analyzer = IntentionAnalyzer::new();
        
        let request = crate::ByokRequest::new(
            ProviderType::OpenAI,
            "/v1/chat/completions".to_string()
        );

        let intention = analyzer.analyze(&request).await.unwrap();
        assert_eq!(intention.task_type, TaskType::Generation);
    }
}
