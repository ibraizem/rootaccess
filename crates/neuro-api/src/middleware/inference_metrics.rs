//! Métriques Prometheus spécifiques au pipeline d'inférence.
//!
//! Expose des compteurs et histogrammes scrappés via `/metrics` :
//! - `ra_answer_requests_total{provider,stream}` — nombre total de requêtes
//! - `ra_answer_latency_ms{provider,phase}` — histogramme latence par phase
//! - `ra_engine_lock_wait_ms` — temps d'attente du Mutex Engine (signal de contention)
//! - `ra_engine_generate_ms` — durée pure de `Engine::generate` (CPU/GPU bound)
//! - `ra_sse_channel_drops_total{handler}` — events SSE droppés (channel plein)
//! - `ra_permalink_errors_total{reason}` — échecs de stockage permalink
//! - `ra_provider_errors_total{provider,kind}` — erreurs côté provider HTTP
//!
//! Toutes les métriques sont enregistrées dans le registre Prometheus global
//! au premier accès via `once_cell::sync::Lazy`. Scrapping par axum_prometheus
//! sur la route `/metrics` (déjà wirée dans `router.rs`).

use once_cell::sync::Lazy;
use prometheus::{
    register_counter_vec, register_gauge_vec, register_histogram, register_histogram_vec,
    CounterVec, GaugeVec, Histogram, HistogramVec,
};

// ─── Compteurs ────────────────────────────────────────────────────────────

pub static ANSWER_REQUESTS_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_answer_requests_total",
        "Nombre total de requêtes /v1/answer par provider et mode stream.",
        &["provider", "stream"]
    )
    .expect("answer_requests_total registration")
});

pub static SSE_CHANNEL_DROPS_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_sse_channel_drops_total",
        "Events SSE droppés faute de place dans le channel (backpressure).",
        &["handler"]
    )
    .expect("sse_channel_drops_total registration")
});

pub static PERMALINK_ERRORS_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_permalink_errors_total",
        "Échecs de persistance des permalinks d'answers.",
        &["reason"]
    )
    .expect("permalink_errors_total registration")
});

pub static PROVIDER_ERRORS_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_provider_errors_total",
        "Erreurs côté provider HTTP distant (timeout, 4xx, 5xx, parse).",
        &["provider", "kind"]
    )
    .expect("provider_errors_total registration")
});

pub static BYOK_LOOKUPS_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_byok_lookups_total",
        "Lookups BYOK pour /v1/answer (hit = user a une clé active, miss = fallback serveur).",
        &["provider", "result"]
    )
    .expect("byok_lookups_total registration")
});

pub static BYOK_ROUTING_FEES_EUR_TOTAL: Lazy<CounterVec> = Lazy::new(|| {
    register_counter_vec!(
        "ra_byok_routing_fees_eur_total",
        "Cumul des routing fees facturés via BYOK (EUR).",
        &["provider"]
    )
    .expect("byok_routing_fees_eur_total registration")
});

/// Gauge mise à jour périodiquement par `spawn_byok_keys_active_scraper`
/// (tick toutes les 60s). Compte les clés BYOK actives en DB par provider.
pub static BYOK_KEYS_ACTIVE: Lazy<GaugeVec> = Lazy::new(|| {
    register_gauge_vec!(
        "ra_byok_keys_active_total",
        "Nombre de clés BYOK actives (revoked_at IS NULL) par provider.",
        &["provider"]
    )
    .expect("byok_keys_active registration")
});

// ─── Histogrammes ─────────────────────────────────────────────────────────

pub static ANSWER_LATENCY_MS: Lazy<HistogramVec> = Lazy::new(|| {
    register_histogram_vec!(
        "ra_answer_latency_ms",
        "Latence par phase du pipeline /v1/answer (ms).",
        &["provider", "phase"],
        // Buckets adaptés à des LLMs : 50ms à 30s
        vec![50.0, 100.0, 250.0, 500.0, 1000.0, 2500.0, 5000.0, 10_000.0, 30_000.0]
    )
    .expect("answer_latency_ms registration")
});

// ENGINE_LOCK_WAIT_MS retirée — la migration vers CbScheduler a éliminé le
// Mutex<Engine> partagé entre handlers : le scheduler possède l'Engine dans
// son thread dédié. Plus de wait sur lock. Pour mesurer la contention CB,
// regarder `pending_submits` dans `/admin/engines`.

pub static ENGINE_GENERATE_MS: Lazy<Histogram> = Lazy::new(|| {
    register_histogram!(
        "ra_engine_generate_ms",
        "Durée pure d'Engine::generate (CPU/GPU bound, hors lock wait).",
        vec![50.0, 100.0, 250.0, 500.0, 1000.0, 2500.0, 5000.0, 10_000.0, 30_000.0]
    )
    .expect("engine_generate_ms registration")
});

// ─── Helpers d'instrumentation ────────────────────────────────────────────

/// Convertit `Provider` en label string Prometheus.
pub fn provider_label(provider: &crate::providers::Provider) -> &'static str {
    match provider {
        crate::providers::Provider::Local => "local",
        crate::providers::Provider::Cerebras => "cerebras",
        crate::providers::Provider::OpenAI => "openai",
        crate::providers::Provider::Anthropic => "anthropic",
        crate::providers::Provider::Groq => "groq",
        crate::providers::Provider::Google => "google",
    }
}

/// Incrémente le compteur de requêtes /v1/answer.
pub fn record_answer_request(provider: &crate::providers::Provider, stream: bool) {
    ANSWER_REQUESTS_TOTAL
        .with_label_values(&[provider_label(provider), if stream { "true" } else { "false" }])
        .inc();
}

/// Enregistre une latence de phase du pipeline.
pub fn record_phase_latency(provider: &crate::providers::Provider, phase: &str, ms: u64) {
    ANSWER_LATENCY_MS
        .with_label_values(&[provider_label(provider), phase])
        .observe(ms as f64);
}

/// Enregistre une erreur provider distant.
pub fn record_provider_error(provider: &crate::providers::Provider, kind: &str) {
    PROVIDER_ERRORS_TOTAL
        .with_label_values(&[provider_label(provider), kind])
        .inc();
}

/// Enregistre un drop d'event SSE (channel saturé).
pub fn record_sse_drop(handler: &str) {
    SSE_CHANNEL_DROPS_TOTAL.with_label_values(&[handler]).inc();
}

/// Enregistre un échec de persistance de permalink.
pub fn record_permalink_error(reason: &str) {
    PERMALINK_ERRORS_TOTAL.with_label_values(&[reason]).inc();
}

/// Enregistre un lookup BYOK (`hit` = user fournit sa clé, `miss` = fallback serveur).
pub fn record_byok_lookup(provider: &crate::providers::Provider, hit: bool) {
    let result = if hit { "hit" } else { "miss" };
    BYOK_LOOKUPS_TOTAL
        .with_label_values(&[provider_label(provider), result])
        .inc();
}

/// Cumule le routing fee BYOK facturé (en EUR) pour un provider.
pub fn record_byok_routing_fee(provider: &crate::providers::Provider, fee_eur: f64) {
    BYOK_ROUTING_FEES_EUR_TOTAL
        .with_label_values(&[provider_label(provider)])
        .inc_by(fee_eur);
}
