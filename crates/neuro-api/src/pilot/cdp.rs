//! `PilotClient` — façade `Send + Sync` sur le V8 actor partagé.
//!
//! Depuis PR 3 du refactor ScrapePipeline, le V8 actor vit dans
//! `neuro_lib::scrape_pipeline::v8_actor::V8Manager`. Ce client garde la
//! notion de session (1 session par PilotClient instance, allouée
//! paresseusement au premier appel) + le retry exponentiel sur erreurs
//! transitoires + le helper `search_ddg`.

use neuro_lib::scrape_pipeline::v8_actor::SessionId;
use neuro_lib::scrape_pipeline::V8Manager;
use serde_json::Value;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

const ATOM_NONE: u64 = 0;

pub struct PilotClient {
    manager: Arc<V8Manager>,
    session: AtomicU64,
}

impl PilotClient {
    /// Construit un client connecté au manager partagé process-wide.
    pub fn shared() -> Self {
        Self {
            manager: V8Manager::shared().clone(),
            session: AtomicU64::new(ATOM_NONE),
        }
    }

    async fn ensure_session(&self) -> Result<SessionId, String> {
        let current = self.session.load(Ordering::Acquire);
        if current != ATOM_NONE {
            return Ok(current);
        }
        let id = self.manager.open_session().await?;
        // Si une autre tâche concurrente a déjà set un id, on garde le sien
        // et on ferme le nôtre (gaspillé mais rare en pratique).
        match self
            .session
            .compare_exchange(ATOM_NONE, id, Ordering::AcqRel, Ordering::Acquire)
        {
            Ok(_) => Ok(id),
            Err(existing) => {
                self.manager.close_session(id).await;
                Ok(existing)
            }
        }
    }

    pub async fn navigate(&self, url: &str) -> Result<(), String> {
        self.navigate_with_timeout(url, Duration::from_secs(10))
            .await
    }

    pub async fn navigate_with_timeout(
        &self,
        url: &str,
        t: Duration,
    ) -> Result<(), String> {
        // Retry exponential sur erreurs transitoires (429/5xx/network).
        // 2 tentatives totales, backoff 0s puis 1s. Conforme à webclaw.
        let mut last_err = String::new();
        for attempt in 0..2 {
            if attempt > 0 {
                tokio::time::sleep(Duration::from_secs(1)).await;
            }
            match self.navigate_once(url, t).await {
                Ok(()) => return Ok(()),
                Err(e) => {
                    if !is_retryable(&e) {
                        return Err(e);
                    }
                    tracing::warn!(
                        "navigate retry (attempt {}/{}): {} — {}",
                        attempt + 1,
                        2,
                        url,
                        e
                    );
                    last_err = e;
                }
            }
        }
        Err(last_err)
    }

    async fn navigate_once(&self, url: &str, t: Duration) -> Result<(), String> {
        let session = self.ensure_session().await?;
        self.manager.navigate(session, url, t).await
    }

    pub async fn evaluate(&self, expression: &str) -> Result<Value, String> {
        let session = self.ensure_session().await?;
        self.manager.evaluate(session, expression).await
    }

    pub async fn get_html(&self) -> Result<String, String> {
        let session = self.ensure_session().await?;
        self.manager.get_html(session).await
    }

    pub async fn search_ddg(
        &self,
        query: &str,
        max_results: usize,
    ) -> Result<Value, String> {
        let url = format!(
            "https://html.duckduckgo.com/html/?q={}",
            urlencoding::encode(query)
        );
        self.navigate(&url).await?;
        let js = format!(
            r#"
            (function() {{
                function decodeUddg(href) {{
                    try {{
                        if (!href) return '';
                        var u = href;
                        if (u.startsWith('//')) u = 'https:' + u;
                        var url = new URL(u);
                        var inner = url.searchParams.get('uddg');
                        if (inner) return decodeURIComponent(inner);
                        return u;
                    }} catch (_) {{ return href || ''; }}
                }}
                var titles = document.querySelectorAll('h2.result__title a.result__a');
                if (!titles || titles.length === 0) {{
                    titles = document.querySelectorAll('a.result__a');
                }}
                var snippets = document.querySelectorAll('a.result__snippet');
                if (!snippets || snippets.length === 0) {{
                    snippets = document.querySelectorAll('.result__snippet');
                }}
                var seen = new Set();
                var out = [];
                for (var i = 0; i < titles.length && out.length < {max}; i++) {{
                    var t = titles[i];
                    var raw = t.getAttribute('href') || t.href || '';
                    var url = decodeUddg(raw);
                    var title = (t.textContent || '').trim();
                    var snippet = (snippets && snippets[i]) ? (snippets[i].textContent || '').trim() : '';
                    if (!url || !title) continue;
                    if (seen.has(url)) continue;
                    seen.add(url);
                    out.push({{ title: title, url: url, snippet: snippet }});
                }}
                return out;
            }})()
            "#,
            max = max_results
        );
        self.evaluate(&js).await
    }
}

impl Drop for PilotClient {
    fn drop(&mut self) {
        let id = self.session.load(Ordering::Acquire);
        if id != ATOM_NONE {
            // Best-effort : on tente le close via try_send pour ne pas bloquer
            // au drop. Si le worker est arrêté, on ignore.
            let _ = self.manager.sender().try_send(
                neuro_lib::scrape_pipeline::v8_actor::Cmd::CloseSession { session: id },
            );
        }
    }
}

/// Détecte les erreurs transitoires : 429, 5xx, network timeout.
/// Conforme à webclaw-fetch (429, 502, 503, 504, 520, 521, 522, 523, 524).
fn is_retryable(err: &str) -> bool {
    let e = err.to_ascii_lowercase();
    e.contains("429")
        || e.contains("502")
        || e.contains("503")
        || e.contains("504")
        || e.contains("520")
        || e.contains("521")
        || e.contains("522")
        || e.contains("523")
        || e.contains("524")
        || e.contains("timeout")
        || e.contains("connection reset")
        || e.contains("connection refused")
        || e.contains("temporary failure")
}
