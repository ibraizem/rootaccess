# Allax Research — Export server-side PDF & PPTX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter à Allax Research deux nouveaux formats d'export server-side — PDF (rendu Chromium) et PPTX (shapes natives éditables) — disponibles depuis le dashboard Allax Lead, sans toucher au frontend RootAccess.

**Architecture:**
- Nouveau crate workspace `allax-research` : orchestre la transformation `research_session` → bytes téléchargeables. Pas de logique métier nouvelle côté `neuro-api`, juste un re-câblage du handler `export_session_handler` existant.
- Le rendu PPTX réutilise le **HTML déjà pré-calculé** côté backend (`research_sessions.answer_html`, généré via pulldown-cmark depuis le markdown). Lib utilisée : `ppt-rs 0.2.14` (Apache-2.0), qui expose `parse_html` → `Vec<SlideContent>` → `create_pptx_with_content`.
- Le rendu PDF utilise le `ChromiumPilot` déjà câblé dans le projet (`crate::pilot::chromium::ChromiumPilot::shared`), qui sert aussi de tier 3 dans la cascade `fetch_strategy.rs`. On lui donne le HTML et on appelle `page.pdf()`.
- Frontend Allax Lead (`allax_lead/`) — extension de `ExportsView.tsx` avec deux nouveaux boutons. `exportPdf.ts` actuel devient fallback offline si le backend ne répond pas.

**Tech Stack:**
- Rust 2021, workspace member
- `ppt-rs = "=0.2.14"` (Apache-2.0, `default-features = false` — sans `mcp` ni `web2ppt` à cause de reqwest native-tls qui casserait le link BoringSSL)
- `chromiumoxide` via `spider` (déjà workspace, features `chrome` + `chrome_stealth` activées dans `crates/neuro-api/Cargo.toml`)
- `pulldown-cmark` (déjà workspace) — markdown → HTML, déjà appelé par `search_workspace_handler` pour produire `answer_html`
- `axum` `Response` avec `Content-Type` adapté
- Frontend : React + TypeScript, `react-i18next`, fetch via `allax_lead/src/services/api.ts`

---

## Périmètre verrouillé

**Touché :**

