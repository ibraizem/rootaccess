//! Moteur d'inférence FFI vers oul-c (port maison de llama.cpp).
//!
//! Architecture :
//! - `ffi`       — déclarations C `extern "C"` (signatures uniquement, zéro logique).
//! - `wrapper`   — wrapper Rust idiomatique au-dessus du FFI (`Engine`, `LoadOpts`,
//!                 `SamplingParams`, `KvType`). Tout le calcul reste côté C++/ggml.
//! - `scheduler` — continuous-batching scheduler : sert K séquences simultanées
//!                 sur 1 seul `Engine` via `llama_batch` multi-seq.
//! - `inference` — helpers haut-niveau (`generate_text_blocking`,
//!                 `generate_text_stream`, `apply_chat_template`) qui encapsulent
//!                 le pattern verbeux tokenize → submit → drain pour les handlers.
//! - `vision`    — wrapper safe sur libmtmd (clip + projector). Compilé en mode
//!                 stub si `libmtmd.so` absent au build (cfg `mtmd_enabled`).
//!
//! Le lien dynamique vers `libllama.so` + `libggml*.so` est géré par `build.rs`
//! à la racine du crate.

pub mod ffi;
pub mod inference;
pub mod scheduler;
pub mod vision;
pub mod wrapper;

pub mod chat_template;

pub use chat_template::ChatTemplate;
pub use inference::{
    apply_chat_template_for, generate_text_blocking_auto, generate_text_stream_auto,
    generate_with_images_blocking,
};
pub use scheduler::{CbScheduler, ChunkResult};
pub use wrapper::{Engine, LoadOpts, SamplingParams};
