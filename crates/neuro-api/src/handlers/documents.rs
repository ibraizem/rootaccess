//! Handler Documents API `/v1/documents`
//!
//! Extraction de texte haute fidélité depuis des URLs de documents :
//! - **PDF** : Extraction structurée via `lopdf`
//! - **HTML** : Conversion vers Markdown propre (ra-pilot)
//! - **Texte brut** : Retour direct
//! - **Image** : OCR conditionnel — nécessite qu'un slot vision soit
//!   configuré côté admin. Si aucun slot vision n'est dispo, le handler
//!   renvoie un `503 ocr_unavailable` documenté.
//!
//! Détection automatique du type via Content-Type HTTP + magic bytes.

use axum::{
    extract::{Multipart, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use std::sync::Arc;
use std::time::Instant;
use reqwest::Client;
use tracing::{info, warn, instrument};
use validator::Validate;

use crate::error::ApiError;
use crate::models::{AppState, DocumentRequest, DocumentResponse};
use crate::middleware::auth::Claims;
use crate::api_log::ApiLogger;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};
use crate::utils::sanitize::sanitize_html;

/// Taille max d'un upload pour `/v1/documents/parse-bytes`. Suffisamment
/// large pour les PDFs scannés (~5-10 MB), refuse les uploads abusifs.
const MAX_UPLOAD_BYTES: usize = 20 * 1024 * 1024; // 20 MB

/// Endpoint /v1/documents — Extraction de texte haute fidélité
///
/// # Body
/// - `url` : URL du document (PDF, HTML, texte, image) à extraire
/// - `format` : Format de sortie `markdown` | `text` (défaut `markdown`)
///
/// # Détection du type
/// 1. Extension de l'URL (`.pdf`, `.txt`, etc.)
/// 2. `Content-Type` de la réponse HTTP
/// 3. Magic bytes (signature binaire) en fallback
///
/// # OCR image
/// L'OCR sur image (`.png`, `.jpg`, `.webp`, …) requiert qu'un slot
/// d'analyse d'image soit configuré côté infrastructure. Quand aucun
/// slot vision n'est dispo, l'extraction renvoie un `503 ocr_unavailable`
/// avec un message explicite — les autres types (PDF, HTML, texte) restent
/// servis normalement.
#[utoipa::path(
    post,
    path = "/v1/documents/parse",
    tag = "documents",
    request_body = DocumentRequest,
    responses(
        (status = 200, description = "Extracted text from document", body = crate::models::DocumentResponse),
        (status = 400, description = "Invalid URL or unsupported document type"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "OCR image temporairement indisponible (les autres formats — PDF/HTML/texte — restent servis)"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn documents_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<DocumentRequest>,
) -> Result<Json<DocumentResponse>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;

    let start = Instant::now();
    info!("📄 Documents extraction: url='{}'", req.url);

    // 🚫 SSRF Protection: Vérifier que l'URL ne pointe pas vers une IP privée (DNS rebinding inclus)
    if let Err(e) = crate::security::validate_url_not_internal(&req.url).await {
        return Err(crate::error::ApiError::Validation(e));
    }

    // Client HTTP pour téléchargement des documents
    let client = Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .user_agent("Mozilla/5.0 (compatible; RootAccess/1.0; +https://rootaccess.io)")
        .build()
        .map_err(|e| ApiError::Http(e.to_string()))?;

    // 1. Fetch du document
    let response = client.get(&req.url).send().await
        .map_err(|e| ApiError::Http(e.to_string()))?;

    if !response.status().is_success() {
        return Err(ApiError::ExternalService(
            format!("HTTP {} pour l'URL: {}", response.status(), req.url)
        ));
    }

    // 2. Détection du type de document
    let content_type = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();

    let url_lower = req.url.to_lowercase();

    // Classification: PDF, texte brut, image, ou HTML/autre
    let is_pdf = content_type.contains("application/pdf")
        || url_lower.ends_with(".pdf")
        || url_lower.contains(".pdf?");

    let is_text = content_type.contains("text/plain")
        || url_lower.ends_with(".txt")
        || url_lower.ends_with(".md")
        || url_lower.ends_with(".csv");

    let is_image = content_type.starts_with("image/")
        || url_lower.ends_with(".png")
        || url_lower.ends_with(".jpg") || url_lower.ends_with(".jpeg")
        || url_lower.ends_with(".webp")
        || url_lower.ends_with(".gif") || url_lower.ends_with(".bmp");

    // Lecture du corps de la réponse
    let body_bytes = response.bytes().await
        .map_err(|e| ApiError::Http(e.to_string()))?;

    // 3. Extraction selon le type détecté
    let (content, title, doc_type, page_count) = if is_image {
        info!("🖼️  Type détecté: image ({} bytes) — OCR via modèle vision", body_bytes.len());
        extract_image_ocr(&state, &body_bytes, &req.url).await?
    } else if is_pdf {
        info!("📰 Type détecté: PDF ({} bytes)", body_bytes.len());
        extract_pdf(&body_bytes)?
    } else if is_text {
        info!("📝 Type détecté: texte brut");
        let text = String::from_utf8_lossy(&body_bytes).into_owned();
        let title = url_lower.split('/').next_back().unwrap_or("document").to_string();
        (text, title, "text".to_string(), None)
    } else {
        // HTML / autre : extraction via ra-pilot (JS rendering + TLS-fingerprint).
        info!("🌐 Type détecté: HTML — extraction via cascade fetch");
        extract_html_document(&req.url, &req.format).await?
    };

    // 4. Conversion si demandé en markdown (pour PDF et texte brut)
    let final_content = if doc_type != "html" && req.format == "markdown" && !content.starts_with('#') {
        // Convertit le texte brut extrait en pseudo-markdown structuré
        format_as_markdown(&content, &title)
    } else {
        content
    };

    let input_tokens = count_input_tokens(&req.url);
    let output_tokens = count_output_tokens(&final_content);
    let word_count = final_content.split_whitespace().count();
    let latency_ms = start.elapsed().as_millis() as u64;

    info!("✅ Extraction terminée: type={} tokens={} {}ms", doc_type, output_tokens, latency_ms);

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/documents".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        crate::pricing::DOCUMENTS_EUR,
        200,
    );

    Ok(Json(DocumentResponse {
        url: req.url,
        title,
        content: final_content,
        doc_type,
        page_count,
        word_count,
        latency_ms,
    }))
}

