//! Signaux d'intention datés (V2) : fan-out recherche + classification LLM,
//! mapping récence, boost de fraîcheur sur l'intent_score.

use crate::handlers::leads_shared::{Recency, TimedSignal};
use crate::models::AppState;
use chrono::NaiveDate;
use neuro_lib::web_search::SearchQuery;
use std::sync::Arc;
use tracing::warn;

/// Signaux à forte valeur qui déclenchent un boost de fraîcheur.
const HIGH_VALUE: &[&str] = &["funding", "acquisition", "hiring", "expanding"];

const INTENT_TTL_SECS: usize = 7 * 24 * 3600;

fn intent_cache_key(domain: &str) -> String {
    format!("intent:{}", domain)
}

/// Détecte les signaux d'intention datés d'une entreprise (caché 7j).
pub async fn detect_timed_signals(state: &Arc<AppState>, company: &str, domain: &str) -> Vec<TimedSignal> {
    let key = intent_cache_key(domain);
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<Vec<TimedSignal>>(&raw) {
                return v;
            }
        }
    }
    let mut snippets = String::new();
    for q in build_queries(company) {
        let sq = SearchQuery {
            query: q,
            location: None,
            count: 5,
            time_range: Some("year".to_string()),
            language: Some("fr".to_string()),
        };
        if let Ok(results) = state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await {
            for r in results.into_iter().take(5) {
                snippets.push_str(&format!("{} | {} | {}\n", r.title, r.description, r.url));
            }
        }
    }
    if snippets.trim().is_empty() {
        return Vec::new();
    }

    let classified = crate::scoring::classify_timed_signals(state, company, &snippets).await;
    let now = chrono::Utc::now().date_naive();
    let signals: Vec<TimedSignal> = classified
        .into_iter()
        .map(|c| {
            let recency = match &c.date {
                Some(d) if !d.is_empty() && d != "null" => recency_from_date(d, now),
                _ => Recency::RecentUnknown,
            };
            TimedSignal {
                signal: c.signal,
                snippet: c.snippet,
                source_url: c.source_url,
                date: c.date.filter(|d| d != "null" && !d.is_empty()),
                recency,
            }
        })
        .collect();

    if let Ok(json) = serde_json::to_string(&signals) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
            .arg(&key)
            .arg(INTENT_TTL_SECS)
            .arg(json)
            .query_async(&mut conn)
            .await;
        if let Err(e) = res {
            warn!("intent: SETEX KO ({}): {}", key, e);
        }
    }
    signals
}

/// Mappe une date ISO (`YYYY-MM-DD`) vers une récence, relative à `now`.
pub fn recency_from_date(date: &str, now: NaiveDate) -> Recency {
    match NaiveDate::parse_from_str(date.get(0..10).unwrap_or(date), "%Y-%m-%d") {
        Ok(d) => {
            let days = (now - d).num_days();
            if days < 0 { Recency::RecentUnknown }
            else if days < 30 { Recency::Hot }
            else if days < 90 { Recency::Warm }
            else if days < 180 { Recency::Aging }
            else { Recency::Cold }
        }
        Err(_) => Recency::RecentUnknown,
    }
}

fn recency_boost(r: Recency) -> f32 {
    match r {
        Recency::Hot => 0.20, Recency::Warm => 0.10, Recency::Aging => 0.05,
        Recency::RecentUnknown => 0.05, Recency::Cold => 0.0,
    }
}

fn recency_rank(r: Recency) -> u8 {
    match r { Recency::Hot => 4, Recency::Warm => 3, Recency::Aging => 2, Recency::RecentUnknown => 1, Recency::Cold => 0 }
}

/// Boost de fraîcheur + récence déclencheuse parmi les signaux à forte valeur. Borné à 0.20.
pub fn freshness_boost(signals: &[TimedSignal]) -> (f32, Option<Recency>) {
    let mut best: Option<Recency> = None;
    for s in signals {
        if HIGH_VALUE.contains(&s.signal.as_str()) {
            if best.map(|b| recency_rank(s.recency) > recency_rank(b)).unwrap_or(true) {
                best = Some(s.recency);
            }
        }
    }
    match best {
        Some(r) => (recency_boost(r).min(0.20), Some(r)),
        None => (0.0, None),
    }
}

/// Construit les requêtes de fan-out pour une entreprise (cap 2).
pub fn build_queries(company: &str) -> Vec<String> {
    let c = company.trim();
    vec![
        format!("\"{}\" (levée de fonds OR acquisition OR ouverture OR partenariat OR nomination)", c),
        format!("(site:hellowork.com OR site:welcometothejungle.com) \"{}\"", c),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::handlers::leads_shared::TimedSignal;

    fn sig(signal: &str, recency: Recency) -> TimedSignal {
        TimedSignal { signal: signal.into(), snippet: "x".into(), source_url: "u".into(), date: None, recency }
    }

    #[test]
    fn recency_buckets() {
        let now = NaiveDate::from_ymd_opt(2026, 5, 31).unwrap();
        assert_eq!(recency_from_date("2026-05-20", now), Recency::Hot);
        assert_eq!(recency_from_date("2026-04-01", now), Recency::Warm);
        assert_eq!(recency_from_date("2026-01-15", now), Recency::Aging);
        assert_eq!(recency_from_date("2024-01-01", now), Recency::Cold);
        assert_eq!(recency_from_date("pas-une-date", now), Recency::RecentUnknown);
    }

    #[test]
    fn boost_picks_best_high_value() {
        let signals = vec![sig("media_buzz", Recency::Hot), sig("funding", Recency::Warm), sig("hiring", Recency::Aging)];
        let (boost, r) = freshness_boost(&signals);
        assert!((boost - 0.10).abs() < f32::EPSILON);
        assert_eq!(r, Some(Recency::Warm));
    }

    #[test]
    fn boost_zero_without_high_value() {
        let signals = vec![sig("media_buzz", Recency::Hot), sig("partnership", Recency::Hot)];
        assert_eq!(freshness_boost(&signals), (0.0, None));
    }

    #[test]
    fn intent_cache_key_namespaced() {
        assert_eq!(intent_cache_key("acme.fr"), "intent:acme.fr");
    }

    #[test]
    fn queries_contain_company_and_axes() {
        let q = build_queries("Acme SAS");
        assert_eq!(q.len(), 2);
        assert!(q[0].contains("Acme SAS") && q[0].contains("levée de fonds"));
        assert!(q[1].contains("hellowork.com") && q[1].contains("welcometothejungle.com"));
    }
}
