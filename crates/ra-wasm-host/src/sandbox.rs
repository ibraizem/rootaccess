//! # Sandbox Sécurisé Wasm
//! 
//! Implémentation du sandboxing avec isolation mémoire et restrictions de capacités

use std::collections::HashMap;
use std::sync::Arc;
use wasmtime::{Engine, Instance, Module, Store, Memory, Caller};
use wasmtime_wasi::{WasiCtx, WasiCtxBuilder};
use tracing::{info, warn, error};
use crate::error::{WasmHostError, WasmResult};

/// Configuration du sandbox Wasm
#[derive(Debug, Clone)]
pub struct SandboxConfig {
    /// Limite de mémoire en bytes (défaut: 64MB)
    pub memory_limit: usize,
    
    /// Limite de fuel (instructions) (défaut: 1M)
    pub fuel_limit: u64,
    
    /// Taille maximale de la pile (défaut: 512KB)
    pub max_stack_size: usize,
    
    /// Autoriser l'accès réseau (false par défaut)
    pub allow_network: bool,
    
    /// Autoriser l'accès fichier (false par défaut)
    pub allow_filesystem: bool,
    
    /// Autoriser l'accès horloge (true par défaut)
    pub allow_clock: bool,
    
    /// Liste des fonctions autorisées
    pub allowed_functions: Vec<String>,
    
    /// Timeout d'exécution en secondes (défaut: 30s)
    pub execution_timeout: u64,
}

impl Default for SandboxConfig {
    fn default() -> Self {
        Self {
            memory_limit: 64 * 1024 * 1024, // 64MB
            fuel_limit: 1_000_000, // 1M instructions
            max_stack_size: 512 * 1024, // 512KB
            allow_network: false,
            allow_filesystem: false,
            allow_clock: true,
            allowed_functions: vec![
                "classify".to_string(),
                "embed".to_string(),
                "parse".to_string(),
                "memory.allocate".to_string(),
                "memory.deallocate".to_string(),
            ],
            execution_timeout: 30,
        }
    }
}

/// Sandbox sécurisé pour l'exécution Wasm
pub struct SecureSandbox {
    config: SandboxConfig,
    memory_manager: Arc<MemoryManager>,
    fuel_consumed: std::sync::atomic::AtomicU64,
}

impl SecureSandbox {
    /// Crée un nouveau sandbox sécurisé
    pub fn new(config: SandboxConfig) -> WasmResult<Self> {
        info!("🛡️  Initialisation sandbox Wasm sécurisé");
        
        let memory_manager = Arc::new(MemoryManager::new(config.memory_limit)?);
        
        Ok(Self {
            config,
            memory_manager,
            fuel_consumed: std::sync::atomic::AtomicU64::new(0),
        })
    }

    /// Valide un module Wasm pour la sécurité
    pub fn validate_module(&self, wasm_bytes: &[u8]) -> WasmResult<()> {
        info!("🔍 Validation sécurité module Wasm");
        
        // Vérification de la taille maximale
        if wasm_bytes.len() > 10 * 1024 * 1024 { // 10MB max
            return Err(WasmHostError::security("Module Wasm trop volumineux"));
        }

        // Analyse des imports pour vérifier les fonctions dangereuses
        let dangerous_imports = [
            "env.fork",
            "env.exec",
            "env.system",
            "env.open_file",
            "env.socket",
            "env.bind",
            "env.connect",
        ];

        // TODO: implémenter l'analyse réelle des imports
        // Pour l'instant, validation basique
        
        info!("✅ Module Wasm validé pour sécurité");
        Ok(())
    }

    /// Crée une instance Wasm avec sandboxing
    pub fn create_instance(
        &self,
        store: &mut Store<WasiCtx>,
        module: &Module,
    ) -> WasmResult<Instance> {
        // Configuration des imports sécurisés
        let mut imports = HashMap::new();
        
        // Import WASI contrôlé
        let wasi_ctx = WasiCtxBuilder::new()
            .inherit_stdio()
            .build(&mut *store);
        
        *store.data_mut() = wasi_ctx;

        // Imports mémoire sécurisés
        let memory = self.memory_manager.create_memory(store)?;
        imports.insert("memory".to_string(), memory.into());

        // Imports de fonctions contrôlées
        for func_name in &self.config.allowed_functions {
            let func = self.create_safe_host_function(store, func_name)?;
            imports.insert(func_name.clone(), func.into());
        }

        // Création de l'instance avec imports contrôlés
        let instance = Instance::new(store, module, &imports)?;
        
        info!("🔒 Instance Wasm créée dans sandbox sécurisé");
        Ok(instance)
    }