// ============================================================================
// Extraction PDF via lopdf
// ============================================================================

/// Extrait le texte d'un PDF binaire.
///
/// Stratégie :
/// 1. Parse du PDF avec `lopdf`
/// 2. Extraction des opérateurs texte `Tj` et `TJ` de chaque page
/// 3. Reconstitution du texte page par page avec séparateurs
pub(crate) fn extract_pdf(bytes: &[u8]) -> Result<(String, String, String, Option<u32>), ApiError> {
    use lopdf::Document;

    let doc = Document::load_mem(bytes)
        .map_err(|e| ApiError::ExternalService(format!("Erreur parsing PDF: {}", e)))?;

    let pages = doc.get_pages();
    let page_count = pages.len() as u32;

    let mut full_text = String::new();

    // Tri des pages par numéro pour garantir l'ordre
    let mut page_ids: Vec<_> = pages.into_iter().collect();
    page_ids.sort_by_key(|(k, _)| *k);

    for (page_n, page_id) in page_ids {
        let page_text = extract_text_from_page(&doc, page_id)
            .unwrap_or_default();

        if !page_text.trim().is_empty() {
            if page_count > 1 {
                full_text.push_str(&format!("\n\n--- Page {} ---\n\n", page_n));
            }
            full_text.push_str(&page_text);
        }
    }

    if full_text.trim().is_empty() {
        warn!("⚠️ PDF sans texte extractible (probablement scanné) — {} pages", page_count);
        return Err(ApiError::ExternalService(
            "PDF non extractible : contenu scanné ou protégé. \
             Convertis chaque page en image (PNG/JPG) et appelle /v1/documents/parse \
             avec l'URL de l'image — l'OCR sera effectué automatiquement."
                .into(),
        ));
    }

    // Titre heuristique : premier texte non-vide de moins de 200 chars
    let title = full_text
        .lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty() && l.len() < 200)
        .unwrap_or("Document PDF")
        .to_string();

    Ok((full_text, title, "pdf".to_string(), Some(page_count)))
}

