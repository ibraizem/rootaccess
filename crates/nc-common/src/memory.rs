//! # Gestionnaire de Mémoire KV-Cache (PagedAttention — Zero-Framework)
//! (Niveau 2026 — Architecture de Production)

use std::collections::HashMap;
use std::sync::Arc;
use parking_lot::RwLock;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;
use anyhow::{Result, anyhow};
use once_cell::sync::Lazy;

/// Nombre de tokens par bloc physique (Niveau 2026).
pub const BLOCK_SIZE: usize = 64;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum MemoryPressure { Low = 0, Medium = 1, High = 2, Critical = 3 }

pub struct FlatBlockStore {
    pub k_data: Box<[f32]>,
    pub v_data: Box<[f32]>,
    pub num_blocks: usize,
    pub block_stride: usize,
}

impl FlatBlockStore {
    pub fn new(num_blocks: usize, heads: usize, dim: usize) -> Self {
        let block_stride = BLOCK_SIZE * heads * dim;
        let total_elements = num_blocks * block_stride;
        let k_data = vec![0.0f32; total_elements].into_boxed_slice();
        let v_data = vec![0.0f32; total_elements].into_boxed_slice();
        Self { k_data, v_data, num_blocks, block_stride }
    }
    #[inline] pub fn get_kv_mut(&mut self, block_id: usize) -> (&mut [f32], &mut [f32]) {
        let start = block_id * self.block_stride;
        let end = (block_id + 1) * self.block_stride;
        (&mut self.k_data[start..end], &mut self.v_data[start..end])
    }
}

pub struct BlockAllocator {
    pub store: FlatBlockStore,
    pub free_ids: Vec<usize>,
    pub ref_counts: Vec<AtomicUsize>,
}

impl BlockAllocator {
    pub fn new(num_blocks: usize, heads: usize, dim: usize) -> Self {
        let store = FlatBlockStore::new(num_blocks, heads, dim);
        let mut free_ids = Vec::with_capacity(num_blocks);
        let mut ref_counts = Vec::with_capacity(num_blocks);
        for i in (0..num_blocks).rev() {
            free_ids.push(i);
            ref_counts.push(AtomicUsize::new(0));
        }
        Self { store, free_ids, ref_counts }
    }
    #[inline] pub fn allocate(&mut self) -> Option<usize> { self.free_ids.pop().inspect(|&id| { self.ref_counts[id].fetch_add(1, Ordering::Relaxed); }) }
    #[inline] pub fn free(&mut self, block_id: usize) { let prev = self.ref_counts[block_id].fetch_sub(1, Ordering::Relaxed); if prev == 1 { self.free_ids.push(block_id); } }
    #[inline] pub fn usage_percent(&self) -> f32 { if self.store.num_blocks == 0 { return 0.0; } (self.store.num_blocks - self.free_ids.len()) as f32 / self.store.num_blocks as f32 * 100.0 }
}

/// Table de blocs physiques d'une séquence en cours d'inférence.
///
/// Architecture duale intentionnelle :
/// - `physical_ids` : blocs préalloués uniformément pour le slot_mapping du
///   scheduler (compatibilité vLLM/TGI). Populés par `ensure_slots`.
/// - `layer_blocks`  : blocs KV alloués dynamiquement **par couche d'attention**
///   et écrits lors du forward pass via `append_kv`. Nécessaire pour les
///   modèles hybrides (LFM 2.5, LNN) où seulement certaines couches ont un
///   KV-cache (les couches LIV/SSM utilisent `ssm_states` à la place).
#[derive(Debug, Clone)]
pub struct BlockTable {
    /// Blocs pré-alloués : un bloc pour chaque tranche de BLOCK_SIZE tokens.
    /// Partagés entre toutes les couches — utilisés pour le slot_mapping uniquement.
    pub physical_ids: Vec<usize>,
    /// Blocs KV effectivement écrits, indexés par couche d'attention.
    /// Chaque couche possède sa propre liste de blocs physiques distincts.
    pub layer_blocks: HashMap<usize, Vec<usize>>,
    /// Longueur de contexte courante par couche (nombre de tokens écrits).
    pub layer_context_lens: HashMap<usize, usize>,
    pub last_accessed: Instant,
    /// États persistants O(1) pour les couches SSM/LIV (LFM 2.5 / LNN).
    /// La clé est l'index de couche, la valeur est le vecteur d'état brut.
    pub ssm_states: HashMap<usize, Vec<f32>>,
}

impl BlockTable {
    pub fn new() -> Self {
        Self {
            physical_ids: Vec::new(),
            layer_blocks: HashMap::new(),
            layer_context_lens: HashMap::new(),
            last_accessed: Instant::now(),
            ssm_states: HashMap::new(),
        }
    }

    /// Longueur de contexte pour une couche d'attention donnée.
    pub fn context_len(&self, layer_idx: usize) -> usize {
        *self.layer_context_lens.get(&layer_idx).unwrap_or(&0)
    }

