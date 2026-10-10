use anyhow::{anyhow, Result};
use byteorder::{LittleEndian, ReadBytesExt};
use memmap2::Mmap;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::Path;

// --- CONSTANTES ---
/// Magic number identifiant un fichier GGUF ("GGUF" en ASCII).
pub const GGUF_MAGIC: u32 = 0x46554747;
/// Version supportée du format GGUF.
pub const GGUF_VERSION: u32 = 3;

// --- ENUMÉRATIONS TYPES (SOTA GGML) ---
/// Types de données GGML supportés par le format GGUF.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u32)]
pub enum GgmlType {
    F32     = 0,
    F16     = 1,
    Q4_0    = 2,
    Q4_1    = 3,
    Q4_2    = 4,
    Q4_3    = 5,
    Q5_0    = 6,
    Q5_1    = 7,
    Q8_0    = 8,
    Q8_1    = 9,
    Q2K     = 10,
    Q3K     = 11,
    Q4K     = 12,
    Q5K     = 13,
    Q6K     = 14,
    Q8K     = 15,
    Iq2Xxs  = 16,
    Iq2Xs   = 17,
    Iq3Xxs  = 18,
    Iq1S    = 19,
    Iq4Nl   = 20,
    Iq3S    = 21,
    Iq2S    = 22,
    Iq4Xs   = 23,
    I8      = 24,
    I16     = 25,
    I32     = 26,
    I64     = 27,
    F64     = 28,
    Iq1M    = 29,
    Bf16    = 30,
    Iq2M    = 31,
    Iq3M    = 32,
    Iq3Xs   = 33,
    Tq10    = 34,
    Tq20    = 35,
    Q10     = 41,
    Tq31s   = 45,
    Tq41s   = 46,
    Unknown = 999,
}

impl From<u32> for GgmlType {
    fn from(v: u32) -> Self {
        match v {
            0 => Self::F32,
            1 => Self::F16,
            2 => Self::Q4_0,
            3 => Self::Q4_1,
            4 => Self::Q4_2,
            5 => Self::Q4_3,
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
            31 => Self::Iq2M,
            32 => Self::Iq3M,
            33 => Self::Iq3Xs,
            34 => Self::Tq10,
            35 => Self::Tq20,
            41 => Self::Q10,
            45 => Self::Tq31s,
            46 => Self::Tq41s,
            _ => Self::Unknown,
        }
    }
}

// --- STRUCTURES METADATA ---

/// Types de valeurs possibles pour les métadonnées GGUF.
#[derive(Debug, Clone, Copy)]
pub enum GgufMetadataValueType {
    Uint8 = 0, Int8 = 1, Uint16 = 2, Int16 = 3, Uint32 = 4, Int32 = 5,
    Float32 = 6, Bool = 7, String = 8, Array = 9, Uint64 = 10, Int64 = 11, Float64 = 12,
}

impl TryFrom<u32> for GgufMetadataValueType {
    type Error = anyhow::Error;
    fn try_from(v: u32) -> Result<Self, Self::Error> {
        match v {
            0 => Ok(Self::Uint8), 1 => Ok(Self::Int8), 2 => Ok(Self::Uint16), 3 => Ok(Self::Int16),
            4 => Ok(Self::Uint32), 5 => Ok(Self::Int32), 6 => Ok(Self::Float32), 7 => Ok(Self::Bool),
            8 => Ok(Self::String), 9 => Ok(Self::Array), 10 => Ok(Self::Uint64), 11 => Ok(Self::Int64),
            12 => Ok(Self::Float64), _ => Err(anyhow!("Type de métadonnée inconnu {}", v)),
        }
    }
}

/// Valeur d'une métadonnée GGUF.
#[derive(Debug, Clone)]
pub enum GgufMetadataValue {
    Uint8(u8), Int8(i8), Uint16(u16), Int16(i16), Uint32(u32), Int32(i32),
    Float32(f32), Bool(bool), String(String), Array(Vec<GgufMetadataValue>),
    Uint64(u64), Int64(i64), Float64(f64),
}

// --- STRUCTURES FICHIER ---

