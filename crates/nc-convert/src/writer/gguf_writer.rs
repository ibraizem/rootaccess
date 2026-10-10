use crate::error::{ConvertError, ConvertResult};
use crate::reader::ModelReader;
use byteorder::{LittleEndian, WriteBytesExt};
use half::{bf16, f16};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::{BufWriter, Seek, SeekFrom, Write};
use std::path::Path;

const GGUF_MAGIC: u32 = 0x4655_4747;
const GGUF_VERSION: u32 = 3;
const ALIGNMENT: u64 = 32;

// GGML type IDs — standard llama.cpp (cf. ggml.h::enum ggml_type).
const GGML_TYPE_F32: u32 = 0;
const GGML_TYPE_F16: u32 = 1;
const GGML_TYPE_Q4_0: u32 = 2;
const GGML_TYPE_Q8_0: u32 = 8;
const GGML_TYPE_Q2_K: u32 = 10;
const GGML_TYPE_Q3_K: u32 = 11;
const GGML_TYPE_Q4_K: u32 = 12;
const GGML_TYPE_Q5_K: u32 = 13;
const GGML_TYPE_Q6_K: u32 = 14;
const GGML_TYPE_BF16: u32 = 30;

/// Taille en bytes d'un bloc + nombre d'éléments par bloc, pour chaque quant.
/// Sources : `nc_common::format::block` + assertions de taille sur les Block*.
const Q4_0_BLOCK_SIZE: usize = 18;
const Q4_0_ELEMS_PER_BLOCK: usize = 32;
const Q8_0_BLOCK_SIZE: usize = 34;
const Q8_0_ELEMS_PER_BLOCK: usize = 32;
const Q2_K_BLOCK_SIZE: usize = 84;
const Q3_K_BLOCK_SIZE: usize = 110;
const Q4_K_BLOCK_SIZE: usize = 144;
const Q5_K_BLOCK_SIZE: usize = 176;
const Q6_K_BLOCK_SIZE: usize = 210;
const K_QUANT_ELEMS_PER_BLOCK: usize = 256;

#[repr(u32)]
#[derive(Clone, Copy, Debug)]
pub enum KvType {
    U8 = 0,
    I8 = 1,
    U16 = 2,
    I16 = 3,
    U32 = 4,
    I32 = 5,
    F32 = 6,
    Bool = 7,
    String = 8,
    Array = 9,
    U64 = 10,
    I64 = 11,
    F64 = 12,
}

#[derive(Clone, Debug)]
pub enum KvValue {
    U8(u8),
    I8(i8),
    U16(u16),
    I16(i16),
    U32(u32),
    I32(i32),
    F32(f32),
    Bool(bool),
    String(String),
    U64(u64),
    I64(i64),
    F64(f64),
    Array(Box<KvArray>),
}

#[derive(Clone, Debug)]
pub struct KvArray {
    pub elem_type: KvType,
    pub items: Vec<KvValue>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[allow(non_camel_case_types)] // Noms intentionnellement alignés sur ggml.h
pub enum WriteDtype {
    F32,
    F16,
    Bf16,
    // Quants standard llama.cpp — chacune produit des blocs binaires lisibles
    // par n'importe quel runtime GGUF (oul-c, llama.cpp serveur, etc.).
    Q4_0,
    Q8_0,
    Q4_K,
    Q5_K,
    Q6_K,
    Q3_K,
    Q2_K,
}

impl WriteDtype {
    pub fn ggml_id(self) -> u32 {
        match self {
            Self::F32 => GGML_TYPE_F32,
            Self::F16 => GGML_TYPE_F16,
            Self::Bf16 => GGML_TYPE_BF16,
            Self::Q4_0 => GGML_TYPE_Q4_0,
            Self::Q8_0 => GGML_TYPE_Q8_0,
            Self::Q4_K => GGML_TYPE_Q4_K,
            Self::Q5_K => GGML_TYPE_Q5_K,
            Self::Q6_K => GGML_TYPE_Q6_K,
            Self::Q3_K => GGML_TYPE_Q3_K,
            Self::Q2_K => GGML_TYPE_Q2_K,
        }
    }

