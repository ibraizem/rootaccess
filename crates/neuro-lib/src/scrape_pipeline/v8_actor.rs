//! V8 actor partagé — single thread OS qui héberge `BrowserContext` +
//! N sessions `Page`. Communication via `mpsc<Cmd>` depuis n'importe quel
//! thread tokio.
//!
//! # Pourquoi un actor
//!
//! `ra_pilot_browser::Page` héberge le JS runtime deno_core (V8). V8 est
//! strictement single-thread : son state (`Rc<...>`) n'est pas `Send`, donc
//! on ne peut pas le tenir derrière un `tokio::Mutex` dans un runtime
//! multi-thread.
//!
//! Solution : un thread OS dédié (`v8-worker`) avec son propre runtime tokio
//! `current_thread` + `LocalSet`. Le reste de l'app envoie des `Cmd` via
//! mpsc et await la réponse via oneshot. Côté worker, le scheduling est
//! séquentiel (le JS runtime est single-flight de toute façon).
//!
//! # Historique
//!
//! Fusion de `neuro-api/src/pilot/manager.rs` (multi-sessions) + `neuro-worker/
//! src/v8_pilot.rs` (mono-session éphémère). Cf. CLAUDE.md "Refactor planifié
//! — ScrapePipeline unifié", PR 3.

use ra_pilot_browser::{BrowserContext, Page, WaitUntil};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, OnceLock};
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

use super::browser_profile::BrowserProfile;

pub type SessionId = u64;

#[derive(Clone, Debug)]
pub struct V8Config {
    pub stealth: bool,
    pub proxy_url: Option<String>,
    pub user_agent: Option<String>,
}

impl Default for V8Config {
    fn default() -> Self {
        // Profile appliqué via env var `OBSCURA_BROWSER_PROFILE`. UA dérivé
        // sauf si `OBSCURA_USER_AGENT` est explicitement set.
        let profile = BrowserProfile::from_env();
        let ua_from_env = std::env::var("OBSCURA_USER_AGENT")
            .ok()
            .filter(|s| !s.is_empty());
        let resolved_ua = ua_from_env.or_else(|| Some(profile.user_agent().to_string()));
        Self {
            stealth: std::env::var("OBSCURA_STEALTH")
                .ok()
                .map(|v| v != "0")
                .unwrap_or(true),
            proxy_url: std::env::var("OBSCURA_PROXY")
                .ok()
                .filter(|s| !s.is_empty()),
            user_agent: resolved_ua,
        }
    }
}

/// Commandes envoyées par les clients au thread `v8-worker`.
pub enum Cmd {
    /// Ouvre une nouvelle session (Page). Retourne le `SessionId`.
    OpenSession {
        reply: oneshot::Sender<SessionId>,
    },
    /// Navigate dans la session vers `url`, attend `WaitUntil::Load`.
    Navigate {
        session: SessionId,
        url: String,
        timeout: Duration,
        reply: oneshot::Sender<Result<(), String>>,
    },
    /// Exécute du JS arbitraire dans la session.
    Evaluate {
        session: SessionId,
        expr: String,
        reply: oneshot::Sender<Result<Value, String>>,
    },
    /// Récupère le HTML rendu (DOCTYPE + outerHTML, équivalent Puppeteer).
    GetHtml {
        session: SessionId,
        reply: oneshot::Sender<Result<String, String>>,
    },
    /// Ferme la session et libère ses ressources.
    CloseSession {
        session: SessionId,
    },
    /// Helper : navigate + get_html + close en une seule commande. Utilisé
    /// par les callers qui veulent un fetch one-shot sans gérer les sessions
    /// (ex: worker bulk lead extraction).
    FetchOne {
        url: String,
        timeout: Duration,
        reply: oneshot::Sender<Result<String, String>>,
    },
}

/// Manager du thread V8. Singleton process-wide via `V8Manager::shared()`.
pub struct V8Manager {
    tx: mpsc::Sender<Cmd>,
}

