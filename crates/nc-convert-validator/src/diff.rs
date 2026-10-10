//! Comparaison structurelle + numérique de deux [`GgufFile`].
//!
//! Le diff produit un [`DiffReport`] qui peut être :
//! - rendu en texte humain via [`crate::report::format_report`]
//! - inspecté programmatiquement (champs publics, méthodes `is_equivalent`)
//!
//! Sémantique : `ref` est la **référence** (typiquement la sortie de
//! `convert_hf_to_gguf.py` du mainline) et `ours` est notre sortie. Les
//! diffs sont reportés du point de vue "qu'est-ce qui manque/diffère côté
//! ours". Asymétrique volontairement.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use crate::gguf_reader::{GgmlType, GgufFile, GgufMetadataValue, GgufTensorInfo};

/// Rapport complet de comparaison de deux fichiers GGUF.
#[derive(Debug)]
pub struct DiffReport {
    pub header: HeaderDiff,
    pub kv: KvDiff,
    pub tensors: TensorListDiff,
    pub tensor_data: Vec<TensorDataDiff>,
}

impl DiffReport {
    /// `true` si aucune divergence n'a été détectée (header, KV, tensor list,
    /// data tous équivalents).
    pub fn is_equivalent(&self) -> bool {
        self.header.is_match()
            && self.kv.is_match()
            && self.tensors.is_match()
            && self.tensor_data.iter().all(|d| d.is_match())
    }

    /// Compte des entrées par catégorie pour rapport en une ligne.
    pub fn summary_counts(&self) -> SummaryCounts {
        let mut data_identical = 0usize;
        let mut data_different = 0usize;
        let mut data_incomparable = 0usize;
        for d in &self.tensor_data {
            match d {
                TensorDataDiff::ByteIdentical { .. } => data_identical += 1,
                TensorDataDiff::BytesDifferent { .. } => data_different += 1,
                TensorDataDiff::Incomparable { .. } => data_incomparable += 1,
            }
        }
        SummaryCounts {
            kv_total: self.kv.matching.len() + self.kv.differing.len(),
            kv_match: self.kv.matching.len(),
            kv_differ: self.kv.differing.len(),
            kv_missing_in_ours: self.kv.missing_in_ours.len(),
            kv_extra_in_ours: self.kv.extra_in_ours.len(),
            tensors_total: self.tensors.matching.len() + self.tensors.shape_mismatch.len() + self.tensors.dtype_mismatch.len(),
            tensors_match: self.tensors.matching.len(),
            tensors_shape_mismatch: self.tensors.shape_mismatch.len(),
            tensors_dtype_mismatch: self.tensors.dtype_mismatch.len(),
            tensors_missing_in_ours: self.tensors.missing_in_ours.len(),
            tensors_extra_in_ours: self.tensors.extra_in_ours.len(),
            data_identical,
            data_different,
            data_incomparable,
        }
    }
}

#[derive(Debug)]
pub struct SummaryCounts {
    pub kv_total: usize,
    pub kv_match: usize,
    pub kv_differ: usize,
    pub kv_missing_in_ours: usize,
    pub kv_extra_in_ours: usize,
    pub tensors_total: usize,
    pub tensors_match: usize,
    pub tensors_shape_mismatch: usize,
    pub tensors_dtype_mismatch: usize,
    pub tensors_missing_in_ours: usize,
    pub tensors_extra_in_ours: usize,
    pub data_identical: usize,
    pub data_different: usize,
    pub data_incomparable: usize,
}

#[derive(Debug)]
pub struct HeaderDiff {
    pub version: (u32, u32),
    pub tensor_count: (u64, u64),
    pub kv_count: (u64, u64),
    pub data_offset: (u64, u64),
}

impl HeaderDiff {
    pub fn is_match(&self) -> bool {
        self.version.0 == self.version.1
            && self.tensor_count.0 == self.tensor_count.1
            && self.kv_count.0 == self.kv_count.1
        // data_offset n'est pas comparé : il dépend de la longueur des
        // noms de tenseurs et de l'ordre des KV, qui peuvent légitimement
        // varier sans affecter la sémantique du fichier.
    }
}

#[derive(Debug)]
pub struct KvDiff {
    /// Clés présentes des 2 côtés avec valeur identique.
    pub matching: Vec<String>,
    /// Clés présentes des 2 côtés mais avec valeurs différentes.
    pub differing: Vec<KvDifferingEntry>,
    /// Clés présentes dans `ref` mais absentes dans `ours`.
    pub missing_in_ours: Vec<String>,
    /// Clés présentes dans `ours` mais absentes dans `ref`.
    pub extra_in_ours: Vec<String>,
}

