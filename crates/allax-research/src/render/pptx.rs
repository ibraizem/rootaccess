//! Rendu PPTX d'une session de recherche.
//!
//! Délègue le parsing HTML → slides à `ppt-rs::import::parse_html` puis ajoute
//! une slide finale "Sources" si la session en cite. Sortie : bytes d'un
//! .pptx valide (ZIP OOXML) prêt à servir en HTTP response.
//!
//! # API ppt-rs 0.2.14 utilisée
//! - `ppt_rs::import::parse_html(html: &str) -> Result<Vec<SlideContent>, String>`
//! - `ppt_rs::generator::create_pptx_with_content(title: &str, slides: Vec<SlideContent>) -> ppt_rs::exc::Result<Vec<u8>>`
//! - `ppt_rs::generator::SlideContent::new(title: &str)` + `.add_bullet(text: &str)`

use ppt_rs::generator::{create_pptx_with_content, SlideContent};
use ppt_rs::import::parse_html;
use tracing::debug;

use crate::error::{ResearchRenderError, Result};
use crate::session::SessionForExport;

pub fn render_pptx(session: &SessionForExport) -> Result<Vec<u8>> {
    if session.html.trim().is_empty() {
        return Err(ResearchRenderError::EmptyHtml);
    }

    // 1. HTML → slides via ppt-rs
    //    parse_html retourne std::result::Result<Vec<SlideContent>, String>
    let mut slides: Vec<SlideContent> = parse_html(&session.html)
        .map_err(|e| ResearchRenderError::Pptx(format!("parse_html: {e}")))?;

    debug!(
        "allax-research pptx: {} slide(s) générée(s) depuis le HTML, title={:?}",
        slides.len(),
        session.title
    );

    // 2. Append "Sources" slide si la session en cite
    if !session.sources.is_empty() {
        let mut sources_slide = SlideContent::new("Sources");
        for (url, label) in &session.sources {
            let bullet = if label.is_empty() {
                url.clone()
            } else {
                format!("{label} — {url}")
            };
            sources_slide = sources_slide.add_bullet(&bullet);
        }
        slides.push(sources_slide);
    }

    // 3. Encode → bytes
    //    create_pptx_with_content retourne ppt_rs::exc::Result<Vec<u8>>
    let bytes = create_pptx_with_content(&session.title, slides)
        .map_err(|e| ResearchRenderError::Pptx(format!("create_pptx: {e}")))?;

    Ok(bytes)
}
