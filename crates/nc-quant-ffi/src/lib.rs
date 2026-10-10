//! Bindings FFI vers les quantizers de `third_party/oul-c/ggml` (libggml-base.so).
//!
//! # Pourquoi ce crate
//!
//! Les implémentations Rust de Q*_K et IQ*_XS dans `nc-convert/src/quant/`
//! ne respectent PAS le format GGML canonique (cf. audit nc-convert :
//! scales 6-bit hiérarchiques absents, scales IQ4_XS remplis de zéros,
//! pas de super-block ggml). Tout `.gguf` produit par ces quantizers
//! serait silencieusement faux à l'inférence côté llama.cpp/oul-c.
//!
//! Ce crate délègue à la C-référence ggml-quants.c (5499 lignes,
//! optimisée SIMD, calibrée imatrix). Compatibilité bit-pour-bit avec
//! llama.cpp garantie par construction.
//!
//! # API
//!
//! ```ignore
//! use nc_quant_ffi::{GgmlType, quantize};
//!
//! let data: Vec<f32> = (0..256).map(|i| (i as f32) / 256.0).collect();
//! let bytes = quantize(GgmlType::Q4K, &data, None).unwrap();
//! // `bytes` est prêt à être écrit dans un .gguf — 144 octets pour 256 elts
//! ```
//!
//! # Build
//!
//! Le `build.rs` linke `libggml-base.so` depuis `third_party/oul-c/build/bin/`.
//! oul-c doit être buildé manuellement avant nc-quant-ffi (cf. message
//! d'erreur du build.rs si absent).

mod error;
mod ffi;
mod types;
mod quantize;
mod dequantize;

pub use error::QuantError;
pub use types::{GgmlType, row_size, type_size, block_size};
pub use quantize::{quantize, quantize_row};
pub use dequantize::dequantize;
