//! Store SQL pour `leads_global` + `leads_global_org_seen`.
//!
//! API publique :
//!   - [`check_or_insert`] — consulter le cache avant un scrape
//!   - [`record_scrape`] — persister un nouveau scrape réussi
//!
//! Convention d'usage côté caller (`/v1/leads/extract` ou `neuro-worker`) :
//!
//! ```ignore
//! use neuro_api::dedup;
//!
//! let domain = dedup::normalize_domain(&url);
//! match dedup::check_or_insert(&pool, &domain, org_id, max_age_secs).await? {
//!     dedup::DedupHit::Fresh(payload) => {
//!         // Hit cache valide → on évite le scrape, on insère direct dans `leads`
//!         //   FROM leads_global.payload (avec from_cache=true sur la réponse)
//!     }
//!     dedup::DedupHit::Stale(_old_payload) | dedup::DedupHit::Miss => {
//!         // Miss ou cache trop vieux → on scrape, puis on appelle record_scrape()
//!         let fresh = scrape_domain(&url).await?;
//!         dedup::record_scrape(&pool, &domain, org_id, &fresh, url).await?;
//!     }
//! }
//! ```

use crate::dedup::hash_domain;
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde_json::Value as JsonValue;
use sqlx::PgPool;

/// Résultat d'un appel `check_or_insert`.
///
/// `Fresh` = cache hit récent (caller peut sauter le scrape).
/// `Stale` = cache hit mais trop vieux (caller doit re-scraper).
/// `Miss`  = jamais vu, caller doit scraper.
#[derive(Debug)]
pub enum DedupHit {
    /// Hit valide (cache récent dans le `max_age_secs` du caller).
    /// `payload` = LeadData JSONB du dernier scrape réussi.
    Fresh(DedupResult),
    /// Hit mais cache trop vieux. Le payload est fourni pour fallback éventuel
    /// (ex: si le re-scrape échoue, on retourne quand même l'ancien plutôt
    /// qu'une erreur). Le caller DOIT re-scraper et appeler `record_scrape`.
    Stale(DedupResult),
    /// Pas de hit. Le caller doit scraper de zéro.
    Miss,
}

/// Détails du hit cache pour observabilité côté caller.
#[derive(Debug, Clone)]
pub struct DedupResult {
    pub payload: JsonValue,
    pub source_url: String,
    pub first_seen_at: DateTime<Utc>,
    pub last_seen_at: DateTime<Utc>,
    pub hit_count: i32,
    pub distinct_orgs: i32,
}

/// Consulte `leads_global` pour ce domaine.
///
/// Effets de bord (atomique en 1 transaction) :
///   - Incrémente `hit_count` et `last_seen_at`
///   - Si l'`org_id` est nouveau pour ce domaine, incrémente `distinct_orgs`
///     ET insère dans `leads_global_org_seen`
///
/// `max_age_secs` permet au caller de définir sa propre fraîcheur. Si
/// `NOW() - last_seen_at > max_age_secs` OU si `refresh_after IS NOT NULL AND
/// NOW() > refresh_after`, on retourne `Stale`.
///
/// **Note** : on incrémente `hit_count`/`distinct_orgs` MÊME en cas de `Stale`,
/// car le caller a tout de même *demandé* ce domaine — c'est métrique de
/// demande, pas de cache-validity.
pub async fn check_or_insert(
    pool: &PgPool,
    normalized_domain: &str,
    organization_id: String,
    max_age_secs: i64,
) -> Result<DedupHit> {
    let domain_hash = hash_domain(normalized_domain);

    // Fetch + update atomique via WITH... RETURNING. Si pas de row → Miss.
    let row: Option<(JsonValue, String, DateTime<Utc>, DateTime<Utc>, i32, i32, Option<DateTime<Utc>>)> =
        sqlx::query_as(
            r#"
            UPDATE leads_global
            SET hit_count = hit_count + 1,
                last_seen_at = NOW()
            WHERE domain_hash = $1
            RETURNING payload, source_url, first_seen_at, last_seen_at, hit_count, distinct_orgs, refresh_after
            "#,
        )
        .bind(&domain_hash)
        .fetch_optional(pool)
        .await?;

    let (payload, source_url, first_seen_at, last_seen_at, hit_count, mut distinct_orgs, refresh_after) =
        match row {
            Some(r) => r,
            None => return Ok(DedupHit::Miss),
        };

    // Track (domain, org) → incrémente distinct_orgs si insert effectif (= nouvel org).
    let inserted: bool = sqlx::query_scalar(
        r#"
        INSERT INTO leads_global_org_seen (domain_hash, organization_id, first_seen_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (domain_hash, organization_id) DO NOTHING
        RETURNING true
        "#,
    )
    .bind(&domain_hash)
    .bind(organization_id)
    .fetch_optional(pool)
    .await?
    .unwrap_or(false);

    if inserted {
        sqlx::query("UPDATE leads_global SET distinct_orgs = distinct_orgs + 1 WHERE domain_hash = $1")
            .bind(&domain_hash)
            .execute(pool)
            .await?;
        distinct_orgs += 1;
    }

    let result = DedupResult {
        payload,
        source_url,
        first_seen_at,
        last_seen_at,
        hit_count,
        distinct_orgs,
    };

    // Staleness check.
    let now = Utc::now();
    let age_secs = (now - last_seen_at).num_seconds();
    let refresh_due = refresh_after.is_some_and(|r| now > r);

    if age_secs > max_age_secs || refresh_due {
        Ok(DedupHit::Stale(result))
    } else {
        Ok(DedupHit::Fresh(result))
    }
}

/// Persiste un nouveau scrape (ou met à jour si le domaine existe déjà).
///
/// À appeler par le caller APRÈS un scrape réussi, pour bénéficier au
/// prochain hit `check_or_insert`. Si le domaine existait déjà (`Stale`
/// ou pas), on UPDATE le payload + source_url + last_seen_at.
///
/// `refresh_after` est optionnel : NULL = pas d'expiration auto (le caller
/// décide via `max_age_secs` au prochain check). Sinon, force une date.
pub async fn record_scrape(
    pool: &PgPool,
    normalized_domain: &str,
    organization_id: String,
    payload: &JsonValue,
    source_url: &str,
    refresh_after: Option<DateTime<Utc>>,
) -> Result<()> {
    let domain_hash = hash_domain(normalized_domain);

    // UPSERT. Si la row existait déjà (cas Stale → re-scrape), on garde
    // first_seen_at + hit_count + distinct_orgs intacts et on update le reste.
    sqlx::query(
        r#"
        INSERT INTO leads_global (
            domain_hash, domain, payload, source_url,
            first_seen_at, last_seen_at, hit_count, distinct_orgs, refresh_after
        )
        VALUES ($1, $2, $3, $4, NOW(), NOW(), 1, 1, $5)
        ON CONFLICT (domain_hash) DO UPDATE SET
            payload       = EXCLUDED.payload,
            source_url    = EXCLUDED.source_url,
            last_seen_at  = NOW(),
            refresh_after = EXCLUDED.refresh_after
        "#,
    )
    .bind(&domain_hash)
    .bind(normalized_domain)
    .bind(payload)
    .bind(source_url)
    .bind(refresh_after)
    .execute(pool)
    .await?;

    // Track (domain, org) — ON CONFLICT DO NOTHING.
    sqlx::query(
        r#"
        INSERT INTO leads_global_org_seen (domain_hash, organization_id, first_seen_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (domain_hash, organization_id) DO NOTHING
        "#,
    )
    .bind(&domain_hash)
    .bind(organization_id)
    .execute(pool)
    .await?;

    Ok(())
}