impl V8Manager {
    /// Construit un manager + démarre le thread `v8-worker`.
    pub fn new(config: V8Config) -> Arc<Self> {
        let (tx, rx) = mpsc::channel::<Cmd>(128);
        let stealth = config.stealth;
        let proxy = config.proxy_url.clone();
        let ua = config.user_agent.clone();
        std::thread::Builder::new()
            .name("v8-worker".into())
            // Pile 16 Mo : V8 (deno_core) exécute du JS arbitraire dont la
            // récursion peut déborder la pile par défaut (~2 Mo) et aborter le
            // process. Même classe de bug que le crawl spider côté worker.
            .stack_size(16 * 1024 * 1024)
            .spawn(move || {
                let rt = tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                    .expect("v8-worker tokio current_thread rt");
                let local = tokio::task::LocalSet::new();
                rt.block_on(local.run_until(async move {
                    worker_loop(rx, stealth, proxy, ua).await;
                }));
            })
            .expect("spawn v8-worker thread");
        Arc::new(Self { tx })
    }

    /// Sender brut pour les call sites avancés (rare — préférer les helpers).
    pub fn sender(&self) -> mpsc::Sender<Cmd> {
        self.tx.clone()
    }

    /// Manager partagé process-wide, lazy-init au premier appel.
    pub fn shared() -> &'static Arc<V8Manager> {
        static SHARED: OnceLock<Arc<V8Manager>> = OnceLock::new();
        SHARED.get_or_init(|| V8Manager::new(V8Config::default()))
    }

    // ── Helpers haut niveau ───────────────────────────────────────────────

    pub async fn open_session(&self) -> Result<SessionId, String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.tx
            .send(Cmd::OpenSession { reply: reply_tx })
            .await
            .map_err(|_| "v8-worker channel closed".to_string())?;
        reply_rx
            .await
            .map_err(|_| "v8-worker dropped reply".to_string())
    }

    pub async fn navigate(
        &self,
        session: SessionId,
        url: &str,
        timeout: Duration,
    ) -> Result<(), String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.tx
            .send(Cmd::Navigate {
                session,
                url: url.to_string(),
                timeout,
                reply: reply_tx,
            })
            .await
            .map_err(|_| "v8-worker channel closed".to_string())?;
        reply_rx
            .await
            .map_err(|_| "v8-worker dropped reply".to_string())?
    }

    pub async fn evaluate(&self, session: SessionId, expr: &str) -> Result<Value, String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.tx
            .send(Cmd::Evaluate {
                session,
                expr: expr.to_string(),
                reply: reply_tx,
            })
            .await
            .map_err(|_| "v8-worker channel closed".to_string())?;
        reply_rx
            .await
            .map_err(|_| "v8-worker dropped reply".to_string())?
    }

    pub async fn get_html(&self, session: SessionId) -> Result<String, String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.tx
            .send(Cmd::GetHtml {
                session,
                reply: reply_tx,
            })
            .await
            .map_err(|_| "v8-worker channel closed".to_string())?;
        reply_rx
            .await
            .map_err(|_| "v8-worker dropped reply".to_string())?
    }

    pub async fn close_session(&self, session: SessionId) {
        let _ = self.tx.send(Cmd::CloseSession { session }).await;
    }

    /// Helper "fetch one-shot" : ouvre une session éphémère, navigate, récupère
    /// le HTML, ferme. Utilisé par les callers sans state (worker bulk).
    pub async fn fetch_one(&self, url: &str, timeout: Duration) -> Result<String, String> {
        let (reply_tx, reply_rx) = oneshot::channel();
        self.tx
            .send(Cmd::FetchOne {
                url: url.to_string(),
                timeout,
                reply: reply_tx,
            })
            .await
            .map_err(|_| "v8-worker channel closed".to_string())?;
        reply_rx
            .await
            .map_err(|_| "v8-worker dropped reply".to_string())?
    }
}

/// Sérialise DOCTYPE + outerHTML pour récupérer le HTML **après** que V8 a
/// exécuté le JS de la page. Équivalent `puppeteer.page.content()`.
const PUPPETEER_PAGE_CONTENT: &str = "(function() { \
    let r = ''; \
    if (document.doctype) r = new XMLSerializer().serializeToString(document.doctype); \
    if (document.documentElement) r += document.documentElement.outerHTML; \
    return r; \
})()";

