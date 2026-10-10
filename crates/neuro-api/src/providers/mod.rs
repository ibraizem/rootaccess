//! Multi-provider LLM routing — Cerebras / OpenAI / Anthropic / Groq / Google via HTTP.
//!
//! Permet d'aiguiller une requête `/v1/answer` ou `/public/neuro-web/*` vers
//! un backend distant en fonction du nom de modèle :
//!
//!   - `cerebras/<m>`         → Cerebras (OpenAI-compatible) — `rootaccess-fast` equivalent
//!   - `openai/<m>` ou `gpt-*` → OpenAI
//!   - `anthropic/<m>` ou `claude-*` → Anthropic Messages API
//!   - `groq/<m>`             → Groq (OpenAI-compatible) — inférence ultra-rapide LPU
//!   - `google/<m>` ou `gemini/<m>` → Google Gemini (OpenAI-compat layer) — long context
//!   - tout autre nom         → moteur local FFI oul-c (`Provider::Local`)
//!
//! Le module expose une fonction unique `stream_chat_completion` qui streame
//! les tokens via callback (compatible avec le pattern `Engine::generate`).
//! Les credentials sont lus depuis l'environnement (`CEREBRAS_API_KEY`,
//! `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `GOOGLE_API_KEY`).
//! Si la clé est absente pour le provider ciblé, la fonction renvoie une erreur fail-soft.

use base64::Engine as Base64Engine;
use bytes::Bytes;
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Image jointe : `(mime_type, raw_bytes)`. Le mime doit être `image/png`,
/// `image/jpeg`, `image/webp` ou `image/gif`. Les bytes sont ré-encodés en
/// base64 pour les payloads HTTP des providers distants.
pub type AttachedImage = (String, Vec<u8>);

/// Identifie le backend à utiliser à partir du nom de modèle.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Provider {
    Local,
    Cerebras,
    OpenAI,
    Anthropic,
    Groq,
    Google,
}

impl Provider {
    /// Heuristique de détection sur le nom de modèle. Préfixes acceptés :
    /// `cerebras/`, `openai/`, `anthropic/`, `groq/`, `google/`, `gemini/`,
    /// ou alias historique (`gpt-*`, `claude-*`).
    pub fn detect(model: &str) -> Self {
        let m = model.trim().to_lowercase();
        if m.starts_with("cerebras/") || m == "rootaccess-fast" {
            Provider::Cerebras
        } else if m.starts_with("openai/") || m.starts_with("gpt-") {
            Provider::OpenAI
        } else if m.starts_with("anthropic/") || m.starts_with("claude-") {
            Provider::Anthropic
        } else if m.starts_with("groq/") {
            Provider::Groq
        } else if m.starts_with("google/") || m.starts_with("gemini/") || m.starts_with("gemini-") {
            Provider::Google
        } else {
            Provider::Local
        }
    }

    /// Nom du modèle à transmettre au provider distant (préfixe retiré).
    pub fn strip_prefix(self, model: &str) -> String {
        match self {
            Provider::Cerebras => {
                if model == "rootaccess-fast" {
                    "gpt-oss-120b".to_string()
                } else {
                    model.strip_prefix("cerebras/").unwrap_or(model).to_string()
                }
            }
            Provider::OpenAI => model.strip_prefix("openai/").unwrap_or(model).to_string(),
            Provider::Anthropic => {
                model.strip_prefix("anthropic/").unwrap_or(model).to_string()
            }
            Provider::Groq => model.strip_prefix("groq/").unwrap_or(model).to_string(),
            Provider::Google => model
                .strip_prefix("google/")
                .or_else(|| model.strip_prefix("gemini/"))
                .unwrap_or(model)
                .to_string(),
            Provider::Local => model.to_string(),
        }
    }
}

/// Configuration des credentials et base URLs lus depuis l'environnement.
/// Si une clé est `None`, le provider correspondant est indisponible.
#[derive(Debug, Clone)]
pub struct ProviderConfig {
    pub cerebras_key: Option<String>,
    pub cerebras_base: String,
    pub openai_key: Option<String>,
    pub openai_base: String,
    pub anthropic_key: Option<String>,
    pub anthropic_base: String,
    pub groq_key: Option<String>,
    pub groq_base: String,
    pub google_key: Option<String>,
    pub google_base: String,
}

