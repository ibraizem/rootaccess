//! Module de traitement des tâches pour le worker Neuro Leads avec Redis Streams
//!
//! Ce module contient le processeur de tâches principal qui gère les recherches
//! de leads, le scraping web et l'extraction de données. Les leads sont
//! persistés en Postgres (table `leads`) — la recherche se fait via SQL +
//! tsvector si nécessaire (cf. handlers/corpus.rs pour le pattern).
//! Implémentation complète avec Redis Streams pour durabilité garantie.

use anyhow::{Context, Result};
use chrono::Utc;
// meilisearch_sdk supprimé — voir docstring du module.
use neuro_lib::web_search::{DdgHtmlClient, SearchQuery};
use crate::pilot_scraper::scrape_multiple_with_pilot;
use neuro_models::entities::Lead;
use redis::aio::MultiplexedConnection;
use redis::streams::{StreamReadOptions, StreamReadReply};
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;
use std::collections::HashMap;
use tracing::{error, info, warn, debug};
use uuid::Uuid;

use crate::config::WorkerConfig;
use crate::pipeline::LeadExtractor;

/// Processeur principal des tâches de recherche
///
/// Ce struct gère le traitement complet des tâches de recherche :
/// recherche web, scraping, extraction de leads, indexation et gestion des erreurs.
pub struct JobProcessor {
    /// Pool de connexions PostgreSQL
    db_pool: PgPool,
    /// Connexion Redis multiplexée
    redis_conn: MultiplexedConnection,
    /// Client pour le moteur de recherche externe
    /// Tier 1 search côté worker : DDG-html direct. Le tier ra-pilot V8
    /// est uniquement côté neuro-api pour l'instant (cf. PR 3 du refactor
    /// ScrapePipeline qui fusionnera le V8 actor pour l'exposer ici aussi).
    search_client: DdgHtmlClient,
    /// Extracteur de données de leads
    extractor: LeadExtractor,
    /// Configuration du worker
    config: WorkerConfig,
}

/// Représentation d'une tâche de recherche sérialisable
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SearchJob {
    /// Type de tâche (pour extensibilité future)
    #[serde(rename = "type")]
    pub job_type: String,
    /// ID unique de la recherche
    pub search_id: Uuid,
    /// ID de l'organisation propriétaire
    pub organization_id: String,
    /// Terme de recherche principal
    pub query: String,
    /// Ville de recherche (optionnel)
    pub city: Option<String>,
    /// Activité spécifique (optionnel)
    pub activity: Option<String>,
    /// Nombre maximum de leads à extraire
    pub max_leads: i32,
    /// Numéro de la tentative actuelle
    #[serde(default = "default_attempt")]
    pub attempt: u32,
    /// Nombre maximum de tentatives
    #[serde(default = "default_max_attempts")]
    pub max_attempts: u32,
    /// ID du job parent `leads_jobs.id` si la tâche provient de `POST /v1/leads/jobs`.
    /// `None` pour les jobs historiques publiés directement dans la table `searches`.
    #[serde(default)]
    pub leads_job_id: Option<Uuid>,
    /// Index de la query dans le tableau `leads_jobs.queries[]` (pour patch JSONB).
    #[serde(default)]
    pub leads_job_query_index: Option<i32>,
    /// Version de l'API (v2 = premium)
    pub api_version: Option<String>,
    /// ICP optionnel propagé depuis `POST /v2/leads/jobs`. Réinjecté tel quel
    /// dans `leads.data.score_context` pour que le `leads_export_sweeper`
    /// (branche premium) oriente le scoring. Parité avec `/v2/leads/extract`.
    #[serde(default)]
    pub score_context: Option<serde_json::Value>,
    /// Rôles cibles propagés depuis `POST /v2/leads/jobs` (cap 3 côté sweeper).
    /// Réinjectés dans `leads.data.target_roles` pour le harvest par rôle async.
    #[serde(default)]
    pub target_roles: Option<serde_json::Value>,
}

/// Message d'un item de job Solar batch (POST /v1/solar/jobs).
///
/// Publié par neuro-api sur le stream `neuro:solar:estimate` (un message par
/// item). Le worker le parse, appelle `neuro_lib::solar::estimate(...)`, puis
/// patche `solar_jobs` (compteurs + results[item_index] + status final).
#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct SolarJob {
    /// ID du job parent `solar_jobs.id`.
    pub solar_job_id: Uuid,
    /// Index de l'item dans `solar_jobs.items[]` (pour patch JSONB results[]).
    pub item_index: i32,
    /// Organisation propriétaire (scope billing/ownership).
    #[serde(default)]
    pub organization_id: Option<String>,
    /// Identifiant côté appelant, repris tel quel dans le résultat.
    pub lead_id: String,
    #[serde(default)]
    pub lat: Option<f64>,
    #[serde(default)]
    pub lon: Option<f64>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub surface_m2: Option<f64>,
    #[serde(default)]
    pub peak_kwc: Option<f64>,
    /// Hypothèses économiques (CAPEX, tarifs OA, TVA, ...).
    pub assumptions: neuro_lib::solar::economics::Assumptions,
}

