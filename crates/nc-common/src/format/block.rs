use half::f16;
use bytemuck::{Pod, Zeroable};

/// Q4_K : Super-bloc de 256 poids avec hiérarchie de scales.
/// 
/// Structure (144 octets) - Alignement 16-octets :
/// - d: f16 (Échelle globale)
/// - dmin: f16 (Min global pour asymétrie)
/// - scales: [u8; 12] (16 scales de 6 bits packées : 8 pour d, 8 pour dmin)
/// - qs: [u8; 128] (256 poids de 4 bits)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ4K {
    pub d: f16,
    pub dmin: f16,
    pub scales: [u8; 12],
    pub qs: [[u8; 32]; 4], // 128 bytes
}

/// Q4_0 : Bloc de 32 poids (Format hérité).
/// 
/// Structure (18 octets) :
/// - d: f16 (Échelle)
/// - qs: [u8; 16] (32 poids de 4 bits)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ40 {
    pub d: f16,
    pub qs: [u8; 16],
}

/// Q8_0 : Bloc de 32 poids (Haute Précision).
/// 
/// Structure (34 octets) :
/// - d: f16 (Échelle)
/// - qs: [i8; 32] (32 poids de 8 bits signés)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ80 {
    pub d: f16,
    pub qs: [i8; 32],
}

/// Q6_K : Super-bloc de 256 poids (Haute Précision).
/// 
/// Structure (210 octets) :
/// - quants: [u8; 128] (4 bits inférieurs)
/// - quants_hi: [u8; 64] (2 bits supérieurs)
/// - scales: [i8; 16] (échelles locales)
/// - super_scale: f16 (échelle globale)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ6K {
    pub quants: [[u8; 32]; 4], // 128
    pub quants_hi: [[u8; 32]; 2], // 64
    pub scales: [i8; 16],
    pub super_scale: f16,
}

/// Q5_K : Super-bloc de 256 poids (5.5 bpw).
/// 
/// Structure (176 octets) :
/// - d: f16 (Échelle globale)
/// - dmin: f16 (Min global)
/// - scales: [u8; 12] (8 scales d, 8 scales dmin)
/// - qh: [u8; 32] (1 bit de poids fort)
/// - qs: [u8; 128] (4 bits de poids faible)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ5K {
    pub d: f16,
    pub dmin: f16,
    pub scales: [u8; 12],
    pub qh: [u8; 32],
    pub qs: [[u8; 32]; 4], // 128
}

/// Q3_K : Super-bloc de 256 poids (3.5 bpw).
/// 
/// Structure (110 octets) :
/// - hmask: [u8; 32] (Mask des bits de poids fort)
/// - qs: [u8; 64] (2 bits de poids faible)
/// - scales: [u8; 12] (Scales locales packées)
/// - d: f16 (Échelle globale)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ3K {
    pub hmask: [u8; 32],
    pub qs: [[u8; 32]; 2], // 64
    pub scales: [u8; 12],
    pub d: f16,
}

/// Q2_K : Super-bloc de 256 poids (2.5 bpw).
/// 
/// Structure (82 octets) :
/// - scales: [u8; 16] (Scales et dmin packés)
/// - qs: [u8; 64] (2 bits par poids)
/// - d: f16 (Échelle globale)
/// - dmin: f16 (Min global)
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockQ2K {
    pub scales: [u8; 16], // 16
    pub qs: [[u8; 32]; 2], // 64
    pub d: f16,           // 2
    pub dmin: f16,        // 2
}

/// IQ4_XS : I-Matrix Quant (GGUF v3) — super-bloc de 256 poids (4.25 bpw).
///
/// Layout bit-exact `block_iq4_xs` de `ggml-common.h` (136 octets) :
/// - `d: f16` (échelle globale, 2 octets)
/// - `scales_h: u16` (bits de poids fort des 8 sub-scales 6-bit, 2 octets)
/// - `scales_l: [u8; 4]` (bits de poids faible des 8 sub-scales, 4 octets)
/// - `qs: [u8; 128]` (256 poids à 4 bits packés)
///
/// Total : 2 + 2 + 4 + 128 = 136 octets. L'ancien layout maison (218 octets,
/// avec `scales` + `scales_tail` séparés) ne correspondait PAS à la spec
/// ggml — toute interop avec llama.cpp était cassée. Cf. audit mai 2026.
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct BlockIQ4XS {
    pub d: f16,
    pub scales_h: u16,
    pub scales_l: [u8; 4],
    pub qs: [u8; 128],
}

const _: () = assert!(std::mem::size_of::<BlockQ4K>() == 144);
const _: () = assert!(std::mem::size_of::<BlockQ40>() == 18);
const _: () = assert!(std::mem::size_of::<BlockQ80>() == 34);
const _: () = assert!(std::mem::size_of::<BlockQ6K>() == 210);
const _: () = assert!(std::mem::size_of::<BlockQ5K>() == 176);
const _: () = assert!(std::mem::size_of::<BlockQ3K>() == 110);
const _: () = assert!(std::mem::size_of::<BlockQ2K>() == 84);
const _: () = assert!(std::mem::size_of::<BlockIQ4XS>() == 136);

