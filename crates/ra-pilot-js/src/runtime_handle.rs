//! Issue #19 "Option 2" — pin each `JsRuntime` to its own OS thread and
//! message-pass to it. V8's `heap->isolate() == Isolate::TryGetCurrent()`
//! invariant is per-thread: if every Isolate lives on its own thread, two
//! pages' V8 work can never interleave on the same thread, and the abort
//! disappears regardless of how the CDP server pumps its `LocalSet`.
//!
//! The handle is `Send` (and trivially `Sync` for read-only mutation paths),
//! so `Page` can hold an `Option<JsRuntimeHandle>` and CDP handlers can keep
//! `&mut Page` without anything else needing to think about V8 affinity.
//!
//! Fire-and-forget for pure state mutations (set_url, set_dom, …) — they
//! arrive in order via the mpsc channel, so callers can stay synchronous.
//! Anything that returns data (eval, with_dom, take_dom, run_event_loop, …)
//! is `async` and awaits a `oneshot` reply.

use std::any::Any;
use std::sync::Arc;
use std::thread;

use tokio::sync::{mpsc, oneshot};

use ra_pilot_dom::DomTree;
use ra_pilot_net::{CookieJar, ObscuraHttpClient};

use crate::ops::InterceptedRequest;
use crate::runtime::{ObscuraJsRuntime, RemoteObjectInfo};

/// Closure shipped across the mpsc to the worker. The worker calls it with a
/// `&DomTree` borrowed from its own `RefCell`, and ships the boxed result
/// back through the `oneshot` reply.
pub type DomClosure =
    Box<dyn FnOnce(&DomTree) -> Box<dyn Any + Send> + Send + 'static>;

enum JsCommand {
    SetUrl(String),
    SetTitle(String),
    SetDom(DomTree),
    SetCookieJar(Arc<CookieJar>),
    SetHttpClient(Arc<ObscuraHttpClient>),
    SetBlockedUrls(Vec<String>),
    SetUserAgent(String),
    SetInterceptTx(mpsc::UnboundedSender<InterceptedRequest>),

    TakeDom(oneshot::Sender<Option<DomTree>>),
    TakePendingNavigation(oneshot::Sender<Option<(String, String, String)>>),

    ReleaseObject(String),
    ReleaseObjectGroup,