/// Valeur par défaut pour la première tentative
fn default_attempt() -> u32 {
    1
}

/// Valeur par défaut pour le nombre maximum de tentatives
fn default_max_attempts() -> u32 {
    3
}

impl JobProcessor {
    /// Crée un nouveau processeur de tâches avec Redis Streams
    ///
    /// Initialise toutes les connexions nécessaires et configure
    /// le consumer group Redis Streams pour traitement durable.
    ///
    /// # Arguments
    /// * `config` - Configuration du worker
    ///
    /// # Erreurs
    /// Retourne une erreur si la connexion à la base de données échoue
    pub async fn new(config: WorkerConfig) -> Result<Self> {
        let db_pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(10)
            .connect(&config.database_url)
            .await
            .context("Failed to connect to database")?;

        let redis_client = redis::Client::open(config.redis_url.clone())?;
        let redis_conn = redis_client.get_multiplexed_async_connection().await?;

        // Initialise le consumer group Redis Streams
        Self::initialize_redis_streams(&redis_conn, &config).await?;

        // DDG-html direct (plus de dep Docker Websurfx). Cf. CLAUDE.md
        // section "Refactor planifié — ScrapePipeline unifié".
        let search_client = DdgHtmlClient::new()
            .map_err(|e| anyhow::anyhow!("DdgHtmlClient init: {e}"))?;
        let extractor = LeadExtractor::new();

        Ok(Self {
            db_pool,
            redis_conn,
            search_client,
            extractor,
            config,
        })
    }

    /// Initialise les streams et consumer groups Redis
    ///
    /// Crée le stream principal et le consumer group s'ils n'existent pas.
    /// Configure également le stream de dead letter.
    ///
    /// # Arguments
    /// * `conn` - Connexion Redis
    /// * `config` - Configuration du worker
    async fn initialize_redis_streams(conn: &MultiplexedConnection, config: &WorkerConfig) -> Result<()> {
        let mut conn = conn.clone();

        // Crée le consumer group pour le stream principal (ignore si existe déjà)
        let result: Result<(), redis::RedisError> = redis::cmd("XGROUP")
            .arg("CREATE")
            .arg(&config.search_stream_name)
            .arg(&config.consumer_group_name)
            .arg("$")
            .arg("MKSTREAM")
            .query_async::<()>(&mut conn)
            .await;

        match result {
            Ok(_) => info!("Created consumer group '{}' for stream '{}'",
                          config.consumer_group_name, config.search_stream_name),
            Err(e) => {
                if e.to_string().contains("BUSYGROUP") {
                    debug!("Consumer group '{}' already exists", config.consumer_group_name);
                } else {
                    return Err(anyhow::anyhow!("Failed to create consumer group: {}", e));
                }
            }
        }

        // Crée le stream de dead letter si nécessaire
        let _: Result<(), redis::RedisError> = redis::cmd("XGROUP")
            .arg("CREATE")
            .arg(&config.dead_letter_stream_name)
            .arg(&config.consumer_group_name)
            .arg("$")
            .arg("MKSTREAM")
            .query_async::<()>(&mut conn)
            .await;

        // Consumer group pour le stream Solar batch (`neuro:solar:estimate`).
        let solar_res: Result<(), redis::RedisError> = redis::cmd("XGROUP")
            .arg("CREATE")
            .arg(&config.solar_stream_name)
            .arg(&config.solar_consumer_group)
            .arg("$")
            .arg("MKSTREAM")
            .query_async::<()>(&mut conn)
            .await;
        match solar_res {
            Ok(_) => info!(
                "Created consumer group '{}' for stream '{}'",
                config.solar_consumer_group, config.solar_stream_name
            ),
            Err(e) => {
                if e.to_string().contains("BUSYGROUP") {
                    debug!("Consumer group '{}' already exists", config.solar_consumer_group);
                } else {
                    return Err(anyhow::anyhow!("Failed to create solar consumer group: {}", e));
                }
            }
        }

        info!("Redis Streams initialized successfully");
        Ok(())
    }