    /// Longueur de contexte maximale sur toutes les couches (pour le scheduler).
    pub fn max_context_len(&self) -> usize {
        self.layer_context_lens.values().copied().max().unwrap_or(0)
    }
}

pub struct BlockManager {
    allocator: Arc<RwLock<BlockAllocator>>,
    tables: HashMap<u64, BlockTable>,
    inactive_sequences: std::collections::HashSet<u64>,
    pub heads: usize,
    pub dim: usize,
}

impl BlockManager {
    pub fn new(num_blocks: usize, heads: usize, dim: usize) -> Self {
        let allocator = BlockAllocator::new(num_blocks, heads, dim);
        Self {
            allocator: Arc::new(RwLock::new(allocator)),
            tables: HashMap::new(),
            inactive_sequences: std::collections::HashSet::new(),
            heads,
            dim,
        }
    }

    pub fn init_sequence(&mut self, seq_id: u64) { self.tables.insert(seq_id, BlockTable::new()); }
    pub fn allocate_sequence(&mut self, seq_id: u64) { self.init_sequence(seq_id); }
    pub fn mark_active(&mut self, seq_id: u64) { self.inactive_sequences.remove(&seq_id); if let Some(t) = self.tables.get_mut(&seq_id) { t.last_accessed = Instant::now(); } }
    pub fn mark_inactive(&mut self, seq_id: u64) { self.inactive_sequences.insert(seq_id); }

    pub fn append_kv(&mut self, seq_id: u64, layer_idx: usize, k: &[f32], v: &[f32]) -> Result<()> {
        let stride = k.len();
        let mut alloc = self.allocator.write();
        let table = self.tables.get_mut(&seq_id).ok_or_else(|| anyhow!("Seq {} missing", seq_id))?;
        
        let blocks = table.layer_blocks.entry(layer_idx).or_insert_with(Vec::new);
        let context_len = table.layer_context_lens.entry(layer_idx).or_insert(0);

        if blocks.is_empty() || (*context_len % BLOCK_SIZE == 0 && *context_len > 0) {
            let id = alloc.allocate().ok_or_else(|| anyhow!("KV-cache OOM"))?;
            blocks.push(id);
        }

        let block_id = *blocks.last().unwrap();
        let (k_dest, v_dest) = alloc.store.get_kv_mut(block_id);
        let start = *context_len % BLOCK_SIZE;
        let dst_off = start * stride;
        
        k_dest[dst_off..dst_off + stride].copy_from_slice(k);
        v_dest[dst_off..dst_off + stride].copy_from_slice(v);
        
        *context_len += 1;
        Ok(())
    }

    pub fn bulk_append_raw(&mut self, seq_id: u64, layer_idx: usize, k: &[f32], v: &[f32], token_stride: usize) -> Result<()> {
        let num_tokens = k.len() / token_stride;
        let mut alloc = self.allocator.write();
        let table = self.tables.get_mut(&seq_id).ok_or_else(|| anyhow!("Seq {} missing", seq_id))?;
        
        let blocks = table.layer_blocks.entry(layer_idx).or_insert_with(Vec::new);
        let context_len = table.layer_context_lens.entry(layer_idx).or_insert(0);

        let mut written = 0;
        while written < num_tokens {
            if blocks.is_empty() || (*context_len % BLOCK_SIZE == 0 && *context_len > 0) {
                let id = alloc.allocate().ok_or_else(|| anyhow!("KV-cache OOM"))?;
                blocks.push(id);
            }
            let block_id = *blocks.last().unwrap();
            let (k_dest, v_dest) = alloc.store.get_kv_mut(block_id);
            let start = *context_len % BLOCK_SIZE;
            let count = std::cmp::min(BLOCK_SIZE - start, num_tokens - written);
            let dst_off = start * token_stride;
            let src_off = written * token_stride;
            let len = count * token_stride;
            k_dest[dst_off..dst_off + len].copy_from_slice(&k[src_off..src_off + len]);
            v_dest[dst_off..dst_off + len].copy_from_slice(&v[src_off..src_off + len]);
            written += count;
            *context_len += count;
        }
        Ok(())
    }

    pub fn get_attention_inputs(&self, seq_id: u64, layer_idx: usize) -> Result<(&[usize], usize)> {
        let table = self.tables.get(&seq_id).ok_or_else(|| anyhow!("Seq {} missing", seq_id))?;
        let blocks = table.layer_blocks.get(&layer_idx).map(|v| v.as_slice()).unwrap_or(&[]);
        let context_len = *table.layer_context_lens.get(&layer_idx).unwrap_or(&0);
        Ok((blocks, context_len))
    }

    pub fn has_sequence(&self, seq_id: u64) -> bool { self.tables.contains_key(&seq_id) }
    pub fn get_table(&self, seq_id: u64) -> Option<&BlockTable> { self.tables.get(&seq_id) }