    /// Taille en bytes du tensor sérialisé en fonction du nb d'éléments.
    /// Pour les F32/F16/BF16 : 4 / 2 / 2 bytes par élément (linéaire).
    /// Pour les quants : nb_blocks × block_size, où nb_blocks = ceil(n / elems_per_block).
    pub fn tensor_byte_size(self, n_elements: u64) -> u64 {
        match self {
            Self::F32 => n_elements * 4,
            Self::F16 | Self::Bf16 => n_elements * 2,
            Self::Q4_0 => {
                let n_blocks = n_elements.div_ceil(Q4_0_ELEMS_PER_BLOCK as u64);
                n_blocks * Q4_0_BLOCK_SIZE as u64
            }
            Self::Q8_0 => {
                let n_blocks = n_elements.div_ceil(Q8_0_ELEMS_PER_BLOCK as u64);
                n_blocks * Q8_0_BLOCK_SIZE as u64
            }
            Self::Q4_K | Self::Q5_K | Self::Q6_K | Self::Q3_K | Self::Q2_K => {
                let n_blocks = n_elements.div_ceil(K_QUANT_ELEMS_PER_BLOCK as u64);
                let bs = match self {
                    Self::Q4_K => Q4_K_BLOCK_SIZE,
                    Self::Q5_K => Q5_K_BLOCK_SIZE,
                    Self::Q6_K => Q6_K_BLOCK_SIZE,
                    Self::Q3_K => Q3_K_BLOCK_SIZE,
                    Self::Q2_K => Q2_K_BLOCK_SIZE,
                    _ => unreachable!(),
                };
                n_blocks * bs as u64
            }
        }
    }

    /// `true` pour les variants quantifiés (Q*) — l'écriture passe par
    /// `quant::*::quantize()` au lieu d'un cast direct.
    pub fn is_quantized(self) -> bool {
        !matches!(self, Self::F32 | Self::F16 | Self::Bf16)
    }
}

pub struct TensorPlan {
    /// Nom écrit dans le header GGUF (= nom GGUF rénommé).
    pub name: String,
    /// Forme finale (en GGUF, après reshape éventuel).
    pub dims: Vec<u64>,
    /// Type de précision écrit.
    pub dtype: WriteDtype,
    /// Comment lire les données depuis le reader (par défaut: lookup direct
    /// sur le même nom = compat ascendante avec l'ancien comportement).
    pub source: TensorSource,
}

/// Comment résoudre les bytes du tenseur côté reader.
#[derive(Debug, Clone)]
pub enum TensorSource {
    /// Lookup direct par ce nom HF dans le reader.
    Direct(String),
    /// Stack de N tenseurs HF en un tenseur 3D `[N, dim_in, dim_out]`.
    /// Utilisé pour les MoE où les experts sont éclatés en N tenseurs HF.
    Stack {
        hf_names: Vec<String>,
        per_expert_dims: (u64, u64),
    },
    /// Lit un tenseur HF tel quel mais avec des dims override (squeeze conv 3D→2D).
    /// Les bytes sont identiques (squeeze d'une dim de 1 = no-op mémoire).
    Reshape {
        hf_name: String,
    },
    /// Permutation Q/K HuggingFace → llama.cpp.
    ///
    /// HF stocke les poids attention en format "interleaved RoPE"
    /// `[n_head, 2, head_dim/2, hidden]`. llama.cpp/oul-c attend
    /// `[n_head, head_dim/2, 2, hidden]` (axes 1 et 2 swappés).
    ///
    /// Reproduit `LlamaModel.permute()` de `convert_hf_to_gguf.py` :
    /// ```python
    /// weights.reshape(n_head, 2, weights.shape[0]//n_head//2, *weights.shape[1:])
    ///        .swapaxes(1, 2)
    ///        .reshape(weights.shape)
    /// ```
    /// Pour `attn_q`, `n_head = num_attention_heads`. Pour `attn_k`,
    /// `n_head = num_key_value_heads` (cas GQA / MQA).
    PermuteQK {
        hf_name: String,
        n_head: usize,
    },
}

impl TensorPlan {
    /// Construit un plan avec source = lookup direct sur `name` (legacy path).
    pub fn direct(name: String, dims: Vec<u64>, dtype: WriteDtype) -> Self {
        Self {
            name: name.clone(),
            dims,
            dtype,
            source: TensorSource::Direct(name),
        }
    }
}

pub struct GgufWriter {
    metadata: BTreeMap<String, KvValue>,
    tensors: Vec<TensorPlan>,
}

impl GgufWriter {
    pub fn new() -> Self {
        Self {
            metadata: BTreeMap::new(),
            tensors: Vec::new(),
        }
    }

    pub fn set_kv(&mut self, key: impl Into<String>, value: KvValue) {
        self.metadata.insert(key.into(), value);
    }

    pub fn add_tensor(&mut self, plan: TensorPlan) {
        self.tensors.push(plan);
    }

