use crate::error::{ConvertError, ConvertResult};
use super::traits::ModelReader;
use std::path::{Path, PathBuf};
use safetensors::SafeTensors;

/// Lecteur haute performance pour le format SafeTensors.
/// Utilise `mmap` pour accéder aux données sans chargement complet en RAM.
pub struct SafetensorsReader {
    /// Mapping mémoire du fichier source.
    mmap: memmap2::Mmap,
    /// Chemin du fichier (utilisé pour le debugging).
    _path: PathBuf,
}

impl SafetensorsReader {
    /// Ouvre un fichier SafeTensors et prépare l'accès via mmap.
    pub fn from_path(path: &Path) -> ConvertResult<Self> {
        let file = std::fs::File::open(path).map_err(ConvertError::Io)?;
        let mmap = unsafe { memmap2::Mmap::map(&file).map_err(ConvertError::Io)? };

        Ok(Self {
            mmap,
            _path: path.to_path_buf(),
        })
    }

    /// Désérialise temporairement l'en-tête SafeTensors pour accès aux tenseurs.
    pub fn get_safetensors(&self) -> ConvertResult<SafeTensors<'_>> {
        SafeTensors::deserialize(&self.mmap)
            .map_err(|e| ConvertError::SafetensorsError(e.to_string()))
    }

    /// Extrait les métadonnées globales du modèle (souvent au format JSON dans l'en-tête).
    pub fn get_metadata(&self) -> ConvertResult<serde_json::Value> {
        if self.mmap.len() < 8 {
            return Err(ConvertError::InvalidInput("Fichier trop petit pour être au format SafeTensors".to_string()));
        }
        let mut size_bytes = [0u8; 8];
        size_bytes.copy_from_slice(&self.mmap[0..8]);
        let header_size = u64::from_le_bytes(size_bytes) as usize;
        
        if self.mmap.len() < 8 + header_size {
            return Err(ConvertError::InvalidInput("En-tête SafeTensors tronqué ou corrompu".to_string()));
        }
        
        let header_json = &self.mmap[8..8+header_size];
        let v: serde_json::Value = serde_json::from_slice(header_json)
            .map_err(|e| ConvertError::SafetensorsError(format!("En-tête JSON invalide : {}", e)))?;
        
        // La spécification SafeTensors stocke les métadonnées globales sous la clé "__metadata__"
        Ok(v.get("__metadata__").cloned().unwrap_or(serde_json::json!({})))
    }

    /// Vérifie si l'extension du fichier correspond aux attentes du lecteur.
    pub fn validate_format(path: &Path) -> ConvertResult<()> {
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .ok_or_else(|| ConvertError::InvalidInput("Le fichier n'a pas d'extension".to_string()))?;

        match ext.to_lowercase().as_str() {
            "safetensors" => Ok(()),
            "gguf" => Err(ConvertError::UnsupportedFormat {
                format: "GGUF (legacy - utilisez le lecteur GGUF dédié)".to_string(),
            }),
            "bin" | "pt" => Err(ConvertError::UnsupportedFormat {
                format: "PyTorch Legacy (non supporté, convertissez en SafeTensors d'abord)".to_string(),
            }),
            _ => Err(ConvertError::UnsupportedFormat {
                format: format!("Format inconnu (.{})", ext),
            }),
        }
    }
}

impl ModelReader for SafetensorsReader {
    fn tensor_names(&self) -> ConvertResult<Vec<String>> {
        let st = self.get_safetensors()?;
        Ok(st.names().iter().map(|s| s.to_string()).collect())
    }

    fn tensor_shape(&self, name: &str) -> ConvertResult<Vec<u64>> {
        let st = self.get_safetensors()?;
        let tensor = st.tensor(name)
            .map_err(|_| ConvertError::Internal(format!("Tenseur {} introuvable", name)))?;
        Ok(tensor.shape().iter().map(|&d| d as u64).collect())
    }