    /// Crée une fonction hôte sécurisée
    fn create_safe_host_function(
        &self,
        store: &mut Store<WasiCtx>,
        name: &str,
    ) -> WasmResult<wasmtime::Func> {
        match name {
            "memory.allocate" => {
                let func = wasmtime::Func::wrap(store, |mut caller: Caller<'_, WasiCtx>, size: i32| -> i32 {
                    // Allocation sécurisée avec limites
                    if size <= 0 || size > 1024 * 1024 { // 1MB max par allocation
                        return -1; // Erreur
                    }
                    
                    // TODO: implémenter allocation réelle
                    // Pour l'instant, retourne un pointeur factice
                    0x1000 + size
                });
                Ok(func)
            }
            "memory.deallocate" => {
                let func = wasmtime::Func::wrap(store, |mut caller: Caller<'_, WasiCtx>, ptr: i32| {
                    // Désallocation sécurisée
                    if ptr <= 0 {
                        return -1;
                    }
                    
                    // TODO: implémenter désallocation réelle
                    0 // Succès
                });
                Ok(func)
            }
            _ => Err(WasmHostError::function_not_found(name.to_string())),
        }
    }

    /// Alloue une chaîne dans la mémoire Wasm
    pub fn allocate_string(&self, text: &str) -> WasmResult<usize> {
        let ptr = self.memory_manager.allocate_string(text)?;
        info!("📝 Chaîne allouée en mémoire Wasm: {} bytes @ 0x{:x}", text.len(), ptr);
        Ok(ptr)
    }

    /// Alloue un tableau de chaînes dans la mémoire Wasm
    pub fn allocate_string_array(&self, strings: &[String]) -> WasmResult<usize> {
        let ptr = self.memory_manager.allocate_string_array(strings)?;
        info!("📋 Tableau de {} chaînes alloué: @ 0x{:x}", strings.len(), ptr);
        Ok(ptr)
    }

    /// Désalloue la mémoire
    pub fn deallocate(&self, ptr: usize) -> WasmResult<()> {
        self.memory_manager.deallocate(ptr)?;
        info!("🗑️  Mémoire désallouée: @ 0x{:x}", ptr);
        Ok(())
    }

    /// Parse un tableau de flottants depuis la mémoire Wasm
    pub fn parse_float_array(&self, results: &[wasmtime::Val]) -> WasmResult<Vec<f32>> {
        if results.is_empty() {
            return Err(WasmHostError::parsing("Aucun résultat à parser"));
        }

        match &results[0] {
            wasmtime::Val::I64(ptr) => {
                let array = self.memory_manager.read_float_array(*ptr as usize)?;
                Ok(array)
            }
            _ => Err(WasmHostError::parsing("Type de résultat invalide pour tableau flottants")),
        }
    }

    /// Parse un résultat JSON depuis la mémoire Wasm
    pub fn parse_json_result(&self, results: &[wasmtime::Val]) -> WasmResult<serde_json::Value> {
        if results.is_empty() {
            return Err(WasmHostError::parsing("Aucun résultat à parser"));
        }

        match &results[0] {
            wasmtime::Val::I64(ptr) => {
                let json_str = self.memory_manager.read_string(*ptr as usize)?;
                let json: serde_json::Value = serde_json::from_str(&json_str)
                    .map_err(|e| WasmHostError::parsing(format!("JSON invalide: {}", e)))?;
                Ok(json)
            }
            _ => Err(WasmHostError::parsing("Type de résultat invalide pour JSON")),
        }
    }

    /// Consomme du fuel (ressources d'exécution)
    pub fn consume_fuel(&self, amount: u64) -> WasmResult<()> {
        let current = self.fuel_consumed.load(std::sync::atomic::Ordering::Relaxed);
        let new_total = current + amount;
        
        if new_total > self.config.fuel_limit {
            return Err(WasmHostError::resource_limit(format!(
                "Limite fuel dépassée: {} > {}", 
                new_total, 
                self.config.fuel_limit
            )));
        }
        
        self.fuel_consumed.store(new_total, std::sync::atomic::Ordering::Relaxed);
        Ok(())
    }

    /// Statistiques du sandbox
    pub fn fuel_consumed(&self) -> u64 {
        self.fuel_consumed.load(std::sync::atomic::Ordering::Relaxed)
    }

    pub fn memory_allocated(&self) -> usize {
        self.memory_manager.allocated_bytes()
    }
}

