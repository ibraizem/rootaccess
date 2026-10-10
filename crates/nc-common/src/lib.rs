//! # NeuroOS Common Crate
//!
//! Ce crate regroupe les structures de données, types et utilitaires communs
//! partagés entre le noyau (nc-kernel), le runtime (nc-runtime) et le CLI (nc-cli).
//! Il définit le langage commun et les contrats d'interface du système.

pub mod batch;
pub mod device;
pub mod memory;
pub mod model;
pub mod scheduler;
pub mod format;
pub mod alloc;
pub mod loader;
pub mod arena;
pub mod types;
pub mod tensor;