impl ProviderConfig {
    pub fn from_env() -> Self {
        Self {
            cerebras_key: std::env::var("CEREBRAS_API_KEY").ok(),
            cerebras_base: std::env::var("CEREBRAS_BASE_URL")
                .unwrap_or_else(|_| "https://api.cerebras.ai/v1".to_string()),
            openai_key: std::env::var("OPENAI_API_KEY").ok(),
            openai_base: std::env::var("OPENAI_BASE_URL")
                .unwrap_or_else(|_| "https://api.openai.com/v1".to_string()),
            anthropic_key: std::env::var("ANTHROPIC_API_KEY").ok(),
            anthropic_base: std::env::var("ANTHROPIC_BASE_URL")
                .unwrap_or_else(|_| "https://api.anthropic.com/v1".to_string()),
            groq_key: std::env::var("GROQ_API_KEY").ok(),
            groq_base: std::env::var("GROQ_BASE_URL")
                .unwrap_or_else(|_| "https://api.groq.com/openai/v1".to_string()),
            google_key: std::env::var("GOOGLE_API_KEY").ok(),
            google_base: std::env::var("GOOGLE_BASE_URL").unwrap_or_else(|_| {
                "https://generativelanguage.googleapis.com/v1beta/openai".to_string()
            }),
        }
    }

    /// Retourne une copie de la config avec la clé du provider remplacée par
    /// celle fournie. Utilisé par le flow BYOK pour injecter la clé du user
    /// au lieu de celle du serveur, sans muter l'instance partagée.
    pub fn with_override(&self, provider: Provider, user_key: &str) -> Self {
        let mut clone = self.clone();
        match provider {
            Provider::Cerebras => clone.cerebras_key = Some(user_key.to_string()),
            Provider::OpenAI => clone.openai_key = Some(user_key.to_string()),
            Provider::Anthropic => clone.anthropic_key = Some(user_key.to_string()),
            Provider::Groq => clone.groq_key = Some(user_key.to_string()),
            Provider::Google => clone.google_key = Some(user_key.to_string()),
            Provider::Local => {}
        }
        clone
    }
}

/// Variante multimodale OpenAI : `content` est un array de parts.
#[derive(Serialize)]
#[serde(untagged)]
enum OpenAIContent<'a> {
    Text(&'a str),
    Multipart(Vec<OpenAIContentPart>),
}

#[derive(Serialize)]
#[serde(tag = "type")]
enum OpenAIContentPart {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "image_url")]
    ImageUrl { image_url: OpenAIImageUrl },
}

#[derive(Serialize)]
struct OpenAIImageUrl {
    /// `data:image/<mime>;base64,<...>` ou URL HTTPS.
    url: String,
}

#[derive(Serialize)]
struct OpenAIMessage<'a> {
    role: &'a str,
    content: OpenAIContent<'a>,
}

#[derive(Serialize)]
struct OpenAIRequest<'a> {
    model: &'a str,
    messages: Vec<OpenAIMessage<'a>>,
    max_tokens: usize,
    temperature: f32,
    stream: bool,
}

#[derive(Deserialize)]
struct OpenAIDelta {
    #[serde(default)]
    content: Option<String>,
}

#[derive(Deserialize)]
struct OpenAIChoice {
    delta: OpenAIDelta,
}

#[derive(Deserialize)]
struct OpenAIChunk {
    #[serde(default)]
    choices: Vec<OpenAIChoice>,
}

/// Streame une chat completion via un provider distant. Émet chaque token
/// décodé via `on_token`. Retourne le nombre de chunks reçus (approximatif —
/// pas une vraie tokenisation, c'est ce que renvoie aussi `Engine::generate`).
///
/// `on_token` retourne `false` pour arrêter le stream (utilisé quand le client
/// SSE ferme sa connexion).
pub async fn stream_chat_completion(
    provider: Provider,
    config: &ProviderConfig,
    model: &str,
    messages: &[(String, String)],
    max_tokens: usize,
    temperature: f32,
    on_token: impl Fn(&str) -> bool,
) -> Result<usize, String> {
    stream_chat_completion_mm(
        provider,
        config,
        model,
        messages,
        &[],
        max_tokens,
        temperature,
        on_token,
    )
    .await
}

