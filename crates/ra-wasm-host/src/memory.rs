//! # Gestion Mémoire Wasm
//! 
//! Gestion sécurisée de la mémoire pour les modules Wasm avec suivi et isolation

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use tracing::{info, warn, error};
use crate::error::{WasmHostError, WasmResult};

/// Gestionnaire de mémoire sécurisé pour Wasm
pub struct WasmMemoryManager {
    /// Mémoire totale allouée
    total_allocated: AtomicUsize,
    /// Limite maximale de mémoire
    max_limit: usize,
    /// Tableau des allocations actuelles
    allocations: Mutex<Vec<MemoryAllocation>>,
    /// Prochaine adresse disponible
    next_address: AtomicUsize,
}

/// Information sur une allocation mémoire
#[derive(Debug, Clone)]
pub struct MemoryAllocation {
    /// Adresse de départ
    pub address: usize,
    /// Taille en octets
    pub size: usize,
    /// Type d'allocation
    pub allocation_type: MemoryType,
    /// Timestamp de création
    pub created_at: chrono::DateTime<chrono::Utc>,
    /// Référence au propriétaire (optionnel)
    pub owner: Option<String>,
}

/// Types d'allocation mémoire
#[derive(Debug, Clone, PartialEq)]
pub enum MemoryType {
    /// Chaîne de caractères UTF-8
    String,
    /// Tableau de flottants (f32)
    FloatArray,
    /// Tableau d'entiers (i32)
    IntegerArray,
    /// Structure JSON sérialisée
    Json,
    /// Buffer binaire brut
    Buffer,
    /// Structure complexe
    Struct,
}

impl WasmMemoryManager {
    /// Crée un nouveau gestionnaire de mémoire
    pub fn new(max_limit: usize) -> WasmResult<Self> {
        info!("🧠 Initialisation gestionnaire mémoire Wasm (limite: {} MB)", max_limit / 1024 / 1024);
        
        Ok(Self {
            total_allocated: AtomicUsize::new(0),
            max_limit,
            allocations: Mutex::new(Vec::new()),
            next_address: AtomicUsize::new(0x10000), // Commence à 64KB
        })
    }

    /// Alloue de la mémoire
    pub fn allocate(
        &self,
        size: usize,
        allocation_type: MemoryType,
        owner: Option<String>,
    ) -> WasmResult<usize> {
        // Vérifier la limite de mémoire
        let current = self.total_allocated.load(Ordering::Relaxed);
        if current + size > self.max_limit {
            return Err(WasmHostError::allocation(format!(
                "Limite mémoire dépassée: {} + {} > {} MB",
                current / 1024 / 1024,
                size / 1024 / 1024,
                self.max_limit / 1024 / 1024
            )));
        }

        // Aligner la taille sur 8 octets
        let aligned_size = (size + 7) & !7;

        // Réserver une adresse
        let address = self.next_address.fetch_add(aligned_size, Ordering::Relaxed);

        // Créer l'enregistrement d'allocation
        let allocation = MemoryAllocation {
            address,
            size: aligned_size,
            allocation_type,
            created_at: chrono::Utc::now(),
            owner,
        };

        // Enregistrer l'allocation
        {
            let mut allocations = self.allocations.lock().unwrap();
            allocations.push(allocation);
        }

        // Mettre à jour le compteur
        self.total_allocated.fetch_add(aligned_size, Ordering::Relaxed);

        info!(
            "📦 Mémoire allouée: {} bytes @ 0x{:x} (type: {:?})",
            aligned_size, address, allocation_type
        );

        Ok(address)
    }

    /// Désalloue la mémoire
    pub fn deallocate(&self, address: usize) -> WasmResult<()> {
        let mut allocations = self.allocations.lock().unwrap();
        
        // Trouver l'allocation
        let index = allocations.iter()
            .position(|alloc| alloc.address == address)
            .ok_or_else(|| WasmHostError::allocation(format!("Adresse invalide: 0x{:x}", address)))?;

        let allocation = allocations.remove(index);

        // Mettre à jour le compteur
        self.total_allocated.fetch_sub(allocation.size, Ordering::Relaxed);

        info!(
            "🗑️  Mémoire désallouée: {} bytes @ 0x{:x}",
            allocation.size, address
        );

        Ok(())
    }

