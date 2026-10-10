//! `pilot` — thin wrapper côté neuro-api sur le V8 actor partagé.
//!
//! Depuis PR 3 du refactor ScrapePipeline (cf. CLAUDE.md), le V8 actor +
//! les profils browser vivent dans `neuro_lib::scrape_pipeline`. Ce module
//! ne garde que `PilotClient` (façade Send + Sync avec session paresseuse
//! + retry exponentiel + helper `search_ddg`) et 3 stubs proxy consommés
//! par les handlers `admin` / `scrape` / `crawl_stream` / `map` / `leads`.

pub mod cdp;

pub use cdp::PilotClient;

// ─── Stubs proxy ───────────────────────────────────────────────────────
//
// Reliquat d'une ancienne extension proxy rotation jamais activée.
// Les handlers consomment les signatures pour gérer le param `country` /
// `OBSCURA_PROXY_<CC>` côté request, mais l'implémentation réelle est
// du "no-op return None/empty". Tant qu'on n'a pas vraiment besoin de
// proxy routing par pays, on garde ces stubs ici pour ne pas casser les
// 6 call sites consommateurs.

/// Stub : pas de routing proxy par pays (toujours `None`).
/// Cas réel : `OBSCURA_PROXY_<CC>` env var lue ici quand on câblera la feature.
pub fn proxy_for_country(_cc: &str) -> Option<String> {
    None
}

/// Stub : pas de pool en mode natif obscura.
pub fn shared_proxy_pool() -> Option<&'static ProxyPool> {
    None
}

/// Stub : signature minimum utilisée par `handlers::admin::admin_pilot_proxies_stats`
/// (is_empty + stats) et `admin_pilot_blacklist_proxy` (mark_blacklisted + stats).
pub struct ProxyPool;

impl ProxyPool {
    pub fn is_empty(&self) -> bool { true }
    pub fn stats(&self) -> (usize, usize) { (0, 0) }
    pub fn mark_blacklisted(&self, _proxy: &str) {}
}