/// Variante multimodale de `stream_chat_completion`. Si `images` est non-vide,
/// les images sont attachées au DERNIER message `user` :
///   - OpenAI/Cerebras : `content: [{type:"text", text}, {type:"image_url", image_url:{url:"data:..."}}, ...]`.
///   - Anthropic : `content: [{type:"text",text}, {type:"image", source:{type:"base64", media_type, data}}]`.
///   - Cerebras (GPT-OSS) : pas de vision actuellement — les images sont ignorées.
pub async fn stream_chat_completion_mm(
    provider: Provider,
    config: &ProviderConfig,
    model: &str,
    messages: &[(String, String)],
    images: &[AttachedImage],
    max_tokens: usize,
    temperature: f32,
    on_token: impl Fn(&str) -> bool,
) -> Result<usize, String> {
    let result = match provider {
        Provider::Local => Err(
            "Provider::Local n'utilise pas HTTP — appelle Engine::generate directement"
                .to_string(),
        ),
        Provider::Cerebras => {
            let key = match config.cerebras_key.as_ref() {
                Some(k) => k,
                None => {
                    crate::middleware::inference_metrics::record_provider_error(
                        &provider,
                        "missing_api_key",
                    );
                    return Err("CEREBRAS_API_KEY absent".to_string());
                }
            };
            // GPT-OSS sur Cerebras ne supporte pas vision : on ignore les images.
            stream_openai_compat(
                &config.cerebras_base,
                key,
                model,
                messages,
                &[],
                max_tokens,
                temperature,
                on_token,
            )
            .await
        }
        Provider::OpenAI => {
            let key = match config.openai_key.as_ref() {
                Some(k) => k,
                None => {
                    crate::middleware::inference_metrics::record_provider_error(
                        &provider,
                        "missing_api_key",
                    );
                    return Err("OPENAI_API_KEY absent".to_string());
                }
            };
            stream_openai_compat(
                &config.openai_base,
                key,
                model,
                messages,
                images,
                max_tokens,
                temperature,
                on_token,
            )
            .await
        }
        Provider::Anthropic => {
            let key = match config.anthropic_key.as_ref() {
                Some(k) => k,
                None => {
                    crate::middleware::inference_metrics::record_provider_error(
                        &provider,
                        "missing_api_key",
                    );
                    return Err("ANTHROPIC_API_KEY absent".to_string());
                }
            };
            stream_anthropic(
                &config.anthropic_base,
                key,
                model,
                messages,
                images,
                max_tokens,
                temperature,
                on_token,
            )
            .await
        }
        Provider::Groq => {
            let key = match config.groq_key.as_ref() {
                Some(k) => k,
                None => {
                    crate::middleware::inference_metrics::record_provider_error(
                        &provider,
                        "missing_api_key",
                    );
                    return Err("GROQ_API_KEY absent".to_string());
                }
            };
            // Groq est OpenAI-compatible. Vision dépend du modèle (llama-3.2-vision le supporte) ;
            // on transmet les images, charge à Groq de rejeter si le modèle ne les gère pas.
            stream_openai_compat(
                &config.groq_base,
                key,
                model,
                messages,
                images,
                max_tokens,
                temperature,
                on_token,
            )
            .await
        }
        Provider::Google => {
            let key = match config.google_key.as_ref() {
                Some(k) => k,
                None => {
                    crate::middleware::inference_metrics::record_provider_error(
                        &provider,
                        "missing_api_key",
                    );
                    return Err("GOOGLE_API_KEY absent".to_string());
                }
            };
            // Gemini expose un endpoint OpenAI-compatible sur generativelanguage.googleapis.com/v1beta/openai.
            // Vision supportée nativement par tous les Gemini 1.5+/2.x.
            stream_openai_compat(
                &config.google_base,
                key,
                model,
                messages,
                images,
                max_tokens,
                temperature,
                on_token,
            )
            .await
        }
    };

    // Catégorisation centralisée des erreurs pour Prometheus.
    if let Err(ref e) = result {
        let kind = classify_provider_error(e);
        crate::middleware::inference_metrics::record_provider_error(&provider, kind);
    }
    result
}

/// Classifie un message d'erreur provider en label Prometheus compact.
/// Permet de distinguer rapidement timeouts vs 4xx vs 5xx vs parse errors.
fn classify_provider_error(err: &str) -> &'static str {
    let lower = err.to_ascii_lowercase();
    if lower.contains("timeout") || lower.contains("timed out") {
        "timeout"
    } else if lower.contains("http 4") {
        "http_4xx"
    } else if lower.contains("http 5") {
        "http_5xx"
    } else if lower.contains("parse") || lower.contains("json") || lower.contains("deserialize") {
        "parse_error"
    } else if lower.contains("connect") || lower.contains("dns") {
        "network"
    } else {
        "other"
    }
}