async fn worker_loop(
    mut rx: mpsc::Receiver<Cmd>,
    stealth: bool,
    proxy: Option<String>,
    user_agent: Option<String>,
) {
    let ctx = Arc::new(BrowserContext::with_full_options(
        "rml-engine".to_string(),
        proxy,
        stealth,
        user_agent,
    ));
    tracing::info!(
        "v8-worker démarré (stealth={}, proxy={:?})",
        ctx.stealth,
        ctx.proxy_url
    );

    let mut sessions: HashMap<SessionId, Page> = HashMap::new();
    let mut next_id: SessionId = 1;

    while let Some(cmd) = rx.recv().await {
        match cmd {
            Cmd::OpenSession { reply } => {
                let id = next_id;
                next_id = next_id.wrapping_add(1).max(1);
                let page = Page::new(format!("rml-{id}"), ctx.clone());
                sessions.insert(id, page);
                let _ = reply.send(id);
            }
            Cmd::Navigate { session, url, timeout, reply } => {
                let result = match sessions.get_mut(&session) {
                    None => Err(format!("session {session} unknown")),
                    Some(page) => {
                        match tokio::time::timeout(
                            timeout,
                            page.navigate_with_wait(&url, WaitUntil::Load),
                        )
                        .await
                        {
                            Ok(Ok(())) => Ok(()),
                            Ok(Err(e)) => Err(format!("{e:?}")),
                            Err(_) => Err(format!("navigate timeout after {timeout:?}")),
                        }
                    }
                };
                let _ = reply.send(result);
            }
            Cmd::Evaluate { session, expr, reply } => {
                let result = match sessions.get_mut(&session) {
                    None => Err(format!("session {session} unknown")),
                    Some(page) => Ok(page.evaluate(&expr).await),
                };
                let _ = reply.send(result);
            }
            Cmd::GetHtml { session, reply } => {
                let result = match sessions.get(&session) {
                    None => Err(format!("session {session} unknown")),
                    Some(page) => {
                        // D'abord essayer le DOM rendu par V8 (après JS hydration).
                        // Crucial pour SPA : le DOM html5ever statique ne contient
                        // PAS ce que JS a rendu côté client.
                        let v8_html = page
                            .evaluate(PUPPETEER_PAGE_CONTENT)
                            .await
                            .as_str()
                            .map(|s| s.to_string())
                            .filter(|s| !s.trim().is_empty());

                        match v8_html {
                            Some(html) => Ok(html),
                            // Fallback : DOM html5ever statique si V8 evaluate KO.
                            None => page
                                .with_dom(|dom| dom.outer_html(dom.document()))
                                .await
                                .ok_or_else(|| {
                                    "no DOM available (navigate first)".to_string()
                                }),
                        }
                    }
                };
                let _ = reply.send(result);
            }
            Cmd::CloseSession { session } => {
                sessions.remove(&session);
            }
            Cmd::FetchOne { url, timeout, reply } => {
                // Session éphémère : crée + navigate + html + drop.
                let id = next_id;
                next_id = next_id.wrapping_add(1).max(1);
                let mut page = Page::new(format!("rml-fetch-{id}"), ctx.clone());

                let nav = tokio::time::timeout(
                    timeout,
                    page.navigate_with_wait(&url, WaitUntil::Load),
                )
                .await;
                let result = match nav {
                    Ok(Ok(())) => {
                        let v8_html = page
                            .evaluate(PUPPETEER_PAGE_CONTENT)
                            .await
                            .as_str()
                            .map(|s| s.to_string())
                            .filter(|s| !s.trim().is_empty());
                        match v8_html {
                            Some(html) => Ok(html),
                            None => page
                                .with_dom(|dom| dom.outer_html(dom.document()))
                                .await
                                .ok_or_else(|| "no DOM available".to_string()),
                        }
                    }
                    Ok(Err(e)) => Err(format!("navigate: {e:?}")),
                    Err(_) => Err(format!("navigate timeout {timeout:?}")),
                };
                let _ = reply.send(result);
                // page droppée à la sortie du scope → libère le state V8.
            }
        }
    }

    tracing::info!("v8-worker terminé (channel fermé)");
}
