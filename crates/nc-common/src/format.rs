use bytemuck::{Pod, Zeroable};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// # AIC (AI Container) Format Specification v3
///
/// The AIC format is designed for high-performance, zero-copy inference
/// with built-in security, guardrails, and multi-architecture support.
///
/// ## Format Properties
/// - **Endianness**: Little Endian (LE) strictly enforced.
/// - **Alignment**: All tensor data starts on 64-byte boundaries.
/// - **Zero-Copy**: Accessible via `mmap` and `bytemuck` casting.
/// - **Security**: CRC32 for corruption + Ed25519 signature for authenticity.
/// - **BitNet Native**: Embedded β scaling + kernel flags.
/// - **Guardrails Ready**: Capabilities metadata for runtime policy enforcement.
///
/// ## File Layout
/// ```text
/// [AicHeader: 128B]
/// [TensorEntry × N: 64B each]
/// [String Pool: null-terminated UTF-8 strings]
/// [Metadata Section: bincode-encoded AicMetadata]
/// [Tensor Data: aligned 64B, raw bytes per TensorEntry]
/// [Signature Section: Ed25519 signature over header+toc+metadata+data]
/// ```
///
// Types et constantes pour l'indexation
pub type TensorIndex = u32;
pub type LayerIndex = u32;

pub mod bincode_utils;
pub mod block;
pub mod aic1_adapter;

/// Le Magic Number AIC V3 : `NEUR` (Neuro Engine)
pub const AIC_MAGIC: [u8; 4] = *b"NEUR";

/// Expected magic bytes in LE order for explicit validation.
pub const AIC_MAGIC_BYTES: [u8; 4] = [0x52, 0x55, 0x45, 0x4E]; // "NEUR" en LE? Non, "NEUR" c'est N, E, U, R.

/// Critical alignment for AVX-512/AMX and cache-line efficiency (64 bytes).
pub const ALIGNMENT: u32 = 64;

/// Current header size (for forward compatibility).
pub const AIC_HEADER_SIZE: u32 = 160;

/// Ed25519 signature length in bytes.
pub const ED25519_SIGNATURE_LEN: usize = 64;

// ============================================================================
// Header Flags (BitNet Co-Design + Security)
// ============================================================================

/// Bit 0: β·α pre-computed (static_alpha mode)
pub const FLAG_STATIC_ALPHA: u32 = 1 << 0;
/// Bit 1: Weights packed for T-MAC LUT (group size = 4)
pub const FLAG_LUT_READY_G4: u32 = 1 << 1;
/// Bit 2: Ternary packing 7b/4 weights (optimal) vs 8b/4 (naive)
pub const FLAG_TERNARY_7B4: u32 = 1 << 2;
/// Bit 3: Memory layout optimized for Intel AMX
pub const FLAG_AMX_OPTIMIZED: u32 = 1 << 3;
/// Bit 4: Model supports guardrail enforcement (capabilities present)
pub const FLAG_GUARDRAILS_ENABLED: u32 = 1 << 4;
/// Bit 5: Model uses MoE/expert routing architecture
pub const FLAG_MOE_ARCHITECTURE: u32 = 1 << 5;
/// Bit 6: Signature is present and must be verified
pub const FLAG_SIGNATURE_REQUIRED: u32 = 1 << 6;
/// Bit 7: Metadata section contains IoSchema definitions
pub const FLAG_IO_SCHEMA_PRESENT: u32 = 1 << 7;
/// Bit 8: Model uses Piecewise Linear Embedding (PLE)
pub const FLAG_HAS_PLE: u32 = 1 << 8;
/// Bit 9: Operator fusion hints present
pub const FLAG_FUSION_ENABLED: u32 = 1 << 9;
/// Bit 10: Fallback registry present for operators
pub const FLAG_HAS_FALLBACK: u32 = 1 << 10;

// ============================================================================
// Tensor Types
// ============================================================================