/// Informations sur un tenseur au sein d'un fichier GGUF.
#[derive(Debug)]
pub struct GgufTensorInfo {
    pub name: String,
    pub dimensions: Vec<u64>,
    pub ggml_type: GgmlType,
    pub offset: u64, // Relatif au début de la zone de données (data_offset)
}

/// Représentation d'un fichier GGUF mappé en mémoire.
pub struct GgufFile {
    pub header_version: u32,
    pub metadata: HashMap<String, GgufMetadataValue>,
    pub tensors: Vec<GgufTensorInfo>,
    pub data_offset: u64,
    mmap: Mmap,
}

// --- IMPLÉMENTATION PRINCIPALE ---

impl GgufFile {
    /// Charge un fichier GGUF via memory-mapping.
    pub fn load<P: AsRef<Path>>(path: P) -> Result<Self> {
        let file = File::open(path)?;
        let mmap = unsafe { Mmap::map(&file)? };
        let mut cursor = Cursor::new(&mmap[..]);

        // 1. Lecture de l'en-tête (Header)
        let magic = cursor.read_u32::<LittleEndian>()?;
        if magic != GGUF_MAGIC {
            return Err(anyhow!("Magic GGUF invalide : {:x}", magic));
        }
        let version = cursor.read_u32::<LittleEndian>()?;
        if version != GGUF_VERSION {
            return Err(anyhow!("Version non supportée : {} (Seule la v3 est supportée par NeuroOS)", version));
        }
        let tensor_count = cursor.read_u64::<LittleEndian>()?;
        let kv_count = cursor.read_u64::<LittleEndian>()?;

        if kv_count > 100_000 {
            return Err(anyhow!("Trop de métadonnées : {} entrées (Limite de sécurité dépassée)", kv_count));
        }

        // 2. Lecture des métadonnées (Paires Clé-Valeur)
        let mut metadata = HashMap::new();
        for _ in 0..kv_count {
            let key = read_string(&mut cursor)?;
            let type_id = cursor.read_u32::<LittleEndian>()?;
            let val_type = GgufMetadataValueType::try_from(type_id)?;
            let val = read_value(&mut cursor, val_type)?;
            metadata.insert(key, val);
        }

        // 3. Lecture des informations sur les tenseurs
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

        // 4. Calcul de l'alignement des données
        let pos = cursor.position();
        let alignment = match metadata.get("general.alignment") {
            Some(GgufMetadataValue::Uint32(v)) => *v as u64,
            Some(GgufMetadataValue::Uint16(v)) => *v as u64,
            Some(GgufMetadataValue::Uint8(v)) => *v as u64,
            _ => 32, // Valeur par défaut standard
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

    /// Récupère la vue directe (Zero-Copy) sur les données d'un tenseur.
    pub fn get_tensor_data(&self, info: &GgufTensorInfo) -> Result<&[u8]> {
        let start = (self.data_offset + info.offset) as usize;
        
        // Calcul précis de la taille selon le type GGML/K-Quants
        let elements: u64 = info.dimensions.iter().product();
        let size_bytes = calculate_tensor_size(elements, info.ggml_type)?;
        let end = start + size_bytes;

        if end > self.mmap.len() {
            return Err(anyhow!("Tenseur hors limites : {} (besoin de {} octets, taille fichier {})", info.name, size_bytes, self.mmap.len()));
        }

        Ok(&self.mmap[start..end])
    }
}

// --- LOGIQUE TAILLE GGML (K-Quants & IQ Support) ---

fn calculate_tensor_size(elements: u64, dtype: GgmlType) -> Result<usize> {
    // Tailles de blocs et d'octets standards GGML (Ref: ggml-common.h)
    let (block_size, type_size) = match dtype {
        GgmlType::F32     => (1, 4),
        GgmlType::F16     => (1, 2),
        GgmlType::Q4_0    => (32, 18),
        GgmlType::Q4_1    => (32, 20),
        GgmlType::Q5_0    => (32, 22),
        GgmlType::Q5_1    => (32, 24),
        GgmlType::Q8_0    => (32, 34),
        GgmlType::Q8_1    => (32, 36),
        // Support critique pour K-Quants (super-blocs de 256)
        GgmlType::Q2K     => (256, 82),
        GgmlType::Q3K     => (256, 110),
        GgmlType::Q4K     => (256, 144),
        GgmlType::Q5K     => (256, 176),
        GgmlType::Q6K     => (256, 210),
        GgmlType::Q8K     => (256, 292),
        GgmlType::I8      => (1, 1),
        GgmlType::I16     => (1, 2),
        GgmlType::I32     => (1, 4),
        // Support des types IQ (I-Quant) avancés
        GgmlType::Iq2Xxs  => (256, 66),
        GgmlType::Iq2Xs   => (256, 74),
        GgmlType::Iq3Xxs  => (256, 98),
        GgmlType::Iq2S    => (256, 82),
        GgmlType::Iq2M    => (256, 82),
        GgmlType::Iq3S    => (256, 110),
        GgmlType::Iq3Xs   => (256, 110),
        GgmlType::Iq3M    => (256, 110),
        GgmlType::Iq1S    => (256, 50),
        GgmlType::Iq1M    => (256, 56),
        GgmlType::Iq4Nl   => (32, 18),
        GgmlType::Iq4Xs   => (256, 136),
        GgmlType::Bf16    => (1, 2),
        GgmlType::Tq10    => (256, 54),
        GgmlType::Tq20    => (256, 66),
        GgmlType::Q10     => (32, 6),
        GgmlType::I64     => (1, 8),
        GgmlType::F64     => (1, 8),
        _ => return Err(anyhow!("Type GGML non supporté pour le calcul de taille : {:?}", dtype)),
    };

    if elements % block_size != 0 {
        return Err(anyhow!("Nombre d'éléments {} non divisible par la taille de bloc {}", elements, block_size));
    }

    let blocks = elements / block_size;
    Ok((blocks * type_size) as usize)
}

// --- AIDES À LA LECTURE ---

fn read_string(cursor: &mut Cursor<&[u8]>) -> Result<String> {
    let len = cursor.read_u64::<LittleEndian>()?;
    let mut buf = vec![0u8; len as usize];
    cursor.read_exact(&mut buf)?;
    Ok(String::from_utf8(buf)?)
}

fn read_value(cursor: &mut Cursor<&[u8]>, t: GgufMetadataValueType) -> Result<GgufMetadataValue> {
    match t {
        GgufMetadataValueType::Uint8 => Ok(GgufMetadataValue::Uint8(cursor.read_u8()?)),
        GgufMetadataValueType::Int8 => Ok(GgufMetadataValue::Int8(cursor.read_i8()?)),
        GgufMetadataValueType::Uint16 => Ok(GgufMetadataValue::Uint16(cursor.read_u16::<LittleEndian>()?)),
        GgufMetadataValueType::Int16 => Ok(GgufMetadataValue::Int16(cursor.read_i16::<LittleEndian>()?)),
        GgufMetadataValueType::Uint32 => Ok(GgufMetadataValue::Uint32(cursor.read_u32::<LittleEndian>()?)),
        GgufMetadataValueType::Int32 => Ok(GgufMetadataValue::Int32(cursor.read_i32::<LittleEndian>()?)),
        GgufMetadataValueType::Float32 => Ok(GgufMetadataValue::Float32(cursor.read_f32::<LittleEndian>()?)),
        GgufMetadataValueType::Bool => Ok(GgufMetadataValue::Bool(cursor.read_u8()? != 0)),
        GgufMetadataValueType::String => Ok(GgufMetadataValue::String(read_string(cursor)?)),
        GgufMetadataValueType::Array => {
            let type_id = cursor.read_u32::<LittleEndian>()?;
            let item_type = GgufMetadataValueType::try_from(type_id)?;
            let len = cursor.read_u64::<LittleEndian>()?;
            let mut arr = Vec::with_capacity(len as usize);
            for _ in 0..len {
                arr.push(read_value(cursor, item_type)?);
            }
            Ok(GgufMetadataValue::Array(arr))
        },
        GgufMetadataValueType::Uint64 => Ok(GgufMetadataValue::Uint64(cursor.read_u64::<LittleEndian>()?)),
        GgufMetadataValueType::Int64 => Ok(GgufMetadataValue::Int64(cursor.read_i64::<LittleEndian>()?)),
        GgufMetadataValueType::Float64 => Ok(GgufMetadataValue::Float64(cursor.read_f64::<LittleEndian>()?)),
    }
}
