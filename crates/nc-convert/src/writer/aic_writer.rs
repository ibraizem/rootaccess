use crate::error::{ConvertResult, ConvertError};
use nc_common::format::{AicHeader, TensorEntry, TensorType, AIC_HEADER_SIZE, ALIGNMENT};
use std::fs::File;
use std::io::{Write, Seek, SeekFrom, BufWriter};
use sha2::{Sha256, Digest};
use ed25519_dalek::{SigningKey, Signer};

/// Buffer statique pour le padding 64-octets (évite les allocations répétées)
const ZERO_PADDING: [u8; 64] = [0u8; 64];

/// Capacité du buffer d'écriture pour minimiser les syscalls (16 MB)
const WRITE_BUFFER_CAPACITY: usize = 16 * 1024 * 1024;

/// Générateur de fichiers AIC (AI Container) v3.
/// Layout V3 : [Header] [Padding] [Tensor Data] [String Pool] [Metadata] [ToC Index] [Signature]
pub struct AicWriter {
    writer: BufWriter<File>,
    header: AicHeader,
    
    // État interne
    current_offset: u64,
    tensor_entries: Vec<TensorEntry>,
    hasher: Sha256,
    
    // Pool de chaines de caractères
    string_pool: Vec<u8>,
}

impl AicWriter {
    /// Crée un nouvel écrivain AIC V3.
    /// Initialise le hachage incrémental et le writer bufferisé.
    pub fn create<P: AsRef<std::path::Path>>(path: P, expected_tensors: usize) -> ConvertResult<Self> {
        let file = File::create(path).map_err(ConvertError::Io)?;
        let writer = BufWriter::with_capacity(WRITE_BUFFER_CAPACITY, file);

        // En V3, on commence après le Header (160B), aligné sur 64B.
        let _data_start = (AIC_HEADER_SIZE as u64).div_ceil(ALIGNMENT as u64) * ALIGNMENT as u64;

        Ok(Self {
            writer,
            header: AicHeader::default(),
            current_offset: 0, // Sera mis à jour après l'écriture du header/padding
            tensor_entries: Vec::with_capacity(expected_tensors),
            hasher: Sha256::new(),
            string_pool: Vec::new(),
        })
    }

    /// Prépare le fichier en écrivant le header initial et le padding d'alignement.
    pub fn start(&mut self) -> ConvertResult<()> {
        let header_bytes = bytemuck::bytes_of(&self.header);
        self.writer.write_all(header_bytes).map_err(ConvertError::Io)?;
        self.hasher.update(header_bytes);
        self.current_offset = header_bytes.len() as u64;

        // Alignement initial pour les données
        let padding = self.calculate_padding(self.current_offset);
        if padding > 0 {
            self.writer.write_all(&ZERO_PADDING[..padding as usize]).map_err(ConvertError::Io)?;
            self.hasher.update(&ZERO_PADDING[..padding as usize]);
            self.current_offset += padding;
        }
        Ok(())
    }

    /// Ajoute un tenseur avec alignement strict de 64 octets et hachage incrémental.
    pub fn add_tensor(&mut self, name: &str, dims: &[u64], dtype: TensorType, data: &[u8], checksum: u32) -> ConvertResult<()> {
        // Alignement systématique avant chaque tenseur
        let padding = self.calculate_padding(self.current_offset);
        if padding > 0 {
            self.writer.write_all(&ZERO_PADDING[..padding as usize]).map_err(ConvertError::Io)?;
            self.hasher.update(&ZERO_PADDING[..padding as usize]);
            self.current_offset += padding;
        }

        let name_bytes = name.as_bytes();
        let name_offset = self.string_pool.len() as u64;
        self.string_pool.extend_from_slice(name_bytes);
        self.string_pool.push(0); // Null terminator

        // Calcul de la taille alignée (pour le mmap)
        let size_padded = (data.len() as u64).div_ceil(ALIGNMENT as u64) * ALIGNMENT as u64;

        let mut entry = TensorEntry::default();
        entry.offset = self.current_offset;
        entry.size = data.len() as u64;
        entry.size_padded = size_padded;
        entry.name_offset = name_offset;
        entry.set_name_len(name_bytes.len() as u16);
        entry.dtype = dtype as u16;
        entry.n_dims = dims.len() as u16;
        entry.checksum = checksum;

        for (i, &d) in dims.iter().enumerate().take(4) {
            entry.dims[i] = d as u32;
        }

        self.tensor_entries.push(entry);

        // Écriture et hachage
        self.writer.write_all(data).map_err(ConvertError::Io)?;
        self.hasher.update(data);
        self.current_offset += data.len() as u64;

        Ok(())
    }

