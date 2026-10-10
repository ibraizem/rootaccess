//! Wrappers safe pour les fonctions `dequantize_row_*` ggml.
//!
//! Utilisés pour :
//! - Tests round-trip (quantize → dequantize → assert max_abs_err < seuil)
//! - Direction GGUF → AIC où on lit un GGUF Q*_K et on doit le re-quantizer
//!   ou le préserver en F32 dans l'AIC
//!
//! Seuls Q2K..Q6K + Q8K ont un dequantize exposé par ggml-base.

use std::os::raw::c_void;

use crate::error::QuantError;
use crate::ffi;
use crate::types::{block_size, row_size, GgmlType};

/// Dé-quantize un blob de bytes vers `n` `f32`.
///
/// `bytes.len()` doit être exactement `row_size(ty, n)`. `n` doit être
/// multiple de `block_size(ty)`.
///
/// Supporté pour Q2K, Q3K, Q4K, Q5K, Q6K, Q8K. Pour les autres types
/// (notamment IQ*), ggml n'expose pas de dequantize public dans
/// libggml-base.so.
pub fn dequantize(ty: GgmlType, bytes: &[u8], n: usize) -> Result<Vec<f32>, QuantError> {
    if !ty.has_dequantize() {
        return Err(QuantError::NotQuantizable { ty });
    }

    let bs = block_size(ty);
    if n % bs != 0 {
        return Err(QuantError::BadLength {
            ty,
            len: n,
            block_size: bs,
        });
    }

    let expected_bytes = row_size(ty, n);
    if bytes.len() != expected_bytes {
        return Err(QuantError::SizeMismatch {
            expected: expected_bytes,
            actual: bytes.len(),
        });
    }

    let mut out = vec![0f32; n];
    let k = n as i64;
    let src = bytes.as_ptr() as *const c_void;

    unsafe {
        match ty {
            GgmlType::Q2K => ffi::dequantize_row_q2_K(src, out.as_mut_ptr(), k),
            GgmlType::Q3K => ffi::dequantize_row_q3_K(src, out.as_mut_ptr(), k),
            GgmlType::Q4K => ffi::dequantize_row_q4_K(src, out.as_mut_ptr(), k),
            GgmlType::Q5K => ffi::dequantize_row_q5_K(src, out.as_mut_ptr(), k),
            GgmlType::Q6K => ffi::dequantize_row_q6_K(src, out.as_mut_ptr(), k),
            GgmlType::Q8K => ffi::dequantize_row_q8_K(src, out.as_mut_ptr(), k),
            _ => unreachable!("filtré par has_dequantize() ci-dessus"),
        }
    }

    Ok(out)
}