    /// Traite la prochaine tâche disponible depuis Redis Streams
    ///
    /// Lit les messages depuis le consumer group, les traite, puis les acknowledge.
    /// Gère automatiquement les retries et la dead letter queue.
    ///
    /// # Erreurs
    /// Retourne une erreur en cas de problème de parsing ou de traitement critique
    pub async fn process_next_job(&self) -> Result<()> {
        let mut conn = self.redis_conn.clone();

        // Lit les messages depuis le stream avec XREADGROUP
        let options = StreamReadOptions::default()
            .group(&self.config.consumer_group_name, &self.config.consumer_name)
            .count(self.config.max_messages_per_batch)
            .block((self.config.stream_read_timeout_secs * 1000) as usize);

        let result: StreamReadReply = conn
            .xread_options(&[&self.config.search_stream_name], &[">"], &options)
            .await?;

        if result.keys.is_empty() {
            debug!("No messages available in stream");
            return Ok(());
        }

        let stream_key = &result.keys[0];
        if stream_key.ids.is_empty() {
            debug!("No message IDs in stream");
            return Ok(());
        }

        // Traite chaque message
        for message_id in &stream_key.ids {
            let message_id_str = message_id.id.clone();

            // Parse le job depuis les données du message
            let job_data = message_id
                .map
                .get("data")
                .and_then(|v| redis::from_redis_value::<String>(v).ok())
                .ok_or_else(|| anyhow::anyhow!("Invalid message format: missing 'data' field"))?;

            let job: SearchJob = serde_json::from_str(&job_data)
                .context("Failed to parse job JSON")?;

            info!("Processing job {} from stream (ID: {})", job.search_id, message_id_str);

            match self.process_search_job(&job).await {
                Ok(_) => {
                    info!("Job {} completed successfully", job.search_id);

                    // Acknowledge le message traité avec succès
                    let _: () = conn
                        .xack(&self.config.search_stream_name, &self.config.consumer_group_name, &[&message_id_str])
                        .await?;

                    debug!("Acknowledged message {}", message_id_str);
                }
                Err(e) => {
                    error!("Job {} failed: {}", job.search_id, e);
                    self.handle_job_failure_redis(&mut conn, job, e, &message_id_str).await?;
                }
            }
        }

        Ok(())
    }

    /// Traite la prochaine tâche Solar batch depuis le stream `neuro:solar:estimate`.
    ///
    /// Boucle XREADGROUP > BLOCK sur le stream solar dédié (consumer group
    /// `solar_consumer_group`). Pour chaque message : parse → estimate →
    /// patch `solar_jobs` → XACK. Miroir de `process_next_job` (leads).
    pub async fn process_next_solar_job(&self) -> Result<()> {
        let mut conn = self.redis_conn.clone();

        let options = StreamReadOptions::default()
            .group(&self.config.solar_consumer_group, &self.config.consumer_name)
            .count(self.config.max_messages_per_batch)
            .block((self.config.stream_read_timeout_secs * 1000) as usize);

        let result: StreamReadReply = conn
            .xread_options(&[&self.config.solar_stream_name], &[">"], &options)
            .await?;

        if result.keys.is_empty() {
            return Ok(());
        }
        let stream_key = &result.keys[0];
        if stream_key.ids.is_empty() {
            return Ok(());
        }

        for message_id in &stream_key.ids {
            let message_id_str = message_id.id.clone();

            let job_data = message_id
                .map
                .get("data")
                .and_then(|v| redis::from_redis_value::<String>(v).ok())
                .ok_or_else(|| anyhow::anyhow!("Invalid solar message: missing 'data' field"))?;

            let job: SolarJob = match serde_json::from_str(&job_data) {
                Ok(j) => j,
                Err(e) => {
                    // Message non parsable : on l'ACK pour ne pas boucler
                    // indéfiniment dessus (poison message).
                    error!("solar: failed to parse job JSON ({}), acking poison message", e);
                    let _: () = conn
                        .xack(
                            &self.config.solar_stream_name,
                            &self.config.solar_consumer_group,
                            &[&message_id_str],
                        )
                        .await?;
                    continue;
                }
            };

            info!(
                "Processing solar job {} item {} (msg {})",
                job.solar_job_id, job.item_index, message_id_str
            );

            // `process_solar_job` est volontairement infaillible côté flux : une
            // erreur d'estimation est écrite comme item result `failed` et le
            // message est ACK (pas de retry — l'estimation déterministe ne
            // bénéficierait pas d'un re-essai).
            if let Err(e) = self.process_solar_job(&job).await {
                error!("solar job {} item {} DB patch failed: {}", job.solar_job_id, job.item_index, e);
            }

            let _: () = conn
                .xack(
                    &self.config.solar_stream_name,
                    &self.config.solar_consumer_group,
                    &[&message_id_str],
                )
                .await?;
        }

        Ok(())
    }

