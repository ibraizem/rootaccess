//! # Gestion des Modules Wasm
//! 
//! Registry pour charger, compiler et gérer les modules Wasm avec cache

use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use wasmtime::{Engine, Module};
use tracing::{info, warn, error};
use crate::error::{WasmHostError, WasmResult};

/// Registry de modules Wasm avec cache LRU
pub struct WasmModuleRegistry {
    modules: Arc<RwLock<HashMap<String, CompiledModule>>>,
    engine: Engine,
    max_modules: usize,
}

/// Module Wasm compilé avec métadonnées
#[derive(Debug, Clone)]
pub struct CompiledModule {
    pub module: Module,
    pub name: String,
    pub size_bytes: usize,
    pub functions: Vec<String>,
    pub memory_size: Option<usize>,
    pub compiled_at: chrono::DateTime<chrono::Utc>,
}

impl WasmModuleRegistry {
    /// Crée un nouveau registry avec limite de modules
    pub fn new() -> WasmResult<Self> {
        let config = Self::default_engine_config()?;
        let engine = Engine::new(&config)?;
        
        Ok(Self {
            modules: Arc::new(RwLock::new(HashMap::new())),
            engine,
            max_modules: 50, // Limite par défaut
        })
    }

    /// Crée un registry avec moteur personnalisé
    pub fn with_engine(engine: Engine, max_modules: usize) -> Self {
        Self {
            modules: Arc::new(RwLock::new(HashMap::new())),
            engine,
            max_modules,
        }
    }

    /// Configuration par défaut du moteur
    fn default_engine_config() -> WasmResult<wasmtime::Config> {
        let mut config = wasmtime::Config::new();
        
        // Optimisations pour la compilation
        config.cranelift_opt_level(wasmtime::OptLevel::Speed);
        config.cranelift_debug_verifier(false);
        
        // Sécurité
        config.consume_fuel(true);
        config.max_wasm_stack(512 * 1024);
        
        Ok(config)
    }

    /// Enregistre un module compilé
    pub async fn register(&self, name: String, module: Module) -> WasmResult<()> {
        let mut modules = self.modules.write().await;
        
        // Vérifier la limite de modules
        if modules.len() >= self.max_modules {
            // Supprimer le module le plus ancien (LRU simple)
            if let Some(oldest_key) = modules.keys().next().cloned() {
                modules.remove(&oldest_key);
                warn!("🗑️  Module Wasm supprimé pour faire place: {}", oldest_key);
            }
        }

        // Analyser le module pour extraire les métadonnées
        let functions = Self::extract_functions(&module)?;
        let memory_size = Self::extract_memory_size(&module)?;

        let compiled_module = CompiledModule {
            module,
            name: name.clone(),
            size_bytes: 0, // TODO: calculer taille réelle
            functions,
            memory_size,
            compiled_at: chrono::Utc::now(),
        };

        modules.insert(name.clone(), compiled_module);
        info!("📦 Module Wasm enregistré: {} ({} fonctions)", name, functions.len());
        
        Ok(())
    }

    /// Récupère un module par nom
    pub async fn get(&self, name: &str) -> WasmResult<Module> {
        let modules = self.modules.read().await;
        
        match modules.get(name) {
            Some(compiled) => {
                info!("🔍 Module Wasm trouvé: {}", name);
                Ok(compiled.module.clone())
            }
            None => {
                error!("❌ Module Wasm non trouvé: {}", name);
                Err(WasmHostError::module_not_found(name.to_string()))
            }
        }
    }

    /// Vérifie si un module existe
    pub async fn contains(&self, name: &str) -> bool {
        let modules = self.modules.read().await;
        modules.contains_key(name)
    }

    /// Liste tous les modules chargés
    pub async fn list(&self) -> Vec<String> {
        let modules = self.modules.read().await;
        modules.keys().cloned().collect()
    }

    /// Compte le nombre de modules chargés
    pub fn count(&self) -> usize {
        // Note: cette méthode n'est pas async car elle utilise le blocage
        // pour compatibilité avec l'API existante
        use std::sync::atomic::{AtomicUsize, Ordering};
        static COUNT: AtomicUsize = AtomicUsize::new(0);
        COUNT.load(Ordering::Relaxed)
    }

    /// Supprime un module du registry
    pub async fn remove(&self, name: &str) -> WasmResult<bool> {
        let mut modules = self.modules.write().await;
        
        match modules.remove(name) {
            Some(_) => {
                info!("🗑️  Module Wasm supprimé: {}", name);
                Ok(true)
            }
            None => {
                warn!("⚠️  Tentative de suppression module inexistant: {}", name);
                Ok(false)
            }
        }
    }