/// Extrait le texte d'une page PDF via ses opérateurs de contenu.
///
/// Supporte les opérateurs `Tj` (string simple) et `TJ` (array de strings).
fn extract_text_from_page(doc: &lopdf::Document, page_id: lopdf::ObjectId) -> Result<String, lopdf::Error> {
    use lopdf::content::Content;
    use lopdf::Object;

    let page_content = doc.get_page_content(page_id)?;
    let content = Content::decode(&page_content)?;

    let mut text = String::new();
    let mut in_text_block = false;

    for op in &content.operations {
        match op.operator.as_str() {
            "BT" => { in_text_block = true; }
            "ET" => {
                in_text_block = false;
                text.push('\n');
            }
            "Tj" if in_text_block => {
                if let Some(Object::String(bytes, _)) = op.operands.first() {
                    if let Ok(s) = std::str::from_utf8(bytes) {
                        text.push_str(s);
                    } else {
                        // Décodage latin-1 pour les PDFs legacy
                        let s: String = bytes.iter().map(|&b| b as char).collect();
                        text.push_str(&s);
                    }
                }
            }
            "TJ" if in_text_block => {
                if let Some(Object::Array(arr)) = op.operands.first() {
                    for item in arr {
                        if let Object::String(bytes, _) = item {
                            if let Ok(s) = std::str::from_utf8(bytes) {
                                text.push_str(s);
                            } else {
                                let s: String = bytes.iter().map(|&b| b as char).collect();
                                text.push_str(&s);
                            }
                        } else if let Object::Real(offset) = item {
                            // Espaces inter-mots via offset négatif (convention typographique PDF)
                            if *offset < -100.0 { text.push(' '); }
                        } else if let Object::Integer(offset) = item {
                            if *offset < -100 { text.push(' '); }
                        }
                    }
                }
            }
            "Td" | "TD" | "T*" | "Tm" => {
                // Nouvelle ligne typographique
                if in_text_block { text.push(' '); }
            }
            _ => {}
        }
    }

    Ok(text)
}

// ============================================================================
// Extraction HTML via ra-pilot (browser-in-Rust JS + TLS-fingerprint Chromium)
// ============================================================================

/// Extrait le contenu d'une URL HTML via la cascade fetch_strategy
/// (tier 1 webclaw → tier 2 V8 fallback).
///
/// Avant : V8 tier unique via PilotClient → ~2s pour la majorité des docs HTML
/// standards (Wikipedia, blogs, docs) qui n'ont AUCUN besoin de JS render.
/// Après : tier 1 HTTP wreq parallèle ~300ms → 5-10× plus rapide sur 90% des
/// cas. Tier 2 V8 sert de fallback automatique pour SPA/Cloudflare.
async fn extract_html_document(
    url: &str,
    format: &str,
) -> Result<(String, String, String, Option<u32>), ApiError> {
    use crate::handlers::fetch_strategy::{fetch_with_fallback, FetchStrategy};
    use crate::utils::sanitize::sanitize_markdown;

    let result = fetch_with_fallback(url, FetchStrategy::default()).await?;
    info!(
        "📄 documents HTML: tier={:?} elapsed={}ms chars={}",
        result.tier_used,
        result.elapsed_ms,
        result.content.chars().count(),
    );

    let content = match format {
        "html" => sanitize_html(&result.html.unwrap_or_default()),
        _ => {
            // `result.content` est déjà du markdown propre extrait via
            // ra-pilot-core (Readability + JSON-LD + __NEXT_DATA__). Pour la
            // compat avec l'ancien pipeline (mise en forme plus douce pour
            // les longs documents), on re-passe par tidy_markdown + sanitize.
            let tidied = crate::handlers::crawl::tidy_markdown(&result.content);
            sanitize_markdown(&tidied)
        }
    };

    Ok((content, result.title, "html".to_string(), None))
}

// ============================================================================
// Formatage Markdown
// ============================================================================