    /// Exécute l'estimation solaire d'un item et patche `solar_jobs`.
    ///
    /// Miroir de `process_search_job` côté leads : `completed + 1`,
    /// `jsonb_set(results, [item_index], <SolarJobItemResult>)`, status final
    /// `completed` quand `completed >= total`. Une erreur d'estimation est
    /// écrite comme item result `status:"failed"` (pas une erreur Rust).
    async fn process_solar_job(&self, job: &SolarJob) -> Result<()> {
        // Construit `SolarInput` via deserialize JSON pour bénéficier des
        // `#[serde(default = ...)]` de neuro-lib (tilt/azimuth/system_loss_pct/
        // exploitable_factor/kwc_per_m2/grid_factor) sans dupliquer les
        // constantes (qui sont privées au crate neuro-lib).
        let input: neuro_lib::solar::SolarInput = serde_json::from_value(json!({
            "lat": job.lat,
            "lon": job.lon,
            "address": job.address,
            "peak_kwc": job.peak_kwc,
            "surface_m2": job.surface_m2,
        }))
        .context("solar: build SolarInput from job fields")?;

        // Item result : succès → estimate, échec → error. Sérialisé en JSONB
        // et inséré à results[item_index].
        let item_result = match neuro_lib::solar::estimate(input, &job.assumptions).await {
            Ok(est) => json!({
                "lead_id": job.lead_id,
                "status": "completed",
                "estimate": est,
            }),
            Err(e) => {
                warn!("solar estimate failed lead_id={}: {}", job.lead_id, e);
                json!({
                    "lead_id": job.lead_id,
                    "status": "failed",
                    "error": e.to_string(),
                })
            }
        };

        let path = format!("{{{}}}", job.item_index);
        let patched = sqlx::query(
            r#"
            UPDATE solar_jobs
            SET completed  = completed + 1,
                results    = jsonb_set(results, $1::text[], $2::jsonb, true),
                updated_at = now()
            WHERE id = $3
            "#,
        )
        .bind(&path)
        .bind(&item_result)
        .bind(job.solar_job_id)
        .execute(&self.db_pool)
        .await;
        if let Err(e) = patched {
            return Err(anyhow::anyhow!("solar_jobs patch results[{}]: {}", job.item_index, e));
        }

        // Marque le job completed quand tous les items sont traités.
        let _ = sqlx::query(
            r#"
            UPDATE solar_jobs
            SET status     = 'completed',
                updated_at = now()
            WHERE id = $1
              AND status IN ('pending', 'running')
              AND completed >= total
            "#,
        )
        .bind(job.solar_job_id)
        .execute(&self.db_pool)
        .await;

        Ok(())
    }

