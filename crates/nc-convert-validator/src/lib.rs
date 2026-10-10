//! Compare deux fichiers GGUF (header + KV metadata + tenseurs) pour valider
//! que `nc-convert` produit du bit-exact équivalent à `convert_hf_to_gguf.py`
//! du mainline llama.cpp.
//!
//! # Quick start (lib)
//!
//! ```ignore
//! use nc_convert_validator::{diff, format_report, GgufFile};
//!
//! let reference = GgufFile::load("ref.gguf")?;
//! let ours      = GgufFile::load("ours.gguf")?;
//! let report = diff(&reference, &ours);
//! println!("{}", format_report(&report, false));
//! assert!(report.is_equivalent(), "Round-trip diverge");
//! ```
//!
//! # Workflow round-trip réel (SmolLM-135M, ~540 MB safetensors)
//!
//! Pré-requis Python (pour le script de référence upstream) :
//!
//! ```bash
//! pip install huggingface_hub transformers sentencepiece torch numpy
//! ```
//!
//! ```bash
//! # 1. Télécharger UNIQUEMENT le format safetensors (skip les ONNX inutiles
//! #    qui pèsent ~1 GB en plus).
//! huggingface-cli download HuggingFaceTB/SmolLM-135M \
//!     --local-dir /tmp/smollm-135m \
//!     --exclude "onnx/*"
//!
//! # 2. Conversion référence avec le script Python upstream de llama.cpp.
//! cd third_party/oul-c
//! python convert_hf_to_gguf.py /tmp/smollm-135m \
//!     --outfile /tmp/smollm-ref.gguf --outtype f16
//! cd -
//!
//! # 3. Conversion via nc-convert. Le format doit matcher celui de la
//! #    référence (--format f16 ici ; pour Q4_K utiliser q4).
//! cargo run -p nc-convert --release -- convert \
//!     --model /tmp/smollm-135m \
//!     --config /tmp/smollm-135m/config.json \
//!     --output /tmp/smollm-ours.gguf \
//!     --format f16
//!
//! # 4. Diff structurel + numérique.
//! cargo run -p nc-convert-validator --release --bin nc-validate -- \
//!     /tmp/smollm-ref.gguf /tmp/smollm-ours.gguf
//! ```
//!
//! Le rpath vers `libggml-base.so` est embarqué dans les binaires via les
//! `build.rs` de `nc-convert` et `nc-convert-validator` — pas besoin de
//! `LD_LIBRARY_PATH` à l'exécution.
//!
//! # Interprétation du verdict
//!
//! - `✓ FULL EQUIVALENCE` (exit 0) : bit-pour-bit identique. C'est l'objectif.
//! - `✗ DIVERGENCE` (exit 1) : au moins un des champs (header, KV, tenseurs)
//!   diffère. Le rapport pointe précisément où.
//! - Erreur lecture (exit 2) : un des deux fichiers est illisible (mauvais
//!   format, tronqué, etc.).
//!
//! Voir aussi le binaire CLI `nc-validate` (`--help` pour les options).


pub mod diff;
pub mod gguf_reader;
pub mod report;

pub use diff::{diff, DiffReport, TensorDataDiff};
pub use gguf_reader::{GgmlType, GgufFile, GgufMetadataValue, GgufTensorInfo};
pub use report::format_report;