impl KvDiff {
    pub fn is_match(&self) -> bool {
        self.differing.is_empty() && self.missing_in_ours.is_empty() && self.extra_in_ours.is_empty()
    }
}

#[derive(Debug)]
pub struct KvDifferingEntry {
    pub key: String,
    pub reference: GgufMetadataValue,
    pub ours: GgufMetadataValue,
}

#[derive(Debug)]
pub struct TensorListDiff {
    /// Noms de tenseurs avec mêmes shape + dtype des 2 côtés.
    pub matching: Vec<String>,
    /// Noms partagés mais shape différente.
    pub shape_mismatch: Vec<ShapeMismatch>,
    /// Noms partagés avec mêmes shape mais dtypes différents.
    pub dtype_mismatch: Vec<DtypeMismatch>,
    /// Noms présents dans `ref` mais absents dans `ours`.
    pub missing_in_ours: Vec<String>,
    /// Noms présents dans `ours` mais absents dans `ref`.
    pub extra_in_ours: Vec<String>,
}

impl TensorListDiff {
    pub fn is_match(&self) -> bool {
        self.shape_mismatch.is_empty()
            && self.dtype_mismatch.is_empty()
            && self.missing_in_ours.is_empty()
            && self.extra_in_ours.is_empty()
    }
}

#[derive(Debug)]
pub struct ShapeMismatch {
    pub name: String,
    pub reference: Vec<u64>,
    pub ours: Vec<u64>,
}

#[derive(Debug)]
pub struct DtypeMismatch {
    pub name: String,
    pub reference: GgmlType,
    pub ours: GgmlType,
}

#[derive(Debug)]
pub enum TensorDataDiff {
    /// Les octets sont identiques bit-pour-bit. C'est le cas idéal —
    /// notre quantizer produit exactement le même output que llama.cpp.
    ByteIdentical { name: String },
    /// Les octets diffèrent. Si `max_abs_diff` est `Some`, le tenseur a
    /// pu être dé-quantifié pour mesurer l'écart numérique. Sinon (IQ*,
    /// types non dequantizables), on ne sait que dire "diffère".
    BytesDifferent {
        name: String,
        bytes_differ_count: usize,
        max_abs_diff: Option<f32>,
        mean_abs_diff: Option<f32>,
    },
    /// Tenseur impossible à lire d'un côté (offset hors-fichier, dtype
    /// inconnu, etc.). Reporté pour traçabilité mais ne casse pas le diff.
    Incomparable { name: String, reason: String },
}

impl TensorDataDiff {
    pub fn is_match(&self) -> bool {
        matches!(self, Self::ByteIdentical { .. })
    }

    pub fn name(&self) -> &str {
        match self {
            Self::ByteIdentical { name }
            | Self::BytesDifferent { name, .. }
            | Self::Incomparable { name, .. } => name,
        }
    }
}

// ════════════════════════════════════════════════════════════════════════════
// Driver principal
// ════════════════════════════════════════════════════════════════════════════

/// Diff complet de deux fichiers GGUF. La référence (`reference`) est l'oracle
/// (typiquement la sortie de `convert_hf_to_gguf.py`).
pub fn diff(reference: &GgufFile, ours: &GgufFile) -> DiffReport {
    let header = diff_header(reference, ours);
    let kv = diff_kv(reference, ours);
    let (tensors, shared) = diff_tensor_list(reference, ours);
    let tensor_data = diff_tensor_data(reference, ours, &shared);

    DiffReport {
        header,
        kv,
        tensors,
        tensor_data,
    }
}

fn diff_header(r: &GgufFile, o: &GgufFile) -> HeaderDiff {
    HeaderDiff {
        version: (r.header_version, o.header_version),
        tensor_count: (r.tensors.len() as u64, o.tensors.len() as u64),
        kv_count: (r.metadata.len() as u64, o.metadata.len() as u64),
        data_offset: (r.data_offset, o.data_offset),
    }
}

fn diff_kv(r: &GgufFile, o: &GgufFile) -> KvDiff {
    let ref_keys: BTreeSet<&String> = r.metadata.keys().collect();
    let our_keys: BTreeSet<&String> = o.metadata.keys().collect();

    let mut matching = Vec::new();
    let mut differing = Vec::new();
    for key in ref_keys.intersection(&our_keys) {
        let rv = &r.metadata[*key];
        let ov = &o.metadata[*key];
        if rv == ov {
            matching.push((*key).clone());
        } else {
            differing.push(KvDifferingEntry {
                key: (*key).clone(),
                reference: rv.clone(),
                ours: ov.clone(),
            });
        }
    }

    let missing_in_ours: Vec<String> = ref_keys
        .difference(&our_keys)
        .map(|s| (*s).clone())
        .collect();
    let extra_in_ours: Vec<String> = our_keys
        .difference(&ref_keys)
        .map(|s| (*s).clone())
        .collect();

    matching.sort();
    KvDiff {
        matching,
        differing,
        missing_in_ours,
        extra_in_ours,
    }
}