    /// Traite une tâche de recherche spécifique
    ///
    /// Pipeline complet :
    /// 1. Recherche web via websurfx
    /// 2. Scraping des pages trouvées
    /// 3. Extraction des données de leads
    /// 4. Sauvegarde en base et indexation MeiliSearch
    /// 5. Publication vers la file d'analyse LLM
    ///
    /// # Arguments
    /// * `job` - La tâche de recherche à traiter
    ///
    /// # Erreurs
    /// Retourne une erreur en cas d'échec de recherche, scraping ou sauvegarde
    async fn process_search_job(&self, job: &SearchJob) -> Result<()> {
        sqlx::query(
            "UPDATE searches SET status = 'processing' WHERE id = $1"
        )
        .bind(job.search_id)
        .execute(&self.db_pool)
        .await?;

        let search_query = SearchQuery {
            query: job.query.clone(),
            location: job.city.clone(),
            count: job.max_leads as u8,
            language: Some("fr".to_string()),
            time_range: Some("None".to_string()),
        };

        let search_results = match self.search_client.search(&search_query).await {
            Ok(results) => results,
            Err(e) => {
                return Err(anyhow::anyhow!("Search failed: {}", e));
            }
        };

        info!(
            "Found {} search results for job {}",
            search_results.len(),
            job.search_id
        );

        let urls: Vec<String> = search_results
            .iter()
            .map(|r| r.url.clone())
            .collect();

        // Dedup cross-org : avant de scrape, on consulte `leads_global` pour
        // chaque domaine. Si un autre org l'a déjà scrapé récemment (TTL 7j),
        // on évite le coût scrape + on réutilise la payload cachée. Réduit
        // la charge infra ET pose les bases pour une facturation honnête
        // (sweeper futur pourra marquer ces leads comme "from_cache" et
        // facturer 50%).
        const DEDUP_MAX_AGE_SECS: i64 = 7 * 24 * 3600;
        let mut urls_to_scrape: Vec<String> = Vec::new();
        let mut cached_leads: Vec<(String, serde_json::Value)> = Vec::new();
        for url in &urls {
            let normalized = neuro_lib::dedup::normalize_domain(url);
            match neuro_lib::dedup::check_or_insert(
                &self.db_pool,
                &normalized,
                job.organization_id.clone(),
                DEDUP_MAX_AGE_SECS,
            ).await {
                Ok(neuro_lib::dedup::DedupHit::Fresh(hit)) => {
                    info!("worker: cache HIT {} (hits={}, distinct_orgs={})",
                          normalized, hit.hit_count, hit.distinct_orgs);
                    cached_leads.push((url.clone(), hit.payload));
                }
                _ => urls_to_scrape.push(url.clone()),
            }
        }

        // ─── BFS discovery contact-likely (depth=1) ────────────────────────
        // Pour chaque homepage corporate, on lance un mini-BFS spider qui
        // découvre les pages `/contact`, `/about`, `/team`, `/equipe`,
        // `/mentions-legales` etc. Le `LeadExtractor` aura alors accès à
        // toutes les pages où les emails / téléphones / SIRET sont stockés
        // (souvent absents de la homepage).
        //
        // Cf. CLAUDE.md "Refactor planifié — ScrapePipeline unifié", PR 4.
        // Ferme la dernière asymétrie sync/async : `/v1/leads/extract`
        // (côté api) faisait déjà du ranking + fetch contact-likely via
        // BGE-m3 ; le worker se contentait de la homepage seule.
        let bfs_opts = neuro_lib::scrape_pipeline::BfsOptions::contact_discovery();
        let mut discovered_internal: Vec<String> = Vec::new();
        for homepage_url in &urls_to_scrape {
            let pages = neuro_lib::scrape_pipeline::bfs::discover(
                homepage_url,
                bfs_opts.clone(),
            )
            .await;
            // On garde les URLs (pas le HTML — tier 1 webclaw du
            // `scrape_multiple_with_pilot` ci-dessous re-fetchera avec
            // TLS-fingerprint Chrome + cascade tier 2 V8 si SPA).
            // Skip la homepage elle-même (déjà dans urls_to_scrape).
            for page in pages {
                if page.url != *homepage_url
                    && page.url.trim_end_matches('/')
                        != homepage_url.trim_end_matches('/')
                {
                    discovered_internal.push(page.url);
                }
            }
        }
        if !discovered_internal.is_empty() {
            info!(
                "BFS discovery : {} pages internes contact-likely ajoutées",
                discovered_internal.len()
            );
            urls_to_scrape.extend(discovered_internal);
        }

        // ra-pilot (browser-in-Rust avec V8 JS + TLS-fingerprint Chromium)
        // remplace l'ancien SmartScraper qui ne rendait pas le JS.
        let scraped_pages = scrape_multiple_with_pilot(urls_to_scrape).await;

        info!(
            "Scraped {} pages (+ {} from cache) for job {}",
            scraped_pages.len(),
            cached_leads.len(),
            job.search_id
        );

        let mut leads_found = 0;

        // D'abord, persiste les leads issus du cache cross-org (pas de scrape,
        // juste un nouveau INSERT scoped par l'organisation_id du job courant).
        for (cached_url, cached_payload) in cached_leads {
            // Le payload caché provient d'un scrape antérieur (potentiellement
            // d'une autre org / d'une autre tier). On réaligne la tier + l'ICP
            // sur le job courant : un job v2 qui paie le premium doit obtenir
            // l'enrichissement premium même sur un cache hit. Le sweeper lit
            // ces champs depuis `leads.data`.
            let mut cached_payload = cached_payload;
            if let serde_json::Value::Object(map) = &mut cached_payload {
                let api_version = job.api_version.as_deref().unwrap_or("v1");
                map.insert(
                    "api_version".to_string(),
                    serde_json::Value::String(api_version.to_string()),
                );
                if let Some(ctx) = &job.score_context {
                    map.insert("score_context".to_string(), ctx.clone());
                }
                if let Some(roles) = &job.target_roles {
                    map.insert("target_roles".to_string(), roles.clone());
                }
            }
            let lead_id = Uuid::new_v4();
            let _ = sqlx::query(
                r#"
                INSERT INTO leads (id, organization_id, search_id, leads_job_id, source_url, data, status, created_at, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, 'new', NOW(), NOW())
                "#,
            )
            .bind(lead_id)
            .bind(job.organization_id.clone())
            .bind(job.search_id)
            .bind(job.leads_job_id)
            .bind(&cached_url)
            .bind(&cached_payload)
            .execute(&self.db_pool)
            .await;
            leads_found += 1;

            // Push vers Allax CRM (webhook fire-and-forget, no-op si
            // ALLAX_CRM_WEBHOOK_URL non set côté env). Le payload caché contient
            // déjà le LeadExtractData complet — on le repush tel quel.
            neuro_lib::crm_webhook::spawn_push(
                job.organization_id.clone(),
                job.leads_job_id.map(|u| u.to_string()),
                vec![cached_payload.clone()],
            );
        }

        for page in scraped_pages {
            let lead_data = match self.extractor.extract(&page.html, &page.text).await {
                Ok(data) => data,
                Err(e) => {
                    warn!("Extraction failed for {}: {}", page.url, e);
                    continue;
                }
            };

            let mut lead_json = serde_json::to_value(&lead_data)?;
            // Marque la tier (v1|v2) dans le payload persisté. Permet au
            // `leads_export_sweeper` d'appliquer le bon niveau d'enrichissement
            // (V1 = scoring light, V2 = full + DMs + dorking) sans avoir besoin
            // de remonter à `leads_jobs.api_version`. Source de vérité = la
            // requête originale ; le worker ne fait que la propager.
            if let serde_json::Value::Object(map) = &mut lead_json {
                let api_version = job.api_version.as_deref().unwrap_or("v1");
                map.insert(
                    "api_version".to_string(),
                    serde_json::Value::String(api_version.to_string()),
                );
                // ICP + rôles cibles : intent au niveau job, réinjecté dans
                // chaque lead pour que le `leads_export_sweeper` (premium) les
                // lise depuis `leads.data`. Parité async avec /v2/leads/extract.
                if let Some(ctx) = &job.score_context {
                    map.insert("score_context".to_string(), ctx.clone());
                }
                if let Some(roles) = &job.target_roles {
                    map.insert("target_roles".to_string(), roles.clone());
                }
            }

            // Cache cross-org : enregistre ce scrape pour bénéficier aux
            // futurs hits depuis d'autres orgs (ou la même org plus tard).
            let normalized = neuro_lib::dedup::normalize_domain(&page.url);
            let _ = neuro_lib::dedup::record_scrape(
                &self.db_pool,
                &normalized,
                job.organization_id.clone(),
                &lead_json,
                &page.url,
                None,
            ).await;

            let lead_id = Uuid::new_v4();
            let lead = Lead {
                id: lead_id,
                organization_id: job.organization_id.clone(),
                search_id: job.search_id,
                source_url: page.url.clone(),
                data: lead_json.clone(),
                status: neuro_models::entities::LeadStatus::New,
                created_at: Utc::now(),
                updated_at: Utc::now(),
            };

            // INSERT lead avec `leads_job_id` propagé depuis le SearchJob — fix
            // du bug majeur où le sweeper export et le drill `/v1/leads/jobs/:id/leads`
            // ne retrouvaient pas les leads du job (car ils cherchaient via
            // `search_id` qui était un UUID random distinct par sub-query).
            sqlx::query(
                r#"
                INSERT INTO leads (id, organization_id, search_id, leads_job_id, source_url, data, status, created_at, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, 'new', NOW(), NOW())
                "#,
            )
            .bind(lead.id)
            .bind(lead.organization_id.clone())
            .bind(lead.search_id)
            .bind(job.leads_job_id) // Some(uuid) ou None si SearchJob legacy
            .bind(&lead.source_url)
            .bind(&lead.data)
            .execute(&self.db_pool)
            .await?;

            // Push vers Allax CRM (webhook fire-and-forget). Inclut `api_version`
            // dans le payload (cf. plus haut) — le CRM peut tracker la tier.
            neuro_lib::crm_webhook::spawn_push(
                lead.organization_id.clone(),
                job.leads_job_id.map(|u| u.to_string()),
                vec![lead_json.clone()],
            );

            // Billing : INSERT une ligne dans `api_logs` pour que `usage_summaries`
            // (cf. neuro-api::api_log) débite `organizations.credits_remaining`
            // et que le user voie la conso dans son dashboard. Source de vérité
            // pricing partagée via `neuro_lib::pricing`.
            let cost_per_lead = if job.api_version.as_deref() == Some("v2") {
                neuro_lib::pricing::PREMIUM_LEADS_PER_CONTACT_EUR
            } else {
                neuro_lib::pricing::LEADS_PER_CONTACT_EUR
            };
            let _ = sqlx::query(
                r#"
                INSERT INTO api_logs (
                    user_id, organization_id, endpoint, status,
                    input_tokens, output_tokens, latency_ms, cost
                )
                VALUES (NULL, $1, '/v1/leads/jobs', 200, 0, 1, 0, $2)
                "#,
            )
            .bind(lead.organization_id.clone())
            .bind(cost_per_lead)
            .execute(&self.db_pool)
            .await;
            // Débit immédiat du wallet — atomique pour éviter balance négative
            // sous concurrence : la clause `WHERE credits_remaining >= $2`
            // garantit que 2 workers concurrents ne peuvent pas pousser le
            // solde sous zéro. Si le check échoue (org freezée), on n'écrit
            // pas le débit mais on garde le lead (l'org a fait le scrape avant
            // d'être à sec ; on est juste sur le fil).
            let billed_rows = sqlx::query(
                r#"
                UPDATE organizations
                SET credits_remaining = credits_remaining - $2
                WHERE id = $1
                  AND credits_remaining >= $2
                "#,
            )
            .bind(lead.organization_id.clone())
            .bind(cost_per_lead)
            .execute(&self.db_pool)
            .await
            .map(|r| r.rows_affected())
            .unwrap_or(0);
            if billed_rows == 0 {
                warn!(
                    "billing skipped for lead {} org {} : insufficient credits (cost={})",
                    lead.id, lead.organization_id, cost_per_lead
                );
            }

            // Lead persisté en Postgres ci-dessus — pas d'indexation externe.
            // Si besoin de full-text search plus tard, ajouter un index tsvector
            // sur `leads.data` (cf. handlers/corpus.rs pour le pattern).
            //
            // Scoring LLM : volontairement **non publié ici**. L'API-side
            // `leads_export_sweeper::scan_and_score` (tick 30s) scanne
            // `leads.leads_job_id IS NOT NULL AND data->>'intent_score' IS NULL`
            // et score via le LLM in-process (qui n'est pas accessible depuis
            // ce binaire worker). Voir `crates/neuro-api/src/leads_export_sweeper.rs`.

            leads_found += 1;

            if leads_found >= job.max_leads {
                break;
            }
        }

        sqlx::query(
            "UPDATE searches SET status = 'completed', total_leads_found = $1, completed_at = NOW() WHERE id = $2"
        )
        .bind(leads_found)
        .bind(job.search_id)
        .execute(&self.db_pool)
        .await?;

        // Si le job vient de `POST /v1/leads/jobs`, on patche aussi `leads_jobs`
        // (compteurs `completed`, `total_cost`, `results[i]`, status final).
        if let Some(leads_job_id) = job.leads_job_id {
            let index = job.leads_job_query_index.unwrap_or(0);
            // Source de vérité pricing PARTAGÉE avec neuro-api/handlers/leads.rs
            // via `neuro_lib::pricing::LEADS_PER_CONTACT_EUR`. Toute modif
            // du tarif est désormais synchronisée entre API et worker.
            let cost_per_lead = if job.api_version.as_deref() == Some("v2") {
                neuro_lib::pricing::PREMIUM_LEADS_PER_CONTACT_EUR
            } else {
                neuro_lib::pricing::LEADS_PER_CONTACT_EUR
            };
            let cost = (leads_found as f64) * cost_per_lead;
            let result_patch = serde_json::json!({
                "query": job.query,
                "city": job.city,
                "activity": job.activity,
                "contacts_count": leads_found,
                "finished_at": Utc::now().to_rfc3339(),
            });
            // jsonb_set pour insérer à results[$index]
            let path = format!("{{{}}}", index);
            let update_partial = sqlx::query(
                r#"
                UPDATE leads_jobs
                SET completed   = completed + 1,
                    total_cost  = total_cost + $1,
                    results     = jsonb_set(results, $2::text[], $3::jsonb, true),
                    updated_at  = NOW()
                WHERE id = $4
                "#,
            )
            .bind(cost)
            .bind(&path)
            .bind(&result_patch)
            .bind(leads_job_id)
            .execute(&self.db_pool)
            .await;
            if let Err(e) = update_partial {
                warn!("Failed to update leads_jobs.results[{}] for {}: {}", index, leads_job_id, e);
            }

            // Si tous les sub-jobs sont traités → marquer le leads_jobs comme completed.
            let _ = sqlx::query(
                r#"
                UPDATE leads_jobs
                SET status       = 'completed',
                    completed_at = NOW(),
                    updated_at   = NOW()
                WHERE id = $1
                  AND status IN ('pending', 'running')
                  AND completed >= total
                "#,
            )
            .bind(leads_job_id)
            .execute(&self.db_pool)
            .await;
        }

        info!(
            "Completed search job {} with {} leads",
            job.search_id,
            leads_found
        );

        Ok(())
    }

