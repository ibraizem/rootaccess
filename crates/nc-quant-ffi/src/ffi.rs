//! Déclarations `extern "C"` brutes vers `libggml-base.so`.
//!
//! Toutes les signatures sont copiées **verbatim** de :
//! - `third_party/oul-c/ggml/src/ggml-quants.h` (quantize/dequantize)
//! - `third_party/oul-c/ggml/include/ggml.h` (ggml_row_size/type_size/blck_size)
//!
//! Aucune logique ici. Les wrappers safe sont dans `quantize.rs` /
//! `dequantize.rs`.
//!
//! Note ABI :
//! - `int64_t` C  → `i64` Rust
//! - `size_t` C   → `usize` Rust (vrai sur Linux x86_64 / aarch64)
//! - `float *` C  → `*const f32` / `*mut f32`
//! - `block_q*` C → opaque, on passe `*mut c_void` (les bytes sont
//!   manipulés par taille via `ggml_row_size`)
//! - `enum ggml_type` C → `c_int` (cf. types.rs::GgmlType::as_c_int)

#![allow(non_snake_case)]
#![allow(non_camel_case_types)]

use std::os::raw::{c_int, c_void};

extern "C" {
    // ─── Helpers de taille ──────────────────────────────────────────────

    pub fn ggml_blck_size(ty: c_int) -> i64;
    pub fn ggml_type_size(ty: c_int) -> usize;
    pub fn ggml_row_size(ty: c_int, ne: i64) -> usize;

    // ─── Quantize "reference" (sans imatrix, single-row, déterministe) ──
    //
    // Signature C : void quantize_row_*_ref(const float * x, void * y, int64_t k);
    // `k` est le nombre d'éléments en entrée, `y` doit pointer vers
    // `ggml_row_size(TYPE, k)` octets pré-alloués.

    pub fn quantize_row_q4_0_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q8_0_ref(x: *const f32, y: *mut c_void, k: i64);

    pub fn quantize_row_q2_K_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q3_K_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q4_K_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q5_K_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q6_K_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_q8_K_ref(x: *const f32, y: *mut c_void, k: i64);

    pub fn quantize_row_iq4_nl_ref(x: *const f32, y: *mut c_void, k: i64);
    pub fn quantize_row_iq4_xs_ref(x: *const f32, y: *mut c_void, k: i64);

    // ─── Quantize "production" (avec imatrix optionnelle, multi-row) ────
    //
    // Signature C : size_t quantize_*(
    //     const float * src, void * dst,
    //     int64_t nrows, int64_t n_per_row,
    //     const float * imatrix  // peut être NULL
    // );
    // Retourne le nombre d'octets écrits.

    pub fn quantize_q2_K(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_q3_K(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_q4_K(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_q5_K(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_q6_K(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;

    pub fn quantize_iq1_m(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq1_s(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq2_s(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq2_xs(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq2_xxs(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq3_s(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq3_xxs(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq4_nl(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;
    pub fn quantize_iq4_xs(
        src: *const f32,
        dst: *mut c_void,
        nrows: i64,
        n_per_row: i64,
        imatrix: *const f32,
    ) -> usize;

    // ─── Dequantize (pour validation round-trip) ────────────────────────
    //
    // Signature C : void dequantize_row_*(const block_* * x, float * y, int64_t k);

    pub fn dequantize_row_q2_K(x: *const c_void, y: *mut f32, k: i64);
    pub fn dequantize_row_q3_K(x: *const c_void, y: *mut f32, k: i64);
    pub fn dequantize_row_q4_K(x: *const c_void, y: *mut f32, k: i64);
    pub fn dequantize_row_q5_K(x: *const c_void, y: *mut f32, k: i64);
    pub fn dequantize_row_q6_K(x: *const c_void, y: *mut f32, k: i64);
    pub fn dequantize_row_q8_K(x: *const c_void, y: *mut f32, k: i64);
}
