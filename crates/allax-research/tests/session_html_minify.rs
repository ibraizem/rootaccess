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
    assert_eq!(s.html, allax_research::session::EMPTY_CONTENT_MARKER);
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

#[test]
fn script_only_html_falls_back_to_marker() {
    // Input non-vide mais entièrement composé de tags rejetés par ammonia.
    // Le sanitizer retire tout → on doit retomber sur le marker, pas
    // sur une chaîne vide.
    let s = SessionForExport::new(
        "Q".into(),
        "<script>evil()</script><style>.x{color:red}</style>".into(),
        vec![],
    );
    assert_eq!(s.html, allax_research::session::EMPTY_CONTENT_MARKER);
}
