//! Allax Research — rendu server-side des sessions de recherche.
//!
//! Cible : transformer une session (markdown + HTML pré-rendu + sources)
//! en bytes téléchargeables (PDF ou PPTX). Pas de logique métier nouvelle,
//! juste de la glue : le caller fournit l'HTML pré-rendu (markdown → HTML
//! depuis son propre pipeline),
//! `ppt-rs` (writer PPTX OOXML), et `ChromiumPilot` (PDF via headless Chrome).

pub mod error;
pub mod session;
pub mod render;    // Tasks 3-4

pub use error::{ResearchRenderError, Result};
pub use session::SessionForExport;
pub use render::{render_pdf, render_pptx};
