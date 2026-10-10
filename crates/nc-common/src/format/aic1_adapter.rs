//! Adaptateur pour le format AIC1 (legacy) vers AIC V3
//! 
//! Ce module permet de charger les anciens modèles AIC1 (magic: 0x31434941)
//! et de les convertir vers la structure AIC V3 attendue par le runtime.

use anyhow::{Result, anyhow};
use serde_json::Value;

/// Magic number pour AIC1 (legacy)
pub const AIC1_MAGIC: u32 = 0x31434941; // "AIC1" en little-endian

/// Adaptateur pour convertir les métadonnées AIC1 vers AIC V3
pub struct Aic1Adapter;

impl Aic1Adapter {
    /// Détecte si un fichier est au format AIC1
    pub fn is_aic1_magic(magic: u32) -> bool {
        magic == AIC1_MAGIC
    }

    /// Convertit les métadonnées AIC1 vers le format AIC V3
    pub fn convert_metadata(aic1_json: &str) -> Result<crate::format::AicMetadata> {
        let parsed: Value = serde_json::from_str(aic1_json)
            .map_err(|e| anyhow!("Erreur parsing JSON AIC1: {}", e))?;

        // Extraction des champs de base
        let name = parsed.get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("unknown")
            .to_string();

        let arch = parsed.get("arch")
            .and_then(|v| v.as_str())
            .unwrap_or("llama")
            .to_string();

        // Construction des métadonnées AIC V3
        let metadata = crate::format::AicMetadata {
            model_name: name,
            model_version: "1.0".to_string(),
            author: Some("NeuroOS Converter".to_string()),
            license: Some("MIT".to_string()),
            capabilities: None, // : Convertir depuis AIC1 si disponible
            quantization_contexts: Vec::new(),
            io_schemas: Vec::new(),
            expert_infos: Vec::new(),
            custom: serde_json::json!({
                "original_format": "aic1",
                "original_architecture": arch,
                "converted_at": std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_secs()
            }),
        };

        Ok(metadata)
    }

    /// Extrait les tenseurs depuis la structure AIC1
    pub fn extract_tensors(parsed: &Value) -> Result<Vec<(String, crate::format::TensorEntry)>> {
        let mut tensors = Vec::new();
        
        if let Some(tensors_obj) = parsed.get("tensors").and_then(|v| v.as_object()) {
            for (name, tensor_info) in tensors_obj {
                if let Some(tensor_obj) = tensor_info.as_object() {
                    let shape: Vec<u64> = tensor_obj.get("shape")
                        .and_then(|v| v.as_array())
                        .map(|arr| arr.iter().filter_map(|v| v.as_u64()).collect())
                        .unwrap_or_default();

                    let dtype_str = tensor_obj.get("dtype")
                        .and_then(|v| v.as_str())
                        .unwrap_or("f32");

                    let tensor_type = match dtype_str {
                        "f32" => crate::format::TensorType::F32,
                        "f16" => crate::format::TensorType::F16,
                        "q4_0" => crate::format::TensorType::Q40,
                        "q8_0" => crate::format::TensorType::Q80,
                        "q4_k" => crate::format::TensorType::Q4K,
                        "q6_k" => crate::format::TensorType::Q6K,
                        "bitnet158" => crate::format::TensorType::BitNet158,
                        _ => crate::format::TensorType::F32, // Fallback
                    };

                    let offset = tensor_obj.get("offset")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);

                    let size = tensor_obj.get("size")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);

                    let mut entry = crate::format::TensorEntry::default();
                    entry.offset = offset;
                    entry.size = size;
                    entry.dtype = tensor_type as u16;
                    entry.n_dims = shape.len() as u16;

                    for (i, &dim) in shape.iter().enumerate().take(4) {
                        entry.dims[i] = dim as u32;
                    }

                    tensors.push((name.clone(), entry));
                }
            }
        }

        Ok(tensors)
    }
}