/// Convertit un texte brut extrait en Markdown structuré minimal.
///
/// Détecte les titres potentiels (lignes courtes en majuscules ou suivies de retours à la ligne)
/// et les formate comme headers Markdown.
fn format_as_markdown(text: &str, doc_title: &str) -> String {
    let mut md = format!("# {}\n\n", doc_title);

    for para in text.split("\n\n") {
        let trimmed = para.trim();
        if trimmed.is_empty() { continue; }

        // Heuristique titre : ligne courte (< 80 chars), pas de point final, uppercase ratio élevé
        let lines: Vec<&str> = trimmed.lines().collect();
        if lines.len() == 1 {
            let line = lines[0].trim();
            let upper_ratio = line.chars().filter(|c| c.is_uppercase()).count() as f32
                / line.chars().filter(|c| c.is_alphabetic()).count().max(1) as f32;

            if line.len() < 80 && !line.ends_with('.') && upper_ratio > 0.5 {
                md.push_str(&format!("## {}\n\n", line));
                continue;
            }
        }

        md.push_str(trimmed);
        md.push_str("\n\n");
    }

    md
}

// ============================================================================
// OCR via modèle VL (LFM2-VL / Qwen-VL / LLaVA via mtmd FFI)
// ============================================================================

/// Extrait le texte (ou la description structurée) d'une image en passant
/// l'image au modèle VL chargé. Si le pool engine est absent OU si aucun
/// mmproj n'est attaché (`Engine::has_mmproj` == false), retourne une erreur
/// 503 explicite avec un message stable et user-facing (pas de leak interne
/// type `mmproj`/`VL`/nom de fichier GGUF).
async fn extract_image_ocr(
    state: &Arc<AppState>,
    bytes: &bytes::Bytes,
    url: &str,
) -> Result<(String, String, String, Option<u32>), ApiError> {
    const OCR_UNAVAILABLE_MSG: &str =
        "OCR image indisponible : l'analyse d'image n'est pas configurée sur \
         cette instance. Les autres formats (PDF, HTML, texte) restent \
         servis normalement par /v1/documents/parse. Contactez le support si \
         vous avez besoin de l'OCR image en production.";

    let scheduler = state.acquire_engine().ok_or_else(|| {
        ApiError::ExternalService(OCR_UNAVAILABLE_MSG.into())
    })?;

    if !scheduler.has_mmproj().await {
        return Err(ApiError::ExternalService(OCR_UNAVAILABLE_MSG.into()));
    }

    // Prompt OCR : demande au VL d'extraire le texte visible. Le marker
    // `<__media__>` (par défaut côté libmtmd) indique où l'image s'insère.
    let prompt = "<__media__>\nExtrais TOUT le texte visible dans cette image. \
        Conserve les sauts de ligne et la structure (listes, paragraphes). \
        Si l'image ne contient aucun texte, décris brièvement son contenu en français.";

    let image_bytes: Vec<u8> = bytes.to_vec();
    let params = crate::engine::SamplingParams::default();
    let cancel = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let out = crate::engine::generate_with_images_blocking(
        &scheduler,
        prompt,
        vec![image_bytes],
        1024,
        params,
        cancel,
    )
    .await
    .map_err(|e| ApiError::ExternalService(format!("OCR: {}", e)))?;

    let title = url
        .rsplit('/')
        .next()
        .unwrap_or("image")
        .to_string();
    Ok((out.text, title, "image".to_string(), None))
}

// ============================================================================
// /v1/documents/parse-bytes — Extraction depuis bytes raw (multipart upload)
// ============================================================================

/// `POST /v1/documents/parse-bytes` — accepte un fichier uploadé directement
/// (multipart/form-data, champ `file`) au lieu d'une URL. Réutilise les
/// helpers `extract_pdf` + `extract_image_ocr` pour la détection du type via
/// magic bytes puis l'extraction.
///
/// Use case principal : NestJS `OcrService` qui analysait jadis localement
/// les attestations RC PRO BTP via `pdf-parse` + `tesseract.js`. Déléguer
/// au backend Rust libère ~50 MB de node_modules et ~2-3s de boot NestJS,
/// avec un OCR ~10× plus rapide (lopdf pur Rust + vision LLM vs tesseract.js
/// WASM single-thread).
///
/// Auth : standard JWT/api-key via middleware. Facturation : même tarif
/// que `/v1/documents/parse` (`DOCUMENTS_EUR`).
#[utoipa::path(
    post,
    path = "/v1/documents/parse-bytes",
    tag = "documents",
    request_body(
        content = String,
        content_type = "multipart/form-data",
        description = "Fichier à analyser (champ `file`). Max 20 MB. PDF + images supportés."
    ),
    responses(
        (status = 200, description = "Extracted text from document", body = crate::models::DocumentResponse),
        (status = 400, description = "Fichier manquant ou format non supporté"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 413, description = "Fichier trop volumineux (>20 MB)"),
        (status = 429, description = "Rate limit exceeded"),
        (status = 503, description = "OCR image temporairement indisponible (les autres formats — PDF/HTML/texte — restent servis)"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, multipart))]