    /// Réalloue la mémoire avec nouvelle taille
    pub fn reallocate(&self, address: usize, new_size: usize) -> WasmResult<usize> {
        let mut allocations = self.allocations.lock().unwrap();
        
        // Trouver l'allocation existante
        let index = allocations.iter()
            .position(|alloc| alloc.address == address)
            .ok_or_else(|| WasmHostError::allocation(format!("Adresse invalide: 0x{:x}", address)))?;

        let old_allocation = &allocations[index];
        
        // Si la nouvelle taille est la même, retourner l'adresse actuelle
        let aligned_new_size = (new_size + 7) & !7;
        if aligned_new_size == old_allocation.size {
            return Ok(address);
        }

        // Vérifier la limite
        let current = self.total_allocated.load(Ordering::Relaxed);
        let size_diff = aligned_new_size as isize - old_allocation.size as isize;
        
        if current as isize + size_diff > self.max_limit as isize {
            return Err(WasmHostError::allocation(format!(
                "Impossible de réallouer: limite mémoire dépassée"
            )));
        }

        // Désallouer l'ancienne allocation
        let allocation = allocations.remove(index);
        self.total_allocated.fetch_sub(allocation.size, Ordering::Relaxed);

        // Allouer la nouvelle taille
        drop(allocations); // Release lock avant réallocation
        
        let new_address = self.allocate(
            aligned_new_size,
            allocation.allocation_type.clone(),
            allocation.owner,
        )?;

        info!(
            "🔄 Mémoire réallouée: {} bytes @ 0x{:x} → {} bytes @ 0x{:x}",
            allocation.size, address, aligned_new_size, new_address
        );

        Ok(new_address)
    }

    /// Alloue une chaîne de caractères
    pub fn allocate_string(&self, text: &str, owner: Option<String>) -> WasmResult<usize> {
        let size = text.len() + 1; // +1 pour null terminator
        let address = self.allocate(size, MemoryType::String, owner)?;
        
        // TODO: copier la chaîne en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(address)
    }

    /// Alloue un tableau de flottants
    pub fn allocate_float_array(&self, data: &[f32], owner: Option<String>) -> WasmResult<usize> {
        let size = data.len() * std::mem::size_of::<f32>();
        let address = self.allocate(size, MemoryType::FloatArray, owner)?;
        
        // TODO: copier les données en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(address)
    }

    /// Alloue un tableau d'entiers
    pub fn allocate_integer_array(&self, data: &[i32], owner: Option<String>) -> WasmResult<usize> {
        let size = data.len() * std::mem::size_of::<i32>();
        let address = self.allocate(size, MemoryType::IntegerArray, owner)?;
        
        // TODO: copier les données en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(address)
    }

    /// Alloue pour JSON sérialisé
    pub fn allocate_json(&self, json: &serde_json::Value, owner: Option<String>) -> WasmResult<usize> {
        let json_str = serde_json::to_string(json)
            .map_err(|e| WasmHostError::allocation(format!("Sérialisation JSON échouée: {}", e)))?;
        
        let size = json_str.len() + 1;
        let address = self.allocate(size, MemoryType::Json, owner)?;
        
        // TODO: copier le JSON en mémoire Wasm
        // Pour l'instant, simulation
        
        Ok(address)
    }

    /// Lit une chaîne depuis la mémoire
    pub fn read_string(&self, address: usize, max_length: Option<usize>) -> WasmResult<String> {
        let allocation = self.find_allocation(address)?;
        
        if allocation.allocation_type != MemoryType::String {
            return Err(WasmHostError::memory("L'adresse ne contient pas une chaîne"));
        }

        let max_len = max_length.unwrap_or(allocation.size);
        
        // TODO: lire la chaîne depuis mémoire Wasm
        // Pour l'instant, retourne une chaîne factice
        Ok(format!("chaîne @ 0x{:x}", address))
    }

    /// Lit un tableau de flottants depuis la mémoire
    pub fn read_float_array(&self, address: usize) -> WasmResult<Vec<f32>> {
        let allocation = self.find_allocation(address)?;
        
        if allocation.allocation_type != MemoryType::FloatArray {
            return Err(WasmHostError::memory("L'adresse ne contient pas un tableau de flottants"));
        }

        let count = allocation.size / std::mem::size_of::<f32>();
        
        // TODO: lire le tableau depuis mémoire Wasm
        // Pour l'instant, retourne un tableau factice
        Ok(vec![0.1; count])
    }

    /// Lit un tableau d'entiers depuis la mémoire
    pub fn read_integer_array(&self, address: usize) -> WasmResult<Vec<i32>> {
        let allocation = self.find_allocation(address)?;
        
        if allocation.allocation_type != MemoryType::IntegerArray {
            return Err(WasmHostError::memory("L'adresse ne contient pas un tableau d'entiers"));
        }

        let count = allocation.size / std::mem::size_of::<i32>();
        
        // TODO: lire le tableau depuis mémoire Wasm
        // Pour l'instant, retourne un tableau factice
        Ok(vec![1; count])
    }

