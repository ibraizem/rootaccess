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
    assert!(all_text.contains("https://b.com"), "url source B absente");
    assert!(all_text.contains("Site B"), "label source B absent");
}

#[test]
fn empty_html_field_returns_empty_html_error() {
    // Contourne SessionForExport::new() qui garantit non-vide.
    // Vérifie que la garde dans render_pptx est active.
    let s = allax_research::SessionForExport {
        title: "T".into(),
        html: String::new(),
        sources: vec![],
    };
    let err = allax_research::render_pptx(&s).unwrap_err();
    assert!(
        matches!(err, allax_research::ResearchRenderError::EmptyHtml),
        "attendu EmptyHtml, obtenu: {err:?}"
    );
}

#[test]
fn render_sources_slide_handles_empty_label() {
    // Un source sans label : doit utiliser l'URL nue comme bullet, pas
    // produire " — https://...".
    let s = SessionForExport::new(
        "T".into(),
        "<h1>S</h1><p>x</p>".into(),
        vec![("https://c.com".into(), "".into())],
    );
    let bytes = render_pptx(&s).expect("render");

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
    assert!(all_text.contains("https://c.com"), "url source C absente");
    // Le séparateur " — " ne doit PAS apparaître pour une source sans label
    // (sinon ça veut dire qu'on a fait `format!("{} — {}", "", url)`).
    // Note: " — " peut apparaître dans d'autres slides natifs ppt-rs, donc
    // on vérifie l'absence de la combinaison "" — https://c.com" via la
    // forme exacte ` — https://c.com` (avec espaces).
    assert!(
        !all_text.contains(" — https://c.com"),
        "label vide ne doit pas produire ' — url'"
    );
}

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
