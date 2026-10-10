//! Wrappers safe Rust pour les fonctions ggml `quantize_*`.
//!
//! Deux familles d'API :
//!
//! - [`quantize`] / [`quantize_2d`] : version "production" ggml, accepte une
//!   imatrix optionnelle (importance matrix calibrée sur un dataset).
//!   Multi-row, output size = `ggml_row_size(ty, n_per_row) * nrows`.
//!
//! - [`quantize_row`] : version "_ref" ggml, déterministe, single-row,
//!   sans imatrix. Plus lente mais sortie bit-pour-bit reproductible —
//!   utilisée pour les tests round-trip et pour Q4_0 / Q8_0 (qui n'ont
//!   pas de version "production" séparée dans ggml).

use std::os::raw::c_void;

use crate::error::QuantError;
use crate::ffi;
use crate::types::{block_size, row_size, GgmlType};

/// Quantize un tenseur 1D (1 row de `data.len()` éléments).
///
/// `imatrix`, si fournie, doit avoir exactement `data.len()` éléments
/// (un poids d'importance par feature en entrée).
///
/// La sortie est un blob de `row_size(ty, data.len())` octets, prêt à
/// être écrit dans un `.gguf` après le header tenseur.
///
/// # Erreurs
///
/// - [`QuantError::NotQuantizable`] si `ty` ne peut pas quantifier depuis F32
/// - [`QuantError::BadLength`] si `data.len()` n'est pas multiple de `block_size(ty)`
/// - [`QuantError::ImatrixLengthMismatch`] si la longueur imatrix diverge
pub fn quantize(
    ty: GgmlType,
    data: &[f32],
    imatrix: Option<&[f32]>,
) -> Result<Vec<u8>, QuantError> {
    quantize_2d(ty, data, data.len(), imatrix)
}

/// Quantize un tenseur 2D de shape `(nrows, n_per_row)` aplati en row-major.
///
/// `nrows = data.len() / n_per_row` (doit être exact, sans reste).
///
/// L'imatrix, si fournie, est partagée entre tous les rows (même longueur
/// que `n_per_row`, **pas** `data.len()`).
pub fn quantize_2d(
    ty: GgmlType,
    data: &[f32],
    n_per_row: usize,
    imatrix: Option<&[f32]>,
) -> Result<Vec<u8>, QuantError> {
    if !ty.is_quantizable() {
        return Err(QuantError::NotQuantizable { ty });
    }

    let bs = block_size(ty);
    if n_per_row % bs != 0 {
        return Err(QuantError::BadLength {
            ty,
            len: n_per_row,
            block_size: bs,
        });
    }
    if data.len() % n_per_row != 0 {
        return Err(QuantError::BadLength {
            ty,
            len: data.len(),
            block_size: n_per_row,
        });
    }

    if let Some(im) = imatrix {
        if im.len() != n_per_row {
            return Err(QuantError::ImatrixLengthMismatch {
                expected: n_per_row,
                actual: im.len(),
            });
        }
    }

    let nrows = (data.len() / n_per_row) as i64;
    let bytes_expected = row_size(ty, n_per_row) * nrows as usize;
    let mut out = vec![0u8; bytes_expected];

    let imatrix_ptr = imatrix.map(|m| m.as_ptr()).unwrap_or(std::ptr::null());

    let bytes_written = unsafe {
        dispatch_quantize(
            ty,
            data.as_ptr(),
            out.as_mut_ptr() as *mut c_void,
            nrows,
            n_per_row as i64,
            imatrix_ptr,
        )
    };

    if bytes_written != bytes_expected {
        return Err(QuantError::SizeMismatch {
            expected: bytes_expected,
            actual: bytes_written,
        });
    }

    Ok(out)
}