    /// Gère l'échec d'une tâche selon la stratégie Redis Streams
    ///
    /// - Vérifie le nombre de tentatives déjà effectuées via XPENDING
    /// - Si max atteint : déplace vers la dead letter queue
    /// - Sinon : laisse le message expirer pour retry automatique
    ///
    /// # Arguments
    /// * `conn` - Connexion Redis mutable
    /// * `job` - La tâche qui a échoué
    /// * `error` - L'erreur qui s'est produite
    /// * `message_id` - ID du message dans le stream
    async fn handle_job_failure_redis(
        &self,
        conn: &mut MultiplexedConnection,
        mut job: SearchJob,
        error: anyhow::Error,
        message_id: &str,
    ) -> Result<()> {
        // Vérifie le nombre de tentatives déjà effectuées
        let pending_info: Option<HashMap<String, redis::Value>> = redis::cmd("XPENDING")
            .arg(&self.config.search_stream_name)
            .arg(&self.config.consumer_group_name)
            .arg("-")
            .arg("+")
            .arg(1)
            .arg(message_id)
            .query_async(conn)
            .await
            .ok()
            .flatten();

        let delivery_count = if let Some(info) = pending_info {
            // Le delivery count est dans le résultat XPENDING
            info.get("delivery_count")
                .and_then(|v| redis::from_redis_value::<u64>(v).ok())
                .unwrap_or(1) as u32
        } else {
            1
        };

        if delivery_count >= self.config.max_delivery_attempts {
            // Déplace vers la dead letter queue
            warn!("Job {} reached max delivery attempts ({}), moving to dead letter queue",
                  job.search_id, delivery_count);

            let failed_job = json!({
                "job": job,
                "error": error.to_string(),
                "failed_at": Utc::now().to_rfc3339(),
                "delivery_count": delivery_count,
                "last_message_id": message_id,
            });

            // Ajoute à la dead letter queue
            let _: () = redis::cmd("XADD")
                .arg(&self.config.dead_letter_stream_name)
                .arg("*")
                .arg("data")
                .arg(failed_job.to_string())
                .query_async(conn)
                .await?;

            // Acknowledge le message original pour le retirer du stream
            let _: () = redis::cmd("XACK")
                .arg(&self.config.search_stream_name)
                .arg(&self.config.consumer_group_name)
                .arg(&[message_id])
                .query_async(conn)
                .await?;

            // Met à jour le statut en base de données
            sqlx::query(
                "UPDATE searches SET status = 'failed' WHERE id = $1"
            )
            .bind(job.search_id)
            .execute(&self.db_pool)
            .await?;

            info!("Job {} moved to dead letter queue after {} attempts",
                  job.search_id, delivery_count);
        } else {
            // Laisse le message expirer naturellement pour retry
            // Le message retournera automatiquement dans la PEL après le visibility timeout
            warn!("Job {} failed (attempt {} of {}), will retry automatically: {}",
                  job.search_id, delivery_count, self.config.max_delivery_attempts, error);

            // Incrémente le compteur d'essais du job
            job.attempt = delivery_count + 1;

            // Met à jour le statut en base (retrying)
            sqlx::query(
                "UPDATE searches SET status = 'retrying', retry_count = $1 WHERE id = $2"
            )
            .bind(delivery_count as i32)
            .bind(job.search_id)
            .execute(&self.db_pool)
            .await?;
        }

        Ok(())
    }