/// Retourne le diff de la liste + la liste des tenseurs entièrement partagés
/// (même nom + même shape + même dtype) pour la phase data diff.
fn diff_tensor_list<'a>(
    r: &'a GgufFile,
    o: &'a GgufFile,
) -> (TensorListDiff, Vec<(&'a GgufTensorInfo, &'a GgufTensorInfo)>) {
    let ref_map: BTreeMap<&str, &GgufTensorInfo> =
        r.tensors.iter().map(|t| (t.name.as_str(), t)).collect();
    let our_map: BTreeMap<&str, &GgufTensorInfo> =
        o.tensors.iter().map(|t| (t.name.as_str(), t)).collect();

    let mut matching = Vec::new();
    let mut shape_mismatch = Vec::new();
    let mut dtype_mismatch = Vec::new();
    let mut shared = Vec::new();

    for (name, rt) in &ref_map {
        let Some(ot) = our_map.get(name) else { continue };
        if rt.dimensions != ot.dimensions {
            shape_mismatch.push(ShapeMismatch {
                name: (*name).to_string(),
                reference: rt.dimensions.clone(),
                ours: ot.dimensions.clone(),
            });
        } else if rt.ggml_type != ot.ggml_type {
            dtype_mismatch.push(DtypeMismatch {
                name: (*name).to_string(),
                reference: rt.ggml_type,
                ours: ot.ggml_type,
            });
        } else {
            matching.push((*name).to_string());
            shared.push((*rt, *ot));
        }
    }

    let missing_in_ours: Vec<String> = ref_map
        .keys()
        .filter(|k| !our_map.contains_key(*k))
        .map(|s| (*s).to_string())
        .collect();
    let extra_in_ours: Vec<String> = our_map
        .keys()
        .filter(|k| !ref_map.contains_key(*k))
        .map(|s| (*s).to_string())
        .collect();

    (
        TensorListDiff {
            matching,
            shape_mismatch,
            dtype_mismatch,
            missing_in_ours,
            extra_in_ours,
        },
        shared,
    )
}

/// Compare les bytes des tenseurs partagés (même nom + shape + dtype).
fn diff_tensor_data(
    r: &GgufFile,
    o: &GgufFile,
    shared: &[(&GgufTensorInfo, &GgufTensorInfo)],
) -> Vec<TensorDataDiff> {
    shared
        .iter()
        .map(|(rt, ot)| compare_single_tensor(r, o, rt, ot))
        .collect()
}

fn compare_single_tensor(
    r: &GgufFile,
    o: &GgufFile,
    rt: &GgufTensorInfo,
    ot: &GgufTensorInfo,
) -> TensorDataDiff {
    let r_bytes = match r.tensor_bytes(rt) {
        Ok(b) => b,
        Err(e) => {
            return TensorDataDiff::Incomparable {
                name: rt.name.clone(),
                reason: format!("lecture ref échouée : {e}"),
            };
        }
    };
    let o_bytes = match o.tensor_bytes(ot) {
        Ok(b) => b,
        Err(e) => {
            return TensorDataDiff::Incomparable {
                name: rt.name.clone(),
                reason: format!("lecture ours échouée : {e}"),
            };
        }
    };

    if r_bytes.len() != o_bytes.len() {
        return TensorDataDiff::Incomparable {
            name: rt.name.clone(),
            reason: format!(
                "tailles d'octets divergent : ref={} ours={} (shape pourtant identique)",
                r_bytes.len(),
                o_bytes.len()
            ),
        };
    }

    if r_bytes == o_bytes {
        return TensorDataDiff::ByteIdentical {
            name: rt.name.clone(),
        };
    }

    // Différents : compter, essayer de dé-quantifier pour mesure numérique.
    let bytes_differ_count = r_bytes
        .iter()
        .zip(o_bytes.iter())
        .filter(|(a, b)| a != b)
        .count();

    let (max_abs_diff, mean_abs_diff) =
        try_numerical_diff(rt.ggml_type, rt.n_elements(), r_bytes, o_bytes);

    TensorDataDiff::BytesDifferent {
        name: rt.name.clone(),
        bytes_differ_count,
        max_abs_diff,
        mean_abs_diff,
    }
}

