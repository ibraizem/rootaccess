use crate::error::{ConvertError, ConvertResult};
use crate::gguf::{GgufFile, GgmlType};
use super::traits::ModelReader;
use std::path::Path;
use half::f16;
use bytemuck;

/// Lecteur haute performance pour le format GGUF.
/// Utilise `GgufFile` pour le parsing et implémente la déquantification native vers FP32.
pub struct GgufReader {
    file: GgufFile,
}

impl GgufReader {
    /// Ouvre un fichier GGUF et prépare l'accès via mmap.
    pub fn from_path(path: &Path) -> ConvertResult<Self> {
        let file = GgufFile::load(path)
            .map_err(|e| ConvertError::Internal(format!("Erreur lors du chargement GGUF : {}", e)))?;

        Ok(Self { file })
    }
}

impl ModelReader for GgufReader {
    fn tensor_names(&self) -> ConvertResult<Vec<String>> {
        Ok(self.file.tensors.iter().map(|t| t.name.clone()).collect())
    }

    fn tensor_shape(&self, name: &str) -> ConvertResult<Vec<u64>> {
        let tensor = self.file.tensors.iter().find(|t| t.name == name)
            .ok_or_else(|| ConvertError::Internal(format!("Tenseur {} introuvable dans le GGUF", name)))?;
        
        // SOTA LFM 2.5 Fix: Détection des dimensions physiques vs logiques
        // Si le produit des dimensions x block_size correspond à la taille des données, c'est que dims est en blocs.
        let mut dims = tensor.dimensions.clone();
        let (block_size, type_size) = match tensor.ggml_type {
            GgmlType::Q4_0 => (32, 18),
            GgmlType::Q8_0 => (32, 34),
            _ => (1, 1),
        };
        
        if block_size > 1 {
            let elements_from_dims: u64 = dims.iter().product();
            let raw_data_len = self.file.get_tensor_data(tensor).map(|d| d.len()).unwrap_or(0);
            
            // Si dims est en blocs, raw_data_len / type_size == elements_from_dims
            // Mais le nombre d'éléments réels devrait être elements_from_dims * block_size
            if (elements_from_dims as usize * type_size / block_size) == raw_data_len {
                log::warn!("Correction automatique des dimensions GGUF (Blocs -> Éléments) pour {}", name);
                if !dims.is_empty() { dims[0] *= block_size as u64; }
            }
        }

        Ok(dims)
    }

    fn load_tensor_f32(&self, name: &str) -> ConvertResult<Vec<f32>> {
        let tensor = self.file.tensors.iter().find(|t| t.name == name)
            .ok_or_else(|| ConvertError::Internal(format!("Tenseur {} introuvable", name)))?;

        let raw_data = self.file.get_tensor_data(tensor)
            .map_err(|e| ConvertError::Internal(format!("Erreur d'accès aux données GGUF : {}", e)))?;

        let n_elements = tensor.dimensions.iter().product::<u64>() as usize;
        let mut f32_data = Vec::with_capacity(n_elements);

        match tensor.ggml_type {
            GgmlType::F32 => {
                let data: &[f32] = bytemuck::cast_slice(raw_data);
                f32_data.extend_from_slice(data);
            },
            GgmlType::F16 => {
                let data: &[f16] = bytemuck::cast_slice(raw_data);
                f32_data.extend(data.iter().map(|x| x.to_f32()));
            },
            GgmlType::Q8_0 => {
                // Déquantification Q8_0 (Blocks de 32)
                // Chaque bloc = 1 f16 (scale) + 32 i8 (quants) = 34 bytes
                let block_size = 32;
                let n_blocks = n_elements / block_size;
                
                for i in 0..n_blocks {
                    let block_ptr = i * 34;
                    let scale_bytes: [u8; 2] = [raw_data[block_ptr], raw_data[block_ptr + 1]];
                    let d = f16::from_le_bytes(scale_bytes).to_f32();
                    
                    for j in 0..block_size {
                        let q = raw_data[block_ptr + 2 + j] as i8;
                        f32_data.push(d * (q as f32));
                    }
                }
            },
            GgmlType::Q4_0 => {
                // Déquantification Q4_0 (Blocks de 32)
                // Chaque bloc = 1 f16 (scale) + 16 bytes (32 quants de 4-bit) = 18 bytes
                let block_size = 32;
                let n_blocks = n_elements / block_size;
                
                for i in 0..n_blocks {
                    let block_ptr = i * 18;
                    let scale_bytes: [u8; 2] = [raw_data[block_ptr], raw_data[block_ptr + 1]];
                    let d = f16::from_le_bytes(scale_bytes).to_f32();
                    
                    for j in 0..16 {
                        let val = raw_data[block_ptr + 2 + j];
                        // Low nibble
                        let q0 = (val & 0x0F) as i8 - 8;
                        // High nibble
                        let q1 = (val >> 4) as i8 - 8;
                        
                        f32_data.push(d * (q0 as f32));
                        f32_data.push(d * (q1 as f32));
                    }
                }
            },
            _ => return Err(ConvertError::UnsupportedFormat {
                format: format!("Déquantification native GGUF non implémentée pour {:?}", tensor.ggml_type),
            }),
        }

        Ok(f32_data)
    }

    fn load_tensor_f16(&self, name: &str) -> ConvertResult<Vec<f32>> {
        self.load_tensor_f32(name)
    }

    fn get_metadata(&self) -> ConvertResult<serde_json::Value> {
        let mut map = serde_json::Map::new();
        for (k, v) in &self.file.metadata {
            map.insert(k.clone(), gguf_val_to_json(v));
        }
        Ok(serde_json::Value::Object(map))
    }
}

fn gguf_val_to_json(v: &crate::gguf::GgufMetadataValue) -> serde_json::Value {
    use crate::gguf::GgufMetadataValue::*;
    match v {
        Uint8(x) => (*x as u64).into(),
        Int8(x) => (*x as i64).into(),
        Uint16(x) => (*x as u64).into(),
        Int16(x) => (*x as i64).into(),
        Uint32(x) => (*x as u64).into(),
        Int32(x) => (*x as i64).into(),
        Float32(x) => (*x as f64).into(),
        Bool(x) => (*x).into(),
        String(x) => x.clone().into(),
        Array(arr) => serde_json::Value::Array(arr.iter().map(gguf_val_to_json).collect()),
        Uint64(x) => (*x).into(),
        Int64(x) => (*x).into(),
        Float64(x) => (*x).into(),
    }
}