    /// Injecte les paramètres topologiques (Hyperparamètres du transformer)
    /// directement dans l'en-tête binaire pour un mapping Zéro-Copie.
    pub fn set_topology(&mut self, config: &crate::models::ModelConfig) {
        self.header.hidden_size = config.hidden_size as u32;
        self.header.num_hidden_layers = config.num_hidden_layers as u32;
        self.header.num_attention_heads = config.num_attention_heads as u32;
        self.header.num_key_value_heads = config.num_key_value_heads as u32;
        self.header.vocab_size = config.vocab_size as u32;
        self.header.max_position_embeddings = config.max_position_embeddings as u32;
        self.header.intermediate_size = config.intermediate_size as u32;
        self.header.rms_norm_eps = config.rms_norm_eps as f32;
        self.header.rope_theta = config.rope_theta.unwrap_or(10000.0) as f32;
        
        // p-RoPE scale injection
        if let Some(ref scaling) = config.rope_scaling {
            if let Some(factor) = scaling.get("factor") {
                self.header.rope_scaling_factor = factor.as_f64().unwrap_or(1.0) as f32;
            }
        }
    }

    /// Auto-détecte les fonctionnalités architecturales (ex: Per-Layer Embeddings, MoE) d'après les tenseurs
    pub fn detect_features(&mut self, tensor_names: &[String]) {
        for name in tensor_names {
            if name.contains("ple.weight") || name.contains(".ple.") {
                self.header.set_flag(nc_common::format::FLAG_HAS_PLE);
            }
            if name.contains("conv1d.weight") || name.contains("conv_weights") || name.contains("mix_weights") || name.contains("lfm2_") {
                self.header.model_type = 1;
            }
        }
    }

    /// Finalise le fichier AIC V3.
    /// Écrit le pool de chaînes, les métadonnées, l'index (ToC) et la signature Ed25519.
    pub fn finalize(mut self, metadata: Option<&[u8]>, signing_key: Option<&SigningKey>) -> ConvertResult<()> {
        // 1. Écriture du String Pool (Aligné 64B)
        self.write_padding()?;
        let strings_start_offset = self.current_offset;
        self.writer.write_all(&self.string_pool).map_err(ConvertError::Io)?;
        self.hasher.update(&self.string_pool);
        self.current_offset += self.string_pool.len() as u64;

        // 2. Écriture des Métadonnées (Bincode AicMetadata) (Aligné 64B)
        let metadata_start_offset = if let Some(meta) = metadata {
            self.write_padding()?;
            let offset = self.current_offset;
            self.writer.write_all(meta).map_err(ConvertError::Io)?;
            self.hasher.update(meta);
            self.current_offset += meta.len() as u64;
            self.header.metadata_size = meta.len() as u64;
            offset
        } else {
            0
        };

        // 3. Écriture de la Table of Contents (Index) en fin de fichier (Aligné 64B)
        self.write_padding()?;
        let index_offset = self.current_offset;
        for entry in &self.tensor_entries {
            let entry_bytes = bytemuck::bytes_of(entry);
            self.writer.write_all(entry_bytes).map_err(ConvertError::Io)?;
            self.hasher.update(entry_bytes);
            self.current_offset += entry_bytes.len() as u64;
        }

        // 4. Finalisation du Header avec les offsets définitifs
        self.header.tensor_count = self.tensor_entries.len() as u32;
        self.header.index_offset = index_offset;
        self.header.metadata_offset = metadata_start_offset;
        self.header.strings_offset = strings_start_offset;
        self.header.data_offset = self.tensor_entries.first().map(|e| e.offset).unwrap_or(0);
        
        let final_hash = self.hasher.finalize();
        self.header.content_hash32 = u32::from_le_bytes([final_hash[0], final_hash[1], final_hash[2], final_hash[3]]);
        self.header.finalize_header();

        // 5. Signature Ed25519 (sur le hachage final)
        if let Some(key) = signing_key {
            let signature = key.sign(&final_hash);
            let sig_bytes = signature.to_bytes();
            self.writer.write_all(&sig_bytes).map_err(ConvertError::Io)?;
            self.header.signature_offset = self.current_offset;
            self.header.signature_size = sig_bytes.len() as u32;
            self.header.set_flag(nc_common::format::FLAG_SIGNATURE_REQUIRED);
        }

        // 6. Mise à jour du Header au début du fichier
        self.writer.flush().map_err(ConvertError::Io)?;
        let mut file = self.writer.into_inner().map_err(|e| ConvertError::Io(e.into_error()))?;
        file.seek(SeekFrom::Start(0)).map_err(ConvertError::Io)?;
        file.write_all(bytemuck::bytes_of(&self.header)).map_err(ConvertError::Io)?;

        Ok(())
    }

    #[inline]
    fn write_padding(&mut self) -> ConvertResult<()> {
        let padding = self.calculate_padding(self.current_offset);
        if padding > 0 {
            self.writer.write_all(&ZERO_PADDING[..padding as usize]).map_err(ConvertError::Io)?;
            self.hasher.update(&ZERO_PADDING[..padding as usize]);
            self.current_offset += padding;
        }
        Ok(())
    }

    #[inline]
    fn calculate_padding(&self, offset: u64) -> u64 {
        (ALIGNMENT as u64 - (offset % ALIGNMENT as u64)) % ALIGNMENT as u64
    }
}
