//! Writer GGUF basé sur la crate `ggus` (InfiniTensor/gguf).
//!
//! Remplacement de `gguf_writer.rs` (writer maison F16/F32/BF16-only) par
//! une implémentation canonique alignée sur le format upstream llama.cpp.
//!
//! Activé via la feature Cargo `ggus-writer`. L'interface publique est
//! identique à celle de `GgufWriter` historique : `new()` / `set_kv()` /
//! `add_tensor()` / `write(reader, output)` — drop-in replacement.

#![cfg(feature = "ggus-writer")]

use crate::error::{ConvertError, ConvertResult};
use crate::reader::ModelReader;
use crate::writer::gguf_writer::{
    KvType, KvValue, TensorPlan, TensorSource, WriteDtype,
};
use byteorder::{LittleEndian, WriteBytesExt};
use ggus::{
    GGmlType, GGufFileHeader, GGufFileWriter, GGufMetaDataValueType, GGufTensorWriter,
};
use half::{bf16, f16};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

const GGUF_VERSION: u32 = 3;

pub struct GgusGgufWriter {
    metadata: BTreeMap<String, KvValue>,
    tensors: Vec<TensorPlan>,
}

impl Default for GgusGgufWriter {
    fn default() -> Self {
        Self::new()
    }
}

impl GgusGgufWriter {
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
        let mut bw = BufWriter::new(file);

        // Signature exacte ggus 0.5.1 :
        //   pub const fn new(version: u32, tensor_count: u64, metadata_kv_count: u64)
        let header = GGufFileHeader::new(
            GGUF_VERSION,
            self.tensors.len() as u64,
            self.metadata.len() as u64,
        );

        let mut fw = GGufFileWriter::new(&mut bw, header)
            .map_err(|e| ConvertError::Internal(format!("ggus header: {e:?}")))?;

        // Ne PAS appeler fw.write_alignment(): doublonne general.alignment
        // hors du compteur n_kv → llama.cpp lit un KV de plus comme tensor info.
        for (key, value) in &self.metadata {
            let (vtype, bytes) = serialize_kv_value(value)?;
            fw.write_meta_kv(key, vtype, &bytes)
                .map_err(|e| ConvertError::Internal(format!("ggus KV {key}: {e:?}")))?;
        }

        // 2. Transition vers TensorWriter
        let mut tw: GGufTensorWriter<_, BytesData> = fw.finish(true);

        // 3. Tenseurs
        for plan in &self.tensors {
            let bytes = encode_tensor_bytes(reader, plan)?;
            let dtype = write_dtype_to_ggml(plan.dtype);
            // ggus 0.5.1: write_tensor(name, ty: GGmlType, shape: &[u64], data: U)
            tw.write_tensor(&plan.name, dtype, plan.dims.as_slice(), BytesData(bytes))
                .map_err(|e| {
                    ConvertError::Internal(format!("ggus tensor {}: {e:?}", plan.name))
                })?;
        }
        tw.finish()
            .map_err(|e| ConvertError::Internal(format!("ggus finalize: {e:?}")))?;
        Ok(())
    }
}

/// `DataFuture` impl pour notre buffer de bytes en mémoire.
/// L'API ggus 0.5.1 attend `fn get(&self) -> &[u8]`.
struct BytesData(Vec<u8>);
impl ggus::DataFuture for BytesData {
    fn get(&self) -> &[u8] {
        &self.0
    }
}

fn write_dtype_to_ggml(d: WriteDtype) -> GGmlType {
    match d {
        WriteDtype::F32 => GGmlType::F32,
        WriteDtype::F16 => GGmlType::F16,
        WriteDtype::Bf16 => GGmlType::BF16,
        // GGUS writer (lib externe) ne mappe pas directement nos variants Q* :
        // pour l'export GGUF quant, utiliser `GgufWriter` (writer/gguf_writer.rs).
        // On retourne F16 par sécurité ; le caller doit utiliser GgufWriter.
        WriteDtype::Q4_0
        | WriteDtype::Q8_0
        | WriteDtype::Q4_K
        | WriteDtype::Q5_K
        | WriteDtype::Q6_K
        | WriteDtype::Q3_K
        | WriteDtype::Q2_K => GGmlType::F16,
    }
}