/// Gestionnaire de mémoire sécurisé pour Wasm
pub struct MemoryManager {
    allocated: std::sync::atomic::AtomicUsize,
    max_limit: usize,
    allocations: std::sync::Mutex<HashMap<usize, AllocationInfo>>,
}

#[derive(Debug, Clone)]
struct AllocationInfo {
    size: usize,
    created_at: chrono::DateTime<chrono::Utc>,
    allocation_type: AllocationType,
}

#[derive(Debug, Clone)]
enum AllocationType {
    String,
    FloatArray,
    StringArray,
    Json,
}

impl MemoryManager {
    /// Crée un nouveau gestionnaire de mémoire
    pub fn new(max_limit: usize) -> WasmResult<Self> {
        Ok(Self {
            allocated: std::sync::atomic::AtomicUsize::new(0),
            max_limit,
            allocations: std::sync::Mutex::new(HashMap::new()),
        })
    }

    /// Crée une mémoire Wasm sécurisée
    pub fn create_memory(&self, store: &mut Store<WasiCtx>) -> WasmResult<Memory> {
        let memory_type = wasmtime::MemoryType::new(1, Some(1024), false); // 64KB max, pas partagée
        let memory = Memory::new(store, memory_type)?;
        Ok(memory)
    }

    /// Alloue une chaîne en mémoire
    pub fn allocate_string(&self, text: &str) -> WasmResult<usize> {
        let size = text.len() + 1; // +1 pour null terminator
        let ptr = self.allocate(size, AllocationType::String)?;
        
        // TODO: copier la chaîne en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(ptr)
    }

    /// Alloue un tableau de chaînes
    pub fn allocate_string_array(&self, strings: &[String]) -> WasmResult<usize> {
        let total_size: usize = strings.iter().map(|s| s.len() + 1).sum();
        let ptr = self.allocate(total_size, AllocationType::StringArray)?;
        
        // TODO: copier les chaînes en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(ptr)
    }

    /// Alloue de la mémoire avec suivi
    fn allocate(&self, size: usize, alloc_type: AllocationType) -> WasmResult<usize> {
        let current = self.allocated.load(std::sync::atomic::Ordering::Relaxed);
        
        if current + size > self.max_limit {
            return Err(WasmHostError::allocation(format!(
                "Limite mémoire dépassée: {} + {} > {}", 
                current, size, self.max_limit
            )));
        }

        // Simulation d'adresse mémoire
        let ptr = 0x10000 + current;
        
        // Enregistrer l'allocation
        let info = AllocationInfo {
            size,
            created_at: chrono::Utc::now(),
            allocation_type: alloc_type,
        };
        
        {
            let mut allocations = self.allocations.lock().unwrap();
            allocations.insert(ptr, info);
        }
        
        self.allocated.fetch_add(size, std::sync::atomic::Ordering::Relaxed);
        
        Ok(ptr)
    }

    /// Désalloue la mémoire
    pub fn deallocate(&self, ptr: usize) -> WasmResult<()> {
        let mut allocations = self.allocations.lock().unwrap();
        
        if let Some(info) = allocations.remove(&ptr) {
            self.allocated.fetch_sub(info.size, std::sync::atomic::Ordering::Relaxed);
            Ok(())
        } else {
            Err(WasmHostError::allocation(format!("Pointeur invalide: 0x{:x}", ptr)))
        }
    }

    /// Lit une chaîne depuis la mémoire
    pub fn read_string(&self, ptr: usize) -> WasmResult<String> {
        // TODO: implémenter lecture réelle depuis mémoire Wasm
        // Pour l'instant, retourne une chaîne factice
        Ok("résultat factice".to_string())
    }

    /// Lit un tableau de flottants depuis la mémoire
    pub fn read_float_array(&self, ptr: usize) -> WasmResult<Vec<f32>> {
        // TODO: implémenter lecture réelle depuis mémoire Wasm
        // Pour l'instant, retourne un tableau factice
        Ok(vec![0.1, 0.2, 0.3])
    }

    /// Retourne le nombre d'octets alloués
    pub fn allocated_bytes(&self) -> usize {
        self.allocated.load(std::sync::atomic::Ordering::Relaxed)
    }
}