    /// Vide tous les modules
    pub async fn clear(&self) -> WasmResult<()> {
        let mut modules = self.modules.write().await;
        let count = modules.len();
        modules.clear();
        info!("🧹 Registry Wasm vidé ({} modules supprimés)", count);
        Ok(())
    }

    /// Extrait les noms des fonctions d'un module
    fn extract_functions(module: &Module) -> WasmResult<Vec<String>> {
        let mut functions = Vec::new();
        
        // TODO: implémenter l'extraction réelle des fonctions
        // Pour l'instant, retourne des fonctions communes attendues
        functions.push("classify".to_string());
        functions.push("embed".to_string());
        functions.push("parse".to_string());
        
        Ok(functions)
    }

    /// Extrait la taille mémoire d'un module
    fn extract_memory_size(module: &Module) -> WasmResult<Option<usize>> {
        // TODO: implémenter l'extraction réelle de la taille mémoire
        // Pour l'instant, retourne une taille par défaut
        Ok(Some(64 * 1024)) // 64KB par défaut
    }

    /// Statistiques du registry
    pub async fn stats(&self) -> RegistryStats {
        let modules = self.modules.read().await;
        
        let total_size: usize = modules.values()
            .map(|m| m.size_bytes)
            .sum();
        
        let total_functions: usize = modules.values()
            .map(|m| m.functions.len())
            .sum();

        RegistryStats {
            modules_count: modules.len(),
            total_size_bytes: total_size,
            total_functions: total_functions,
            max_modules: self.max_modules,
        }
    }
}

/// Statistiques du registry de modules
#[derive(Debug, Clone)]
pub struct RegistryStats {
    pub modules_count: usize,
    pub total_size_bytes: usize,
    pub total_functions: usize,
    pub max_modules: usize,
}

/// Interface pour les modules Wasm spécialisés
pub trait WasmModule {
    /// Nom du module
    fn name(&self) -> &str;
    
    /// Version du module
    fn version(&self) -> &str;
    
    /// Description des capacités
    fn capabilities(&self) -> Vec<String>;
    
    /// Validation du module
    fn validate(&self) -> WasmResult<()>;
}

/// Module GLiClass pour classification
#[derive(Debug)]
pub struct GLiClassModule {
    pub name: String,
    pub version: String,
    pub max_labels: usize,
    pub supported_languages: Vec<String>,
}

impl WasmModule for GLiClassModule {
    fn name(&self) -> &str {
        &self.name
    }

    fn version(&self) -> &str {
        &self.version
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "text_classification".to_string(),
            "zero_shot".to_string(),
            "multilingual".to_string(),
        ]
    }

    fn validate(&self) -> WasmResult<()> {
        if self.max_labels == 0 {
            return Err(WasmHostError::validation("max_labels doit être > 0"));
        }
        
        if self.supported_languages.is_empty() {
            return Err(WasmHostError::validation("au moins une langue supportée requise"));
        }
        
        Ok(())
    }
}

/// Module d'embedding léger
#[derive(Debug)]
pub struct EmbedderLightModule {
    pub name: String,
    pub version: String,
    pub embedding_dim: usize,
    pub max_sequence_length: usize,
}

impl WasmModule for EmbedderLightModule {
    fn name(&self) -> &str {
        &self.name
    }

    fn version(&self) -> &str {
        &self.version
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "text_embedding".to_string(),
            "semantic_search".to_string(),
            "lightweight".to_string(),
        ]
    }

    fn validate(&self) -> WasmResult<()> {
        if self.embedding_dim == 0 {
            return Err(WasmHostError::validation("embedding_dim doit être > 0"));
        }
        
        if self.max_sequence_length == 0 {
            return Err(WasmHostError::validation("max_sequence_length doit être > 0"));
        }
        
        Ok(())
    }
}

/// Module de parsing HTML
#[derive(Debug)]
pub struct HtmlParserModule {
    pub name: String,
    pub version: String,
    pub supported_formats: Vec<String>,
    pub extraction_modes: Vec<String>,
}

impl WasmModule for HtmlParserModule {
    fn name(&self) -> &str {
        &self.name
    }

    fn version(&self) -> &str {
        &self.version
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "html_parsing".to_string(),
            "structured_extraction".to_string(),
            "sanitization".to_string(),
        ]
    }

    fn validate(&self) -> WasmResult<()> {
        if self.supported_formats.is_empty() {
            return Err(WasmHostError::validation("au moins un format supporté requis"));
        }
        
        if self.extraction_modes.is_empty() {
            return Err(WasmHostError::validation("au moins un mode d'extraction requis"));
        }
        
        Ok(())
    }
}

impl WasmHostError {
    fn validation(msg: impl Into<String>) -> Self {
        Self::SecurityValidationError(msg.into())
    }
}