/// Lit le `Response::bytes_stream()` ligne par ligne en accumulant un buffer
/// interne, et appelle `handle_line(line)` pour chaque ligne complète (sans `\n`).
/// Retourne quand le stream se termine ou que `handle_line` retourne `false`.
async fn drain_sse_lines<F>(
    mut response: reqwest::Response,
    mut handle_line: F,
) -> Result<(), String>
where
    F: FnMut(&str) -> bool,
{
    let mut buffer: Vec<u8> = Vec::with_capacity(4096);
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("read chunk: {}", e))? {
        let bytes: Bytes = chunk;
        buffer.extend_from_slice(&bytes);
        // Découpe par '\n' — laisse la dernière ligne incomplète dans le buffer.
        while let Some(pos) = buffer.iter().position(|b| *b == b'\n') {
            let line_bytes: Vec<u8> = buffer.drain(..=pos).collect();
            // Retire le '\n' final (et un éventuel '\r' précédent).
            let trimmed_len = line_bytes
                .len()
                .saturating_sub(if line_bytes.ends_with(b"\r\n") { 2 } else { 1 });
            let line = std::str::from_utf8(&line_bytes[..trimmed_len])
                .unwrap_or("")
                .trim();
            if !handle_line(line) {
                return Ok(());
            }
        }
    }
    // Traite l'éventuel reste sans newline final.
    if !buffer.is_empty() {
        let line = std::str::from_utf8(&buffer).unwrap_or("").trim();
        let _ = handle_line(line);
    }
    Ok(())
}

/// Streaming SSE compatible OpenAI Chat Completions (utilisé par OpenAI et Cerebras).
async fn stream_openai_compat(
    base_url: &str,
    api_key: &str,
    model: &str,
    messages: &[(String, String)],
    images: &[AttachedImage],
    max_tokens: usize,
    temperature: f32,
    on_token: impl Fn(&str) -> bool,
) -> Result<usize, String> {
    let url = format!("{}/chat/completions", base_url.trim_end_matches('/'));
    // Trouve l'index du dernier message `user` pour y attacher les images.
    let last_user_idx = messages
        .iter()
        .rposition(|(r, _)| r == "user");
    let msgs: Vec<OpenAIMessage> = messages
        .iter()
        .enumerate()
        .map(|(i, (r, c))| {
            let attach_here = !images.is_empty() && last_user_idx == Some(i);
            if attach_here {
                let mut parts: Vec<OpenAIContentPart> = Vec::with_capacity(images.len() + 1);
                parts.push(OpenAIContentPart::Text { text: c.clone() });
                for (mime, bytes) in images {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
                    parts.push(OpenAIContentPart::ImageUrl {
                        image_url: OpenAIImageUrl {
                            url: format!("data:{};base64,{}", mime, b64),
                        },
                    });
                }
                OpenAIMessage {
                    role: r.as_str(),
                    content: OpenAIContent::Multipart(parts),
                }
            } else {
                OpenAIMessage { role: r.as_str(), content: OpenAIContent::Text(c.as_str()) }
            }
        })
        .collect();
    let body = OpenAIRequest {
        model,
        messages: msgs,
        max_tokens,
        temperature,
        stream: true,
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| format!("reqwest build: {}", e))?;

    let resp = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("HTTP send: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("HTTP {}: {}", status, text));
    }

    let mut count: usize = 0;
    drain_sse_lines(resp, |line| {
        if line.is_empty() {
            return true;
        }
        let Some(payload) = line.strip_prefix("data:").map(|s| s.trim()) else {
            return true;
        };
        if payload == "[DONE]" {
            return false;
        }
        let Ok(chunk) = serde_json::from_str::<OpenAIChunk>(payload) else {
            return true; // tolérant aux keep-alive / chunks vides
        };
        for choice in chunk.choices {
            if let Some(text) = choice.delta.content {
                if !text.is_empty() {
                    count += 1;
                    if !on_token(&text) {
                        return false;
                    }
                }
            }
        }
        true
    })
    .await?;
    Ok(count)
}

// ── Anthropic Messages API ────────────────────────────────────────────