    fn load_tensor_f32(&self, name: &str) -> ConvertResult<Vec<f32>> {
        let st = self.get_safetensors()?;
        let tensor = st.tensor(name)
            .map_err(|_| ConvertError::Internal(format!("Tenseur {} introuvable", name)))?;

        let data = tensor.data();
        match tensor.dtype() {
            safetensors::Dtype::F32 => {
                let f32_data: &[f32] = bytemuck::cast_slice(data);
                Ok(f32_data.to_vec())
            }
            safetensors::Dtype::F16 => {
                let f16_data: &[half::f16] = bytemuck::cast_slice(data);
                Ok(f16_data.iter().map(|x| x.to_f32()).collect())
            }
            safetensors::Dtype::BF16 => {
                let bf16_data: &[half::bf16] = bytemuck::cast_slice(data);
                Ok(bf16_data.iter().map(|x| x.to_f32()).collect())
            }
            safetensors::Dtype::F64 => {
                let f64_data: &[f64] = bytemuck::cast_slice(data);
                Ok(f64_data.iter().map(|x| *x as f32).collect())
            }
            // FP8 — utilisé par DeepSeek-V3, Llama-3.1-FP8, Qwen-FP8 et d'autres
            // modèles modernes pré-quantifiés. On dé-quantifie vers F32 avant
            // la re-quantification GGUF (Q4_K, Q8_0, etc.).
            safetensors::Dtype::F8_E4M3 => {
                Ok(data.iter().map(|&b| f8_e4m3fn_to_f32(b)).collect())
            }
            safetensors::Dtype::F8_E5M2 => {
                Ok(data.iter().map(|&b| f8_e5m2_to_f32(b)).collect())
            }
            // Entiers signés/non-signés — rarement utilisés pour les poids mais
            // valides en safetensors (tokenizer maps, embedding lookups, etc.).
            safetensors::Dtype::I8 => Ok(data.iter().map(|&b| b as i8 as f32).collect()),
            safetensors::Dtype::U8 => Ok(data.iter().map(|&b| b as f32).collect()),
            safetensors::Dtype::I16 => {
                let i: &[i16] = bytemuck::cast_slice(data);
                Ok(i.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::U16 => {
                let u: &[u16] = bytemuck::cast_slice(data);
                Ok(u.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::I32 => {
                let i: &[i32] = bytemuck::cast_slice(data);
                Ok(i.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::U32 => {
                let u: &[u32] = bytemuck::cast_slice(data);
                Ok(u.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::I64 => {
                let i: &[i64] = bytemuck::cast_slice(data);
                Ok(i.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::U64 => {
                let u: &[u64] = bytemuck::cast_slice(data);
                Ok(u.iter().map(|&x| x as f32).collect())
            }
            safetensors::Dtype::BOOL => {
                Ok(data.iter().map(|&b| if b != 0 { 1.0 } else { 0.0 }).collect())
            }
            // Microscaling formats (F4, F6, F8_E8M0) — block-scaled exotiques,
            // pas encore croisés sur les modèles publics standards. Erreur claire
            // si rencontré, plutôt qu'un decode silencieux faux.
            other => Err(ConvertError::UnsupportedFormat {
                format: format!(
                    "Type de donnée {:?} non géré (formats supportés : F32/F16/BF16/F64/F8_E4M3/F8_E5M2/I{{8,16,32,64}}/U{{8,16,32,64}}/BOOL)",
                    other
                ),
            }),
        }
    }

    fn load_tensor_f16(&self, name: &str) -> ConvertResult<Vec<f32>> {
        self.load_tensor_f32(name)
    }

    fn get_metadata(&self) -> ConvertResult<serde_json::Value> {
        self.get_metadata()
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// FP8 decode helpers (E4M3FN + E5M2)
//
// PyTorch / safetensors stockent les poids FP8 selon le variant E4M3FN
// (Finite Numbers, 1 NaN encoding, no Inf — utilisé par DeepSeek-V3,
// Llama-3.1-FP8, Qwen-FP8) ou E5M2 (IEEE-like avec Inf + NaN).
//
// Refs :
//   - https://arxiv.org/abs/2209.05433  (FP8 Formats for Deep Learning)
//   - https://github.com/jax-ml/ml_dtypes (reference impl)
// ─────────────────────────────────────────────────────────────────────────────

/// Décode 1 byte FP8 E4M3FN (1 bit signe, 4 bits exposant biaisé 7, 3 bits mantisse)
/// vers f32. NaN encoding = 0x7F / 0xFF (E=1111, M=111).
fn f8_e4m3fn_to_f32(byte: u8) -> f32 {
    let abs = byte & 0x7F;
    if abs == 0x7F {
        return f32::NAN;
    }
    if abs == 0 {
        return if byte & 0x80 != 0 { -0.0 } else { 0.0 };
    }
    let sign = if byte & 0x80 != 0 { -1.0_f32 } else { 1.0_f32 };
    let exp = ((byte >> 3) & 0x0F) as i32;
    let mantissa = (byte & 0x07) as f32;
    if exp == 0 {
        // Subnormal : (-1)^s × 2^(-6) × (mantissa / 8)
        sign * (mantissa / 8.0) * 2f32.powi(-6)
    } else {
        // Normal : (-1)^s × 2^(exp - 7) × (1 + mantissa / 8)
        sign * (1.0 + mantissa / 8.0) * 2f32.powi(exp - 7)
    }
}

/// Décode 1 byte FP8 E5M2 (1 bit signe, 5 bits exposant biaisé 15, 2 bits mantisse)
/// vers f32. IEEE-like : E=11111, M=00 → ±Inf, E=11111, M≠00 → NaN.
fn f8_e5m2_to_f32(byte: u8) -> f32 {
    let abs = byte & 0x7F;
    if abs == 0 {
        return if byte & 0x80 != 0 { -0.0 } else { 0.0 };
    }
    let sign = if byte & 0x80 != 0 { -1.0_f32 } else { 1.0_f32 };
    let exp = ((byte >> 2) & 0x1F) as i32;
    let mantissa = (byte & 0x03) as f32;
    if exp == 0x1F {
        return if mantissa == 0.0 { sign * f32::INFINITY } else { f32::NAN };
    }
    if exp == 0 {
        // Subnormal : (-1)^s × 2^(-14) × (mantissa / 4)
        sign * (mantissa / 4.0) * 2f32.powi(-14)
    } else {
        // Normal : (-1)^s × 2^(exp - 15) × (1 + mantissa / 4)
        sign * (1.0 + mantissa / 4.0) * 2f32.powi(exp - 15)
    }
}

#[cfg(test)]
mod fp8_tests {
    use super::*;

    #[test]
    fn e4m3_zero_one_max() {
        assert_eq!(f8_e4m3fn_to_f32(0x00), 0.0);
        assert!(f8_e4m3fn_to_f32(0x80).is_sign_negative());
        // 0x38 = 0_0111_000 → s=0, e=7, m=0 → 2^(7-7) × 1 = 1.0
        assert_eq!(f8_e4m3fn_to_f32(0x38), 1.0);
        // 0x7E = 0_1111_110 → s=0, e=15, m=6 → 2^8 × (1 + 6/8) = 448
        assert!((f8_e4m3fn_to_f32(0x7E) - 448.0).abs() < 1e-3);
        assert!(f8_e4m3fn_to_f32(0x7F).is_nan());
    }

    #[test]
    fn e5m2_zero_one_inf_nan() {
        assert_eq!(f8_e5m2_to_f32(0x00), 0.0);
        // 0x3C = 0_01111_00 → s=0, e=15, m=0 → 2^0 × 1 = 1.0
        assert_eq!(f8_e5m2_to_f32(0x3C), 1.0);
        // 0x7C = 0_11111_00 → +Inf
        assert!(f8_e5m2_to_f32(0x7C).is_infinite() && f8_e5m2_to_f32(0x7C) > 0.0);
        // 0xFC = 1_11111_00 → -Inf
        assert!(f8_e5m2_to_f32(0xFC).is_infinite() && f8_e5m2_to_f32(0xFC) < 0.0);
        // 0x7D = 0_11111_01 → NaN
        assert!(f8_e5m2_to_f32(0x7D).is_nan());
    }
}
