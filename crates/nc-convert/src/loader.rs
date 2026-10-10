use crate::format::{AicHeader, TensorEntry, AIC_MAGIC};
use anyhow::{anyhow, Result, Context};
use memmap2::Mmap;
use bytemuck::cast_slice;
use std::fs::File;
use std::str;
use std::path::Path;

/// Chargeur AIC spécifique au processus de conversion.
/// Permet de vérifier instantanément un fichier AIC généré (Zero-Copy).
pub struct AicLoader {
    /// Projection mémoire du fichier.
    mmap: Mmap,
    /// En-tête du fichier AIC.
    pub header: AicHeader,
    /// Index (Table of Contents) des tenseurs.
    pub index: Vec<TensorEntry>,
}

impl AicLoader {
    /// Ouvre et valide un fichier AIC pour inspection.
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self> {
        let file = File::open(&path).with_context(|| format!("Impossible d'ouvrir le fichier AIC : {:?}", path.as_ref()))?;
        
        // SAFETY: mmap est utilisé ici pour la lecture seule des données converties.
        let mmap = unsafe { Mmap::map(&file)? };

        // 1. Chargement et validation de l'en-tête
        let header = Self::load_header(&mmap)?;

        // 2. Chargement de l'index des tenseurs (ToC)
        let index_slice = Self::load_index_slice(&mmap, &header)?;
        let index = index_slice.to_vec();

        Ok(Self {
            mmap,
            header,
            index,
        })
    }

    /// Résout le nom d'un tenseur depuis le pool de chaînes de caractères.
    pub fn get_tensor_name(&self, entry: &TensorEntry) -> Result<&str> {
        let pool_start = self.header.strings_offset as usize;
        let start = pool_start + entry.name_offset as usize;
        let end = start + entry.name_len() as usize;

        if end > self.mmap.len() {
            return Err(anyhow!("Débordement du pool de chaînes AIC : {} > {}", end, self.mmap.len()));
        }

        let bytes = &self.mmap[start..end];
        str::from_utf8(bytes).map_err(|e| anyhow!("UTF-8 invalide dans le nom du tenseur : {}", e))
    }

    /// Récupère l'accès direct (Zero-Copy) aux données d'un tenseur.
    pub fn get_tensor_data(&self, entry: &TensorEntry) -> Result<&[u8]> {
        let start = self.header.data_offset as usize + entry.offset as usize;
        let end = start + entry.size as usize;

        if end > self.mmap.len() {
            return Err(anyhow!("Débordement des données du tenseur AIC : {} > {}", end, self.mmap.len()));
        }

        Ok(&self.mmap[start..end])
    }

    // --- Fonctions utilitaires internes ---

    fn load_header(mmap: &Mmap) -> Result<AicHeader> {
        if mmap.len() < std::mem::size_of::<AicHeader>() {
            return Err(anyhow!("Fichier AIC trop petit pour contenir un en-tête"));
        }
        
        let src = &mmap[0..std::mem::size_of::<AicHeader>()];
        let header: &AicHeader = bytemuck::from_bytes(src);

        if header.magic != AIC_MAGIC {
            return Err(anyhow!("Magic Number AIC invalide : {:x} (Attendu {:x})", header.magic, AIC_MAGIC));
        }

        Ok(*header)
    }

    fn load_index_slice<'a>(mmap: &'a Mmap, header: &AicHeader) -> Result<&'a [TensorEntry]> {
        // La TOC commence immédiatement après le header (128 octets)
        let start = 128;
        let count = header.tensor_count as usize;
        let entry_size = std::mem::size_of::<TensorEntry>();
        let table_size = count * entry_size;

        if mmap.len() < start + table_size {
            return Err(anyhow!("Index AIC tronqué ou incomplet"));
        }

        let bytes = &mmap[start..start + table_size];
        Ok(cast_slice(bytes))
    }
}