/// Primitive Data Types for Tensors.
///
/// Compatible with C-style representation for binary stability.
#[repr(u16)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TensorType {
    F32 = 0,
    F16 = 1,
    Q4K = 2,        // K-Quant: 256 weights, 8 scales (GGUF V2)
    Q80 = 3,        // Legacy: 32 weights, 1 scale (Q8_0)
    BitNet158 = 4,
    Q40 = 5,        // Legacy: 32 weights, 1 scale (Q4_0)
    Q6K = 6,        // K-Quant: 256 weights, 16 scales
    Fp8E4m3 = 7,
    Fp8E5m2 = 8,
    Ternary158 = 9,
    Q5K = 10,       // K-Quant: 256 weights, 8 scales (5.5 bpw)
    Q3K = 11,       // K-Quant: 256 weights, 16 scales (3.5 bpw)
    Q2K = 12,       // K-Quant: 256 weights, 16 scales (2.5 bpw)
    IQ4XS = 13,     // I-Matrix Quant (GGUF v3)
    // GGUF passthrough (alignement upstream complet)
    Q41 = 14,
    Q50 = 15,
    Q51 = 16,
    Q81 = 17,
    Iq2Xxs = 18,
    Iq2Xs = 19,
    Iq2S = 20,
    Iq2M = 21,
    Iq3Xxs = 22,
    Iq3Xs = 23,
    Iq3S = 24,
    Iq3M = 25,
    Iq1S = 26,
    Iq1M = 27,
    Iq4Nl = 28,
    Bf16 = 29,
    Tq10 = 30,
    Tq20 = 31,
    Tq31s = 32,
    Tq41s = 33,
    Mxfp4Moe = 34,
    Nvfp4 = 35,
    Q10 = 36,
}

impl TensorType {
    /// Returns the byte size of a single element for this tensor type.
    /// For quantized types, returns the packed size per logical element.
    #[inline]
    pub const fn element_size_bytes(self) -> Option<usize> {
        match self {
            TensorType::F32 => Some(4),
            TensorType::F16 => Some(2),
            TensorType::Q4K => Some(1), // 4-bit packed: 2 values per byte
            TensorType::Q80 => Some(1), // 8-bit quantized
            TensorType::BitNet158 => Some(1), // Ternary + scale
            TensorType::Q40 => Some(1),
            TensorType::Q6K => Some(1),
            TensorType::Fp8E4m3 => Some(1),
            TensorType::Fp8E5m2 => Some(1),
            TensorType::Ternary158 => Some(1),
            TensorType::Q5K => Some(1),
            TensorType::Q3K => Some(1),
            TensorType::Q2K => Some(1),
            TensorType::IQ4XS => Some(1),
            TensorType::Q41
            | TensorType::Q50
            | TensorType::Q51
            | TensorType::Q81
            | TensorType::Iq2Xxs
            | TensorType::Iq2Xs
            | TensorType::Iq2S
            | TensorType::Iq2M
            | TensorType::Iq3Xxs
            | TensorType::Iq3Xs
            | TensorType::Iq3S
            | TensorType::Iq3M
            | TensorType::Iq1S
            | TensorType::Iq1M
            | TensorType::Iq4Nl
            | TensorType::Tq10
            | TensorType::Tq20
            | TensorType::Tq31s
            | TensorType::Tq41s
            | TensorType::Mxfp4Moe
            | TensorType::Nvfp4
            | TensorType::Q10 => Some(1),
            TensorType::Bf16 => Some(2),
        }
    }

    /// Returns whether this type requires additional quantization parameters.
    #[inline]
    pub const fn requires_quantization_context(self) -> bool {
        matches!(
            self,
            TensorType::Q4K
                | TensorType::Q80
                | TensorType::BitNet158
                | TensorType::Q40
                | TensorType::Q5K
                | TensorType::Q3K
                | TensorType::Q2K
                | TensorType::IQ4XS
                | TensorType::Q6K
                | TensorType::Ternary158
        )
    }
}

impl TryFrom<u16> for TensorType {
    type Error = anyhow::Error;