/// Tente de dé-quantifier les deux blobs et calculer max/mean abs diff.
/// Retourne `(None, None)` si le type ne supporte pas la dé-quantization.
fn try_numerical_diff(
    ty: GgmlType,
    n: u64,
    r_bytes: &[u8],
    o_bytes: &[u8],
) -> (Option<f32>, Option<f32>) {
    let n = n as usize;
    let r_f32 = decode_to_f32(ty, n, r_bytes);
    let o_f32 = decode_to_f32(ty, n, o_bytes);
    match (r_f32, o_f32) {
        (Some(r), Some(o)) if r.len() == o.len() => {
            let mut max = 0.0f32;
            let mut sum = 0.0f64;
            for (a, b) in r.iter().zip(o.iter()) {
                let d = (a - b).abs();
                if d > max {
                    max = d;
                }
                sum += d as f64;
            }
            let mean = (sum / r.len() as f64) as f32;
            (Some(max), Some(mean))
        }
        _ => (None, None),
    }
}

/// Décode `bytes` vers `Vec<f32>` selon le type. F32 = cast direct.
/// F16/BF16 = conversion bitcast. Q*_K + Q8_K = dequantize via nc-quant-ffi.
/// Pour les autres (IQ*, Q4_0...), retourne `None` (pas de dequantize public).
fn decode_to_f32(ty: GgmlType, n: usize, bytes: &[u8]) -> Option<Vec<f32>> {
    match ty {
        GgmlType::F32 => {
            if bytes.len() != n * 4 {
                return None;
            }
            let mut out = Vec::with_capacity(n);
            for chunk in bytes.chunks_exact(4) {
                out.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
            }
            Some(out)
        }
        GgmlType::F16 => decode_half(n, bytes, false),
        GgmlType::Bf16 => decode_half(n, bytes, true),
        GgmlType::Q2K
        | GgmlType::Q3K
        | GgmlType::Q4K
        | GgmlType::Q5K
        | GgmlType::Q6K
        | GgmlType::Q8K => {
            let ffi_ty = match ty {
                GgmlType::Q2K => nc_quant_ffi::GgmlType::Q2K,
                GgmlType::Q3K => nc_quant_ffi::GgmlType::Q3K,
                GgmlType::Q4K => nc_quant_ffi::GgmlType::Q4K,
                GgmlType::Q5K => nc_quant_ffi::GgmlType::Q5K,
                GgmlType::Q6K => nc_quant_ffi::GgmlType::Q6K,
                GgmlType::Q8K => nc_quant_ffi::GgmlType::Q8K,
                _ => unreachable!(),
            };
            nc_quant_ffi::dequantize(ffi_ty, bytes, n).ok()
        }
        _ => None,
    }
}

fn decode_half(n: usize, bytes: &[u8], is_bfloat: bool) -> Option<Vec<f32>> {
    if bytes.len() != n * 2 {
        return None;
    }
    let mut out = Vec::with_capacity(n);
    for chunk in bytes.chunks_exact(2) {
        let bits = u16::from_le_bytes([chunk[0], chunk[1]]);
        let f = if is_bfloat {
            f32::from_bits((bits as u32) << 16)
        } else {
            f16_to_f32(bits)
        };
        out.push(f);
    }
    Some(out)
}

/// Conversion IEEE 754 half (16-bit) → single (32-bit). Sans dep `half`.
fn f16_to_f32(bits: u16) -> f32 {
    let sign = (bits >> 15) as u32;
    let exp = ((bits >> 10) & 0x1f) as u32;
    let mant = (bits & 0x3ff) as u32;
    let f32_bits = if exp == 0 {
        if mant == 0 {
            sign << 31
        } else {
            // Subnormal
            let mut m = mant;
            let mut e = 1u32;
            while (m & 0x400) == 0 {
                m <<= 1;
                e = e.wrapping_sub(1);
            }
            m &= 0x3ff;
            (sign << 31) | ((e + 127 - 15) << 23) | (m << 13)
        }
    } else if exp == 31 {
        // Inf ou NaN
        (sign << 31) | (0xff << 23) | (mant << 13)
    } else {
        (sign << 31) | ((exp + 127 - 15) << 23) | (mant << 13)
    };
    f32::from_bits(f32_bits)
}

// Helper pour fonctions internes : convertir HashMap → BTreeSet ordonné des
// clés (utilisé pour stabiliser l'ordre des diffs).
#[allow(dead_code)]
fn sorted_keys(map: &HashMap<String, GgufMetadataValue>) -> Vec<&str> {
    let mut k: Vec<&str> = map.keys().map(|s| s.as_str()).collect();
    k.sort();
    k
}
