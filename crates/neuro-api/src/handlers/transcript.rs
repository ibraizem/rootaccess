use axum::{
    extract::State,
    Json,
};
use std::sync::Arc;
use crate::models::{AppState, TranscriptRequest, TranscriptResponse, TranscriptSegment};
use crate::utils::tokens::{count_input_tokens, count_output_tokens};
use tracing::{info, instrument};
use crate::middleware::auth::Claims;
use crate::api_log::ApiLogger;
use std::time::Instant;
use reqwest::Client;
use regex::Regex;

/// Endpoint /v1/transcript (YouTube)
#[utoipa::path(
    post,
    path = "/v1/transcript",
    tag = "transcript",
    request_body = TranscriptRequest,
    responses(
        (status = 200, description = "Video transcript + metadata", body = crate::models::TranscriptResponse),
        (status = 400, description = "Invalid video URL"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 404, description = "Transcript unavailable for this video"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state))]
pub async fn transcript_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<TranscriptRequest>,
) -> Result<Json<TranscriptResponse>, crate::error::ApiError> {
    let start = Instant::now();
    info!("Fetching transcript for: {}", req.video_url);

    // Extraction Video ID
    let video_id = extract_video_id(&req.video_url)
        .ok_or_else(|| crate::error::ApiError::Validation("Invalid YouTube URL".into()))?;

    // Simulation Requête Player interne pour récupérer les captions tracks
    let client = Client::new();
    let video_info_url = format!("https://www.youtube.com/watch?v={}", video_id);
    
    let html = client.get(&video_info_url)
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
        .send()
        .await?
        .text()
        .await?;

    // Recherche de "captionTracks" dans le HTML (souvent dans ytInitialPlayerResponse)
    let re = Regex::new(r#""captionTracks":\s*(\[.*?\])"#).unwrap();
    let caps = re.captures(&html).ok_or_else(|| crate::error::ApiError::Scraping("No captions found (or restricted video)".into()))?;
    
    let json_str = caps.get(1).unwrap().as_str();
    let tracks: serde_json::Value = serde_json::from_str(json_str)
        .map_err(|_| crate::error::ApiError::Parse("Failed to parse caption tracks".into()))?;
        
    // Sélection intelligente de la piste de sous-titres
    // Priorité: 
    // 1. Langue demandée (ex: "fr")
    // 2. Français ("fr")
    // 3. Anglais ("en")
    // 4. Fallback sur la première piste disponible (souvent "asr" ou "en")
    let tracks_array = tracks.as_array()
        .ok_or_else(|| crate::error::ApiError::Scraping("Invalid caption tracks format".into()))?;

    let preferred_lang = req.lang.as_deref().unwrap_or("fr");
    
    let track = tracks_array.iter()
        .find(|t| {
            t.get("languageCode")
                .and_then(|l| l.as_str())
                .map(|l| l == preferred_lang)
                .unwrap_or(false)
        })
        .or_else(|| {
            // Fallback Français
            tracks_array.iter().find(|t| {
                t.get("languageCode")
                    .and_then(|l| l.as_str())
                    .map(|l| l == "fr")
                    .unwrap_or(false)
            })
        })
        .or_else(|| {
            // Fallback Anglais
            tracks_array.iter().find(|t| {
                t.get("languageCode")
                    .and_then(|l| l.as_str())
                    .map(|l| l == "en")
                    .unwrap_or(false)
            })
        })
        .or_else(|| tracks_array.first())
        .ok_or_else(|| crate::error::ApiError::Scraping("No suitable caption track found".into()))?;
        
    let base_url = track.get("baseUrl").and_then(|u| u.as_str())
        .ok_or_else(|| crate::error::ApiError::Scraping("No caption base URL".into()))?;

    // 🚫 SSRF Protection: Vérifier que l'URL ne pointe pas vers une IP privée (DNS rebinding inclus)
    if let Err(e) = crate::security::validate_url_not_internal(base_url).await {
        return Err(crate::error::ApiError::Validation(e));
    }

    // Récupérer le XML
    let xml = client.get(base_url).send().await?.text().await?;
    
    // Parsing XML SOTA (Format YouTube <text start="..." dur="...">...</text>)
    let mut segments = Vec::new();
    let mut reader = quick_xml::Reader::from_str(&xml);
    reader.trim_text(true);
    
    let mut buf = Vec::new();
    let mut current_segment: Option<TranscriptSegment> = None;
    
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(quick_xml::events::Event::Start(ref e)) => {
                if e.name().as_ref() == b"text" {
                    let mut start = 0.0;
                    let mut dur = 0.0;
                    
                    for attr in e.attributes().flatten() {
                        match attr.key.as_ref() {
                            b"start" => start = String::from_utf8_lossy(&attr.value).parse().unwrap_or(0.0),
                            b"dur" => dur = String::from_utf8_lossy(&attr.value).parse().unwrap_or(0.0),
                            _ => {}
                        }
                    }
                    
                    // Init new segment
                    current_segment = Some(TranscriptSegment {
                        start,
                        duration: dur,
                        text: String::new(),
                    });
                }
            }
            Ok(quick_xml::events::Event::Text(e)) => {
                if let Some(ref mut segment) = current_segment {
                    if let Ok(text) = e.unescape() {
                        segment.text = text.to_string()
                            .replace("&#39;", "'")
                            .replace("&quot;", "\"")
                            .replace("&amp;", "&");
                    }
                }
            }
            Ok(quick_xml::events::Event::End(ref e)) => {
                if e.name().as_ref() == b"text" {
                    if let Some(segment) = current_segment.take() {
                        // On ne garde que les segments non-vides
                        if !segment.text.trim().is_empty() {
                            segments.push(segment);
                        }
                    }
                }
            }
            Ok(quick_xml::events::Event::Eof) => break,
            Err(_) => break,
            _ => (),
        }
        buf.clear();
    }

    // Récupérer le titre
    let title_re = Regex::new(r#"<title>(.*?)</title>"#).unwrap();
    let title = title_re.captures(&html)
        .map(|c| c.get(1).unwrap().as_str().replace(" - YouTube", ""))
        .unwrap_or_else(|| "Unknown Title".to_string());

    let latency_ms = start.elapsed().as_millis() as u64;
    let transcript_text = segments.iter().map(|s| s.text.as_str()).collect::<Vec<_>>().join(" ");
    let input_tokens = count_input_tokens(&req.video_url);
    let output_tokens = count_output_tokens(&transcript_text);

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v1/transcript".to_string(),
        input_tokens,
        output_tokens,
        latency_ms as i32,
        crate::pricing::TRANSCRIPT_EUR,
        200,
    );

    Ok(Json(TranscriptResponse {
        video_id,
        title,
        transcript: segments,
    }))
}

fn extract_video_id(url: &str) -> Option<String> {
    let re = Regex::new(r"(?:v=|\/)([0-9A-Za-z_-]{11}).*").unwrap();
    re.captures(url).map(|c| c.get(1).unwrap().as_str().to_string())
}