    ExecuteScriptFnf {
        name: String,
        source: String,
    },
    ExecuteScript {
        name: String,
        source: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    ExecuteScriptGuarded {
        name: String,
        source: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    Evaluate {
        expr: String,
        reply: oneshot::Sender<Result<serde_json::Value, String>>,
    },
    EvaluateForCdp {
        expr: String,
        return_by_value: bool,
        reply: oneshot::Sender<Result<RemoteObjectInfo, String>>,
    },
    StoreObject {
        expr: String,
        reply: oneshot::Sender<Result<String, String>>,
    },
    StoreObjectWithMeta {
        expr: String,
        reply: oneshot::Sender<Result<RemoteObjectInfo, String>>,
    },
    LoadModule {
        url: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    LoadInlineModule {
        code: String,
        base: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    RunEventLoop(oneshot::Sender<Result<(), String>>),
    CallFunctionOnForCdp {
        fn_decl: String,
        object_id: Option<String>,
        args: Vec<serde_json::Value>,
        return_by_value: bool,
        await_promise: bool,
        reply: oneshot::Sender<Result<RemoteObjectInfo, String>>,
    },
    WithDom {
        closure: DomClosure,
        reply: oneshot::Sender<Option<Box<dyn Any + Send>>>,
    },
}

pub struct JsRuntimeHandle {
    tx: mpsc::UnboundedSender<JsCommand>,
    thread: Option<thread::JoinHandle<()>>,
}

impl JsRuntimeHandle {
    /// Spawn a dedicated OS thread running a single-threaded tokio runtime
    /// with a `LocalSet`, owning one `ObscuraJsRuntime`.
    pub fn spawn(base_url: &str) -> Self {
        let base_url = base_url.to_string();
        let (tx, rx) = mpsc::unbounded_channel::<JsCommand>();

        let thread_name = format!(
            "obscura-js[{}]",
            base_url.chars().take(48).collect::<String>()
        );

        let thread = thread::Builder::new()
            .name(thread_name)
            .spawn(move || {
                let tokio_rt = match tokio::runtime::Builder::new_current_thread()
                    .enable_all()
                    .build()
                {
                    Ok(rt) => rt,
                    Err(e) => {
                        tracing::error!(
                            "obscura-js worker: failed to build current_thread runtime: {}",
                            e
                        );
                        return;
                    }
                };
                let local = tokio::task::LocalSet::new();
                local.block_on(&tokio_rt, async move {
                    let mut runtime = ObscuraJsRuntime::with_base_url(&base_url);
                    let mut rx = rx;
                    while let Some(cmd) = rx.recv().await {
                        dispatch(&mut runtime, cmd).await;
                    }
                });
            })
            .expect("spawn obscura-js worker thread");

        JsRuntimeHandle {
            tx,
            thread: Some(thread),
        }
    }

    // ===== Fire-and-forget mutations =====

    pub fn set_url(&self, url: &str) {
        let _ = self.tx.send(JsCommand::SetUrl(url.to_string()));
    }

    pub fn set_title(&self, title: &str) {
        let _ = self.tx.send(JsCommand::SetTitle(title.to_string()));
    }

    pub fn set_dom(&self, dom: DomTree) {
        let _ = self.tx.send(JsCommand::SetDom(dom));
    }

    pub fn set_cookie_jar(&self, jar: Arc<CookieJar>) {
        let _ = self.tx.send(JsCommand::SetCookieJar(jar));
    }

    pub fn set_http_client(&self, client: Arc<ObscuraHttpClient>) {
        let _ = self.tx.send(JsCommand::SetHttpClient(client));
    }

    pub fn set_blocked_urls(&self, patterns: Vec<String>) {
        let _ = self.tx.send(JsCommand::SetBlockedUrls(patterns));
    }

    pub fn set_user_agent(&self, ua: &str) {
        let _ = self.tx.send(JsCommand::SetUserAgent(ua.to_string()));
    }

    pub fn set_intercept_tx(&self, tx: mpsc::UnboundedSender<InterceptedRequest>) {
        let _ = self.tx.send(JsCommand::SetInterceptTx(tx));
    }

    pub fn release_object(&self, oid: &str) {
        let _ = self.tx.send(JsCommand::ReleaseObject(oid.to_string()));
    }

    pub fn release_object_group(&self) {
        let _ = self.tx.send(JsCommand::ReleaseObjectGroup);
    }

    pub fn execute_script_fnf(&self, name: &str, source: &str) {
        let _ = self.tx.send(JsCommand::ExecuteScriptFnf {
            name: name.to_string(),
            source: source.to_string(),
        });
    }

    // ===== Async ops with reply =====

    pub async fn take_dom(&self) -> Option<DomTree> {
        let (tx, rx) = oneshot::channel();
        self.tx.send(JsCommand::TakeDom(tx)).ok()?;
        rx.await.ok()?
    }

    pub async fn take_pending_navigation(&self) -> Option<(String, String, String)> {
        let (tx, rx) = oneshot::channel();
        self.tx.send(JsCommand::TakePendingNavigation(tx)).ok()?;
        rx.await.ok()?
    }

    pub async fn execute_script(&self, name: &str, source: &str) -> Result<(), String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::ExecuteScript {
                name: name.to_string(),
                source: source.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn execute_script_guarded(
        &self,
        name: &str,
        source: &str,
    ) -> Result<(), String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::ExecuteScriptGuarded {
                name: name.to_string(),
                source: source.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn evaluate(&self, expr: &str) -> Result<serde_json::Value, String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::Evaluate {
                expr: expr.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn evaluate_for_cdp(
        &self,
        expr: &str,
        return_by_value: bool,
    ) -> Result<RemoteObjectInfo, String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::EvaluateForCdp {
                expr: expr.to_string(),
                return_by_value,
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn store_object(&self, expr: &str) -> Result<String, String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::StoreObject {
                expr: expr.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn store_object_with_meta(&self, expr: &str) -> Result<RemoteObjectInfo, String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::StoreObjectWithMeta {
                expr: expr.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn load_module(&self, url: &str) -> Result<(), String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::LoadModule {
                url: url.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn load_inline_module(
        &self,
        code: &str,
        base: &str,
    ) -> Result<(), String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::LoadInlineModule {
                code: code.to_string(),
                base: base.to_string(),
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn run_event_loop(&self) -> Result<(), String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::RunEventLoop(tx))
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn call_function_on_for_cdp(
        &self,
        function_declaration: &str,
        object_id: Option<&str>,
        arguments: &[serde_json::Value],
        return_by_value: bool,
        await_promise: bool,
    ) -> Result<RemoteObjectInfo, String> {
        let (tx, rx) = oneshot::channel();
        self.tx
            .send(JsCommand::CallFunctionOnForCdp {
                fn_decl: function_declaration.to_string(),
                object_id: object_id.map(|s| s.to_string()),
                args: arguments.to_vec(),
                return_by_value,
                await_promise,
                reply: tx,
            })
            .map_err(|_| "obscura-js worker terminated".to_string())?;
        rx.await
            .map_err(|_| "obscura-js worker dropped reply channel".to_string())?
    }

    pub async fn with_dom<F, R>(&self, f: F) -> Option<R>
    where
        F: FnOnce(&DomTree) -> R + Send + 'static,
        R: Send + 'static,
    {
        let (tx, rx) = oneshot::channel();
        let boxed: DomClosure = Box::new(move |dom: &DomTree| {
            Box::new(f(dom)) as Box<dyn Any + Send>
        });
        self.tx
            .send(JsCommand::WithDom {
                closure: boxed,
                reply: tx,
            })
            .ok()?;
        let raw = rx.await.ok()??;
        Some(*raw.downcast::<R>().expect("with_dom: type mismatch on downcast"))
    }
}

impl Drop for JsRuntimeHandle {
    fn drop(&mut self) {
        // Closing the sender lets `rx.recv()` return None and the worker
        // exits cleanly. We don't `join` synchronously here: `Drop` may run
        // inside an async context where blocking would deadlock the current
        // tokio runtime. Detach the join on a throwaway thread so the
        // resources are reclaimed eventually without stalling the caller.
        if let Some(handle) = self.thread.take() {
            let _ = thread::Builder::new()
                .name("obscura-js-detached-join".into())
                .spawn(move || {
                    let _ = handle.join();
                });
        }
    }
}

async fn dispatch(rt: &mut ObscuraJsRuntime, cmd: JsCommand) {
    match cmd {
        JsCommand::SetUrl(u) => rt.set_url(&u),
        JsCommand::SetTitle(t) => rt.set_title(&t),
        JsCommand::SetDom(d) => rt.set_dom(d),
        JsCommand::SetCookieJar(j) => rt.set_cookie_jar(j),
        JsCommand::SetHttpClient(c) => rt.set_http_client(c),
        JsCommand::SetBlockedUrls(p) => rt.set_blocked_urls(p),
        JsCommand::SetUserAgent(ua) => rt.set_user_agent(&ua),
        JsCommand::SetInterceptTx(tx) => rt.set_intercept_tx(tx),

        JsCommand::TakeDom(reply) => {
            let _ = reply.send(rt.take_dom());
        }
        JsCommand::TakePendingNavigation(reply) => {
            let _ = reply.send(rt.take_pending_navigation());
        }

        JsCommand::ReleaseObject(oid) => rt.release_object(&oid),
        JsCommand::ReleaseObjectGroup => rt.release_object_group(),

        JsCommand::ExecuteScriptFnf { name, source } => {
            if let Err(e) = rt.execute_script(&name, &source) {
                tracing::debug!("obscura-js fnf script error ({}): {}", name, e);
            }
        }
        JsCommand::ExecuteScript { name, source, reply } => {
            let r = rt.execute_script(&name, &source);
            let _ = reply.send(r);
        }
        JsCommand::ExecuteScriptGuarded { name, source, reply } => {
            let r = rt.execute_script_guarded(&name, &source);
            let _ = reply.send(r);
        }
        JsCommand::Evaluate { expr, reply } => {
            let r = rt.evaluate(&expr);
            let _ = reply.send(r);
        }
        JsCommand::EvaluateForCdp { expr, return_by_value, reply } => {
            let r = rt.evaluate_for_cdp(&expr, return_by_value);
            let _ = reply.send(r);
        }
        JsCommand::StoreObject { expr, reply } => {
            let r = rt.store_object(&expr);
            let _ = reply.send(r);
        }
        JsCommand::StoreObjectWithMeta { expr, reply } => {
            let r = rt.store_object_with_meta(&expr);
            let _ = reply.send(r);
        }
        JsCommand::LoadModule { url, reply } => {
            let r = rt.load_module(&url).await;
            let _ = reply.send(r);
        }
        JsCommand::LoadInlineModule { code, base, reply } => {
            let r = rt.load_inline_module(&code, &base).await;
            let _ = reply.send(r);
        }
        JsCommand::RunEventLoop(reply) => {
            let r = rt.run_event_loop().await;
            let _ = reply.send(r);
        }
        JsCommand::CallFunctionOnForCdp {
            fn_decl,
            object_id,
            args,
            return_by_value,
            await_promise,
            reply,
        } => {
            let r = rt
                .call_function_on_for_cdp(
                    &fn_decl,
                    object_id.as_deref(),
                    &args,
                    return_by_value,
                    await_promise,
                )
                .await;
            let _ = reply.send(r);
        }
        JsCommand::WithDom { closure, reply } => {
            let result = rt.with_dom(|dom| closure(dom));
            let _ = reply.send(result);
        }
    }
}