    /// Lit du JSON depuis la mémoire
    pub fn read_json(&self, address: usize) -> WasmResult<serde_json::Value> {
        let allocation = self.find_allocation(address)?;
        
        if allocation.allocation_type != MemoryType::Json {
            return Err(WasmHostError::memory("L'adresse ne contient pas du JSON"));
        }

        // TODO: lire le JSON depuis mémoire Wasm
        // Pour l'instant, retourne un JSON factice
        Ok(serde_json::json!({
            "address": format!("0x{:x}", address),
            "size": allocation.size
        }))
    }

    /// Trouve une allocation par adresse
    fn find_allocation(&self, address: usize) -> WasmResult<MemoryAllocation> {
        let allocations = self.allocations.lock().unwrap();
        
        allocations.iter()
            .find(|alloc| alloc.address == address)
            .cloned()
            .ok_or_else(|| WasmHostError::memory(format!("Allocation non trouvée: 0x{:x}", address)))
    }

    /// Retourne la mémoire totale allouée
    pub fn total_allocated(&self) -> usize {
        self.total_allocated.load(Ordering::Relaxed)
    }

    /// Retourne la mémoire disponible
    pub fn available_memory(&self) -> usize {
        self.max_limit - self.total_allocated.load(Ordering::Relaxed)
    }

    /// Retourne le nombre d'allocations actives
    pub fn allocation_count(&self) -> usize {
        self.allocations.lock().unwrap().len()
    }

    /// Liste toutes les allocations actives
    pub fn list_allocations(&self) -> Vec<MemoryAllocation> {
        self.allocations.lock().unwrap().clone()
    }

    /// Nettoie les allocations anciennes (optionnel)
    pub fn cleanup_old_allocations(&self, max_age_seconds: u64) -> WasmResult<usize> {
        let mut allocations = self.allocations.lock().unwrap();
        let cutoff = chrono::Utc::now() - chrono::Duration::seconds(max_age_seconds as i64);
        
        let initial_count = allocations.len();
        let mut freed_bytes = 0;
        
        allocations.retain(|alloc| {
            if alloc.created_at < cutoff {
                freed_bytes += alloc.size;
                false // Supprimer
            } else {
                true // Garder
            }
        });

        self.total_allocated.fetch_sub(freed_bytes, Ordering::Relaxed);
        
        let removed_count = initial_count - allocations.len();
        
        if removed_count > 0 {
            info!(
                "🧹 Nettoyage mémoire: {} allocations supprimées ({} MB libérés)",
                removed_count,
                freed_bytes / 1024 / 1024
            );
        }

        Ok(removed_count)
    }

    /// Statistiques détaillées
    pub fn stats(&self) -> MemoryStats {
        let allocations = self.allocations.lock().unwrap();
        
        let mut stats_by_type = std::collections::HashMap::new();
        let mut total_by_type = std::collections::HashMap::new();
        
        for alloc in allocations.iter() {
            let count = stats_by_type.entry(alloc.allocation_type.clone()).or_insert(0);
            *count += 1;
            
            let total = total_by_type.entry(alloc.allocation_type.clone()).or_insert(0);
            *total += alloc.size;
        }

        MemoryStats {
            total_allocated: self.total_allocated.load(Ordering::Relaxed),
            max_limit: self.max_limit,
            allocation_count: allocations.len(),
            stats_by_type,
            total_by_type,
        }
    }
}

/// Statistiques mémoire détaillées
#[derive(Debug, Clone)]
pub struct MemoryStats {
    pub total_allocated: usize,
    pub max_limit: usize,
    pub allocation_count: usize,
    pub stats_by_type: std::collections::HashMap<MemoryType, usize>,
    pub total_by_type: std::collections::HashMap<MemoryType, usize>,
}

impl MemoryStats {
    /// Retourne le pourcentage d'utilisation
    pub fn usage_percentage(&self) -> f32 {
        (self.total_allocated as f32 / self.max_limit as f32) * 100.0
    }

    /// Formate les tailles en MB
    pub fn formatted_usage(&self) -> String {
        format!(
            "{} MB / {} MB ({:.1}%)",
            self.total_allocated / 1024 / 1024,
            self.max_limit / 1024 / 1024,
            self.usage_percentage()
        )
    }
}
