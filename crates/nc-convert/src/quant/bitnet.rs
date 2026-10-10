use crate::error::{ConvertError, ConvertResult};
use rayon::prelude::*;

/// Quantificateur BitNet 1.58-bit. 
/// Convertit les poids FP32 en valeurs ternaires {-1, 0, +1} packées sur 2 bits.
pub struct BitNetPacker;

impl BitNetPacker {
    /// Compresse un slice FP32 en bytes ternaires.
    /// Retourne les données packées et le facteur d'échelle β (beta).
    pub fn quantize(weights: &[f32]) -> ConvertResult<(Vec<u8>, f32)> {
        if weights.is_empty() {
            return Err(ConvertError::QuantizationFailed {
                reason: "Tenseur vide".to_string(),
            });
        }

        if !weights.len().is_multiple_of(4) {
            return Err(ConvertError::IncompatibleShape {
                reason: "BitNet nécessite une longueur multiple de 4 (packing de 4 valeurs par octet)".to_string(),
                shape: vec![weights.len() as u64],
                divisor: 4,
            });
        }

        // Étape 1 : Calcul de β (moyenne des valeurs absolues)
        let beta = Self::compute_beta(weights);
        let beta = if beta == 0.0 { 1e-6 } else { beta };

        // Étape 2 : Ternarisation & Packing (Parallélisé)
        let packed_len = weights.len() / 4;
        let mut packed = vec![0u8; packed_len];

        // Traitement par blocs (4096 floats -> 1024 octets) pour maximiser le cache L1/L2
        const CHUNK_SIZE: usize = 1024 * 4; 
        
        packed.par_chunks_mut(CHUNK_SIZE / 4)
             .zip(weights.par_chunks(CHUNK_SIZE))
             .for_each(|(out_chunk, in_chunk)| {
                 for (i, w_chunk) in in_chunk.chunks(4).enumerate() {
                     let mut byte = 0u8;
                     for (j, &w) in w_chunk.iter().enumerate() {
                         let val = Self::ternarize_value(w, beta);
                         // Mapping BitNet optimal :
                         // -1 -> 00, 0 -> 01, 1 -> 10
                         let bits = match val {
                             -1 => 0b00,
                             0  => 0b01,
                             1  => 0b10,
                             _  => 0b01,
                         };
                         byte |= (bits & 0b11) << (j * 2);
                     }
                     out_chunk[i] = byte;
                 }
             });

        Ok((packed, beta))
    }

    /// Calcule le facteur d'échelle β (moyenne de la magnitude absolue).
    #[inline]
    fn compute_beta(weights: &[f32]) -> f32 {
        let sum: f32 = weights.par_iter().map(|w| w.abs()).sum();
        sum / weights.len() as f32
    }

    /// Transforme une valeur continue en ternaire {-1, 0, 1} basée sur le seuil beta.
    #[inline]
    fn ternarize_value(w: f32, beta: f32) -> i8 {
        let normalized = w / beta;
        if normalized > 0.5 {
            1
        } else if normalized < -0.5 {
            -1
        } else {
            0
        }
    }

    /// Décompresse les données pour validation ou benchmark.
    #[must_use]
    pub fn unpack_and_dequant(packed: &[u8], beta: f32) -> Vec<f32> {
        let mut output = Vec::with_capacity(packed.len() * 4);
        for &byte in packed {
            for i in 0..4 {
                let bits = (byte >> (i * 2)) & 0b11;
                let val = match bits {
                    0b00 => -1.0,
                    0b01 => 0.0,
                    0b10 => 1.0,
                    _ => 0.0,
                };
                output.push(val * beta);
            }
        }
        output
    }
}
