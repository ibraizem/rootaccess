//! Quantizers locaux à nc-convert.
//!
//! Le reste (Q4_0, Q8_0, Q*_K, IQ*) est désormais routé vers
//! [`nc_quant_ffi`] qui binde ggml-base via FFI — c'est la source de
//! vérité bit-exact pour le format GGML. Les anciennes implémentations
//! Rust maison (`k_quants.rs`, `i_quants.rs`, `q4.rs`, `q8.rs`) ont été
//! supprimées dans l'audit mai 2026 : leurs algos divergeaient de la
//! spec GGML (pas de super-blocks, scales 6-bit hiérarchiques absents,
//! IQ4_XS sortait des zéros). Voir le diff de la PR pour le contexte.
//!
//! Seul BitNet 1.58 reste local : pas dans ggml upstream (patches LiquidAI).

pub mod bitnet;

pub use bitnet::BitNetPacker;