#[derive(Serialize)]
#[serde(untagged)]
enum AnthropicContent<'a> {
    Text(&'a str),
    Multipart(Vec<AnthropicContentPart>),
}

#[derive(Serialize)]
#[serde(tag = "type")]
enum AnthropicContentPart {
    #[serde(rename = "text")]
    Text { text: String },
    #[serde(rename = "image")]
    Image { source: AnthropicImageSource },
}

#[derive(Serialize)]
struct AnthropicImageSource {
    #[serde(rename = "type")]
    src_type: &'static str, // "base64"
    media_type: String,
    data: String,
}

#[derive(Serialize)]
struct AnthropicMessage<'a> {
    role: &'a str,
    content: AnthropicContent<'a>,
}

#[derive(Serialize)]
struct AnthropicRequest<'a> {
    model: &'a str,
    messages: Vec<AnthropicMessage<'a>>,
    max_tokens: usize,
    temperature: f32,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    system: Option<&'a str>,
}

#[derive(Deserialize)]
#[serde(tag = "type")]
enum AnthropicEvent {
    #[serde(rename = "content_block_delta")]
    ContentBlockDelta { delta: AnthropicDelta },
    #[serde(rename = "message_stop")]
    MessageStop,
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct AnthropicDelta {
    #[serde(default)]
    text: Option<String>,
}

async fn stream_anthropic(
    base_url: &str,
    api_key: &str,
    model: &str,
    messages: &[(String, String)],
    images: &[AttachedImage],
    max_tokens: usize,
    temperature: f32,
    on_token: impl Fn(&str) -> bool,
) -> Result<usize, String> {
    // Anthropic distingue `system` du reste : on extrait le premier message system.
    let mut system_prompt: Option<&str> = None;
    // Filtre les non-system + trouve l'index du dernier user pour attach images.
    let non_system: Vec<&(String, String)> = messages
        .iter()
        .filter(|(r, _)| r != "system")
        .collect();
    let last_user_idx = non_system.iter().rposition(|(r, _)| r == "user");
    for (role, content) in messages.iter() {
        if role == "system" && system_prompt.is_none() {
            system_prompt = Some(content.as_str());
        }
    }
    let mut user_msgs: Vec<AnthropicMessage> = Vec::with_capacity(non_system.len());
    for (i, (role, content)) in non_system.iter().enumerate() {
        let attach_here = !images.is_empty() && last_user_idx == Some(i);
        let content_value = if attach_here {
            let mut parts: Vec<AnthropicContentPart> = Vec::with_capacity(images.len() + 1);
            // Anthropic recommande l'ordre image-first, text-after pour les
            // questions où le texte se réfère aux images.
            for (mime, bytes) in images {
                let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
                parts.push(AnthropicContentPart::Image {
                    source: AnthropicImageSource {
                        src_type: "base64",
                        media_type: mime.clone(),
                        data: b64,
                    },
                });
            }
            parts.push(AnthropicContentPart::Text { text: content.clone() });
            AnthropicContent::Multipart(parts)
        } else {
            AnthropicContent::Text(content.as_str())
        };
        user_msgs.push(AnthropicMessage { role: role.as_str(), content: content_value });
    }

    let url = format!("{}/messages", base_url.trim_end_matches('/'));
    let body = AnthropicRequest {
        model,
        messages: user_msgs,
        max_tokens,
        temperature,
        stream: true,
        system: system_prompt,
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| format!("reqwest build: {}", e))?;

    let resp = client
        .post(&url)
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("HTTP send: {}", e))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let text = resp.text().await.unwrap_or_default();
        return Err(format!("HTTP {}: {}", status, text));
    }

    let mut count: usize = 0;
    drain_sse_lines(resp, |line| {
        if line.is_empty() {
            return true;
        }
        let Some(payload) = line.strip_prefix("data:").map(|s| s.trim()) else {
            return true;
        };
        let Ok(ev) = serde_json::from_str::<AnthropicEvent>(payload) else {
            return true;
        };
        match ev {
            AnthropicEvent::ContentBlockDelta { delta } => {
                if let Some(text) = delta.text {
                    if !text.is_empty() {
                        count += 1;
                        if !on_token(&text) {
                            return false;
                        }
                    }
                }
            }
            AnthropicEvent::MessageStop => return false,
            AnthropicEvent::Other => {}
        }
        true
    })
    .await?;
    Ok(count)
}