/// Lit un tenseur via le reader (en utilisant la `source` du plan = nom HF
/// d'origine), applique le dtype et retourne les bytes encodés prêts à
/// écrire dans le GGUF.
fn encode_tensor_bytes<R: ModelReader>(
    reader: &R,
    plan: &TensorPlan,
) -> ConvertResult<Vec<u8>> {
    // 1. Récupérer le f32 selon la source.
    let f32_data = match &plan.source {
        TensorSource::Direct(hf_name) => reader.load_tensor_f32(hf_name)?,
        TensorSource::Reshape { hf_name } => reader.load_tensor_f32(hf_name)?,
        TensorSource::Stack {
            hf_names,
            per_expert_dims,
        } => {
            let (d0, d1) = *per_expert_dims;
            let per = (d0 * d1) as usize;
            let mut out = Vec::with_capacity(per * hf_names.len());
            for hf in hf_names {
                let chunk = reader.load_tensor_f32(hf)?;
                if chunk.len() != per {
                    return Err(ConvertError::Internal(format!(
                        "stack expert {hf}: taille {} attendue {}",
                        chunk.len(),
                        per
                    )));
                }
                out.extend_from_slice(&chunk);
            }
            out
        }
    };

    // 2. Encoder selon dtype.
    Ok(match plan.dtype {
        WriteDtype::F32 => {
            let bytes: &[u8] = bytemuck::cast_slice(&f32_data);
            bytes.to_vec()
        }
        WriteDtype::F16 => {
            let mut buf = Vec::with_capacity(f32_data.len() * 2);
            for v in &f32_data {
                let h = f16::from_f32(*v);
                buf.extend_from_slice(&h.to_le_bytes());
            }
            buf
        }
        WriteDtype::Bf16 => {
            let mut buf = Vec::with_capacity(f32_data.len() * 2);
            for v in &f32_data {
                let b = bf16::from_f32(*v);
                buf.extend_from_slice(&b.to_le_bytes());
            }
            buf
        }
        // Quantification via nc-quant-ffi (ggml C bit-exact). Cf. note dans
        // gguf_writer.rs : les K-quants Rust maison divergeaient de la spec.
        WriteDtype::Q4_0 => nc_quant_ffi::quantize_row(nc_quant_ffi::GgmlType::Q4_0, &f32_data)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q4_0: {}", e) })?,
        WriteDtype::Q8_0 => nc_quant_ffi::quantize_row(nc_quant_ffi::GgmlType::Q8_0, &f32_data)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q8_0: {}", e) })?,
        WriteDtype::Q4_K => nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q4K, &f32_data, None)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q4_K: {}", e) })?,
        WriteDtype::Q5_K => nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q5K, &f32_data, None)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q5_K: {}", e) })?,
        WriteDtype::Q6_K => nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q6K, &f32_data, None)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q6_K: {}", e) })?,
        WriteDtype::Q3_K => nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q3K, &f32_data, None)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q3_K: {}", e) })?,
        WriteDtype::Q2_K => nc_quant_ffi::quantize(nc_quant_ffi::GgmlType::Q2K, &f32_data, None)
            .map_err(|e| ConvertError::QuantizationFailed { reason: format!("Q2_K: {}", e) })?,
    })
}

/// Sérialise un `KvValue` au format binaire attendu par `ggus::write_meta_kv`.
fn serialize_kv_value(v: &KvValue) -> ConvertResult<(GGufMetaDataValueType, Vec<u8>)> {
    let mut buf: Vec<u8> = Vec::new();
    let vt = match v {
        KvValue::U8(x) => {
            buf.push(*x);
            GGufMetaDataValueType::U8
        }
        KvValue::I8(x) => {
            buf.push(*x as u8);
            GGufMetaDataValueType::I8
        }
        KvValue::U16(x) => {
            buf.write_u16::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::U16
        }
        KvValue::I16(x) => {
            buf.write_i16::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::I16
        }
        KvValue::U32(x) => {
            buf.write_u32::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::U32
        }
        KvValue::I32(x) => {
            buf.write_i32::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::I32
        }
        KvValue::U64(x) => {
            buf.write_u64::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::U64
        }
        KvValue::I64(x) => {
            buf.write_i64::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::I64
        }
        KvValue::F32(x) => {
            buf.write_f32::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::F32
        }
        KvValue::F64(x) => {
            buf.write_f64::<LittleEndian>(*x)
                .map_err(ConvertError::Io)?;
            GGufMetaDataValueType::F64
        }
        KvValue::Bool(b) => {
            buf.push(if *b { 1 } else { 0 });
            GGufMetaDataValueType::Bool
        }
        KvValue::String(s) => {
            buf.write_u64::<LittleEndian>(s.len() as u64)
                .map_err(ConvertError::Io)?;
            buf.extend_from_slice(s.as_bytes());
            GGufMetaDataValueType::String
        }
        KvValue::Array(arr) => {
            // Format GGUF Array : <inner_type: u32> <count: u64> <items...>
            // KvArray dans gguf_writer.rs expose le champ `elem_type` (pas `inner_type`).
            buf.write_u32::<LittleEndian>(kv_type_to_ggus_id(arr.elem_type))
                .map_err(ConvertError::Io)?;
            buf.write_u64::<LittleEndian>(arr.items.len() as u64)
                .map_err(ConvertError::Io)?;
            for item in &arr.items {
                let (_, sub) = serialize_kv_value(item)?;
                buf.extend_from_slice(&sub);
            }
            GGufMetaDataValueType::Array
        }
    };
    Ok((vt, buf))
}

fn kv_type_to_ggus_id(t: KvType) -> u32 {
    // GGUF spec: U8=0, I8=1, U16=2, I16=3, U32=4, I32=5, F32=6, Bool=7,
    // String=8, Array=9, U64=10, I64=11, F64=12.
    match t {
        KvType::U8 => 0,
        KvType::I8 => 1,
        KvType::U16 => 2,
        KvType::I16 => 3,
        KvType::U32 => 4,
        KvType::I32 => 5,
        KvType::F32 => 6,
        KvType::Bool => 7,
        KvType::String => 8,
        KvType::Array => 9,
        KvType::U64 => 10,
        KvType::I64 => 11,
        KvType::F64 => 12,
    }
}
