//! Lecteur GGUF v3 minimal, suffisant pour le validator.
//!
//! TODO refactor : ce module est une copie verbatim (avec adaptations
//! mineures) de `nc-convert/src/gguf.rs`. La duplication évite de pull
//! tout `nc-convert` comme dépendance du validator. Quand l'API se
//! stabilise, extraire vers `nc-common` et faire dépendre les deux crates.

use anyhow::{anyhow, Result};
use byteorder::{LittleEndian, ReadBytesExt};
use memmap2::Mmap;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;

pub const GGUF_MAGIC: u32 = 0x46554747;
pub const GGUF_VERSION: u32 = 3;

/// Types GGML — mapping bit-exact avec `enum ggml_type` C.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum GgmlType {
    F32 = 0,
    F16 = 1,
    Q4_0 = 2,
    Q4_1 = 3,
    Q5_0 = 6,
    Q5_1 = 7,
    Q8_0 = 8,
    Q8_1 = 9,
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
    I8 = 24,
    I16 = 25,
    I32 = 26,
    I64 = 27,
    F64 = 28,
    Iq1M = 29,
    Bf16 = 30,
    Unknown = 999,
}

impl From<u32> for GgmlType {
    fn from(v: u32) -> Self {
        match v {
            0 => Self::F32,
            1 => Self::F16,
            2 => Self::Q4_0,
            3 => Self::Q4_1,
            6 => Self::Q5_0,
            7 => Self::Q5_1,
            8 => Self::Q8_0,
            9 => Self::Q8_1,
            10 => Self::Q2K,
            11 => Self::Q3K,
            12 => Self::Q4K,
            13 => Self::Q5K,
            14 => Self::Q6K,
            15 => Self::Q8K,
            16 => Self::Iq2Xxs,
            17 => Self::Iq2Xs,
            18 => Self::Iq3Xxs,
            19 => Self::Iq1S,
            20 => Self::Iq4Nl,
            21 => Self::Iq3S,
            22 => Self::Iq2S,
            23 => Self::Iq4Xs,
            24 => Self::I8,
            25 => Self::I16,
            26 => Self::I32,
            27 => Self::I64,
            28 => Self::F64,
            29 => Self::Iq1M,
            30 => Self::Bf16,
            _ => Self::Unknown,
        }
    }
}

impl GgmlType {
    /// `true` si une dé-quantization vers F32 est disponible via nc-quant-ffi.
    pub fn has_dequantize(self) -> bool {
        matches!(
            self,
            Self::Q2K | Self::Q3K | Self::Q4K | Self::Q5K | Self::Q6K | Self::Q8K
        )
    }
}

#[derive(Debug, Clone, Copy)]
pub enum GgufMetadataValueType {
    Uint8 = 0,
    Int8 = 1,
    Uint16 = 2,
    Int16 = 3,
    Uint32 = 4,
    Int32 = 5,
    Float32 = 6,
    Bool = 7,
    String = 8,
    Array = 9,
    Uint64 = 10,
    Int64 = 11,
    Float64 = 12,
}

