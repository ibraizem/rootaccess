use crate::error::{ConvertError, ConvertResult};
use crate::gguf::{GgmlType, GgufFile, GgufMetadataValue};
use crate::models::ModelConfig;
use crate::writer::AicWriter;
use ed25519_dalek::SigningKey;
use nc_common::format::TensorType;
use std::path::Path;

pub fn gguf_to_aic(
    gguf_path: &Path,
    config: &ModelConfig,
    output_path: &Path,
    signing_key: Option<&SigningKey>,
) -> ConvertResult<()> {
    let file = GgufFile::load(gguf_path)
        .map_err(|e| ConvertError::Internal(format!("GGUF load: {e:#}")))?;

    let n = file.tensors.len();
    let mut writer = AicWriter::create(output_path, n)?;
    writer.set_topology(config);
    let names: Vec<String> = file.tensors.iter().map(|t| t.name.clone()).collect();
    writer.detect_features(&names);
    writer.start()?;

    for tensor in &file.tensors {
        let dtype = ggml_to_aic(tensor.ggml_type)?;
        let raw = file
            .get_tensor_data(tensor)
            .map_err(|e| ConvertError::Internal(format!("get data {}: {e:#}", tensor.name)))?;
        let checksum = crc32fast::hash(raw);
        writer.add_tensor(&tensor.name, &tensor.dimensions, dtype, raw, checksum)?;
    }

    let metadata = encode_metadata(&file)?;
    writer.finalize(Some(&metadata), signing_key)?;
    Ok(())
}

fn ggml_to_aic(t: GgmlType) -> ConvertResult<TensorType> {
    Ok(match t {
        GgmlType::F32 => TensorType::F32,
        GgmlType::F16 => TensorType::F16,
        GgmlType::Q4_0 => TensorType::Q40,
        GgmlType::Q4_1 => TensorType::Q41,
        GgmlType::Q5_0 => TensorType::Q50,
        GgmlType::Q5_1 => TensorType::Q51,
        GgmlType::Q8_0 => TensorType::Q80,
        GgmlType::Q8_1 => TensorType::Q81,
        GgmlType::Q2K => TensorType::Q2K,
        GgmlType::Q3K => TensorType::Q3K,
        GgmlType::Q4K => TensorType::Q4K,
        GgmlType::Q5K => TensorType::Q5K,
        GgmlType::Q6K => TensorType::Q6K,
        GgmlType::Iq2Xxs => TensorType::Iq2Xxs,
        GgmlType::Iq2Xs => TensorType::Iq2Xs,
        GgmlType::Iq2S => TensorType::Iq2S,
        GgmlType::Iq2M => TensorType::Iq2M,
        GgmlType::Iq3Xxs => TensorType::Iq3Xxs,
        GgmlType::Iq3Xs => TensorType::Iq3Xs,
        GgmlType::Iq3S => TensorType::Iq3S,
        GgmlType::Iq3M => TensorType::Iq3M,
        GgmlType::Iq1S => TensorType::Iq1S,
        GgmlType::Iq1M => TensorType::Iq1M,
        GgmlType::Iq4Nl => TensorType::Iq4Nl,
        GgmlType::Iq4Xs => TensorType::IQ4XS,
        GgmlType::Bf16 => TensorType::Bf16,
        GgmlType::Tq10 => TensorType::Tq10,
        GgmlType::Tq20 => TensorType::Tq20,
        GgmlType::Q10 => TensorType::Q10,
        GgmlType::Tq31s => TensorType::Tq31s,
        GgmlType::Tq41s => TensorType::Tq41s,
        GgmlType::I8 | GgmlType::I16 | GgmlType::I32 | GgmlType::I64 | GgmlType::F64 | GgmlType::Q8K
        | GgmlType::Q4_2 | GgmlType::Q4_3 => {
            return Err(ConvertError::UnsupportedFormat {
                format: format!("ggml_type {:?} non mappable vers AIC", t),
            })
        }
        GgmlType::Unknown => {
            return Err(ConvertError::UnsupportedFormat {
                format: "ggml_type Unknown".into(),
            })
        }
    })
}

fn encode_metadata(file: &GgufFile) -> ConvertResult<Vec<u8>> {
    let mut map = serde_json::Map::new();
    for (k, v) in &file.metadata {
        map.insert(k.clone(), gguf_to_json(v));
    }
    serde_json::to_vec(&serde_json::Value::Object(map))
        .map_err(|e| ConvertError::Internal(format!("metadata json: {e}")))
}

fn gguf_to_json(v: &GgufMetadataValue) -> serde_json::Value {
    use GgufMetadataValue::*;
    match v {
        Uint8(x) => (*x as u64).into(),
        Int8(x) => (*x as i64).into(),
        Uint16(x) => (*x as u64).into(),
        Int16(x) => (*x as i64).into(),
        Uint32(x) => (*x as u64).into(),
        Int32(x) => (*x as i64).into(),
        Float32(x) => (*x as f64).into(),
        Bool(x) => (*x).into(),
        String(x) => x.clone().into(),
        Array(arr) => serde_json::Value::Array(arr.iter().map(gguf_to_json).collect()),
        Uint64(x) => (*x).into(),
        Int64(x) => (*x).into(),
        Float64(x) => (*x).into(),
    }
}