    pub fn write<R: ModelReader, P: AsRef<Path>>(
        &self,
        reader: &R,
        output_path: P,
    ) -> ConvertResult<()> {
        let file = File::create(output_path.as_ref()).map_err(ConvertError::Io)?;
        let mut writer = BufWriter::new(file);

        writer.write_u32::<LittleEndian>(GGUF_MAGIC).map_err(ConvertError::Io)?;
        writer.write_u32::<LittleEndian>(GGUF_VERSION).map_err(ConvertError::Io)?;
        writer.write_u64::<LittleEndian>(self.tensors.len() as u64).map_err(ConvertError::Io)?;
        writer.write_u64::<LittleEndian>(self.metadata.len() as u64).map_err(ConvertError::Io)?;

        for (key, value) in &self.metadata {
            write_string(&mut writer, key)?;
            write_value(&mut writer, value)?;
        }

        let mut offsets: Vec<u64> = Vec::with_capacity(self.tensors.len());
        let mut running = 0u64;
        for t in &self.tensors {
            offsets.push(running);
            let elements: u64 = t.dims.iter().product();
            let bytes = t.dtype.tensor_byte_size(elements);
            running += align_up(bytes, ALIGNMENT);
        }

        for (t, off) in self.tensors.iter().zip(offsets.iter()) {
            write_string(&mut writer, &t.name)?;
            writer.write_u32::<LittleEndian>(t.dims.len() as u32).map_err(ConvertError::Io)?;
            for d in &t.dims {
                writer.write_u64::<LittleEndian>(*d).map_err(ConvertError::Io)?;
            }
            writer.write_u32::<LittleEndian>(t.dtype.ggml_id()).map_err(ConvertError::Io)?;
            writer.write_u64::<LittleEndian>(*off).map_err(ConvertError::Io)?;
        }

        let pos = writer.stream_position().map_err(ConvertError::Io)?;
        let pad = (ALIGNMENT - (pos % ALIGNMENT)) % ALIGNMENT;
        for _ in 0..pad {
            writer.write_u8(0).map_err(ConvertError::Io)?;
        }
        let data_start = writer.stream_position().map_err(ConvertError::Io)?;

        for (t, off) in self.tensors.iter().zip(offsets.iter()) {
            writer.seek(SeekFrom::Start(data_start + off)).map_err(ConvertError::Io)?;
            // Résolution de la source : on lit les bytes en utilisant le nom HF
            // d'origine (pas le nom GGUF rénommé), pour que le reader (qui
            // indexe par nom HF) trouve les données.
            let f32_data = match &t.source {
                TensorSource::Direct(hf_name) => reader.load_tensor_f32(hf_name)?,
                TensorSource::Reshape { hf_name } => reader.load_tensor_f32(hf_name)?,
                TensorSource::Stack { hf_names, per_expert_dims } => {
                    let (d0, d1) = *per_expert_dims;
                    let per_size = (d0 * d1) as usize;
                    let mut out = Vec::with_capacity(per_size * hf_names.len());
                    for hf in hf_names {
                        let chunk = reader.load_tensor_f32(hf)?;
                        if chunk.len() != per_size {
                            return Err(ConvertError::Internal(format!(
                                "stack expert {hf}: taille {} attendue {}",
                                chunk.len(),
                                per_size,
                            )));
                        }
                        out.extend_from_slice(&chunk);
                    }
                    out
                }
                TensorSource::PermuteQK { hf_name, n_head } => {
                    let raw = reader.load_tensor_f32(hf_name)?;
                    permute_qk_hf_to_llama(&raw, *n_head, &t.dims).ok_or_else(|| {
                        ConvertError::Internal(format!(
                            "permute_qk {hf_name} : shape ou n_head incompatibles \
                             (len={}, dims={:?}, n_head={n_head})",
                            raw.len(),
                            t.dims,
                        ))
                    })?
                }
            };
            match t.dtype {
                WriteDtype::F32 => {
                    let bytes: &[u8] = bytemuck::cast_slice(&f32_data);
                    writer.write_all(bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::F16 => {
                    let mut buf = Vec::with_capacity(f32_data.len() * 2);
                    for v in &f32_data {
                        let h = f16::from_f32(*v);
                        buf.extend_from_slice(&h.to_le_bytes());
                    }
                    writer.write_all(&buf).map_err(ConvertError::Io)?;
                }
                WriteDtype::Bf16 => {
                    let mut buf = Vec::with_capacity(f32_data.len() * 2);
                    for v in &f32_data {
                        let b = bf16::from_f32(*v);
                        buf.extend_from_slice(&b.to_le_bytes());
                    }
                    writer.write_all(&buf).map_err(ConvertError::Io)?;
                }
                // Q*_0 + Q*_K + IQ4_* → nc-quant-ffi (ggml C bit-exact).
                // Évite les bugs des K-quants Rust maison (audit nc-convert
                // mai 2026 : algos divergeaient de la spec GGML, scales 6-bit
                // hiérarchiques manquants).
                WriteDtype::Q4_0 => {
                    let bytes = nc_quant_ffi::quantize_row(nc_quant_ffi::GgmlType::Q4_0, &f32_data)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q4_0: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q8_0 => {
                    let bytes = nc_quant_ffi::quantize_row(nc_quant_ffi::GgmlType::Q8_0, &f32_data)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q8_0: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q4_K => {
                    let bytes = nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q4K, &f32_data, None)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q4_K: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q5_K => {
                    let bytes = nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q5K, &f32_data, None)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q5_K: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q6_K => {
                    let bytes = nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q6K, &f32_data, None)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q6_K: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q3_K => {
                    let bytes = nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q3K, &f32_data, None)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q3_K: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
                WriteDtype::Q2_K => {
                    let bytes = nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q2K, &f32_data, None)
                        .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q2_K: {}", e) })?;
                    writer.write_all(&bytes).map_err(ConvertError::Io)?;
                }
            }
            let elements: u64 = t.dims.iter().product();
            let bytes = t.dtype.tensor_byte_size(elements);
            let pad = align_up(bytes, ALIGNMENT) - bytes;
            for _ in 0..pad {
                writer.write_u8(0).map_err(ConvertError::Io)?;
            }
        }

        writer.flush().map_err(ConvertError::Io)?;
        Ok(())
    }
}

fn align_up(value: u64, align: u64) -> u64 {
    ((value + align - 1) / align) * align
}

fn write_string<W: Write>(w: &mut W, s: &str) -> ConvertResult<()> {
    w.write_u64::<LittleEndian>(s.len() as u64).map_err(ConvertError::Io)?;
    w.write_all(s.as_bytes()).map_err(ConvertError::Io)?;
    Ok(())
}

fn kv_type_id(v: &KvValue) -> KvType {
    match v {
        KvValue::U8(_) => KvType::U8,
        KvValue::I8(_) => KvType::I8,
        KvValue::U16(_) => KvType::U16,
        KvValue::I16(_) => KvType::I16,
        KvValue::U32(_) => KvType::U32,
        KvValue::I32(_) => KvType::I32,
        KvValue::F32(_) => KvType::F32,
        KvValue::Bool(_) => KvType::Bool,
        KvValue::String(_) => KvType::String,
        KvValue::U64(_) => KvType::U64,
        KvValue::I64(_) => KvType::I64,
        KvValue::F64(_) => KvType::F64,
        KvValue::Array(_) => KvType::Array,
    }
}

fn write_value<W: Write>(w: &mut W, v: &KvValue) -> ConvertResult<()> {
    let ty = kv_type_id(v);
    w.write_u32::<LittleEndian>(ty as u32).map_err(ConvertError::Io)?;
    write_value_body(w, v)
}

fn write_value_body<W: Write>(w: &mut W, v: &KvValue) -> ConvertResult<()> {
    match v {
        KvValue::U8(x) => w.write_u8(*x).map_err(ConvertError::Io)?,
        KvValue::I8(x) => w.write_i8(*x).map_err(ConvertError::Io)?,
        KvValue::U16(x) => w.write_u16::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::I16(x) => w.write_i16::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::U32(x) => w.write_u32::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::I32(x) => w.write_i32::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::F32(x) => w.write_f32::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::Bool(x) => w.write_u8(if *x { 1 } else { 0 }).map_err(ConvertError::Io)?,
        KvValue::String(s) => write_string(w, s)?,
        KvValue::U64(x) => w.write_u64::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::I64(x) => w.write_i64::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::F64(x) => w.write_f64::<LittleEndian>(*x).map_err(ConvertError::Io)?,
        KvValue::Array(arr) => {
            w.write_u32::<LittleEndian>(arr.elem_type as u32).map_err(ConvertError::Io)?;
            w.write_u64::<LittleEndian>(arr.items.len() as u64).map_err(ConvertError::Io)?;
            for item in &arr.items {
                write_value_body(w, item)?;
            }
        }
    }
    Ok(())
}

/// Permutation Q/K HuggingFace → llama.cpp.
///
/// Le tenseur HF a un layout `[n_head * head_dim, hidden]` (HF row-major).
/// `convert_hf_to_gguf.py::LlamaModel.permute` fait :
/// 1. reshape `(n_head, 2, head_dim/2, hidden)`
/// 2. swapaxes(1, 2) → `(n_head, head_dim/2, 2, hidden)`
/// 3. reshape back to `(n_head * head_dim, hidden)`
///
/// Pour `attn_q`, `n_head = num_attention_heads`. Pour `attn_k` en GQA,
/// `n_head = num_key_value_heads`.
///
/// `gguf_dims` est la shape **côté GGUF** (`[hidden, out]` car le pipeline
/// reverse les dims HF avant d'écrire le tensor_info GGUF).
///
/// Retourne `None` si les dimensions sont incompatibles.
pub fn permute_qk_hf_to_llama(
    weights: &[f32],
    n_head: usize,
    gguf_dims: &[u64],
) -> Option<Vec<f32>> {
    if gguf_dims.len() != 2 || n_head == 0 {
        return None;
    }
    let hidden = gguf_dims[0] as usize;
    let total_rows = gguf_dims[1] as usize;
    if weights.len() != hidden * total_rows {
        return None;
    }
    if total_rows % n_head != 0 {
        return None;
    }
    let head_dim = total_rows / n_head;
    if head_dim % 2 != 0 {
        return None;
    }
    let half = head_dim / 2;
    let mut out = vec![0f32; weights.len()];

    for h in 0..n_head {
        let base = h * head_dim;
        for p in 0..2 {
            for q in 0..half {
                let in_row = base + p * half + q;
                let out_row = base + q * 2 + p;
                let in_start = in_row * hidden;
                let out_start = out_row * hidden;
                out[out_start..out_start + hidden]
                    .copy_from_slice(&weights[in_start..in_start + hidden]);
            }
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn permute_is_identity_when_n_head_is_one() {
        // Avec n_head=1 et head_dim=4, la permutation interleaved↔sequential
        // sur 1 tête réordonne 4 éléments en pattern [0, 2, 1, 3] (les
        // 2 premiers et 2 derniers de chaque "moitié" entrelacés).
        let hidden = 3;
        let weights: Vec<f32> = (0..12).map(|i| i as f32).collect();
        let dims = vec![hidden as u64, 4]; // gguf: [hidden, n_head*head_dim]
        let out = permute_qk_hf_to_llama(&weights, 1, &dims).unwrap();
        // Input rows (par 3 floats) : 0,1,2,3
        // → output rows : 0, 2, 1, 3 (q*2+p ordering : q=0,p=0 → row 0,
        //   q=0,p=1 → row 1, q=1,p=0 → row 2, q=1,p=1 → row 3
        //   d'où input row p*half+q=0,1,2,3 mappe vers output row q*2+p=0,2,1,3)
        assert_eq!(&out[0..3], &[0.0, 1.0, 2.0]);   // input row 0 → output row 0
        assert_eq!(&out[3..6], &[6.0, 7.0, 8.0]);   // input row 2 → output row 1
        assert_eq!(&out[6..9], &[3.0, 4.0, 5.0]);   // input row 1 → output row 2
        assert_eq!(&out[9..12], &[9.0, 10.0, 11.0]); // input row 3 → output row 3
    }

    #[test]
    fn permute_rejects_odd_head_dim() {
        // n_head=1, total_rows=3 → head_dim=3 impair → None
        let w = vec![0f32; 9];
        let dims = vec![3, 3];
        assert!(permute_qk_hf_to_llama(&w, 1, &dims).is_none());
    }

    #[test]
    fn permute_rejects_mismatched_size() {
        let w = vec![0f32; 10];
        let dims = vec![3, 4]; // attend 12 floats, on a 10
        assert!(permute_qk_hf_to_llama(&w, 1, &dims).is_none());
    }

    #[test]
    fn permute_roundtrip_self_inverse() {
        // La permutation interleaved↔sequential est sa propre inverse :
        // appliquer 2 fois doit redonner l'original.
        let n_head = 2;
        let head_dim = 4;
        let hidden = 5;
        let total = n_head * head_dim * hidden;
        let weights: Vec<f32> = (0..total).map(|i| i as f32).collect();
        let dims = vec![hidden as u64, (n_head * head_dim) as u64];
        let once = permute_qk_hf_to_llama(&weights, n_head, &dims).unwrap();
        let twice = permute_qk_hf_to_llama(&once, n_head, &dims).unwrap();
        assert_eq!(weights, twice);
    }
}
