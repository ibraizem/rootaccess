//! Source de vérité pour les tarifs — réexport depuis `neuro_lib::pricing`.
//!
//! Le contenu réel vit dans `crates/neuro-lib/src/pricing.rs` pour être
//! PARTAGÉ avec `neuro-worker` (qui ne peut pas dépendre de `neuro-api`).
//! Tous les `crate::pricing::CONST_NAME` existants continuent de marcher.

pub use neuro_lib::pricing::*;