- `Cargo.toml` (workspace members)
- `crates/allax-research/` (nouveau crate, ~6 fichiers Rust)
- `crates/neuro-api/Cargo.toml` (1 nouvelle dep)
- `crates/neuro-api/src/handlers/workspaces.rs` (extension d'une seule fonction)
- `allax_lead/src/services/api.ts`
- `allax_lead/src/components/dashboard/research/ExportsView.tsx`
- `allax_lead/src/lib/exportPdf.ts`
- `allax_lead/src/i18n/locales/fr.ts` + `en.ts`

**Strictement NON touché :**

- `frontend/` (RootAccess) — ZÉRO ligne, ni LP, ni products, ni dashboard tools, ni docs, ni i18n RootAccess
- `crates/neuro-api/src/mcp/` — aucun nouveau MCP tool exposé
- `crates/neuro-lib/src/pricing.rs` — pas de nouveau prix (export inclus dans `RESEARCH_SESSION_EUR = 0.20` déjà débitée à la création de la session)
- Migrations DB — aucune nécessaire (les colonnes `answer` + `answer_html` + `sources` de `research_sessions` suffisent)
- Comptage public d'endpoints (reste 20) — `export_session_handler` est étendu, pas ajouté
- Backend MCP / OpenAPI public — l'extension du format reste interne à Allax Lead

---

## État du projet vérifié avant de commencer

Ces points ont été contrôlés sur le repo courant (2026-05-22). Le plan en dépend — si l'un a bougé, lire ce fichier et ajuster avant exécution.

| Vérif | Statut | Fichier |
|---|---|---|
| `spider/chrome + chrome_stealth` activées | ✅ | `crates/neuro-api/Cargo.toml:103` |
| `FetchTier::Chromium` + escalade tier 3 câblées | ✅ | `crates/neuro-api/src/handlers/fetch_strategy.rs:53,217-258` |
| `crate::pilot::chromium::ChromiumPilot::shared()` exposé | ✅ | `crates/neuro-api/src/pilot/chromium.rs` |
| `research_sessions.answer_html` peuplé via pulldown-cmark | ✅ | migration `20260522_research_sessions_answer_html.sql` |
| `export_session_handler` accepte `format=md\|html` | ✅ | `crates/neuro-api/src/handlers/workspaces.rs:1466` |
| Frontend Allax Lead a déjà `ExportsView.tsx` avec boutons MD/PDF client | ✅ | `allax_lead/src/components/dashboard/research/ExportsView.tsx` |
| Frontend Allax Lead a `lib/exportPdf.ts` via html2pdf | ✅ | `allax_lead/src/lib/exportPdf.ts` |
| Le repo n'est PAS git-initialisé | ⚠️  | les étapes "Commit" du template writing-plans sont remplacées par "Checkpoint" |

---

## File Structure

```
crates/allax-research/
├── Cargo.toml
└── src/
    ├── lib.rs                  — API publique : pub use des fonctions render
    ├── error.rs                — ResearchRenderError + Result alias
    ├── session.rs              — DTO interne SessionForExport { title, html, sources }
    └── render/
        ├── mod.rs              — re-exports
        ├── pptx.rs             — render_pptx(SessionForExport) -> Vec<u8>
        └── pdf.rs              — render_pdf(SessionForExport) -> Vec<u8>

crates/allax-research/tests/
├── pptx_smoke.rs               — produit un .pptx, vérifie magic ZIP + contenu OOXML minimal
└── session_html_minify.rs      — assainissement du HTML avant injection
```

Diffs in-place :
- `Cargo.toml` — ajouter `crates/allax-research` dans `members`
- `crates/neuro-api/Cargo.toml` — dep `allax-research = { path = "../allax-research" }`
- `crates/neuro-api/src/handlers/workspaces.rs::export_session_handler` — branches `pdf` + `pptx`

Frontend Allax Lead :
- `allax_lead/src/services/api.ts` — `workspaceSessionExportBlob(workspaceId, sessionId, format)`
- `allax_lead/src/components/dashboard/research/ExportsView.tsx` — 2 nouveaux boutons
- `allax_lead/src/lib/exportPdf.ts` — bascule backend-first avec fallback html2pdf
- `allax_lead/src/i18n/locales/fr.ts` + `en.ts` — clés sous `dashboard.research.export`

---

## Task 1: Initialisation du crate `allax-research`

**Files:**
- Create: `crates/allax-research/Cargo.toml`
- Create: `crates/allax-research/src/lib.rs`
- Create: `crates/allax-research/src/error.rs`
- Modify: `Cargo.toml` (workspace members)

- [ ] **Step 1: Créer `crates/allax-research/Cargo.toml`**

```toml
[package]
name = "allax-research"
version = "0.1.0"
edition = "2021"
license = "Apache-2.0"
description = "Allax Research — rendu server-side des sessions de recherche en PDF / PPTX."
publish = false

[lib]
name = "allax_research"
path = "src/lib.rs"

[dependencies]
# Writer PPTX pur Rust (Apache-2.0). default-features = false pour éviter
# la feature `web2ppt` (reqwest 0.11 native-tls → casserait BoringSSL).
ppt-rs = { version = "=0.2.14", default-features = false }

# Workspace deps déjà en place
serde      = { workspace = true, features = ["derive"] }
thiserror  = { workspace = true }
tracing    = { workspace = true }
ammonia    = "4.0"      # sanitize HTML avant injection PPTX/PDF

[dev-dependencies]
zip        = "0.6"
quick-xml  = { version = "0.31" }
```

- [ ] **Step 2: Créer `crates/allax-research/src/error.rs`**

```rust
//! Erreurs du rendu Allax Research.

use thiserror::Error;

#[derive(Debug, Error)]
pub enum ResearchRenderError {
    #[error("HTML d'entrée vide ou invalide")]
    EmptyHtml,

    #[error("erreur PPTX writer : {0}")]
    Pptx(String),

    #[error("erreur PDF renderer : {0}")]
    Pdf(String),

    #[error("Chromium pilot indisponible (CHROME_PATH non défini ou binaire introuvable)")]
    ChromiumUnavailable,
}

pub type Result<T> = std::result::Result<T, ResearchRenderError>;
```

- [ ] **Step 3: Créer `crates/allax-research/src/lib.rs` (squelette)**

```rust
//! Allax Research — rendu server-side des sessions de recherche.
//!
//! Cible : transformer une session (markdown + HTML pré-rendu + sources)
//! en bytes téléchargeables (PDF ou PPTX). Pas de logique métier nouvelle,
//! juste de la glue entre `pulldown-cmark` (déjà rendu côté caller),
//! `ppt-rs` (writer PPTX OOXML), et `ChromiumPilot` (PDF via headless Chrome).

pub mod error;
pub mod session;
pub mod render;

pub use error::{ResearchRenderError, Result};
pub use session::SessionForExport;
pub use render::{render_pdf, render_pptx};
```

- [ ] **Step 4: Ajouter le crate au workspace**

Modifier `Cargo.toml` à la racine, dans la section `[workspace] members = [...]`, ajouter après `"crates/ra-pilot-pdf",` :

```toml
    "crates/allax-research",
```

- [ ] **Step 5: Vérifier que le workspace compile typage**

Run: `cargo check -p allax-research`
Expected: `Checking allax-research v0.1.0` puis `Finished`. Aucune erreur. Warnings unused acceptables (modules vides).

- [ ] **Step 6: Checkpoint**

Marqueur de fin de tâche. (Repo non-git ; pas de commit. Ranger le terminal, passer à Task 2.)

---

## Task 2: DTO `SessionForExport` (TDD)

**Files:**
- Create: `crates/allax-research/src/session.rs`
- Create: `crates/allax-research/tests/session_html_minify.rs`

- [ ] **Step 1: Écrire le test failing**

Créer `crates/allax-research/tests/session_html_minify.rs` :

```rust
use allax_research::SessionForExport;

#[test]
fn sanitize_strips_dangerous_tags() {
    let raw = "<h1>Titre</h1><script>alert(1)</script><p>Body</p>";
    let s = SessionForExport::new("Q?".into(), raw.into(), vec![]);
    assert!(!s.html.contains("<script"));
    assert!(s.html.contains("<h1>Titre</h1>"));
    assert!(s.html.contains("<p>Body</p>"));
}

#[test]
fn empty_html_is_replaced_with_minimal_marker() {
    let s = SessionForExport::new("Q?".into(), "".into(), vec![]);
    assert!(s.html.contains("<p>"));
}

#[test]
fn sources_preserved() {
    let src = vec![
        ("https://a.example".to_string(), "Source A".to_string()),
        ("https://b.example".to_string(), "Source B".to_string()),
    ];
    let s = SessionForExport::new("Q".into(), "<p>x</p>".into(), src.clone());
    assert_eq!(s.sources, src);
}
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `cargo test -p allax-research`
Expected: échec `error[E0432]: unresolved import \`allax_research::SessionForExport\``.

- [ ] **Step 3: Écrire l'implémentation**

Créer `crates/allax-research/src/session.rs` :

```rust
//! DTO interne consommé par les renderers PDF/PPTX.
//!
//! Stocke le **HTML déjà sanitizé** + métadonnées de session. Le caller
//! (handler `export_session_handler`) construit cet objet depuis une row
//! `research_sessions` après avoir appelé `pulldown-cmark` une fois.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct SessionForExport {
    /// Titre de la session — la query d'origine, tronquée à 200 chars pour
    /// éviter de polluer les filenames PowerPoint.
    pub title: String,

    /// HTML pré-rendu et sanitizé via ammonia. Toujours non-vide à la
    /// sortie de `new()` — si l'input est vide, remplacé par un marker.
    pub html: String,

    /// Sources citées : `(url, label)`. Ajoutées en dernière slide PPTX et
    /// en footer du PDF.
    pub sources: Vec<(String, String)>,
}

impl SessionForExport {
    pub fn new(title: String, raw_html: String, sources: Vec<(String, String)>) -> Self {
        let sanitized = if raw_html.trim().is_empty() {
            "<p>(session sans contenu — relancer la recherche)</p>".to_string()
        } else {
            ammonia::Builder::default()
                .add_tags(&["h1", "h2", "h3", "h4", "ul", "ol", "li", "p", "strong",
                            "em", "code", "pre", "blockquote", "a", "br", "hr", "table",
                            "thead", "tbody", "tr", "td", "th"])
                .add_tag_attributes("a", &["href"])
                .clean(&raw_html)
                .to_string()
        };

        let trimmed_title = title.chars().take(200).collect::<String>();

        Self {
            title: trimmed_title,
            html: sanitized,
            sources,
        }
    }
}
```

- [ ] **Step 4: Vérifier que les tests passent**

Run: `cargo test -p allax-research --test session_html_minify`
Expected: `3 passed; 0 failed`.

- [ ] **Step 5: Checkpoint**

---

## Task 3: Renderer PPTX via `ppt-rs` (TDD)

**Files:**
- Create: `crates/allax-research/src/render/mod.rs`
- Create: `crates/allax-research/src/render/pptx.rs`
- Create: `crates/allax-research/tests/pptx_smoke.rs`

- [ ] **Step 1: Écrire les tests failing**

Créer `crates/allax-research/tests/pptx_smoke.rs` :

```rust
use allax_research::{render_pptx, SessionForExport};

#[test]
fn render_produces_zip_with_pptx_signature() {
    let s = SessionForExport::new(
        "Étude de marché Q3".into(),
        "<h1>Section 1</h1><p>Intro</p><ul><li>Point A</li><li>Point B</li></ul>\
         <h1>Section 2</h1><p>Détails</p>".into(),
        vec![("https://example.com".into(), "Example".into())],
    );

    let bytes = render_pptx(&s).expect("render must succeed");

    // Magic ZIP = "PK\x03\x04"
    assert!(bytes.len() > 1024, "pptx trop petit : {}", bytes.len());
    assert_eq!(&bytes[0..4], b"PK\x03\x04", "pas un ZIP valide");
}

#[test]
fn render_includes_content_types_xml() {
    let s = SessionForExport::new(
        "T".into(),
        "<h1>S</h1>".into(),
        vec![],
    );
    let bytes = render_pptx(&s).expect("render");

    // Parse zip et vérifie [Content_Types].xml présent
    let cursor = std::io::Cursor::new(bytes);
    let mut archive = zip::ZipArchive::new(cursor).expect("zip valid");
    archive
        .by_name("[Content_Types].xml")
        .expect("Content_Types.xml manquant dans le pptx");
}

#[test]
fn render_includes_sources_slide_when_sources_present() {
    let s = SessionForExport::new(
        "T".into(),
        "<h1>S</h1><p>x</p>".into(),
        vec![
            ("https://a.com".into(), "Site A".into()),
            ("https://b.com".into(), "Site B".into()),
        ],
    );
    let bytes = render_pptx(&s).expect("render");

    // Extrait tout le texte du .pptx (cherche dans tous les slides XML)
    let cursor = std::io::Cursor::new(bytes);
    let mut archive = zip::ZipArchive::new(cursor).expect("zip");
    let mut all_text = String::new();
    for i in 0..archive.len() {
        let mut f = archive.by_index(i).unwrap();
        if f.name().starts_with("ppt/slides/") && f.name().ends_with(".xml") {
            use std::io::Read;
            let mut buf = String::new();
            f.read_to_string(&mut buf).unwrap();
            all_text.push_str(&buf);
        }
    }
    assert!(all_text.contains("https://a.com"), "url source A absente");
    assert!(all_text.contains("Site A"), "label source A absent");
}
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `cargo test -p allax-research --test pptx_smoke`
Expected: échec sur `unresolved import allax_research::render_pptx`.

- [ ] **Step 3: Créer `crates/allax-research/src/render/mod.rs`**

```rust
//! Renderers — produisent les bytes finaux téléchargeables.

pub mod pptx;
pub mod pdf;

pub use pptx::render_pptx;
pub use pdf::render_pdf;
```

- [ ] **Step 4: Implémenter `crates/allax-research/src/render/pptx.rs`**

```rust
//! Rendu PPTX d'une session de recherche.
//!
//! Délègue le parsing HTML → slides à `ppt-rs::import::parse_html` puis ajoute
//! une slide finale "Sources" si la session en cite. Sortie : bytes d'un
//! .pptx valide (ZIP OOXML) prêt à servir en HTTP response.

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
    let bytes = create_pptx_with_content(&session.title, slides)
        .map_err(|e| ResearchRenderError::Pptx(format!("create_pptx: {e}")))?;

    Ok(bytes)
}
```

- [ ] **Step 5: Lancer les tests**

Run: `cargo test -p allax-research --test pptx_smoke`
Expected: `3 passed; 0 failed`. Si la première compile échoue, vérifier la signature exacte de `ppt_rs::import::parse_html` (peut renvoyer `Result<Vec<SlideContent>, _>` ou `Vec<SlideContent>` selon la version 0.2.14 — adapter `.map_err` selon le retour réel).

- [ ] **Step 6: Checkpoint**

---

## Task 4: Stub `render_pdf` (sans branchement Chromium dans le crate)

Le crate `allax-research` ne tire pas `spider` ni `chromiumoxide` directement (lourd + boucle de deps). Il expose une fonction `render_pdf` qui prend un `Closure` async fourni par le caller — c'est `neuro-api` qui injecte le `ChromiumPilot`. Pattern d'inversion de dépendance.

**Files:**
- Create: `crates/allax-research/src/render/pdf.rs`

- [ ] **Step 1: Écrire le test**

Ajouter à `crates/allax-research/tests/pptx_smoke.rs` :

```rust
#[tokio::test]
async fn render_pdf_calls_provided_closure_with_styled_html() {
    let s = SessionForExport::new(
        "Titre".into(),
        "<h1>X</h1>".into(),
        vec![("u".into(), "l".into())],
    );

    let captured = std::sync::Arc::new(tokio::sync::Mutex::new(String::new()));
    let captured_clone = captured.clone();

    let bytes = allax_research::render_pdf(&s, move |html: String| {
        let captured = captured_clone.clone();
        async move {
            *captured.lock().await = html;
            Ok::<_, allax_research::ResearchRenderError>(b"%PDF-1.7 fake".to_vec())
        }
    })
    .await
    .expect("render_pdf ok");

    assert_eq!(&bytes[..5], b"%PDF-");

    let h = captured.lock().await.clone();
    assert!(h.contains("<html"), "doit envelopper le HTML dans un doc complet");
    assert!(h.contains("<h1>X</h1>"), "le HTML user doit être présent");
    assert!(h.contains("Titre"), "le titre doit apparaître dans le head/h1");
    assert!(h.contains("@page"), "CSS print @page attendu pour mise en page A4");
}
```

Ajouter `tokio` aux `[dev-dependencies]` de `crates/allax-research/Cargo.toml` :

```toml
tokio = { workspace = true, features = ["macros", "rt", "sync"] }
```

- [ ] **Step 2: Run failing**

Run: `cargo test -p allax-research --test pptx_smoke render_pdf`
Expected: `render_pdf` not found.

- [ ] **Step 3: Implémenter `crates/allax-research/src/render/pdf.rs`**

```rust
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
            let safe_label = if label.is_empty() { url.as_str() } else { label.as_str() };
            sources_html.push_str(&format!(
                "<li><a href=\"{url}\">{safe_label}</a> <small>{url}</small></li>"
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
```

- [ ] **Step 4: Lancer les tests**

Run: `cargo test -p allax-research`
Expected: `4 passed; 0 failed` (3 pptx + 1 pdf).

- [ ] **Step 5: Checkpoint**

---

## Task 5: Méthode `html_to_pdf` sur `ChromiumPilot`

Le pilot existant sait naviguer vers une URL et extraire. Il manque la primitive "set_content HTML + print to PDF". On l'ajoute là où elle vit logiquement, et le handler workspaces appellera `pilot.html_to_pdf(html).await`.

**Files:**
- Modify: `crates/neuro-api/src/pilot/chromium.rs`

- [ ] **Step 1: Lire le fichier actuel pour repérer où insérer la méthode**

Run: `grep -n 'impl ChromiumPilot' crates/neuro-api/src/pilot/chromium.rs`
Expected : un bloc `impl ChromiumPilot { ... }` existe — l'éditeur insérera la méthode dedans.

- [ ] **Step 2: Ajouter la méthode**

Dans `crates/neuro-api/src/pilot/chromium.rs`, à l'intérieur de `impl ChromiumPilot` (après les méthodes existantes), ajouter :

```rust
    /// Rend un document HTML complet en PDF via Chromium headless.
    ///
    /// Le HTML doit être autonome (DOCTYPE + head/body). Le navigateur :
    /// 1. ouvre une page blanche,
    /// 2. `setContent` du HTML,
    /// 3. attend `networkidle2`,
    /// 4. émet le PDF via CDP `Page.printToPDF` (format A4, marges 20mm).
    ///
    /// Coût : 1-3 secondes par appel. Caller doit batcher si plusieurs PDFs.
    pub async fn html_to_pdf(&self, html: String) -> Result<Vec<u8>, String> {
        use spider::chromiumoxide::cdp::browser_protocol::page::PrintToPdfParams;

        let page: Page = self
            .browser
            .new_page("about:blank")
            .await
            .map_err(|e| format!("chromium new_page: {e}"))?;

        page.set_content(&html)
            .await
            .map_err(|e| format!("chromium set_content: {e}"))?;

        page.wait_for_navigation()
            .await
            .map_err(|e| format!("chromium wait_for_nav: {e}"))?;

        let params = PrintToPdfParams {
            print_background: Some(true),
            paper_width: Some(8.27),   // A4 inches
            paper_height: Some(11.69),
            margin_top: Some(0.79),    // 20mm
            margin_bottom: Some(0.79),
            margin_left: Some(0.79),
            margin_right: Some(0.79),
            prefer_css_page_size: Some(true),
            ..Default::default()
        };

        let bytes = page
            .pdf(params)
            .await
            .map_err(|e| format!("chromium printToPDF: {e}"))?;

        // Best-effort close (non-bloquant si déjà fermée)
        let _ = page.close().await;

        Ok(bytes)
    }
```

NOTE: le `use` `Page` est déjà importé en haut de `chromium.rs` (cf. `use spider::chromiumoxide::{Browser, BrowserConfig, Page};` à la ligne 33 vérifiée pendant le mapping). Si la signature `page.pdf(params)` n'existe pas dans la version de `chromiumoxide` tirée par `spider 2.51.191`, basculer sur `page.execute(PrintToPdf { params })` (forme CDP brute) en récupérant le retour `data` base64-décodé.

- [ ] **Step 3: Vérifier typage**

Run: `cargo check -p neuro-api`
Expected: pas d'erreur. Si erreur sur signature `page.pdf(params)`, voir Step 2 note pour fallback.

- [ ] **Step 4: Checkpoint**

---

## Task 6: Brancher `allax-research` dans `export_session_handler`

**Files:**
- Modify: `crates/neuro-api/Cargo.toml` (dep)
- Modify: `crates/neuro-api/src/handlers/workspaces.rs` (handler `export_session_handler`)

- [ ] **Step 1: Ajouter la dep**

Dans `crates/neuro-api/Cargo.toml`, section `[dependencies]`, ajouter :

```toml
allax-research = { path = "../allax-research" }
```

- [ ] **Step 2: Lire la signature actuelle du handler**

Run: `sed -n '1444,1530p' crates/neuro-api/src/handlers/workspaces.rs`
Expected output : voir la `#[utoipa::path]` annotation + `pub async fn export_session_handler(...) -> Result<Response, ApiError>` qui matche aujourd'hui `format=md|html`.

- [ ] **Step 3: Étendre le handler avec les branches `pdf` + `pptx`**

Trouver la partie du handler qui fait le `match format` (autour de la ligne 1466+). Ajouter deux nouvelles branches AVANT la branche par défaut. Code complet à insérer dans le `match` :

```rust
        "pdf" => {
            use allax_research::{render_pdf, SessionForExport};
            let pilot = crate::pilot::chromium::ChromiumPilot::shared()
                .await
                .ok_or_else(|| ApiError::ServiceUnavailable(
                    "Export PDF temporairement indisponible".into()
                ))?;

            let session_for_export = SessionForExport::new(
                row.query.clone(),
                row.answer_html.clone().unwrap_or_default(),
                row.sources
                    .as_array()
                    .map(|arr| arr.iter().filter_map(|v| {
                        let url = v.get("url")?.as_str()?.to_string();
                        let label = v.get("title").and_then(|t| t.as_str()).unwrap_or("").to_string();
                        Some((url, label))
                    }).collect())
                    .unwrap_or_default(),
            );

            let pilot_clone = pilot.clone();
            let bytes = render_pdf(&session_for_export, move |html| {
                let pilot = pilot_clone.clone();
                async move {
                    pilot.html_to_pdf(html)
                        .await
                        .map_err(|e| allax_research::ResearchRenderError::Pdf(e))
                }
            })
            .await
            .map_err(|e| ApiError::Internal(format!("render_pdf: {e}")))?;

            let filename = sanitize_filename(&format!("research-{}.pdf", row.id));
            return Ok((
                StatusCode::OK,
                [
                    (axum::http::header::CONTENT_TYPE, "application/pdf"),
                    (
                        axum::http::header::CONTENT_DISPOSITION,
                        &format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                bytes,
            ).into_response());
        }

        "pptx" => {
            use allax_research::{render_pptx, SessionForExport};
            let session_for_export = SessionForExport::new(
                row.query.clone(),
                row.answer_html.clone().unwrap_or_default(),
                row.sources
                    .as_array()
                    .map(|arr| arr.iter().filter_map(|v| {
                        let url = v.get("url")?.as_str()?.to_string();
                        let label = v.get("title").and_then(|t| t.as_str()).unwrap_or("").to_string();
                        Some((url, label))
                    }).collect())
                    .unwrap_or_default(),
            );

            let bytes = render_pptx(&session_for_export)
                .map_err(|e| ApiError::Internal(format!("render_pptx: {e}")))?;

            let filename = sanitize_filename(&format!("research-{}.pptx", row.id));
            return Ok((
                StatusCode::OK,
                [
                    (axum::http::header::CONTENT_TYPE,
                     "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
                    (
                        axum::http::header::CONTENT_DISPOSITION,
                        &format!("attachment; filename=\"{filename}\""),
                    ),
                ],
                bytes,
            ).into_response());
        }
```

NOTE 1 : le `row.sources` dépend du type retourné par la query SQLx existante — si c'est `serde_json::Value`, le `.as_array()` ci-dessus marche. Si c'est déjà désérialisé en `Vec<Source>`, adapter.

NOTE 2 : la fonction utilitaire `sanitize_filename` à ajouter en bas du fichier si pas déjà présente :

```rust
fn sanitize_filename(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' { c } else { '_' })
        .collect::<String>()
        .chars()
        .take(120)
        .collect()
}
```

- [ ] **Step 4: Mettre à jour l'annotation `#[utoipa::path]`**

Dans le bloc utoipa du handler (juste au-dessus de `pub async fn export_session_handler`), trouver la description du paramètre `format` et l'étendre :

```rust
        ("format" = String, Query, description = "Format de sortie : `md`, `html`, `pdf`, `pptx`. Défaut : `md`.")
```

- [ ] **Step 5: Compiler**

Run: `cargo check -p neuro-api`
Expected: pas d'erreur. Régler les erreurs de typage en consultant `ApiError` variants disponibles (`Internal`, `ServiceUnavailable`, etc. — sinon utiliser `ApiError::BadRequest` ou le variant le plus proche existant).

- [ ] **Step 6: Checkpoint**

---

## Task 7: Frontend Allax Lead — méthode `api.ts`

**Files:**
- Modify: `allax_lead/src/services/api.ts`

- [ ] **Step 1: Trouver la zone "Allax Research"**

Run: `grep -n "Allax Research" allax_lead/src/services/api.ts`
Expected : ligne `// ── Allax Research (workspaces) ────────────────────────────────────` autour des lignes 86 et 317.

- [ ] **Step 2: Ajouter la méthode `workspaceSessionExportBlob`**

Après la méthode `workspaceSearch(...)` (autour de la ligne 346), insérer :

```typescript
  /**
   * Télécharge l'export d'une session de recherche en blob.
   *
   * Backends supportés :
   *  - `md`   : markdown brut
   *  - `html` : HTML inline
   *  - `pdf`  : PDF print-ready (rendu Chromium server-side)
   *  - `pptx` : PowerPoint avec shapes natives éditables
   */
  async workspaceSessionExportBlob(
    workspaceId: string,
    sessionId: string,
    format: 'md' | 'html' | 'pdf' | 'pptx',
  ): Promise<Blob> {
    const url = `${this.baseUrl}/v1/workspaces/${workspaceId}/sessions/${sessionId}/export?format=${format}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Export ${format} a échoué (${res.status}) : ${text || res.statusText}`);
    }
    return res.blob();
  }
```

NOTE : adapter `this.baseUrl` / `this.authHeaders()` selon les conventions exactes du `ApiClient` existant dans `api.ts`. Si la classe utilise déjà une méthode privée pour les headers auth (typique : `this.headers()` ou inline `Authorization: \`Bearer ${token}\``), reprendre le même pattern que les autres méthodes du fichier.

- [ ] **Step 3: Compiler le TypeScript**

Run: `cd allax_lead && bunx tsc --noEmit`
Expected: pas d'erreur. Si erreur sur `this.baseUrl`, ajuster selon le membre privé réel (le grep en Step 1 montre les patterns existants).

- [ ] **Step 4: Checkpoint**

---

## Task 8: i18n FR + EN

**Files:**
- Modify: `allax_lead/src/i18n/locales/fr.ts`
- Modify: `allax_lead/src/i18n/locales/en.ts`

- [ ] **Step 1: Repérer la structure existante**

Run: `grep -n 'research' allax_lead/src/i18n/locales/fr.ts | head -5`
Expected : il existe déjà des clés sous `dashboard.research.*`. Sinon, le bloc `dashboard:` lui-même existe — ajouter `research:`.

- [ ] **Step 2: Ajouter les clés FR**

Dans `allax_lead/src/i18n/locales/fr.ts`, sous `dashboard.research` (ou ajouter le bloc), insérer :

```typescript
        export: {
          title: 'Exports',
          empty: 'Aucun export pour le moment.',
          select_workspace: 'Sélectionner un workspace',
          md: 'Markdown',
          html: 'HTML',
          pdf: 'PDF',
          pptx: 'PowerPoint',
          download_pdf_server: 'PDF (qualité éditeur)',
          download_pdf_fallback: 'PDF (rapide)',
          downloading: 'Téléchargement…',
          download_failed: 'Échec du téléchargement : {{error}}',
        },
```

- [ ] **Step 3: Ajouter les clés EN**

Dans `allax_lead/src/i18n/locales/en.ts`, sous `dashboard.research`, insérer (mêmes clés, contenu anglais) :

```typescript
        export: {
          title: 'Exports',
          empty: 'No exports yet.',
          select_workspace: 'Select a workspace',
          md: 'Markdown',
          html: 'HTML',
          pdf: 'PDF',
          pptx: 'PowerPoint',
          download_pdf_server: 'PDF (publisher quality)',
          download_pdf_fallback: 'PDF (fast)',
          downloading: 'Downloading…',
          download_failed: 'Download failed: {{error}}',
        },
```

- [ ] **Step 4: Vérifier la cohérence des deux fichiers**

Run: `diff <(grep -oE "'[a-z_]+':" allax_lead/src/i18n/locales/fr.ts | sort -u) <(grep -oE "'[a-z_]+':" allax_lead/src/i18n/locales/en.ts | sort -u) | head -20`
Expected: peu ou pas de différence sur les clés ajoutées (le diff peut montrer des clés préexistantes non-traduites — non bloquant ici).

- [ ] **Step 5: Checkpoint**

---

## Task 9: `ExportsView.tsx` — boutons PDF/PPTX server-side

**Files:**
- Modify: `allax_lead/src/components/dashboard/research/ExportsView.tsx`

- [ ] **Step 1: Lire la zone des boutons (cards de sessions)**

Run: `sed -n '55,110p' allax_lead/src/components/dashboard/research/ExportsView.tsx`
Expected : voir la card `ax-card` avec déjà 2 boutons (`.md ↓` + `PDF ↓`). On va remplacer ce bloc.

- [ ] **Step 2: Remplacer le bloc bouton**

Dans le `.map((s) => (...))` autour de la `ax-card`, remplacer le bloc `<div style={{ display: 'flex', gap: 6 }}>` par :

```tsx
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <a
                  href={`${baseUrl}/v1/workspaces/${workspaceId}/sessions/${s.id}/export?format=md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ax-btn ax-btn-ghost"
                  style={{ padding: '4px 12px', fontSize: 12 }}
                >
                  {t('dashboard.research.export.md')} ↓
                </a>

                <button
                  type="button"
                  onClick={() => downloadServer(s, 'pdf')}
                  disabled={busy?.id === s.id}
                  className="ax-btn ax-btn-primary"
                  style={{ padding: '4px 12px', fontSize: 12 }}
                  title={t('dashboard.research.export.download_pdf_server')}
                >
                  {busy?.id === s.id && busy?.format === 'pdf'
                    ? t('dashboard.research.export.downloading')
                    : `${t('dashboard.research.export.pdf')} ↓`}
                </button>

                <button
                  type="button"
                  onClick={() => downloadServer(s, 'pptx')}
                  disabled={busy?.id === s.id}
                  className="ax-btn ax-btn-primary"
                  style={{ padding: '4px 12px', fontSize: 12 }}
                >
                  {busy?.id === s.id && busy?.format === 'pptx'
                    ? t('dashboard.research.export.downloading')
                    : `${t('dashboard.research.export.pptx')} ↓`}
                </button>
              </div>
```

- [ ] **Step 3: Ajouter le handler `downloadServer` et l'état `busy`**

En haut du composant `ExportsView`, ajouter (et importer `useTranslation` si pas déjà fait) :

```tsx
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState<{ id: string; format: 'pdf' | 'pptx' } | null>(null);

  const slugify = (s: string) =>
    s.toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'research';

  const downloadServer = async (s: ResearchSession, format: 'pdf' | 'pptx') => {
    setBusy({ id: s.id, format });
    try {
      const blob = await api.workspaceSessionExportBlob(workspaceId, s.id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(s.query)}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(
        t('dashboard.research.export.download_failed', {
          error: e instanceof Error ? e.message : String(e),
        }),
      );
    } finally {
      setBusy(null);
    }
  };
```

Retirer l'ancien handler `downloadPdf` (qui utilisait `exportSessionAsPdf` côté client) — il devient le fallback géré par Task 10.

- [ ] **Step 4: Type-check**

Run: `cd allax_lead && bunx tsc --noEmit`
Expected: pas d'erreur.

- [ ] **Step 5: Checkpoint**

---

## Task 10: `exportPdf.ts` — fallback offline

Le client-side html2pdf reste utile en backup si le backend tombe. On l'expose comme fonction de secours, déclenchable manuellement.

**Files:**
- Modify: `allax_lead/src/lib/exportPdf.ts`

- [ ] **Step 1: Lire le fichier actuel**

Run: `wc -l allax_lead/src/lib/exportPdf.ts && head -1 allax_lead/src/lib/exportPdf.ts`
Expected : ~80-120 lignes, export d'une fonction `exportSessionAsPdf`.

- [ ] **Step 2: Renommer la fonction pour clarté**

À la fin du fichier, après la définition de `exportSessionAsPdf`, ajouter un alias documenté :

```typescript
/**
 * Alias rétro-compat pour le fallback client-side html2pdf.
 *
 * Préférer `api.workspaceSessionExportBlob(workspaceId, sessionId, 'pdf')` qui
 * passe par le rendu server-side (qualité supérieure, déterministe). Cette
 * fonction reste disponible pour les cas où le backend PDF est indisponible.
 */
export const exportSessionAsPdfFallback = exportSessionAsPdf;
```

NOTE : on garde l'export original `exportSessionAsPdf` intact pour éviter de casser d'autres imports. Le nouveau code dans `ExportsView.tsx` (Task 9) n'utilise PAS cette fonction — il passe directement par l'API server-side.

- [ ] **Step 3: Type-check final**

Run: `cd allax_lead && bunx tsc --noEmit`
Expected: pas d'erreur.

- [ ] **Step 4: Checkpoint**

---

## Task 11: Vérification end-to-end (sans build)

Cette tâche valide que les types Rust et TypeScript s'enchaînent correctement et que toutes les sources cross-référencées matchent. **Pas de build complet** (cf. memo `no-builds.md` — l'utilisateur build lui-même).

**Files:**
- Aucun (vérification only)

- [ ] **Step 1: `cargo check` complet du workspace**

Run: `cargo check --workspace`
Expected: `Finished` sans erreur. Warnings unused autorisés.

- [ ] **Step 2: TypeScript Allax Lead**

Run: `cd allax_lead && bunx tsc --noEmit`
Expected: 0 erreur.

- [ ] **Step 3: Tests Rust crate `allax-research`**

Run: `cargo test -p allax-research`
Expected: 4 passed (3 pptx + 1 pdf_stub).

- [ ] **Step 4: Vérifier qu'aucun fichier de `frontend/` (RootAccess) n'a été modifié**

Run: `find /home/devlink/Bureau/RootAccess-v2/frontend -newer /home/devlink/Bureau/RootAccess-v2/docs/superpowers/plans/2026-05-22-allax-research-export-pptx-pdf.md -type f`
Expected: ligne vide (aucun fichier touché plus récent que le plan).

- [ ] **Step 5: Vérifier qu'aucun nouvel endpoint public ou MCP tool n'a été ajouté**

Run: `grep -rn 'research\|workspace' crates/neuro-api/src/router.rs | grep -E '\.route\(' | wc -l`
Note : doit retourner exactement le même nombre qu'avant le chantier. On a juste étendu un handler existant, pas ajouté de route.

Run: `grep -c 'pub const DEF' crates/neuro-api/src/mcp/tools/*.rs`
Expected: même nombre qu'avant (17 tools).

- [ ] **Step 6: Vérifier les invariants 4-sources sont intacts**

Run: `grep -c "/v1/workspaces" crates/neuro-api/src/router.rs`
Expected: nombre inchangé.

- [ ] **Step 7: Checkpoint final + résumé pour l'utilisateur**

Imprimer un résumé de ce qui a été livré, sans utiliser le mot "MVP", "V1", "acceptable", "à faire en suite" (cf. memos).

---

## Self-Review (effectuée à l'écriture du plan)

**1. Spec coverage**

| Demande utilisateur | Couvert par |
|---|---|
| Crate `allax-research` qui orchestre | Tasks 1-5 |
| Moteur de rendu PDF (Typst ou Chromium) | Task 5 (Chromium retenu, déjà câblé) |
| Moteur de rendu PPTX via `ppt-rs` | Tasks 3, 6 |
| Tier 3 spider chrome activé pour SPA | ✅ déjà câblé avant ce chantier (cf. § État vérifié) |
| Backend RootAccess (mono-backend) — modules | Tasks 1-6 |
| Frontend dans `allax_lead/`, pas `frontend/` | Tasks 7-10 |
| Pas dans LP / products / dashboard tools / docs / MCP RootAccess | Task 11 step 4-5 |

**2. Placeholder scan** — aucun "TODO", "TBD", "implement later", "similar to Task N". Chaque task contient le code complet.

**3. Type consistency**

- `SessionForExport::new(title: String, raw_html: String, sources: Vec<(String, String)>)` — Tasks 2, 3, 4, 6 utilisent cette signature de façon cohérente.
- `render_pptx(&SessionForExport) -> Result<Vec<u8>>` (sync) — Tasks 3, 6 cohérents.
- `render_pdf(&SessionForExport, FnOnce(String) -> Future<Result<Vec<u8>>>) -> Future<Result<Vec<u8>>>` — Tasks 4, 6 cohérents.
- `ChromiumPilot::html_to_pdf(self, html: String) -> Result<Vec<u8>, String>` — Tasks 5, 6 cohérents.
- API frontend : `workspaceSessionExportBlob(workspaceId, sessionId, format) -> Promise<Blob>` — Tasks 7, 9 cohérents.
- i18n clé `dashboard.research.export.*` — Tasks 8, 9 cohérents.

**4. Périmètre verrouillé respecté**

- Aucune Task ne touche `frontend/` (RootAccess).
- Aucune Task n'ajoute de MCP tool, de route publique, de prix.
- Aucune Task ne mentionne `allax-research`, `ppt-rs`, `chromium`, `spider`, `ra-pilot` dans une string user-facing (commentaires de code Rust seulement).

---

## Risques connus & contournements

1. **API exacte `ppt-rs 0.2.14`** — j'ai utilisé `parse_html` + `create_pptx_with_content` + `SlideContent` + `.add_bullet()` d'après le README officiel (2026-05-13). Si une signature a bougé en patch release, ajuster — la lib est stable sur la branche 0.2.x mais les patchs peuvent renommer.

2. **`page.pdf(params)` dans `chromiumoxide`** — Task 5 mentionne un fallback CDP brut si la méthode n'est pas exposée par la version tirée via `spider 2.51.191`.

3. **`row.sources` type** — Task 6 suppose `serde_json::Value`. Si le repo a déjà désérialisé en `Vec<Source>` typé, retirer le `.as_array()` et map directement.

4. **`ApiError` variants** — Task 6 utilise `ApiError::Internal` et `ApiError::ServiceUnavailable`. Si l'enum réel n'a pas ces variants exacts, utiliser ceux disponibles (`BadRequest`, `Internal` est très probable, sinon `Other`).

5. **`baseUrl` / auth headers** dans `api.ts` — Task 7 doit s'aligner sur le pattern existant. Pas de risque structurel, juste un détail à adapter.

---

## Notes opérationnelles

- **Repo non-git** : remplacé "Commit" par "Checkpoint" dans toutes les Tasks. Si le user `git init`-ialise plus tard, les checkpoints deviennent commits naturels.
- **Pas de build cargo** dans les Tasks (cf. memo `no-builds`). Seul `cargo check` est utilisé pour valider le typage, et `cargo test` pour les tests TDD du crate `allax-research` qui sont rapides.
- **Pas d'estimation de durée** (cf. memo `no-time-estimates`).
- **Hygiène strings user-facing** — aucune mention de `ppt-rs`, `chromiumoxide`, `spider`, `chromium`, `allax-research` n'apparaît dans une string i18n, un message d'erreur API public, ou une description utoipa. Tout est confiné aux commentaires de code Rust internes.
