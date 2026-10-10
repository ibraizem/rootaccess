//! Rendu PDF d'une session de recherche.
//!
//! Le rendu réel passe par un browser headless. Pour éviter de tirer la dep
//! `chromiumoxide` dans ce crate (qui ferait 200 MB de transitive), on
//! accepte un **closure async** fourni par le caller. `neuro-api` injecte
//! son `ChromiumPilot::shared` ; les tests injectent un stub.
//!
//! Cette fonction prépare un document HTML standalone (head + CSS print)
//! et le passe au closure ; ce dernier retourne les bytes PDF.

use std::future::Future;

use crate::error::{ResearchRenderError, Result};
use crate::session::SessionForExport;

/// HTML wrapper print-ready (CSS @page A4, typographie sérif, marges 20mm).
fn wrap_print_ready(session: &SessionForExport) -> String {
    let mut sources_html = String::new();
    if !session.sources.is_empty() {
        sources_html.push_str("<section class=\"sources\"><h2>Sources</h2><ol>");
        for (url, label) in &session.sources {
            let url_esc = html_escape(url);
            let label_esc = if label.is_empty() { url_esc.clone() } else { html_escape(label) };
            sources_html.push_str(&format!(
                "<li><a href=\"{url_esc}\">{label_esc}</a> <small>{url_esc}</small></li>"
            ));
        }
        sources_html.push_str("</ol></section>");
    }

    format!(
r#"<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>{title}</title>
<style>
@page {{ size: A4; margin: 20mm; }}
* {{ box-sizing: border-box; }}
html, body {{ font-family: 'Fraunces', Georgia, serif; color: #111; line-height: 1.55; }}
h1 {{ font-size: 26pt; margin: 0 0 12pt; page-break-after: avoid; }}
h2 {{ font-size: 18pt; margin: 18pt 0 8pt; page-break-after: avoid; }}
h3 {{ font-size: 14pt; margin: 14pt 0 6pt; }}
p, li {{ font-size: 11pt; }}
ul, ol {{ padding-left: 22pt; }}
code, pre {{ font-family: 'JetBrains Mono', Menlo, monospace; font-size: 10pt; background: #f5f5f5; padding: 1pt 3pt; border-radius: 3px; }}
pre {{ padding: 8pt; overflow: auto; }}
blockquote {{ border-left: 3pt solid #999; margin: 12pt 0; padding-left: 10pt; color: #333; }}
.cover {{ border-bottom: 2pt solid #111; padding-bottom: 12pt; margin-bottom: 18pt; }}
.cover small {{ font-family: 'JetBrains Mono', monospace; color: #666; }}
.sources {{ page-break-before: always; }}
.sources ol {{ font-size: 10pt; }}
.sources small {{ display: block; color: #666; font-family: 'JetBrains Mono', monospace; font-size: 9pt; word-break: break-all; }}
</style>
</head>
<body>
<header class="cover">
  <h1>{title}</h1>
  <small>Allax Research · session export</small>
</header>
<main>
{html}
</main>
{sources_html}
</body>
</html>"#,
        title = html_escape(&session.title),
        html = &session.html,
        sources_html = sources_html,
    )
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// Rend une session en PDF. Le `pdf_provider` reçoit un document HTML
/// complet déjà stylé pour l'impression A4, et doit retourner les bytes PDF.
///
/// **Invariant requis** : `session.html` doit être pré-sanitizé (ce que
/// garantit [`SessionForExport::new`]). Le champ est injecté tel quel dans
/// le document final ; un caller qui construit `SessionForExport` directement
/// avec un HTML non-sanitizé crée un risque d'injection.
///
/// Dans `neuro-api`, on appelle `render_pdf(&s, |html| async move { pilot.html_to_pdf(html).await })`.
pub async fn render_pdf<F, Fut>(session: &SessionForExport, pdf_provider: F) -> Result<Vec<u8>>
where
    F: FnOnce(String) -> Fut,
    Fut: Future<Output = Result<Vec<u8>>>,
{
    if session.html.trim().is_empty() {
        return Err(ResearchRenderError::EmptyHtml);
    }
    let doc = wrap_print_ready(session);
    pdf_provider(doc).await
}