impl TryFrom<u32> for GgufMetadataValueType {
    type Error = anyhow::Error;
    fn try_from(v: u32) -> Result<Self> {
        match v {
            0 => Ok(Self::Uint8),
            1 => Ok(Self::Int8),
            2 => Ok(Self::Uint16),
            3 => Ok(Self::Int16),
            4 => Ok(Self::Uint32),
            5 => Ok(Self::Int32),
            6 => Ok(Self::Float32),
            7 => Ok(Self::Bool),
            8 => Ok(Self::String),
            9 => Ok(Self::Array),
            10 => Ok(Self::Uint64),
            11 => Ok(Self::Int64),
            12 => Ok(Self::Float64),
            _ => Err(anyhow!("Type de métadonnée inconnu : {v}")),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum GgufMetadataValue {
    Uint8(u8),
    Int8(i8),
    Uint16(u16),
    Int16(i16),
    Uint32(u32),
    Int32(i32),
    Float32(f32),
    Bool(bool),
    String(String),
    Array(Vec<GgufMetadataValue>),
    Uint64(u64),
    Int64(i64),
    Float64(f64),
}

impl GgufMetadataValue {
    /// Rendu compact pour les rapports diff. Tronque les arrays longs.
    pub fn summary(&self) -> String {
        match self {
            Self::Uint8(v) => format!("u8({v})"),
            Self::Int8(v) => format!("i8({v})"),
            Self::Uint16(v) => format!("u16({v})"),
            Self::Int16(v) => format!("i16({v})"),
            Self::Uint32(v) => format!("u32({v})"),
            Self::Int32(v) => format!("i32({v})"),
            Self::Float32(v) => format!("f32({v})"),
            Self::Bool(v) => format!("bool({v})"),
            Self::String(v) => {
                if v.len() > 80 {
                    format!("string({:?}...{} chars)", &v[..70], v.len())
                } else {
                    format!("string({v:?})")
                }
            }
            Self::Uint64(v) => format!("u64({v})"),
            Self::Int64(v) => format!("i64({v})"),
            Self::Float64(v) => format!("f64({v})"),
            Self::Array(items) => {
                if items.len() > 4 {
                    format!(
                        "array[{}]({}, {}, ..., {})",
                        items.len(),
                        items[0].summary(),
                        items[1].summary(),
                        items[items.len() - 1].summary()
                    )
                } else {
                    let parts: Vec<String> = items.iter().map(|x| x.summary()).collect();
                    format!("array[{}]({})", items.len(), parts.join(", "))
                }
            }
        }
    }
}

#[derive(Debug, Clone)]
pub struct GgufTensorInfo {
    pub name: String,
    pub dimensions: Vec<u64>,
    pub ggml_type: GgmlType,
    pub offset: u64,
}

impl GgufTensorInfo {
    pub fn n_elements(&self) -> u64 {
        self.dimensions.iter().product()
    }
}

pub struct GgufFile {
    pub header_version: u32,
    pub metadata: HashMap<String, GgufMetadataValue>,
    pub tensors: Vec<GgufTensorInfo>,
    pub data_offset: u64,
    mmap: Mmap,
}

impl GgufFile {
    pub fn load<P: AsRef<Path>>(path: P) -> Result<Self> {
        let file = File::open(&path)
            .map_err(|e| anyhow!("Ouverture {:?} échouée : {e}", path.as_ref()))?;
        let mmap = unsafe { Mmap::map(&file)? };
        let mut cursor = Cursor::new(&mmap[..]);

        let magic = cursor.read_u32::<LittleEndian>()?;
        if magic != GGUF_MAGIC {
            return Err(anyhow!(
                "Magic GGUF invalide : 0x{magic:08x} (attendu 0x{:08x} = 'GGUF')",
                GGUF_MAGIC
            ));
        }
        let version = cursor.read_u32::<LittleEndian>()?;
        if version != GGUF_VERSION {
            return Err(anyhow!(
                "Version GGUF {version} non supportée (seule v3 est implémentée)"
            ));
        }
        let tensor_count = cursor.read_u64::<LittleEndian>()?;
        let kv_count = cursor.read_u64::<LittleEndian>()?;

        if kv_count > 100_000 {
            return Err(anyhow!("kv_count = {kv_count} dépasse la limite de sécurité"));
        }

        let mut metadata = HashMap::new();
        for _ in 0..kv_count {
            let key = read_string(&mut cursor)?;
            let type_id = cursor.read_u32::<LittleEndian>()?;
            let val_type = GgufMetadataValueType::try_from(type_id)?;
            let val = read_value(&mut cursor, val_type)?;
            metadata.insert(key, val);
        }

        let mut tensors = Vec::with_capacity(tensor_count as usize);
        for _ in 0..tensor_count {
            let name = read_string(&mut cursor)?;
            let n_dims = cursor.read_u32::<LittleEndian>()?;
            let mut dims = Vec::with_capacity(n_dims as usize);
            for _ in 0..n_dims {
                dims.push(cursor.read_u64::<LittleEndian>()?);
            }
            let type_id = cursor.read_u32::<LittleEndian>()?;
            let offset = cursor.read_u64::<LittleEndian>()?;

            tensors.push(GgufTensorInfo {
                name,
                dimensions: dims,
                ggml_type: GgmlType::from(type_id),
                offset,
            });
        }

        let pos = cursor.position();
        let alignment = match metadata.get("general.alignment") {
            Some(GgufMetadataValue::Uint32(v)) => *v as u64,
            Some(GgufMetadataValue::Uint16(v)) => *v as u64,
            Some(GgufMetadataValue::Uint8(v)) => *v as u64,
            _ => 32,
        };
        let padding = (alignment - (pos % alignment)) % alignment;
        let data_offset = pos + padding;

        Ok(Self {
            header_version: version,
            metadata,
            tensors,
            data_offset,
            mmap,
        })
    }

    /// Vue zero-copy sur les octets bruts d'un tenseur.
    pub fn tensor_bytes(&self, info: &GgufTensorInfo) -> Result<&[u8]> {
        let start = (self.data_offset + info.offset) as usize;
        let elements = info.n_elements();
        let size = ggml_row_size(info.ggml_type, elements)?;
        let end = start + size;
        if end > self.mmap.len() {
            return Err(anyhow!(
                "Tenseur {:?} hors limites : besoin {} octets, fichier {} octets",
                info.name,
                size,
                self.mmap.len()
            ));
        }
        Ok(&self.mmap[start..end])
    }
}

/// Taille en octets pour `n` éléments d'un type GGML.
pub fn ggml_row_size(ty: GgmlType, n: u64) -> Result<usize> {
    let (block_size, type_size): (u64, u64) = match ty {
        GgmlType::F32 => (1, 4),
        GgmlType::F16 | GgmlType::Bf16 => (1, 2),
        GgmlType::F64 | GgmlType::I64 => (1, 8),
        GgmlType::I8 => (1, 1),
        GgmlType::I16 => (1, 2),
        GgmlType::I32 => (1, 4),
        GgmlType::Q4_0 => (32, 18),
        GgmlType::Q4_1 => (32, 20),
        GgmlType::Q5_0 => (32, 22),
        GgmlType::Q5_1 => (32, 24),
        GgmlType::Q8_0 => (32, 34),
        GgmlType::Q8_1 => (32, 36),
        GgmlType::Q2K => (256, 84),
        GgmlType::Q3K => (256, 110),
        GgmlType::Q4K => (256, 144),
        GgmlType::Q5K => (256, 176),
        GgmlType::Q6K => (256, 210),
        GgmlType::Q8K => (256, 292),
        GgmlType::Iq2Xxs => (256, 66),
        GgmlType::Iq2Xs => (256, 74),
        GgmlType::Iq3Xxs => (256, 98),
        GgmlType::Iq2S => (256, 82),
        GgmlType::Iq3S => (256, 110),
        GgmlType::Iq1S => (256, 50),
        GgmlType::Iq1M => (256, 56),
        GgmlType::Iq4Nl => (32, 18),
        GgmlType::Iq4Xs => (256, 136),
        GgmlType::Unknown => return Err(anyhow!("Type GGML inconnu")),
    };
    if n % block_size != 0 {
        return Err(anyhow!(
            "n_elements={n} non divisible par block_size={block_size}"
        ));
    }
    Ok(((n / block_size) * type_size) as usize)
}

// ── Helpers de bas niveau ────────────────────────────────────────────────────

fn read_string(cursor: &mut Cursor<&[u8]>) -> Result<String> {
    let len = cursor.read_u64::<LittleEndian>()?;
    if len > 10_000_000 {
        return Err(anyhow!("string GGUF de longueur {len} suspecte"));
    }
    let mut buf = vec![0u8; len as usize];
    cursor.read_exact(&mut buf)?;
    Ok(String::from_utf8(buf)?)
}

fn read_value(cursor: &mut Cursor<&[u8]>, t: GgufMetadataValueType) -> Result<GgufMetadataValue> {
    use GgufMetadataValue::*;
    Ok(match t {
        GgufMetadataValueType::Uint8 => Uint8(cursor.read_u8()?),
        GgufMetadataValueType::Int8 => Int8(cursor.read_i8()?),
        GgufMetadataValueType::Uint16 => Uint16(cursor.read_u16::<LittleEndian>()?),
        GgufMetadataValueType::Int16 => Int16(cursor.read_i16::<LittleEndian>()?),
        GgufMetadataValueType::Uint32 => Uint32(cursor.read_u32::<LittleEndian>()?),
        GgufMetadataValueType::Int32 => Int32(cursor.read_i32::<LittleEndian>()?),
        GgufMetadataValueType::Float32 => Float32(cursor.read_f32::<LittleEndian>()?),
        GgufMetadataValueType::Bool => Bool(cursor.read_u8()? != 0),
        GgufMetadataValueType::String => String(read_string(cursor)?),
        GgufMetadataValueType::Array => {
            let type_id = cursor.read_u32::<LittleEndian>()?;
            let item_type = GgufMetadataValueType::try_from(type_id)?;
            let len = cursor.read_u64::<LittleEndian>()?;
            if len > 10_000_000 {
                return Err(anyhow!("array GGUF de longueur {len} suspecte"));
            }
            let mut arr = Vec::with_capacity(len as usize);
            for _ in 0..len {
                arr.push(read_value(cursor, item_type)?);
            }
            Array(arr)
        }
        GgufMetadataValueType::Uint64 => Uint64(cursor.read_u64::<LittleEndian>()?),
        GgufMetadataValueType::Int64 => Int64(cursor.read_i64::<LittleEndian>()?),
        GgufMetadataValueType::Float64 => Float64(cursor.read_f64::<LittleEndian>()?),
    })
}