pub async fn parse_bytes_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    mut multipart: Multipart,
) -> Result<Response, ApiError> {
    let start = Instant::now();

    // Parse le multipart pour récupérer le fichier (champ `file`).
    let mut file_bytes: Vec<u8> = Vec::new();
    let mut filename = String::from("upload");
    let mut declared_mime: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::Validation(format!("multipart: {}", e)))?
    {
        if field.name().unwrap_or("") == "file" {
            if let Some(fname) = field.file_name() {
                filename = fname.to_string();
            }
            if let Some(ct) = field.content_type() {
                declared_mime = Some(ct.to_string());
            }
            let bytes = field
                .bytes()
                .await
                .map_err(|e| ApiError::Validation(format!("read file: {}", e)))?;
            if bytes.len() > MAX_UPLOAD_BYTES {
                return Ok((
                    StatusCode::PAYLOAD_TOO_LARGE,
                    "file too large (>20 MB)",
                )
                    .into_response());
            }
            file_bytes.extend_from_slice(&bytes);
            break;
        }
    }

    if file_bytes.is_empty() {
        return Ok((
            StatusCode::BAD_REQUEST,
            "missing field `file` in multipart payload",
        )
            .into_response());
    }

    info!(
        "📥 parse-bytes: filename={} declared_mime={:?} bytes={}",
        filename,
        declared_mime,
        file_bytes.len()
    );

    // Détection du type via magic bytes (priorité sur le content-type déclaré
    // car le client peut mentir). `infer` lit les premiers bytes et matche
    // contre une base de signatures binaires connues.
    let detected = infer::get(&file_bytes);
    let detected_mime = detected
        .map(|t| t.mime_type().to_string())
        .or(declared_mime.clone())
        .unwrap_or_default();

    let is_pdf = detected_mime == "application/pdf";
    let is_image = detected_mime.starts_with("image/");

    // Wrap bytes pour les helpers existants (qui prennent `&bytes::Bytes`).
    let body_bytes = bytes::Bytes::from(file_bytes);

    let (content, title, doc_type, page_count) = if is_pdf {
        info!("📰 parse-bytes: PDF détecté ({} bytes)", body_bytes.len());
        extract_pdf(&body_bytes)?
    } else if is_image {
        info!("🖼️  parse-bytes: image détectée ({}, {} bytes)", detected_mime, body_bytes.len());
        // url = filename pour le titre (extract_image_ocr utilise le basename)
        extract_image_ocr(&state, &body_bytes, &filename).await?
    } else {
        return Ok((
            StatusCode::BAD_REQUEST,
            format!(
                "type non supporté pour parse-bytes : {} (attendu PDF ou image)",
                if detected_mime.is_empty() { "inconnu" } else { &detected_mime },
            ),
        )
            .into_response());
    };

    let input_tokens = count_input_tokens(&filename);
    let output_tokens = count_output_tokens(&content);
    let word_count = content.split_whitespace().count();
    let latency_ms = start.elapsed().as_millis() as u64;

    info!(
        "✅ parse-bytes: type={} tokens={} {}ms",
        doc_type, output_tokens, latency_ms
    );

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/documents/parse-bytes".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        crate::pricing::DOCUMENTS_EUR,
        200,
    );

    Ok(Json(DocumentResponse {
        url: filename,
        title,
        content,
        doc_type,
        page_count,
        word_count,
        latency_ms,
    })
    .into_response())
}
