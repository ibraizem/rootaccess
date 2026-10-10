//! # Convertisseur NeuroOS (nc-convert)
//!
//! Ce crate constitue le moteur de transformation universel pour l'écosystème NeuroOS.
//! Son rôle est de convertir des modèles issus de frameworks externes (SafeTensors, GGUF) 
//! vers le format AIC optimisé pour le zéro-copy et la haute performance.
//!
//! ## Fonctionnalités
//! 1. **Lecture Universelle** : Support des formats SafeTensors et GGUF (via mmap).
//! 2. **Quantification SOTA** : Implémentation des algorithmes BitNet (1.58-bit), Q4_K_M et Q6_K.
//! 3. **Écriture AIC** : Génération de fichiers AIC avec alignement strict de 64 octets et calcul de CRC32.
//! 4. **Parallélisme** : Utilisation de `rayon` pour accélérer la quantification sur tous les cœurs CPU.

pub mod error;
pub mod models;
pub mod reader;
pub mod quant;
pub mod writer;
pub mod pipeline;
pub mod gguf;
pub mod policy;
pub mod tokenizer;

// Ré-exports pour une utilisation simplifiée par le CLI ou d'autres crates
pub use error::{ConvertError, ConvertResult};
pub use models::{ModelConfig, ConversionStrategy, TargetFormat};
pub use pipeline::Converter;
