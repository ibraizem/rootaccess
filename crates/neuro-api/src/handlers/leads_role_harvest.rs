//! Chasse de décideurs par rôle (V2) : recherche `"<rôle>" "<entreprise>"`,
//! extraction LLM (nom, titre) depuis les snippets PUBLICS (pas de visite
//! linkedin.com), → DecisionMaker pour le cluster C (email inféré+vérifié).

use crate::models::AppState;
use crate::scoring::DecisionMaker;
use neuro_lib::web_search::SearchQuery;
use std::sync::Arc;
use tracing::warn;

const ROLEHARVEST_TTL_SECS: usize = 30 * 24 * 3600;

fn roleharvest_cache_key(domain: &str, role: &str) -> String {
    format!("roleharvest:{}:{}", domain, role.to_lowercase())
}

fn build_query(company: &str, role: &str) -> String {
    format!("\"{}\" \"{}\"", role, company)
}

/// Récupère les personnes d'un rôle donné chez `company` (caché 30j). Best-effort.
pub async fn harvest_people_by_role(
    state: &Arc<AppState>,
    company: &str,
    domain: &str,
    role: &str,
) -> Vec<DecisionMaker> {
    let key = roleharvest_cache_key(domain, role);
    {
        use redis::AsyncCommands;
        let mut conn = state.redis_conn.clone();
        if let Some(raw) = conn.get::<_, Option<String>>(&key).await.ok().flatten() {
            if let Ok(v) = serde_json::from_str::<Vec<DecisionMaker>>(&raw) {
                return v;
            }
        }
    }
    let sq = SearchQuery {
        query: build_query(company, role),
        location: None,
        count: 8,
        time_range: None,
        language: Some("fr".to_string()),
    };
    let mut snippets = String::new();
    if let Ok(results) = state.search_client.search(&sq, Some(state.search_route_memory.as_ref() as &dyn crate::search_engines::SearchRouteMemory)).await {
        for r in results.into_iter().take(8) {
            snippets.push_str(&format!("{} | {} | {}\n", r.title, r.description, r.url));
        }
    }
    if snippets.trim().is_empty() {
        return Vec::new();
    }

    let hits = crate::scoring::classify_people_snippets(state, company, role, &snippets).await;
    let dms: Vec<DecisionMaker> = hits
        .into_iter()
        .map(|p| DecisionMaker {
            name: p.name,
            role: if p.title.trim().is_empty() {
                role.to_string()
            } else {
                p.title
            },
            linkedin_url: None,
            email_guess: None,
        })
        .collect();

    if let Ok(json) = serde_json::to_string(&dms) {
        let mut conn = state.redis_conn.clone();
        let res: Result<(), redis::RedisError> = redis::cmd("SETEX")
            .arg(&key)
            .arg(ROLEHARVEST_TTL_SECS)
            .arg(json)
            .query_async(&mut conn)
            .await;
        if let Err(e) = res {
            warn!("roleharvest: SETEX KO ({}): {}", key, e);
        }
    }
    dms
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn key_and_query() {
        assert_eq!(
            roleharvest_cache_key("acme.fr", "Directeur Technique"),
            "roleharvest:acme.fr:directeur technique"
        );
        let q = build_query("Carrefour Lyon", "directeur technique");
        assert!(q.contains("Carrefour Lyon") && q.contains("directeur technique"));
    }
}