/// Quantize via la fonction `_ref` ggml (déterministe, sans imatrix).
///
/// Single-row, donc `data.len()` doit être multiple de `block_size(ty)`.
///
/// Disponible pour : Q4_0, Q8_0, Q2K, Q3K, Q4K, Q5K, Q6K, Q8K, IQ4_NL, IQ4_XS.
pub fn quantize_row(ty: GgmlType, data: &[f32]) -> Result<Vec<u8>, QuantError> {
    let bs = block_size(ty);
    if data.len() % bs != 0 {
        return Err(QuantError::BadLength {
            ty,
            len: data.len(),
            block_size: bs,
        });
    }

    let bytes_expected = row_size(ty, data.len());
    let mut out = vec![0u8; bytes_expected];
    let k = data.len() as i64;

    unsafe {
        match ty {
            GgmlType::Q4_0 => ffi::quantize_row_q4_0_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q8_0 => ffi::quantize_row_q8_0_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q2K => ffi::quantize_row_q2_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q3K => ffi::quantize_row_q3_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q4K => ffi::quantize_row_q4_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q5K => ffi::quantize_row_q5_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q6K => ffi::quantize_row_q6_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Q8K => ffi::quantize_row_q8_K_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Iq4Nl => ffi::quantize_row_iq4_nl_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            GgmlType::Iq4Xs => ffi::quantize_row_iq4_xs_ref(data.as_ptr(), out.as_mut_ptr() as *mut c_void, k),
            _ => return Err(QuantError::NotQuantizable { ty }),
        }
    }

    Ok(out)
}

/// Dispatch vers la bonne fonction `quantize_*` ggml selon `ty`.
///
/// # Safety
/// - `src` doit pointer vers `nrows * n_per_row` `f32` valides
/// - `dst` doit pointer vers `row_size(ty, n_per_row) * nrows` octets
///   alloués et writable
/// - `imatrix` doit être null OU pointer vers `n_per_row` `f32` valides
#[inline]
unsafe fn dispatch_quantize(
    ty: GgmlType,
    src: *const f32,
    dst: *mut c_void,
    nrows: i64,
    n_per_row: i64,
    imatrix: *const f32,
) -> usize {
    match ty {
        GgmlType::Q2K => ffi::quantize_q2_K(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Q3K => ffi::quantize_q3_K(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Q4K => ffi::quantize_q4_K(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Q5K => ffi::quantize_q5_K(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Q6K => ffi::quantize_q6_K(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq1M => ffi::quantize_iq1_m(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq1S => ffi::quantize_iq1_s(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq2S => ffi::quantize_iq2_s(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq2Xs => ffi::quantize_iq2_xs(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq2Xxs => ffi::quantize_iq2_xxs(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq3S => ffi::quantize_iq3_s(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq3Xxs => ffi::quantize_iq3_xxs(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq4Nl => ffi::quantize_iq4_nl(src, dst, nrows, n_per_row, imatrix),
        GgmlType::Iq4Xs => ffi::quantize_iq4_xs(src, dst, nrows, n_per_row, imatrix),
        // Q4_0 et Q8_0 n'ont pas de version "production" séparée dans
        // ggml-quants.h — n_per_row=block_size pour eux et l'appel `_ref`
        // équivaut. On délègue à quantize_row depuis l'API publique, on
        // ne devrait pas atterrir ici.
        GgmlType::Q4_0 | GgmlType::Q8_0 => {
            let mut written = 0usize;
            for r in 0..nrows {
                let src_row = src.add((r * n_per_row) as usize);
                let dst_row = dst.add(written) as *mut c_void;
                if matches!(ty, GgmlType::Q4_0) {
                    ffi::quantize_row_q4_0_ref(src_row, dst_row, n_per_row);
                } else {
                    ffi::quantize_row_q8_0_ref(src_row, dst_row, n_per_row);
                }
                written += row_size(ty, n_per_row as usize);
            }
            written
        }
        // Pas censé arriver : is_quantizable() filtre déjà
        GgmlType::F32 | GgmlType::F16 | GgmlType::BF16 | GgmlType::Q8K => 0,
    }
}