    fn try_from(value: u16) -> Result<Self, Self::Error> {
        match value {
            0 => Ok(TensorType::F32),
            1 => Ok(TensorType::F16),
            2 => Ok(TensorType::Q4K),
            3 => Ok(TensorType::Q80),
            4 => Ok(TensorType::BitNet158),
            5 => Ok(TensorType::Q40),
            6 => Ok(TensorType::Q6K),
            7 => Ok(TensorType::Fp8E4m3),
            8 => Ok(TensorType::Fp8E5m2),
            9 => Ok(TensorType::Ternary158),
            10 => Ok(TensorType::Q5K),
            11 => Ok(TensorType::Q3K),
            12 => Ok(TensorType::Q2K),
            13 => Ok(TensorType::IQ4XS),
            14 => Ok(TensorType::Q41),
            15 => Ok(TensorType::Q50),
            16 => Ok(TensorType::Q51),
            17 => Ok(TensorType::Q81),
            18 => Ok(TensorType::Iq2Xxs),
            19 => Ok(TensorType::Iq2Xs),
            20 => Ok(TensorType::Iq2S),
            21 => Ok(TensorType::Iq2M),
            22 => Ok(TensorType::Iq3Xxs),
            23 => Ok(TensorType::Iq3Xs),
            24 => Ok(TensorType::Iq3S),
            25 => Ok(TensorType::Iq3M),
            26 => Ok(TensorType::Iq1S),
            27 => Ok(TensorType::Iq1M),
            28 => Ok(TensorType::Iq4Nl),
            29 => Ok(TensorType::Bf16),
            30 => Ok(TensorType::Tq10),
            31 => Ok(TensorType::Tq20),
            32 => Ok(TensorType::Tq31s),
            33 => Ok(TensorType::Tq41s),
            34 => Ok(TensorType::Mxfp4Moe),
            35 => Ok(TensorType::Nvfp4),
            36 => Ok(TensorType::Q10),
            _ => Err(anyhow::anyhow!("Type de tenseur inconnu : {}", value)),
        }
    }
}

// ============================================================================
// Quantization Context (for metadata section)
// ============================================================================