    /// Garantit que les blocs physiques nécessaires pour `num_tokens` sont alloués (Niveau 2026).
    /// À appeler impérativement AVANT la phase de prefill pour éviter les out-of-bounds.
    pub fn ensure_slots(&mut self, seq_id: u64, num_tokens: usize) -> Result<()> {
        let mut alloc = self.allocator.write();
        let table = self.tables.get_mut(&seq_id).ok_or_else(|| anyhow!("Seq {} missing", seq_id))?;
        
        let blocks_needed = num_tokens.div_ceil(BLOCK_SIZE);
        while table.physical_ids.len() < blocks_needed {
            let id = alloc.allocate().ok_or_else(|| anyhow!("KV-cache OOM lors de l'allocation préemptive"))?;
            table.physical_ids.push(id);
        }
        Ok(())
    }

    pub fn bulk_append_with_slots(&mut self, seq_id: u64, layer_idx: usize, k: &[f32], v: &[f32], _slots: &[usize], stride: usize) -> Result<()> { 
        self.bulk_append_raw(seq_id, layer_idx, k, v, stride) 
    }

    pub fn get_ssm_state_mut(&mut self, seq_id: u64, layer_idx: usize, dim: usize) -> &mut [f32] {
        let table = self.tables.entry(seq_id).or_insert_with(BlockTable::new);
        table.ssm_states.entry(layer_idx).or_insert_with(|| vec![0.0f32; dim]).as_mut_slice()
    }

    /// Longueur de contexte courante pour une séquence et une couche données.
    /// Utilisé par les modèles lors de la phase decode pour connaître `pos`.
    pub fn context_len(&self, seq_id: u64, layer_idx: usize) -> usize {
        self.tables.get(&seq_id)
            .map(|t| t.context_len(layer_idx))
            .unwrap_or(0)
    }

    pub fn can_allocate(&self, num_tokens: usize) -> bool {
        let alloc = self.allocator.read();
        let free_tokens = alloc.free_ids.len() * BLOCK_SIZE;
        free_tokens >= num_tokens
    }

    pub fn memory_pressure(&self) -> MemoryPressure {
        let usage = self.usage_percent();
        if usage > 95.0 { MemoryPressure::Critical }
        else if usage > 85.0 { MemoryPressure::High }
        else if usage > 60.0 { MemoryPressure::Medium }
        else { MemoryPressure::Low }
    }

    pub fn num_free_blocks(&self) -> usize { self.allocator.read().free_ids.len() }
    pub fn select_lru_inactive(&mut self) -> Option<u64> { self.inactive_sequences.iter().next().cloned() }
    pub fn evict_inactive(&mut self) {
        let seqs_to_remove: Vec<u64> = self.inactive_sequences.iter().cloned().collect();
        for seq_id in seqs_to_remove { let _ = self.release_sequence(seq_id); }
    }

    pub fn get_block_count(&self) -> usize { self.allocator.read().store.num_blocks }
    pub fn get_physical_store_ptrs(&self) -> (*const f32, *const f32) {
        let alloc = self.allocator.read();
        (alloc.store.k_data.as_ptr(), alloc.store.v_data.as_ptr())
    }

    pub fn reset(&mut self) -> Result<()> {
        let mut alloc = self.allocator.write();
        self.tables.clear();
        self.inactive_sequences.clear();
        let num = alloc.store.num_blocks;
        alloc.free_ids.clear();
        for i in (0..num).rev() { 
            alloc.free_ids.push(i); 
            alloc.ref_counts[i].store(0, Ordering::Relaxed);
        }
        Ok(())
    }

    pub fn usage_percent(&self) -> f32 { self.allocator.read().usage_percent() }
    pub fn release_sequence(&mut self, seq_id: u64) -> Result<()> {
        if let Some(table) = self.tables.remove(&seq_id) {
            // Retire de l'ensemble des séquences inactives si elle s'y trouve.
            self.inactive_sequences.remove(&seq_id);
            let mut alloc = self.allocator.write();
            // Libère les blocs du slot_mapping scheduler (physical_ids).
            for &id in &table.physical_ids {
                alloc.free(id);
            }
            // Libère les blocs KV par couche (forward pass hybride LFM2.5 / LNN).
            // Ces blocs sont distincts des physical_ids — pas de double-free possible.
            for blocks in table.layer_blocks.values() {
                for &id in blocks {
                    alloc.free(id);
                }
            }
        }
        Ok(())
    }
}

// Support pour les services globaux (oom_guard, telemetry)
static GLOBAL_BLOCK_MANAGER: Lazy<RwLock<Option<BlockManager>>> = Lazy::new(|| RwLock::new(None));

pub fn set_global_block_manager(manager: BlockManager) {
    *GLOBAL_BLOCK_MANAGER.write() = Some(manager);
}

pub fn get_global_block_manager() -> Result<Arc<RwLock<BlockAllocator>>> {
    GLOBAL_BLOCK_MANAGER.read().as_ref()
        .map(|m| Arc::clone(&m.allocator))
        .ok_or_else(|| anyhow!("Global BlockManager not initialized"))
}
