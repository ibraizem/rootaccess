//! Renderers — produisent les bytes finaux téléchargeables.

pub mod pptx;
pub mod pdf;

pub use pptx::render_pptx;
pub use pdf::render_pdf;