    /// Publie une nouvelle tâche de recherche dans Redis Streams
    ///
    /// Utilise XADD pour ajouter le job au stream de manière durable.
    ///
    /// # Arguments
    /// * `job` - La tâche de recherche à publier
    ///
    /// # Retourne
    /// L'ID du message dans le stream
    ///
    /// # Erreurs
    /// Retourne une erreur en cas d'échec de sérialisation ou de publication
    #[allow(dead_code)]
    pub async fn publish_search_job(&self, job: &SearchJob) -> Result<String> {
        let mut conn = self.redis_conn.clone();

        let job_json = serde_json::to_string(job)
            .context("Failed to serialize job")?;

        let message_id: String = redis::cmd("XADD")
            .arg(&self.config.search_stream_name)
            .arg("*")
            .arg("data")
            .arg(job_json)
            .query_async(&mut conn)
            .await
            .context("Failed to publish job to Redis stream")?;

        info!("Published search job {} to stream '{}' with ID: {}",
              job.search_id, self.config.search_stream_name, message_id);

        Ok(message_id)
    }

    /// Obtient les statistiques du consumer group
    ///
    /// # Retourne
    /// Statistiques détaillées du consumer group
    #[allow(dead_code)]
    pub async fn get_consumer_group_stats(&self) -> Result<ConsumerGroupStats> {
        let mut conn = self.redis_conn.clone();

        // Informations sur le consumer group
        let group_info: Vec<HashMap<String, redis::Value>> = redis::cmd("XINFO")
            .arg("GROUPS")
            .arg(&self.config.search_stream_name)
            .query_async(&mut conn)
            .await
            .context("Failed to get consumer group info")?;

        let mut stats = ConsumerGroupStats::default();

        for group in group_info {
            if let Some(name) = group.get("name").and_then(|v| redis::from_redis_value::<String>(v).ok()) {
                if name == self.config.consumer_group_name {
                    stats.pending_messages = group.get("pending")
                        .and_then(|v| redis::from_redis_value::<u64>(v).ok())
                        .unwrap_or(0) as usize;
                    stats.consumers = group.get("consumers")
                        .and_then(|v| redis::from_redis_value::<u64>(v).ok())
                        .unwrap_or(0) as usize;
                    break;
                }
            }
        }

        // Informations sur les messages en attente
        let pending_entries: Vec<HashMap<String, redis::Value>> = redis::cmd("XPENDING")
            .arg(&self.config.search_stream_name)
            .arg(&self.config.consumer_group_name)
            .arg("-")
            .arg("+")
            .arg(100) // Limite pour éviter surcharge
            .query_async(&mut conn)
            .await
            .unwrap_or_default();

        stats.pending_entries = pending_entries.len();

        // Statistiques du stream de dead letter
        let dead_letter_length: usize = redis::cmd("XLEN")
            .arg(&self.config.dead_letter_stream_name)
            .query_async(&mut conn)
            .await
            .unwrap_or(0);

        stats.dead_letter_messages = dead_letter_length;

        Ok(stats)
    }

