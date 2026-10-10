//! Trait `V8Fetcher` — interface abstraite pour le tier 2 (navigateur stealth
//! in-process via JS rendering).
//!
//! Le pipeline ne connaît pas l'implémentation concrète : un adapter côté
//! caller wrappe l'actor V8 réel (`PilotClient` côté neuro-api,
//! `V8Pilot` côté neuro-worker pour l'instant — fusion en PR 3 du refactor
//! ScrapePipeline).
//!
//! Surface API minimum nécessaire à la cascade :
//! - `navigate(url)` : charge la page, attend l'événement load.
//! - `evaluate_bool(js)` : exécute du JS, retourne un booléen (utilisé pour
//!   le poll actif "DOM prêt").
//! - `evaluate_str(js)` : exécute du JS, retourne une string (last-resort
//!   `body.innerText` quand l'extracteur Readability donne du vide).
//! - `get_html()` : sérialise le DOM (DOCTYPE + outerHTML, équivalent
//!   `puppeteer.page.content()`).

use async_trait::async_trait;

/// Adapter du tier 2 V8. Les 4 méthodes correspondent 1:1 à ce que
/// `crate::scrape_pipeline::fetch_url::ScrapePipeline::fetch_via_v8`
/// appelle dans sa séquence navigate → poll → get_html → fallback innerText.
#[async_trait]
pub trait V8Fetcher: Send + Sync {
    async fn navigate(&self, url: &str) -> Result<(), String>;
    async fn evaluate_bool(&self, expr: &str) -> Result<bool, String>;
    async fn evaluate_str(&self, expr: &str) -> Result<String, String>;
    async fn get_html(&self) -> Result<String, String>;
}
