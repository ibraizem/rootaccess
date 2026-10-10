pub mod aic_writer;
pub mod gguf_writer;

#[cfg(feature = "ggus-writer")]
pub mod ggus_writer;

pub use aic_writer::AicWriter;
pub use gguf_writer::{KvArray, KvType, KvValue, TensorPlan, TensorSource, WriteDtype};

// Dispatch dynamique : par défaut on utilise le writer maison ; quand la
// feature `ggus-writer` est activée, `GgufWriter` pointe vers le wrapper
// `ggus` (canonique, supporte plus de types ggml).
#[cfg(not(feature = "ggus-writer"))]
pub use gguf_writer::GgufWriter;
#[cfg(feature = "ggus-writer")]
pub use ggus_writer::GgusGgufWriter as GgufWriter;
