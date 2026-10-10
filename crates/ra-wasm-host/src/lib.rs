//! # RA Wasm Host
//! 
//! Runtime Wasm sécurisé pour RootAccess avec sandboxing et bindings optimisés.
//! 
//! Ce crate fournit :
//! - Exécution Wasm sécurisée avec Wasmtime
//! - Bindings pour GLiClass, embedders, et parsers HTML
//! - Gestion mémoire avec isolation stricte
//! - Interface sécurisée pour les opérations IA locales

use std::sync::Arc;
use anyhow::Result;
use tracing::{info, warn, error};
use wasmtime::*;
use wasmtime_wasi::{WasiCtx, WasiCtxBuilder};

pub mod bindings;
pub mod modules;
pub mod sandbox;
pub mod memory;
pub mod error;

pub use error::WasmHostError;
pub use modules::{WasmModule, WasmModuleRegistry};
pub use sandbox::{SecureSandbox, SandboxConfig};

/// Host Wasm principal pour RootAccess
/// 
/// Gère l'exécution sécurisée des modules Wasm avec isolation mémoire
/// et restrictions de capacités pour la sécurité.
pub struct WasmHost {
    engine: Engine,
    modules: Arc<WasmModuleRegistry>,
    sandbox: Arc<SecureSandbox>,
}

impl WasmHost {
    /// Crée une nouvelle instance de WasmHost avec configuration par défaut
    pub fn new() -> Result<Self> {
        let config = Self::default_engine_config()?;
        let engine = Engine::new(&config)?;
        let modules = Arc::new(WasmModuleRegistry::new());
        let sandbox = Arc::new(SecureSandbox::new(SandboxConfig::default())?);
        
        info!("🧠 WasmHost initialisé avec runtime sécurisé");
        
        Ok(Self {
            engine,
            modules,
            sandbox,
        })
    }

    /// Crée WasmHost avec configuration personnalisée
    pub fn with_config(config: SandboxConfig) -> Result<Self> {
        let engine_config = Self::default_engine_config()?;
        let engine = Engine::new(&engine_config)?;
        let modules = Arc::new(WasmModuleRegistry::new());
        let sandbox = Arc::new(SecureSandbox::new(config)?);
        
        Ok(Self {
            engine,
            modules,
            sandbox,
        })
    }

    /// Configuration par défaut du moteur Wasmtime avec sécurité
    fn default_engine_config() -> Result<Config> {
        let mut config = Config::new();
        
        // Sécurité : désactiver les fonctionnalités dangereuses
        config.wasm_component_model(false);
        config.consume_fuel(true); // Limitation ressources
        
        // Performance : activer les optimisations
        config.cranelift_opt_level(OptLevel::Speed);
        config.cranelift_debug_verifier(false);
        
        // WASI support pour les opérations système contrôlées
        config.wasi_component_model(false);
        
        // Multi-threading pour exécution parallèle
        config.max_wasm_stack(512 * 1024); // 512KB stack max
        
        Ok(config)
    }

    /// Charge un module Wasm depuis les bytes avec validation sécurité
    pub async fn load_module(&self, name: &str, wasm_bytes: &[u8]) -> Result<()> {
        info!("📦 Chargement module Wasm: {}", name);
        
        // Validation sécurité du module
        self.sandbox.validate_module(wasm_bytes)?;
        
        // Compilation du module
        let module = Module::from_binary(&self.engine, wasm_bytes)?;
        
        // Enregistrement dans le registry
        self.modules.register(name.to_string(), module).await?;
        
        info!("✅ Module Wasm chargé avec succès: {}", name);
        Ok(())
    }

