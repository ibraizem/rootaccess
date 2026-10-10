//! Re-export du module `dedup` partagé depuis `neuro-lib`.
//!
//! Le contenu réel vit dans `crates/neuro-lib/src/dedup/` pour être utilisable
//! aussi par `neuro-worker` (binaire séparé qui ne peut pas dépendre de
//! `neuro-api`). Tous les `crate::dedup::*` existants continuent de marcher.

pub use neuro_lib::dedup::*;

/// Clé dedup étendue avec hash du `score_context` quand il est non vide.
///
/// Sans cela, deux callers avec des ICP différents (`target_industry`,
/// `target_size`) partageraient le même cache cross-org et recevraient des
/// `industry_fit_score` / `size_fit_score` calculés pour un AUTRE contexte.
///
/// Ajouter le hash dans la clé isole les caches par ICP : un ICP différent =
/// cache miss = re-scrape + re-scoring frais. Si `ctx` est `None` ou que
/// tous ses champs sont `None`, la clé reste le domain normalisé seul
/// (compatibilité comportement legacy).
pub fn key_with_context(
    normalized_domain: &str,
    ctx: Option<&crate::scoring::ScoreContext>,
) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let Some(ctx) = ctx else {
        return normalized_domain.to_string();
    };
    if ctx.target_industry.is_none() && ctx.target_size.is_none() {
        return normalized_domain.to_string();
    }
    let canonical = format!(
        "industry={}|size={}",
        ctx.target_industry.as_deref().unwrap_or(""),
        ctx.target_size.as_deref().unwrap_or(""),
    );
    let mut h = DefaultHasher::new();
    canonical.hash(&mut h);
    format!("{}#ctx:{:016x}", normalized_domain, h.finish())
}
