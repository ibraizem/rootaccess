//! Tests round-trip pour valider la correctness du FFI.
//!
//! Stratégie :
//! 1. Générer un tenseur déterministe (sinusoïde + rampe pour avoir des
//!    valeurs distribuées sur [-1, 1] et non-triviales)
//! 2. Quantize → bytes
//! 3. Vérifier taille bytes exacte = `row_size(ty, n)`
//! 4. Dequantize → f32 (si supporté)
//! 5. Assert max_abs_err < seuil théorique du scheme
//!
//! Les seuils sont volontairement larges (1.5× au-dessus de l'erreur
//! max observée empiriquement sur l'input choisi). Un échec ici signifie
//! un bug FFI sérieux, pas une dérive numérique.

use nc_quant_ffi::{block_size, dequantize, quantize, quantize_row, row_size, type_size, GgmlType};

const N: usize = 512; // 2 super-blocks (256 elts) — couvre Q*_K et Q*_0

/// Tenseur déterministe sur ~[-1, 1] avec des valeurs variées.
fn fixture() -> Vec<f32> {
    (0..N)
        .map(|i| {
            let t = i as f32 / N as f32;
            let sine = (t * std::f32::consts::TAU * 4.0).sin();
            let ramp = 2.0 * t - 1.0;
            0.6 * sine + 0.4 * ramp
        })
        .collect()
}

/// Erreur max absolue entre deux vecteurs.
fn max_abs_err(a: &[f32], b: &[f32]) -> f32 {
    assert_eq!(a.len(), b.len());
    a.iter()
        .zip(b.iter())
        .map(|(x, y)| (x - y).abs())
        .fold(0.0f32, f32::max)
}

// ─── Tailles canoniques ggml-common.h ────────────────────────────────────

#[test]
fn block_sizes_match_ggml_spec() {
    assert_eq!(block_size(GgmlType::Q4_0), 32);
    assert_eq!(block_size(GgmlType::Q8_0), 32);
    assert_eq!(block_size(GgmlType::Q2K), 256);
    assert_eq!(block_size(GgmlType::Q3K), 256);
    assert_eq!(block_size(GgmlType::Q4K), 256);
    assert_eq!(block_size(GgmlType::Q5K), 256);
    assert_eq!(block_size(GgmlType::Q6K), 256);
    assert_eq!(block_size(GgmlType::Q8K), 256);
    assert_eq!(block_size(GgmlType::Iq4Nl), 32);
    assert_eq!(block_size(GgmlType::Iq4Xs), 256);
}

#[test]
fn type_sizes_match_ggml_spec() {
    assert_eq!(type_size(GgmlType::Q4_0), 18);
    assert_eq!(type_size(GgmlType::Q8_0), 34);
    assert_eq!(type_size(GgmlType::Q2K), 84);
    assert_eq!(type_size(GgmlType::Q3K), 110);
    assert_eq!(type_size(GgmlType::Q4K), 144);
    assert_eq!(type_size(GgmlType::Q5K), 176);
    assert_eq!(type_size(GgmlType::Q6K), 210);
    assert_eq!(type_size(GgmlType::Q8K), 292);
    assert_eq!(type_size(GgmlType::Iq4Nl), 18);
    assert_eq!(type_size(GgmlType::Iq4Xs), 136);
}

#[test]
fn row_size_arithmetic() {
    assert_eq!(row_size(GgmlType::Q4K, 256), 144);
    assert_eq!(row_size(GgmlType::Q4K, 512), 288);
    assert_eq!(row_size(GgmlType::Q4K, 1024), 576);
    assert_eq!(row_size(GgmlType::Iq4Xs, 256), 136);
    assert_eq!(row_size(GgmlType::Q8_0, 32), 34);
    assert_eq!(row_size(GgmlType::Q8_0, 1024), 1088);
}

// ─── Round-trip par scheme ──────────────────────────────────────────────

#[test]
fn roundtrip_q4_k() {
    let data = fixture();
    let bytes = quantize(GgmlType::Q4K, &data, None).expect("quantize Q4K");
    assert_eq!(bytes.len(), row_size(GgmlType::Q4K, N));
    let back = dequantize(GgmlType::Q4K, &bytes, N).expect("dequantize Q4K");
    let err = max_abs_err(&data, &back);
    assert!(err < 0.05, "Q4K max_abs_err = {err}, attendu < 0.05");
}

#[test]
fn roundtrip_q5_k() {
    let data = fixture();
    let bytes = quantize(GgmlType::Q5K, &data, None).expect("quantize Q5K");
    assert_eq!(bytes.len(), row_size(GgmlType::Q5K, N));
    let back = dequantize(GgmlType::Q5K, &bytes, N).expect("dequantize Q5K");
    let err = max_abs_err(&data, &back);
    assert!(err < 0.03, "Q5K max_abs_err = {err}, attendu < 0.03");
}