    /// Nettoie les anciens messages du stream
    ///
    /// Supprime les messages traités il y a plus de X temps.
    ///
    /// # Arguments
    /// * `max_age_seconds` - Âge maximum des messages à conserver
    #[allow(dead_code)]
    pub async fn cleanup_old_messages(&self, max_age_seconds: u64) -> Result<usize> {
        let mut conn = self.redis_conn.clone();

        let min_id = format!("{}-*", Utc::now().timestamp() - max_age_seconds as i64);

        let deleted_count: usize = redis::cmd("XTRIM")
            .arg(&self.config.search_stream_name)
            .arg("MINID")
            .arg(&min_id)
            .query_async(&mut conn)
            .await
            .context("Failed to cleanup old messages")?;

        if deleted_count > 0 {
            info!("Cleaned up {} old messages from stream", deleted_count);
        }

        Ok(deleted_count)
    }

    // (supprimé) publish_llm_analysis_task — la queue Redis `neuro:llm:analyze`
    // n'avait aucun consumer dans le codebase, donc tout LPUSH faisait grossir
    // Redis sans jamais être lu. Le scoring async est désormais entièrement
    // pris en charge par `leads_export_sweeper::scan_and_score` côté API qui
    // lit la DB et appelle le LLM in-process. Plus de queue intermédiaire
    // nécessaire.
}

/// Statistiques du consumer group Redis Streams
#[allow(dead_code)]
#[derive(Debug, Clone, Default)]
pub struct ConsumerGroupStats {
    /// Nombre de messages en attente dans le PEL
    pub pending_messages: usize,
    /// Nombre de consumers actifs
    pub consumers: usize,
    /// Nombre d'entrées en attente détaillées
    pub pending_entries: usize,
    /// Nombre de messages dans la dead letter queue
    pub dead_letter_messages: usize,
}
