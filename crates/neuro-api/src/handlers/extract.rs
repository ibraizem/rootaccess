use axum::{
    extract::State,
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{info, instrument};
use utoipa::ToSchema;
use validator::Validate;

use crate::api_log::ApiLogger;
use crate::error::ApiError;
use crate::middleware::auth::Claims;
use crate::models::AppState;
use crate::utils::tokens::{count_input_tokens, count_output_tokens};

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct ExtractRequest {
    #[validate(url)]
    pub url: String,
    pub modes: Vec<String>,
    #[serde(default)]
    pub json_schema: Option<serde_json::Value>,
    #[serde(default)]
    pub question: Option<String>,
    #[serde(default)]
    pub advanced_proxy: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ExtractResponse {
    pub url: String,
    pub response: ExtractModeResults,
    pub modes_used: Vec<String>,
    pub cost: f64,
    pub latency_ms: u64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ExtractModeResults {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub structured_data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub answer: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub links: Option<Vec<LinkItem>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub brand: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct LinkItem {
    pub href: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rel: Option<String>,
}

const VALID_MODES: &[&str] = &["json", "summary", "qa", "links", "brand"];

fn mode_cost(mode: &str) -> f64 {
    match mode {
        "json" => crate::pricing::EXTRACT_JSON_EUR,
        "summary" => crate::pricing::EXTRACT_SUMMARY_EUR,
        "qa" => crate::pricing::EXTRACT_QA_EUR,
        "links" => crate::pricing::EXTRACT_LINKS_EUR,
        "brand" => crate::pricing::EXTRACT_BRAND_EUR,
        _ => 0.0,
    }
}

#[utoipa::path(
    post,
    path = "/v2/extract",
    tag = "extract",
    request_body = ExtractRequest,
    responses(
        (status = 200, description = "Multi-mode extraction results", body = ExtractResponse),
        (status = 400, description = "Invalid URL, modes, or missing required fields"),
        (status = 401, description = "Missing or invalid credentials"),
        (status = 429, description = "Rate limit exceeded"),
    ),
    security(("bearer_jwt" = []), ("api_key" = [])),
)]
#[instrument(skip(state, claims))]
pub async fn extract_handler(
    State(state): State<Arc<AppState>>,
    claims: Claims,
    Json(req): Json<ExtractRequest>,
) -> Result<Json<ExtractResponse>, ApiError> {
    req.validate().map_err(|e| ApiError::Validation(e.to_string()))?;

    if req.modes.is_empty() {
        return Err(ApiError::Validation("modes must not be empty".to_string()));
    }
    for mode in &req.modes {
        if !VALID_MODES.contains(&mode.as_str()) {
            return Err(ApiError::Validation(format!(
                "Invalid mode '{}'. Valid: {}",
                mode,
                VALID_MODES.join(", ")
            )));
        }
    }
    if req.modes.contains(&"json".to_string()) && req.json_schema.is_none() {
        return Err(ApiError::Validation(
            "json_schema is required for 'json' mode".to_string(),
        ));
    }
    if req.modes.contains(&"qa".to_string()) && req.question.is_none() {
        return Err(ApiError::Validation(
            "question is required for 'qa' mode".to_string(),
        ));
    }

    crate::security::validate_url_not_internal(&req.url)
        .await
        .map_err(ApiError::Validation)?;

    let start = std::time::Instant::now();
    let has_llm_modes = req.modes.iter().any(|m| matches!(m.as_str(), "json" | "summary" | "qa"));

    let strategy = if req.advanced_proxy {
        crate::handlers::fetch_strategy::FetchStrategy::aggressive()
    } else {
        crate::handlers::fetch_strategy::FetchStrategy::default()
    };

    let fetch_result = crate::handlers::fetch_strategy::fetch_with_fallback(&req.url, strategy).await?;
    let html = fetch_result.html.as_deref().unwrap_or("");
    let content = &fetch_result.content;

    let mut results = ExtractModeResults {
        structured_data: None,
        summary: None,
        answer: None,
        links: None,
        brand: None,
    };

    let mut modes_used: Vec<String> = Vec::new();
    let mut total_cost: f64 = 0.0;

    if req.modes.contains(&"links".to_string()) {
        results.links = Some(extract_links(html));
        modes_used.push("links".to_string());
        total_cost += mode_cost("links");
    }

    if req.modes.contains(&"brand".to_string()) {
        let brand = ra_pilot_core::brand::extract_brand(html, Some(&req.url));
        results.brand = Some(serde_json::json!({
            "name": brand.name,
            "colors": brand.colors,
            "fonts": brand.fonts,
            "logos": brand.logos,
            "logo_url": brand.logo_url,
            "favicon_url": brand.favicon_url,
            "og_image": brand.og_image,
        }));
        modes_used.push("brand".to_string());
        total_cost += mode_cost("brand");
    }

    if has_llm_modes {
        let engine = match state.acquire_engine_for(Some("ra_extract")) {
            Ok(Some((picked_name, engine))) => {
                if picked_name != "ra_extract" {
                    info!("/v2/extract: slot 'ra_extract' indispo → fallback '{}'", picked_name);
                }
                engine
            }
            Ok(None) => {
                if crate::llm_slots::cerebras_admin_key_available() {
                    return Err(ApiError::Inference(
                        "ra_extract slot not loaded and Cerebras fallback not implemented for /v2/extract".to_string(),
                    ));
                }
                return Err(ApiError::Inference(
                    "No LLM engine available for ra_extract slot".to_string(),
                ));
            }
            Err(unknown) => {
                return Err(ApiError::Validation(format!(
                    "Slot '{}' unknown. Available: [{}]",
                    unknown,
                    state.available_models_snapshot().join(", ")
                )));
            }
        };

        for mode in &req.modes {
            match mode.as_str() {
                "json" => {
                    let schema = req.json_schema.as_ref().unwrap();
                    let prompt = build_json_extract_prompt(content, schema);
                    let output = llm_generate(&engine, "ra_extract", &prompt, 2048).await?;
                    let parsed: Result<serde_json::Value, _> = serde_json::from_str(&output);
                    results.structured_data = Some(match parsed {
                        Ok(v) => v,
                        Err(_) => serde_json::json!({ "raw": output }),
                    });
                    modes_used.push("json".to_string());
                    total_cost += mode_cost("json");
                }
                "summary" => {
                    let prompt = build_summary_prompt(content);
                    let output = llm_generate(&engine, "ra_extract", &prompt, 1024).await?;
                    results.summary = Some(output);
                    modes_used.push("summary".to_string());
                    total_cost += mode_cost("summary");
                }
                "qa" => {
                    let question = req.question.as_ref().unwrap();
                    let prompt = build_qa_prompt(content, question);
                    let output = llm_generate(&engine, "ra_extract", &prompt, 1024).await?;
                    results.answer = Some(output);
                    modes_used.push("qa".to_string());
                    total_cost += mode_cost("qa");
                }
                _ => {}
            }
        }
    }

    if req.advanced_proxy {
        total_cost += crate::pricing::EXTRACT_ADVANCED_PROXY_EUR;
    }

    let latency = start.elapsed().as_millis() as u64;

    ApiLogger::log_usage(
        state.clone(),
        claims,
        "/v2/extract".to_string(),
        count_input_tokens(&req.url),
        count_output_tokens(&serde_json::to_string(&results).unwrap_or_default()),
        latency as i32,
        total_cost,
        200,
    );

    Ok(Json(ExtractResponse {
        url: req.url,
        response: results,
        modes_used,
        cost: total_cost,
        latency_ms: latency,
    }))
}

fn extract_links(html: &str) -> Vec<LinkItem> {
    use scraper::{Html, Selector};
    let doc = Html::parse_document(html);
    let selector = Selector::parse("a[href]").unwrap();
    doc.select(&selector)
        .filter_map(|el| {
            let href = el.value().attr("href")?.to_string();
            if href.starts_with("javascript:") || href.is_empty() {
                return None;
            }
            let text: String = el.text().collect::<Vec<_>>().join("").trim().to_string();
            let rel = el.value().attr("rel").map(|s| s.to_string());
            Some(LinkItem { href, text, rel })
        })
        .collect()
}

fn build_json_extract_prompt(content: &str, schema: &serde_json::Value) -> String {
    let truncated = truncate_content(content, 6000);
    format!(
        "Extract structured data from the following web page content according to the JSON schema provided.\n\n\
         SCHEMA:\n{}\n\n\
         PAGE CONTENT:\n{}\n\n\
         Return ONLY a valid JSON object matching the schema. No explanation, no markdown wrapping.",
        serde_json::to_string_pretty(schema).unwrap_or_default(),
        truncated,
    )
}

fn build_summary_prompt(content: &str) -> String {
    let truncated = truncate_content(content, 6000);
    format!(
        "Summarize the following web page content in 2-4 concise sentences. \
         Focus on the main topic and key information.\n\n\
         PAGE CONTENT:\n{}\n\n\
         Return ONLY the summary text. No preamble, no markdown wrapping.",
        truncated,
    )
}

fn build_qa_prompt(content: &str, question: &str) -> String {
    let truncated = truncate_content(content, 6000);
    format!(
        "Answer the following question based on the web page content provided.\n\n\
         QUESTION: {}\n\n\
         PAGE CONTENT:\n{}\n\n\
         Return ONLY the answer. No preamble, no markdown wrapping.",
        question, truncated,
    )
}

fn truncate_content(content: &str, max_chars: usize) -> &str {
    if content.len() <= max_chars {
        content
    } else {
        &content[..max_chars]
    }
}

async fn llm_generate(
    engine: &std::sync::Arc<crate::engine::CbScheduler>,
    model_name: &str,
    prompt: &str,
    max_tokens: usize,
) -> Result<String, ApiError> {
    let messages = vec![
        ("system".to_string(), "You are a precise web content extraction assistant. Follow instructions exactly.".to_string()),
        ("user".to_string(), prompt.to_string()),
    ];
    let formatted_prompt = crate::engine::apply_chat_template_for(&messages, true, model_name);
    let params = crate::engine::SamplingParams {
        temperature: 0.1,
        ..crate::engine::SamplingParams::default()
    };
    let cancel = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let out = crate::engine::generate_text_blocking_auto(engine, &formatted_prompt, max_tokens, params, cancel)
        .await
        .map_err(|e| ApiError::Inference(e))?;
    Ok(crate::utils::strip_think_tags(&out.text))
}
