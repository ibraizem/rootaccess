//! Mapping `GgmlType` ↔ `ggml_type` C + helpers de taille.
//!
//! Les valeurs numériques de `GgmlType` matchent **bit-pour-bit** l'enum C
//! `ggml_type` (`third_party/oul-c/ggml/include/ggml.h`). Cf. assertions en
//! bas du module.

use crate::ffi;

/// Type de quantization GGUF. Repr u32 calqué sur l'enum C `ggml_type`.
///
/// Seuls les types pertinents pour la conversion safetensors → GGUF sont
/// exposés. Les types intermédiaires (Q4_1, Q5_0, Q5_1, Q8_1) et les
/// formats matricielement-tilés (IQ4_NL_4_4, etc.) sont volontairement
/// omis — ggml ne les expose pas comme cibles de quantization standard.
#[repr(u32)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum GgmlType {
    F32 = 0,
    F16 = 1,
    Q4_0 = 2,
    Q8_0 = 8,
    Q2K = 10,
    Q3K = 11,
    Q4K = 12,
    Q5K = 13,
    Q6K = 14,
    Q8K = 15,
    Iq2Xxs = 16,
    Iq2Xs = 17,
    Iq3Xxs = 18,
    Iq1S = 19,
    Iq4Nl = 20,
    Iq3S = 21,
    Iq2S = 22,
    Iq4Xs = 23,
    Iq1M = 29,
    BF16 = 30,
}

impl GgmlType {
    /// Conversion vers le i32 ABI ggml.
    #[inline]
    pub(crate) fn as_c_int(self) -> i32 {
        self as u32 as i32
    }

    /// True si la quantization vers ce type est implémentée par ggml
    /// (cf. exports de libggml-base.so). F32/F16/BF16/Q8_K ne sont pas
    /// des cibles de quantization standard depuis F32.
    pub fn is_quantizable(self) -> bool {
        matches!(
            self,
            Self::Q4_0
                | Self::Q8_0
                | Self::Q2K
                | Self::Q3K
                | Self::Q4K
                | Self::Q5K
                | Self::Q6K
                | Self::Iq2Xxs
                | Self::Iq2Xs
                | Self::Iq3Xxs
                | Self::Iq1S
                | Self::Iq1M
                | Self::Iq4Nl
                | Self::Iq3S
                | Self::Iq2S
                | Self::Iq4Xs
        )
    }

    /// True si la dé-quantization vers F32 est exposée par ggml (les
    /// `dequantize_row_*` que nc-quant-ffi bind).
    pub fn has_dequantize(self) -> bool {
        matches!(
            self,
            Self::Q2K | Self::Q3K | Self::Q4K | Self::Q5K | Self::Q6K | Self::Q8K
        )
    }
}

/// Nombre d'éléments par bloc pour ce type.
///
/// Délègue à `ggml_blck_size()` côté C, qui est l'autorité.
pub fn block_size(ty: GgmlType) -> usize {
    unsafe { ffi::ggml_blck_size(ty.as_c_int()) as usize }
}

/// Taille en octets d'un bloc complet de ce type.
///
/// Délègue à `ggml_type_size()` côté C.
pub fn type_size(ty: GgmlType) -> usize {
    unsafe { ffi::ggml_type_size(ty.as_c_int()) }
}

/// Taille en octets pour `n` éléments de ce type (= n_blocks × type_size).
///
/// Délègue à `ggml_row_size()` côté C, qui gère les arrondis bloc.
pub fn row_size(ty: GgmlType, n: usize) -> usize {
    unsafe { ffi::ggml_row_size(ty.as_c_int(), n as i64) }
}
