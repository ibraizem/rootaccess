//! Génération de clés de cache déterministes
//!
//! Ce module fournit des fonctions pour générer des clés de cache uniques et
//! déterministes basées sur les paramètres de requête.

use crate::models::SearchRequest;
use sha2::{Digest, Sha256};

/// Génère une clé de cache unique pour une requête de recherche
///
/// Utilise SHA256 pour garantir:
/// - Déterminisme: même requête = même clé
/// - Collision-safe: différentes requêtes = clés différentes
/// - Compactness: clé courte
///
/// La clé inclut **tous** les paramètres qui influent sur la réponse retournée,
/// y compris les flags (rerank, mode, expand, denoise, cluster) et les filtres
/// dates (published_after / published_before). Deux requêtes avec le même
/// `query` mais des flags différents produisent des clés différentes — évite
/// qu'un user reçoive un cache "stale" (ex : appel rerank=false puis
/// rerank=true retournant les résultats non rerangés).
///
/// # Arguments
/// * `req` - Requête de recherche
///
/// # Retourne
/// Clé de cache format "search:{hash_hex}"
pub fn search_cache_key(req: &SearchRequest) -> String {
    let mut hasher = Sha256::new();

    // Hasher les paramètres "identifiants" de la requête.
    hasher.update(req.query.as_bytes());
    hasher.update(b"|");
    hasher.update(req.search_type.as_bytes());
    hasher.update(b"|");
    hasher.update(req.country.as_bytes());
    hasher.update(b"|");
    hasher.update(req.page.to_string().as_bytes());
    hasher.update(b"|");
    hasher.update(req.limit.to_string().as_bytes());
    hasher.update(b"|");

    // Filtres optionnels — chaque champ avec son préfixe pour distinguer
    // "absent" de "présent avec valeur vide".
    hash_opt(&mut hasher, b"freshness=", req.freshness.as_deref());
    hash_opt(&mut hasher, b"lang=", req.lang.as_deref());
    hash_opt(&mut hasher, b"domains=", req.domains.as_deref());
    hash_opt(&mut hasher, b"after=", req.published_after.as_deref());
    hash_opt(&mut hasher, b"before=", req.published_before.as_deref());
    hash_opt(&mut hasher, b"mode=", req.mode.as_deref());

    // Flags booléens — None et Some(false) sont équivalents côté pipeline
    // mais on les hash distinctement pour rester déterministe sur des Some
    // explicites.
    hash_bool(&mut hasher, b"rerank=", req.rerank);
    hash_bool(&mut hasher, b"expand=", req.expand);
    hash_bool(&mut hasher, b"denoise=", req.denoise);
    hash_bool(&mut hasher, b"cluster=", req.cluster);

    let hash = hasher.finalize();
    format!("search:{:x}", hash)
}

fn hash_opt(hasher: &mut Sha256, label: &[u8], value: Option<&str>) {
    hasher.update(label);
    match value {
        Some(v) => {
            hasher.update(b"S:");
            hasher.update(v.as_bytes());
        }
        None => hasher.update(b"N"),
    }
    hasher.update(b"|");
}

fn hash_bool(hasher: &mut Sha256, label: &[u8], value: Option<bool>) {
    hasher.update(label);
    match value {
        Some(true) => hasher.update(b"1"),
        Some(false) => hasher.update(b"0"),
        None => hasher.update(b"N"),
    }
    hasher.update(b"|");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_deterministic_key() {
        let req1 = SearchRequest {
            query: "rust".to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        };

        let req2 = SearchRequest {
            query: "rust".to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        };

        let key1 = search_cache_key(&req1);
        let key2 = search_cache_key(&req2);
        assert_eq!(key1, key2);
    }

    #[test]
    fn test_different_query_different_key() {
        let req1 = SearchRequest {
            query: "rust".to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        };

        let req2 = SearchRequest {
            query: "python".to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        };

        let key1 = search_cache_key(&req1);
        let key2 = search_cache_key(&req2);
        assert_ne!(key1, key2);
    }

    #[test]
    fn test_key_format() {
        let req = SearchRequest {
            query: "test".to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        };

        let key = search_cache_key(&req);
        assert!(key.starts_with("search:"));
    }

    fn base_req(query: &str) -> SearchRequest {
        SearchRequest {
            query: query.to_string(),
            search_type: "general".to_string(),
            country: "us".to_string(),
            freshness: None,
            lang: None,
            domains: None,
            published_after: None,
            published_before: None,
            page: 1,
            limit: 10,
            ..Default::default()
        }
    }

    #[test]
    fn rerank_flag_changes_key() {
        let mut req_false = base_req("rust");
        req_false.rerank = Some(false);
        let mut req_true = base_req("rust");
        req_true.rerank = Some(true);
        assert_ne!(
            search_cache_key(&req_false),
            search_cache_key(&req_true),
            "rerank=false et rerank=true ne doivent PAS partager la même clé \
             — sinon un user qui upgrade vers pro reçoit du cache stale."
        );
    }

    #[test]
    fn mode_pro_changes_key() {
        let mut std = base_req("rust");
        std.mode = Some("standard".to_string());
        let mut pro = base_req("rust");
        pro.mode = Some("pro".to_string());
        assert_ne!(
            search_cache_key(&std),
            search_cache_key(&pro),
            "mode=standard et mode=pro doivent produire des clés différentes."
        );
    }

    #[test]
    fn published_filters_change_key() {
        let mut early = base_req("rust");
        early.published_after = Some("2024-01-01".to_string());
        let mut late = base_req("rust");
        late.published_after = Some("2026-01-01".to_string());
        assert_ne!(
            search_cache_key(&early),
            search_cache_key(&late),
            "published_after distinct doit invalider le cache."
        );

        let mut with_before = base_req("rust");
        with_before.published_before = Some("2025-12-31".to_string());
        assert_ne!(
            search_cache_key(&base_req("rust")),
            search_cache_key(&with_before),
            "published_before doit influencer la clé."
        );
    }

    #[test]
    fn expand_denoise_cluster_flags_change_key() {
        let cases: &[(&str, fn(&mut SearchRequest))] = &[
            ("expand", |r| r.expand = Some(true)),
            ("denoise", |r| r.denoise = Some(true)),
            ("cluster", |r| r.cluster = Some(true)),
        ];
        for (label, mutate) in cases {
            let base = base_req("rust");
            let mut variant = base_req("rust");
            mutate(&mut variant);
            assert_ne!(
                search_cache_key(&base),
                search_cache_key(&variant),
                "flag {label} doit changer la clé de cache."
            );
        }
    }

    #[test]
    fn none_vs_some_false_are_distinct_for_flags() {
        // Important pour distinguer "user n'a pas envoyé le flag" (None,
        // default backend décide) vs "user a explicitement passé false".
        let none = base_req("rust");
        let mut false_explicit = base_req("rust");
        false_explicit.rerank = Some(false);
        assert_ne!(
            search_cache_key(&none),
            search_cache_key(&false_explicit),
        );
    }
}