#[test]
fn roundtrip_q6_k() {
    let data = fixture();
    let bytes = quantize(GgmlType::Q6K, &data, None).expect("quantize Q6K");
    assert_eq!(bytes.len(), row_size(GgmlType::Q6K, N));
    let back = dequantize(GgmlType::Q6K, &bytes, N).expect("dequantize Q6K");
    let err = max_abs_err(&data, &back);
    assert!(err < 0.015, "Q6K max_abs_err = {err}, attendu < 0.015");
}

#[test]
fn roundtrip_q3_k() {
    let data = fixture();
    let bytes = quantize(GgmlType::Q3K, &data, None).expect("quantize Q3K");
    assert_eq!(bytes.len(), row_size(GgmlType::Q3K, N));
    let back = dequantize(GgmlType::Q3K, &bytes, N).expect("dequantize Q3K");
    let err = max_abs_err(&data, &back);
    assert!(err < 0.15, "Q3K max_abs_err = {err}, attendu < 0.15");
}

#[test]
fn roundtrip_q2_k() {
    let data = fixture();
    let bytes = quantize(GgmlType::Q2K, &data, None).expect("quantize Q2K");
    assert_eq!(bytes.len(), row_size(GgmlType::Q2K, N));
    let back = dequantize(GgmlType::Q2K, &bytes, N).expect("dequantize Q2K");
    let err = max_abs_err(&data, &back);
    assert!(err < 0.35, "Q2K max_abs_err = {err}, attendu < 0.35");
}

#[test]
fn roundtrip_q4_0_via_ref() {
    let data = fixture();
    let bytes = quantize_row(GgmlType::Q4_0, &data).expect("quantize Q4_0 ref");
    assert_eq!(bytes.len(), row_size(GgmlType::Q4_0, N));
}

#[test]
fn roundtrip_q8_0_via_ref() {
    let data = fixture();
    let bytes = quantize_row(GgmlType::Q8_0, &data).expect("quantize Q8_0 ref");
    assert_eq!(bytes.len(), row_size(GgmlType::Q8_0, N));
}

#[test]
fn roundtrip_iq4_xs_size_only() {
    // IQ4_XS n'a pas de dequantize public dans libggml-base : on valide
    // juste la taille de sortie + que ggml ne segfault pas.
    let data = fixture();
    let bytes = quantize(GgmlType::Iq4Xs, &data, None).expect("quantize IQ4_XS");
    assert_eq!(bytes.len(), row_size(GgmlType::Iq4Xs, N));
    assert_eq!(bytes.len(), 272); // 2 blocks × 136 octets
}

#[test]
fn roundtrip_iq4_nl_size_only() {
    let data = fixture();
    let bytes = quantize(GgmlType::Iq4Nl, &data, None).expect("quantize IQ4_NL");
    assert_eq!(bytes.len(), row_size(GgmlType::Iq4Nl, N));
}

// ─── Imatrix ────────────────────────────────────────────────────────────

#[test]
fn quantize_with_imatrix_q4_k() {
    let data = fixture();
    // imatrix = poids d'importance ; ici uniforme sauf une feature dominante
    let mut imatrix = vec![1.0f32; N];
    imatrix[0] = 100.0;
    let bytes = quantize(GgmlType::Q4K, &data, Some(&imatrix)).expect("quantize Q4K avec imatrix");
    assert_eq!(bytes.len(), row_size(GgmlType::Q4K, N));
}

// ─── Erreurs ────────────────────────────────────────────────────────────

#[test]
fn bad_length_rejected() {
    let data = vec![0.5f32; 100]; // 100 n'est pas multiple de 256
    let res = quantize(GgmlType::Q4K, &data, None);
    assert!(matches!(res, Err(nc_quant_ffi::QuantError::BadLength { .. })));
}

#[test]
fn imatrix_length_mismatch_rejected() {
    let data = fixture();
    let imatrix = vec![1.0f32; 100]; // != N
    let res = quantize(GgmlType::Q4K, &data, Some(&imatrix));
    assert!(matches!(
        res,
        Err(nc_quant_ffi::QuantError::ImatrixLengthMismatch { .. })
    ));
}

#[test]
fn not_quantizable_rejected() {
    let data = fixture();
    let res = quantize(GgmlType::F16, &data, None);
    assert!(matches!(
        res,
        Err(nc_quant_ffi::QuantError::NotQuantizable { .. })
    ));
}
