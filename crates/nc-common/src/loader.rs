use crate::format::{AicHeader, TensorEntry, AIC_HEADER_SIZE};
use std::fs::File;
use std::path::Path;
use memmap2::{Mmap, MmapOptions};
use anyhow::{Result, anyhow, Context};

/// Backend de chargement haute performance utilisant Memory-Mapping (Niveau 2026).
/// Supporte le format AIC V3 (Index en fin de fichier).
pub struct MmapBackend {
    mmap: Mmap,
    header: AicHeader,
    index: Vec<TensorEntry>,
    name_to_idx: std::collections::HashMap<String, usize>,
}

impl MmapBackend {
    /// Ouvre un fichier AIC V3 et projette son contenu en mémoire.
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self> {
        let file = File::open(path.as_ref())
            .with_context(|| format!("Impossible d'ouvrir le modèle: {:?}", path.as_ref()))?;
        let metadata = file.metadata()?;
        let file_size = metadata.len();

        let mmap = unsafe { MmapOptions::new().map(&file)? };

        // 1. Parser le Header (160 octets en V3)
        if file_size < AIC_HEADER_SIZE as u64 {
            anyhow::bail!("Fichier trop court pour un header AIC");
        }
        let header_bytes = &mmap[0..AIC_HEADER_SIZE as usize];
        let header: AicHeader = *bytemuck::from_bytes(header_bytes);
        if !AicHeader::validate_magic(&header.magic) {
            anyhow::bail!("Magic number invalide");
        }
        // header.validate_header_crc32()?; // TODO: restaurer si CRC32 dispo dans nc-common

        // 2. Charger l'Index (Table of Contents)
        let index_offset = header.index_offset as usize;
        let tensor_count = header.tensor_count as usize;
        let index_size = tensor_count * std::mem::size_of::<TensorEntry>();

        if index_offset + index_size > mmap.len() {
            anyhow::bail!("Index hors limites (ToC corrompue)");
        }

        let index_bytes = &mmap[index_offset..index_offset + index_size];
        let index: Vec<TensorEntry> = bytemuck::cast_slice(index_bytes).to_vec();

        // 3. Charger le String Pool pour mapper les noms aux entrées
        let strings_offset = header.strings_offset as usize;
        let mut name_to_idx = std::collections::HashMap::with_capacity(tensor_count);

        for (i, entry) in index.iter().enumerate() {
            let name_start = strings_offset + entry.name_offset as usize;
            let name_end = name_start + entry.name_len() as usize;
            if name_end > mmap.len() {
                anyhow::bail!("Nom de tenseur hors limites à l'index {}", i);
            }
            let name = std::str::from_utf8(&mmap[name_start..name_end])
                .map_err(|_| anyhow!("Nom de tenseur non UTF-8 à l'index {}", i))?;
            name_to_idx.insert(name.to_string(), i);
        }

        Ok(Self { mmap, header, index, name_to_idx })
    }

    /// Récupère la tranche de données brute pour un tenseur donné.
    pub fn get_tensor_data(&self, name: &str) -> Option<&[u8]> {
        let entry = self.get_tensor_entry(name)?;
        let start = entry.offset as usize;
        let end = start + entry.size as usize;
        if end > self.mmap.len() {
            return None;
        }
        Some(&self.mmap[start..end])
    }

    /// Récupère l'entrée d'index pour un tenseur.
    pub fn get_tensor_entry(&self, name: &str) -> Option<&TensorEntry> {
        let idx = *self.name_to_idx.get(name)?;
        Some(&self.index[idx])
    }

    /// Récupère une zone mémoire arbitraire par offset et taille.
    pub fn get_slice(&self, offset: u64, size: u64) -> Option<&[u8]> {
        let start = offset as usize;
        let end = (offset + size) as usize;
        if end > self.mmap.len() {
            return None;
        }
        Some(&self.mmap[start..end])
    }

    pub fn header(&self) -> &AicHeader { &self.header }
    pub fn tensor_names(&self) -> impl Iterator<Item = &String> { self.name_to_idx.keys() }
    pub fn tensor_count(&self) -> usize { self.index.len() }
}