    /// Exécute une fonction Wasm avec sandboxing sécurisé
    pub async fn execute_function(
        &self,
        module_name: &str,
        function_name: &str,
        params: &[wasmtime::Val],
    ) -> Result<Vec<wasmtime::Val>> {
        let module = self.modules.get(module_name).await?;
        
        // Création du contexte d'exécution sécurisé
        let mut store = Store::new(&self.engine, WasiCtx::new(&mut []));
        
        // Limitation ressources (fuel)
        store.add_fuel(1_000_000)?; // 1M instructions max
        
        // Création de l'instance avec sandboxing
        let instance = self.sandbox.create_instance(&mut store, module)?;
        
        // Exécution de la fonction
        let func = instance
            .get_typed_func::<(i64, i64), i64>(&mut store, function_name)
            .or_else(|_| {
                // Essayer avec signature différente si la première échoue
                instance.get_typed_func::<(), i64>(&mut store, function_name)
            })?;

        let result = func.call_async(&mut store, (0, 0)).await?;
        
        Ok(vec![wasmtime::Val::I64(result)])
    }

    /// Exécute une fonction de classification GLiClass
    pub async fn classify_text(&self, text: &str, labels: &[String]) -> Result<Vec<f32>> {
        info!("🏷️  Classification Wasm GLiClass pour {} labels", labels.len());
        
        // Préparation des paramètres pour GLiClass Wasm
        let text_ptr = self.sandbox.allocate_string(text)?;
        let labels_ptr = self.sandbox.allocate_string_array(labels)?;
        
        let params = vec![
            wasmtime::Val::I64(text_ptr as i64),
            wasmtime::Val::I64(labels_ptr as i64),
            wasmtime::Val::I64(labels.len() as i64),
        ];

        // Exécution de la fonction de classification
        let results = self.execute_function("gliclass", "classify", &params).await?;
        
        // Nettoyage mémoire
        self.sandbox.deallocate(text_ptr)?;
        self.sandbox.deallocate(labels_ptr)?;
        
        // Conversion des résultats
        let scores = self.sandbox.parse_float_array(&results)?;
        
        Ok(scores)
    }

    /// Exécute l'embedding de texte léger
    pub async fn embed_text(&self, text: &str) -> Result<Vec<f32>> {
        info!("🔤 Embedding Wasm léger pour texte de {} caractères", text.len());
        
        let text_ptr = self.sandbox.allocate_string(text)?;
        let params = vec![wasmtime::Val::I64(text_ptr as i64)];

        let results = self.execute_function("embedder-light", "embed", &params).await?;
        
        self.sandbox.deallocate(text_ptr)?;
        
        let embedding = self.sandbox.parse_float_array(&results)?;
        
        Ok(embedding)
    }

    /// Exécute le parsing HTML vers texte structuré
    pub async fn parse_html(&self, html: &str) -> Result<serde_json::Value> {
        info!("📄 Parsing HTML Wasm pour contenu de {} caractères", html.len());
        
        let html_ptr = self.sandbox.allocate_string(html)?;
        let params = vec![wasmtime::Val::I64(html_ptr as i64)];

        let results = self.execute_function("parser-html", "parse", &params).await?;
        
        self.sandbox.deallocate(html_ptr)?;
        
        let parsed = self.sandbox.parse_json_result(&results)?;
        
        Ok(parsed)
    }

    /// Vérifie si un module est chargé
    pub async fn has_module(&self, name: &str) -> bool {
        self.modules.contains(name).await
    }

    /// Liste les modules chargés
    pub async fn list_modules(&self) -> Vec<String> {
        self.modules.list().await
    }

    /// Statistiques d'exécution Wasm
    pub fn stats(&self) -> WasmHostStats {
        WasmHostStats {
            modules_loaded: self.modules.count(),
            fuel_consumed: self.sandbox.fuel_consumed(),
            memory_allocated: self.sandbox.memory_allocated(),
        }
    }
}

/// Statistiques d'utilisation du WasmHost
#[derive(Debug, Clone)]
pub struct WasmHostStats {
    pub modules_loaded: usize,
    pub fuel_consumed: u64,
    pub memory_allocated: usize,
}

impl Default for WasmHost {
    fn default() -> Self {
        Self::new().expect("Impossible de créer WasmHost par défaut")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_wasm_host_creation() {
        let host = WasmHost::new().unwrap();
        assert_eq!(host.stats().modules_loaded, 0);
    }

    #[tokio::test]
    async fn test_module_registry() {
        let host = WasmHost::new().unwrap();
        assert!(!host.has_module("test").await);
        
        let modules = host.list_modules().await;
        assert!(modules.is_empty());
    }
}