/// Quantization parameters for a single tensor.
/// Stored in the metadata section, referenced by TensorEntry via name.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuantizationContext {
    /// Name of the tensor this context applies to.
    pub tensor_name: String,

    /// Group size for block-wise quantization (0 = per-tensor).
    pub group_size: u32,

    /// Scale method: "absmax", "symmetric", "asymmetric", "dynamic".
    pub scale_method: QuantScaleMethod,

    /// Zero point for asymmetric quantization (if applicable).
    pub zero_point: Option<i32>,

    /// Per-group scales offset in the tensor data section.
    /// If None, scales are embedded inline or per-tensor.
    pub scales_offset: Option<u64>,

    /// Per-group zeros offset (if asymmetric).
    pub zeros_offset: Option<u64>,

    /// Original dtype before quantization (for dequantization reference).
    pub original_dtype: Option<TensorType>,

    /// Calibration statistics (min/max/mean) for dynamic quantization.
    pub calibration: Option<CalibrationStats>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum QuantScaleMethod {
    AbsMax,
    Symmetric,
    Asymmetric,
    Dynamic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalibrationStats {
    pub min: f32,
    pub max: f32,
    pub mean: f32,
    pub std: f32,
    pub histogram_buckets: Option<Vec<u32>>,
}

// ============================================================================
// Model Capabilities & Guardrails (metadata section)
// ============================================================================

/// Declares what a model can do and what guardrails it enforces.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AicCapabilities {
    /// Primary model type: "generative", "classifier", "embedder", "reranker", "moe".
    pub model_type: ModelType,

    /// Supported tasks (for zero-shot routing).
    pub tasks: Vec<TaskType>,

    /// Guardrail policies embedded in this model.
    pub guardrails: GuardrailPolicies,

    /// Hardware execution hints.
    pub hardware_hints: HardwareHints,

    /// Expected input/output schema references.
    pub io_schema_refs: Vec<String>,

    /// Version of the capabilities spec.
    pub spec_version: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ModelType {
    Generative,
    Classifier,
    Embedder,
    Reranker,
    MoE,
    Hybrid,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskType {
    TextGeneration,
    ChatCompletion,
    TopicClassification,
    SentimentAnalysis,
    IntentDetection,
    SafetyClassification,
    FactChecking,
    Reranking,
    Embedding,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardrailPolicies {
    /// Blocks prompt injection attempts at inference time.
    pub blocks_prompt_injection: bool,

    /// Requires context hash verification for RAG operations.
    pub requires_context_hash: bool,

    /// Enforces output filtering for harmful content.
    pub filters_harmful_output: bool,

    /// Rejects requests exceeding rate limits (client-side hint).
    pub rate_limit_hint: Option<u32>,

    /// Requires specific runtime features (e.g., AVX-512).
    pub required_runtime_flags: Vec<String>,

    /// Custom policy identifiers (for extensible policy engine).
    pub custom_policies: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareHints {
    /// Preferred backend: "cpu_avx2", "cpu_avx512", "cpu_amx", "cuda", "metal", "wasm".
    pub prefer_backend: Option<String>,

    /// Minimum RAM required for inference (in MB).
    pub min_ram_mb: u32,

    /// Recommended batch size for throughput.
    pub recommended_batch_size: Option<u32>,

    /// Whether the model benefits from NPU acceleration.
    pub npu_accelerated: bool,
}

// ============================================================================
// I/O Schema (metadata section)
// ============================================================================

/// Declares expected input and output structure for validation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IoSchema {
    /// Schema identifier (referenced by capabilities).
    pub id: String,

    /// Input specification.
    pub input: SchemaSpec,

    /// Output specification.
    pub output: SchemaSpec,

    /// Optional: special token definitions.
    pub special_tokens: Vec<SpecialTokenDef>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaSpec {
    /// Primary data type: "tokens", "text", "logits", "embedding", "structured".
    pub data_type: SchemaDataType,

    /// Maximum length/size constraint.
    pub max_length: Option<u32>,

    /// Minimum length/size constraint.
    pub min_length: Option<u32>,

    /// For structured outputs: JSON schema reference or inline definition.
    pub structure_schema: Option<serde_json::Value>,

    /// For classification: list of valid labels.
    pub valid_labels: Option<Vec<String>>,

    /// For MoE: expected number of experts to activate.
    pub expected_active_experts: Option<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SchemaDataType {
    Tokens,
    Text,
    Logits,
    Embedding,
    Structured,
    Boolean,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpecialTokenDef {
    pub token: String,
    pub id: u32,
    pub purpose: String,
}

// ============================================================================
// MoE / Expert Routing Info (metadata section)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpertInfo {
    /// Unique identifier for this expert.
    pub expert_id: u32,

    /// Tensor name prefix for this expert's weights.
    pub tensor_prefix: String,

    /// Routing function: "top1", "top2", "soft", "hash".
    pub routing_fn: RoutingFunction,

    /// Activation threshold (for sparse routing).
    pub activation_threshold: Option<f32>,

    /// Whether this expert can be skipped for latency optimization.
    pub optional: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum RoutingFunction {
    Top1,
    Top2,
    Softmax,
    Hash,
    Learned,
}

// ============================================================================
// AIC Header (128 Bytes) - v3 with Security Extensions
// ============================================================================

/// Global Header (Fixed Size: 128 Bytes)
///
/// ⚠️ SECURITY: All padding initialized to zero to prevent information disclosure.
/// ⚠️ VERSIONING: `header_size` allows forward-compatible parsing.
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct AicHeader {
    pub magic: [u8; 4],           // 0x00: b"NEUR"
    pub version: [u16; 3],        // 0x04: [major, minor, patch]
    pub _pad_v: u16,              // 0x0A: Alignement
    pub header_size: u32,         // 0x0C: 160 (Fixed for V3)
    
    pub model_type: u8,           // 0x10: 0=Transformer, 1=Hybrid
    pub _reserved0: u8,           // 0x11
    pub _pad0: u16,               // 0x12: Alignement
    pub tensor_count: u32,        // 0x14
    pub flags: u32,               // 0x18
    pub alignment: u32,           // 0x1C: 64
    
    pub index_offset: u64,        // 0x20
    pub metadata_offset: u64,     // 0x28
    pub strings_offset: u64,      // 0x30
    pub data_offset: u64,         // 0x38
    pub metadata_size: u64,       // 0x40
    pub signature_offset: u64,    // 0x48
    
    pub header_crc32: u32,        // 0x50
    pub signature_size: u32,      // 0x54
    pub content_hash32: u32,      // 0x58
    
    // Topologie (POD)
    pub hidden_size: u32,             // 0x5C
    pub num_hidden_layers: u32,       // 0x60
    pub num_attention_heads: u32,     // 0x64
    pub num_key_value_heads: u32,     // 0x68
    pub vocab_size: u32,              // 0x6C
    pub max_position_embeddings: u32, // 0x70
    pub intermediate_size: u32,       // 0x74
    pub rms_norm_eps: f32,            // 0x78
    pub rope_theta: f32,              // 0x7C
    pub rope_scaling_factor: f32,     // 0x80
    pub _pad_topo: u32,               // 0x84
    pub hardware_hints: [u8; 16],     // 0x88
    pub _reserved: [u32; 2],          // 0x98: Total = 160 octets (0xA0)
}

const _: () = assert!(std::mem::size_of::<AicHeader>() == 160);

impl Default for AicHeader {
    /// ✅ SECURITY: Guarantees zero-initialized padding to prevent data leaks.
    fn default() -> Self {
        Self {
            magic: AIC_MAGIC,
            version: [3, 0, 0],
            _pad_v: 0,
            header_size: AIC_HEADER_SIZE,
            model_type: 0,
            _reserved0: 0,
            _pad0: 0,
            tensor_count: 0,
            flags: 0,
            alignment: ALIGNMENT,
            index_offset: 0,
            metadata_offset: 0,
            strings_offset: 0,
            data_offset: 0,
            metadata_size: 0,
            signature_offset: 0,
            header_crc32: 0,
            signature_size: 0,
            content_hash32: 0,
            
            hidden_size: 0,
            num_hidden_layers: 0,
            num_attention_heads: 0,
            num_key_value_heads: 0,
            vocab_size: 0,
            max_position_embeddings: 0,
            intermediate_size: 0,
            rms_norm_eps: 1e-5,
            rope_theta: 10000.0,
            rope_scaling_factor: 1.0,
            _pad_topo: 0,
            hardware_hints: [0; 16],
            _reserved: [0; 2],
        }
    }
}

impl AicHeader {
    /// Safe constructor with guaranteed zero padding.
    pub fn new(tensor_count: u32) -> Self {
        Self {
            tensor_count,
            version: [3, 0, 0],
            header_size: AIC_HEADER_SIZE,
            ..Default::default()
        }
    }

    #[inline]
    pub fn validate_magic(bytes: &[u8; 4]) -> bool {
        bytes == &AIC_MAGIC
    }

    #[inline]
    pub fn has_flag(&self, flag: u32) -> bool {
        self.flags & flag != 0
    }

    #[inline]
    pub fn set_flag(&mut self, flag: u32) {
        self.flags |= flag;
    }

    #[inline]
    pub fn is_static_alpha(&self) -> bool {
        self.has_flag(FLAG_STATIC_ALPHA)
    }
    #[inline]
    pub fn is_lut_ready(&self) -> bool {
        self.has_flag(FLAG_LUT_READY_G4)
    }
    #[inline]
    pub fn guardrails_enabled(&self) -> bool {
        self.has_flag(FLAG_GUARDRAILS_ENABLED)
    }
    #[inline]
    pub fn is_moe_architecture(&self) -> bool {
        self.has_flag(FLAG_MOE_ARCHITECTURE)
    }
    #[inline]
    pub fn signature_required(&self) -> bool {
        self.has_flag(FLAG_SIGNATURE_REQUIRED)
    }
    #[inline]
    pub fn io_schema_present(&self) -> bool {
        self.has_flag(FLAG_IO_SCHEMA_PRESENT)
    }
    #[inline]
    pub fn has_ple(&self) -> bool {
        self.has_flag(FLAG_HAS_PLE)
    }

    // ========================================================================
    // CRC32 Integrity (Corruption Detection)
    // ========================================================================

    #[inline]
    pub fn compute_header_crc32(&self) -> u32 {
        let mut copy = *self;
        copy.header_crc32 = 0;
        crc32fast::hash(bytemuck::bytes_of(&copy))
    }

    #[inline]
    pub fn finalize_header(&mut self) {
        self.header_crc32 = self.compute_header_crc32();
    }

    pub fn validate_header_crc32(&self) -> anyhow::Result<()> {
        let computed = self.compute_header_crc32();
        if computed == self.header_crc32 {
            Ok(())
        } else {
            Err(anyhow::anyhow!(
                "Header CRC32 mismatch: expected 0x{:08X}, computed 0x{:08X}",
                self.header_crc32,
                computed
            ))
        }
    }

    // ========================================================================
    // Content Hash (Fingerprint for caching/dedup)
    // ========================================================================

    #[inline]
    pub fn compute_content_hash32(content_bytes: &[u8]) -> u32 {
        let hash = Sha256::digest(content_bytes);
        u32::from_le_bytes([hash[0], hash[1], hash[2], hash[3]])
    }

    // ========================================================================
    // Signature Management (Ed25519 Authenticity)
    // ========================================================================

    pub fn verify_signature(
        &self,
        verifying_key: &VerifyingKey,
        signed_content: &[u8],
        signature_bytes: &[u8; ED25519_SIGNATURE_LEN],
    ) -> anyhow::Result<()> {
        if !self.signature_required() {
            return Ok(());
        }
        let signature = Signature::from_bytes(signature_bytes);
        verifying_key
            .verify(signed_content, &signature)
            .map_err(|e| anyhow::anyhow!("Signature verification failed: {}", e))
    }

    pub fn validate(&self) -> anyhow::Result<()> {
        if !Self::validate_magic(&self.magic) {
            return Err(anyhow::anyhow!("Invalid magic: {:?}", self.magic));
        }
        self.validate_header_crc32()?;
        if self.version[0] < 3 {
            return Err(anyhow::anyhow!("Unsupported AIC version: {:?}", self.version));
        }
        Ok(())
    }
}

// ============================================================================
// Tensor Entry (64 Bytes - Single Cache Line) - v3 Optimized
// ============================================================================

/// Optimized Table of Contents Entry (Fixed Size: 64 Bytes)
///
/// ## Metadata Field Layout (32 bits)
/// | Bits | Purpose |
/// |------|---------|
/// | 0-15 | name_len (string length) |
/// | 16-23 | quant_flags (group_size_log2 + scale_hint) |
/// | 24-27 | reserved |
/// | 28-31 | expert_hint (MoE: 0=shared, 1-15=expert_id) |
///
/// Extended info (quant context, expert routing) lives in metadata section,
/// indexed by tensor name to preserve 64B cache-line constraint.
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct TensorEntry {
    pub offset: u64,       // 0x00: Absolute file offset (64B aligned)
    pub size: u64,         // 0x08: Actual data size
    pub size_padded: u64,  // 0x10: Aligned size for mmap
    pub name_offset: u64,  // 0x18: String pool offset
    pub dims: [u32; 4],    // 0x20: Dimensions
    pub metadata: u32,     // 0x30: Packed metadata
    pub dtype: u16,        // 0x34: TensorType
    pub n_dims: u16,       // 0x36: Rank
    pub checksum: u32,     // 0x38: CRC32
    pub _reserved: u32,    // 0x3C: Pad to 64B
}

const _: () = assert!(std::mem::size_of::<TensorEntry>() == 64);

impl TensorEntry {
    // Name length (bits 0-15)
    #[inline]
    pub fn name_len(&self) -> u16 {
        (self.metadata & 0xFFFF) as u16
    }
    #[inline]
    pub fn set_name_len(&mut self, len: u16) {
        self.metadata = (self.metadata & 0xFFFF0000) | (len as u32);
    }

    // Quantization flags (bits 16-23): lower 4 bits = group_size_log2, upper 4 = scale_hint
    #[inline]
    pub fn quant_group_size_log2(&self) -> u8 {
        ((self.metadata >> 16) & 0x0F) as u8
    }
    #[inline]
    pub fn set_quant_group_size_log2(&mut self, log2: u8) {
        self.metadata = (self.metadata & 0xFFF0FFFF) | ((log2 as u32 & 0x0F) << 16);
    }
    #[inline]
    pub fn quant_scale_hint(&self) -> u8 {
        ((self.metadata >> 20) & 0x0F) as u8
    }
    #[inline]
    pub fn set_quant_scale_hint(&mut self, hint: u8) {
        self.metadata = (self.metadata & 0xFF0FFFFF) | ((hint as u32 & 0x0F) << 20);
    }

    // Expert hint (bits 28-31): 0=shared, 1-15=expert_id
    #[inline]
    pub fn expert_hint(&self) -> u8 {
        ((self.metadata >> 28) & 0x0F) as u8
    }
    #[inline]
    pub fn set_expert_hint(&mut self, id: u8) {
        self.metadata = (self.metadata & 0x0FFFFFFF) | ((id as u32 & 0x0F) << 28);
    }

    pub fn tensor_type(&self) -> anyhow::Result<TensorType> {
        TensorType::try_from(self.dtype)
    }

    #[inline]
    pub fn has_quant_context(&self) -> bool {
        self.quant_group_size_log2() > 0
    }
    #[inline]
    pub fn is_expert_tensor(&self) -> bool {
        self.expert_hint() > 0
    }
}

impl Default for TensorEntry {
    fn default() -> Self {
        Self {
            offset: 0,
            size: 0,
            size_padded: 0,
            dims: [0; 4],
            name_offset: 0,
            metadata: 0,
            dtype: crate::format::TensorType::F32 as u16,
            n_dims: 0,
            checksum: 0,
            _reserved: 0,
        }
    }
}

// ============================================================================
// Complete Metadata Container (serialized in metadata section via bincode)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AicMetadata {
    pub model_name: String,
    pub model_version: String,
    pub author: Option<String>,
    pub license: Option<String>,
    pub capabilities: Option<AicCapabilities>,
    pub quantization_contexts: Vec<QuantizationContext>,
    pub io_schemas: Vec<IoSchema>,
    pub expert_infos: Vec<ExpertInfo>,
    pub custom: serde_json::Value,
}

impl Default for AicMetadata {
    fn default() -> Self {
        Self {
            model_name: String::new(),
            model_version: String::new(),
            author: None,
            license: None,
            capabilities: None,
            quantization_contexts: Vec::new(),
            io_schemas: Vec::new(),
            expert_infos: Vec::new(),
            custom: serde_json::Value::Object(serde_json::Map::new()),
        }
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_struct_sizes() {
        assert_eq!(std::mem::size_of::<AicHeader>(), 160);
        assert_eq!(std::mem::size_of::<TensorEntry>(), 64);
    }

    #[test]
    fn test_tensor_type_properties() {
        assert_eq!(TensorType::F32.element_size_bytes(), Some(4));
        assert_eq!(TensorType::Q4K.element_size_bytes(), Some(1));
        assert!(TensorType::Q4K.requires_quantization_context());
        assert!(!TensorType::F32.requires_quantization_context());
    }

    #[test]
    fn test_header_flags() {
        let mut header = AicHeader::new(10);
        assert!(!header.guardrails_enabled());
        assert!(!header.is_moe_architecture());
        header.set_flag(FLAG_GUARDRAILS_ENABLED | FLAG_MOE_ARCHITECTURE);
        assert!(header.guardrails_enabled());
        assert!(header.is_moe_architecture());
    }

    #[test]
    fn test_tensor_entry_packing() {
        let mut entry = TensorEntry::default();
        entry.set_name_len(42);
        entry.set_quant_group_size_log2(6); // group_size = 64
        entry.set_quant_scale_hint(1); // symmetric
        entry.set_expert_hint(3); // expert #3

        assert_eq!(entry.name_len(), 42);
        assert_eq!(entry.quant_group_size_log2(), 6);
        assert_eq!(entry.quant_scale_hint(), 1);
        assert_eq!(entry.expert_hint(), 3);
    }

    #[test]
    fn test_header_default_zero_padding() {
        let header = AicHeader::default();
        assert!(header._padding_a.iter().all(|&b| b == 0));
        assert!(header._padding_b.iter().all(|&b| b == 0));
        assert_eq!(header.magic, AIC_MAGIC);
        assert_eq!(header.version, 3);
    }

    #[test]
    fn test_content_hash_computation() {
        let content = b"test content for hashing";
        let hash1 = AicHeader::compute_content_hash32(content);
        let hash2 = AicHeader::compute_content_hash32(content);
        assert_eq!(hash1, hash2);
        let hash3 = AicHeader::compute_content_hash32(b"different");
        assert_ne!(hash1, hash3);
    }
}
