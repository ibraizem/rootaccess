//! Sweeper background pour le push d'export des jobs leads terminés.
//!
//! Toutes les 30 secondes, scanne `leads_jobs` à la recherche de jobs :
//!   - `status = 'completed'`
//!   - `export_config IS NOT NULL`
//!   - `export_pushed_at IS NULL`
//!
//! Pour chaque match :
//!   1. Charge tous les `leads` du job (JOIN sur `leads.search_id = leads_jobs.id`)
//!   2. Encode en records JSON
//!   3. Appelle `connectors::push(...)` avec le `export_config`
//!   4. Update `leads_jobs.export_pushed_at` (success) ou `export_error` (failed)
//!
//! Le sweeper est spawn au boot du binaire neuro-api via `tokio::spawn` dans
//! `main.rs::async_main`. Boucle infinie sleep 30s entre les scans.
//!
//! **Pourquoi un sweeper et pas un push direct depuis le worker neuro-worker ?**
//! Parce que `connectors::push` nécessite la `BYOK_ENCRYPTION_KEY` master key
//! pour déchiffrer les credentials du connector. Cette key est uniquement dans
//! neuro-api (jamais exposée au worker). Le sweeper est donc le bridge propre.

use crate::byok::EncryptionKey;
use crate::connectors;
use crate::handlers::leads::LeadsExportTarget;
use crate::handlers::leads_dorking;
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use std::sync::Arc;
use std::time::Duration;
use tracing::{debug, error, info, warn};
use uuid::Uuid;

/// Démarre la boucle background. Spawn `tokio::spawn` au boot.
///
/// Le sweeper fait DEUX choses à chaque tick :
///   1. Push les jobs terminés vers leur connector cible (`scan_and_push`)
///   2. Score les leads sans `intent_score` via le LLM (`scan_and_score`).
///      Ce 2e job comble le trou async : le worker `neuro-worker` ne peut
///      pas appeler `scoring::score_lead` (pas de LLM dans son process).
///      Le sweeper le fait pour lui, en batch, à un rythme contrôlé.
pub fn spawn_sweeper(
    pool: PgPool,
    encryption_key: Option<Arc<EncryptionKey>>,
    state: Option<std::sync::Arc<crate::models::AppState>>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        info!("📤 leads_export_sweeper: démarré (tick=30s, push + scoring)");
        let mut ticker = tokio::time::interval(Duration::from_secs(30));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        loop {
            ticker.tick().await;
            // 1) Push connectors
            match scan_and_push(&pool, encryption_key.as_deref()).await {
                Ok(0) => debug!("leads_export_sweeper: rien à pousser"),
                Ok(n) => info!("leads_export_sweeper: {n} job(s) poussé(s) avec succès"),
                Err(e) => error!("leads_export_sweeper: scan_and_push KO : {e}"),
            }
            // 2) Scoring LLM des leads bulk fraîchement insérés
            if let Some(state) = state.as_ref() {
                match scan_and_score(&pool, state).await {
                    Ok(0) => debug!("leads_export_sweeper: aucun lead à scorer"),
                    Ok(n) => info!("leads_export_sweeper: {n} lead(s) scoré(s)"),
                    Err(e) => warn!("leads_export_sweeper: scan_and_score KO : {e}"),
                }
            }
        }
    })
}

/// Cherche les leads bulk (issus de /v1/leads/jobs, donc `leads_job_id` NOT NULL)
/// qui n'ont pas encore de `intent_score` dans leur JSONB `data`. Limite à 10
/// par tick pour ne pas saturer le LLM ; le user attend ~5 min max pour avoir
/// les scores complets sur un job de 100 leads.
async fn scan_and_score(
    pool: &PgPool,
    state: &std::sync::Arc<crate::models::AppState>,
) -> anyhow::Result<usize> {
    let rows = sqlx::query_as::<_, (uuid::Uuid, uuid::Uuid, String, JsonValue)>(
        r#"
        SELECT id, organization_id, source_url, data
        FROM leads
        WHERE leads_job_id IS NOT NULL
          AND (data->>'intent_score') IS NULL
        ORDER BY created_at DESC
        LIMIT 10
        "#,
    )
    .fetch_all(pool)
    .await?;

    if rows.is_empty() {
        return Ok(0);
    }

    // Vérifie qu'au moins un backend (local OU Cerebras) est dispo avant
    // de scanner — sinon on skip ce tick sans toucher aux rows.
    match crate::llm_slots::resolve_local_or_cerebras(state, None) {
        Ok(_) => {}
        Err(crate::llm_slots::BackendResolutionError::Unavailable) => {
            debug!("scan_and_score: pas de backend LLM dispo (ni local, ni Cerebras), skip");
            return Ok(0);
        }
        Err(crate::llm_slots::BackendResolutionError::UnknownModel(_)) => {
            // Impossible avec model=None.
            return Ok(0);
        }
    }

    let mut scored = 0;
    for (lead_id, organization_id, source_url, data) in rows {
        // Tier (v1|v2). Le worker l'inscrit dans `data` au moment de l'INSERT.
        // Défaut "v1" pour les leads legacy persistés AVANT l'ajout du champ.
        let api_version = data
            .get("api_version")
            .and_then(|v| v.as_str())
            .unwrap_or("v1");
        let is_premium = api_version == "v2";

        let summary = serde_json::json!({
            "name": data.get("name"),
            "email": data.get("email"),
            "source_url": source_url,
            "tech": data.get("extracted_technologies"),
        }).to_string();
        let content = data.get("name").and_then(|v| v.as_str()).unwrap_or("")
            .to_string() + " " +
            data.get("activity_label").and_then(|v| v.as_str()).unwrap_or("");

        // ICP optionnel propagé depuis `POST /v2/leads/jobs` (worker →
        // `leads.data.score_context`). Oriente `industry_fit`/`size_fit`,
        // exactement comme `req.score_context` côté sync /v2/leads/extract.
        let score_context: Option<crate::scoring::ScoreContext> = data
            .get("score_context")
            .and_then(|v| serde_json::from_value(v.clone()).ok());

        // Fallback Cerebras transparent : le sweeper score les leads V1 ET
        // V2 même quand les slots locaux sont vides (la clé admin Cerebras
        // suffit). Aligne le pipeline async sur le contrat sync.
        let scoring_fut = crate::scoring::score_lead_with_backend(
            state,
            &summary,
            &content,
            score_context.as_ref(),
        );
        let result = match tokio::time::timeout(
            Duration::from_secs(12),
            scoring_fut,
        ).await {
            Ok(Ok(score)) => score,
            Ok(Err(e)) => {
                warn!("scan_and_score: LLM err pour lead {}: {}", lead_id, e);
                continue;
            }
            Err(_) => {
                warn!("scan_and_score: timeout pour lead {}", lead_id);
                continue;
            }
        };

        let intent_signals: Vec<String> = result.intent_signals.iter()
            .filter_map(|s| serde_json::to_value(s).ok().and_then(|v| v.as_str().map(String::from)))
            .collect();

        // ── Gating tier ─────────────────────────────────────────────
        //
        // V1 (Standard) : scoring light — intent + industry/size fit + signals.
        //                 Pas de `company_value_proposition`, pas de
        //                 `decision_makers`, pas de dorking LinkedIn.
        //                 Aligne le pipeline async sur le contrat sync V1.
        //
        // V2 (Premium)  : full — value_proposition + key_decision_makers
        //                 enrichis par dorking LinkedIn (cap, sémaphore,
        //                 cache, validation slug match — cf. leads_dorking).
        //                 + enrichissement société (enrich_company : INSEE +
        //                 fan-out externe) pour aligner le contrat sur le pipeline
        //                 sync /v2/leads/extract.
        //                 Justifie le pricing ×12,5 (€0.25 vs €0.02/contact).
        // Cluster D — signaux datés (async, premium uniquement)
        // Parité avec le pipeline sync : detect_timed_signals + freshness_boost
        // appliqués sur l'intent_score. En V1 (Standard), aucun boost.
        let (timed_signals_d, intent_after_boost, signal_freshness_d) = if is_premium {
            let company_for_intent = data
                .get("legal_name")
                .or_else(|| data.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or(&source_url)
                .to_string();
            let timed = crate::handlers::leads_intent::detect_timed_signals(
                state,
                &company_for_intent,
                &source_url,
            )
            .await;
            let (boost, freshness) = crate::handlers::leads_intent::freshness_boost(&timed);
            (Some(timed), (result.intent_score + boost).min(1.0), freshness)
        } else {
            (None, result.intent_score, None)
        };

        let merge_patch = if is_premium {
            let mut dms = result.key_decision_makers;
            let company_name = data
                .get("legal_name")
                .or_else(|| data.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or(&source_url)
                .to_string();

            // ── Harvest par rôle (Cluster leads_role_harvest) ──
            // Parité avec /v2/leads/extract : pour chaque rôle cible (cap 3),
            // recherche web + classification LLM → DecisionMaker, fusionné dans
            // `dms`. Lu depuis `leads.data.target_roles` (propagé par le worker
            // depuis POST /v2/leads/jobs). Absent ⇒ no-op (rétrocompat).
            if let Some(roles) = data
                .get("target_roles")
                .and_then(|v| v.as_array())
            {
                let role_strs: Vec<String> = roles
                    .iter()
                    .filter_map(|r| r.as_str().map(String::from))
                    .collect();
                for role in role_strs.iter().take(3) {
                    let harvested = crate::handlers::leads_role_harvest::harvest_people_by_role(
                        state,
                        &company_name,
                        &source_url,
                        role,
                    )
                    .await;
                    debug!(
                        "scan_and_score: lead {} (v2) role-harvest '{}' → {} décideurs",
                        lead_id, role, harvested.len()
                    );
                    dms.extend(harvested);
                }
            }

            let (found, attempted) =
                leads_dorking::dork_decision_makers(&mut dms, &company_name).await;
            debug!(
                "scan_and_score: lead {} (v2) dorking {}/{}",
                lead_id, found, attempted
            );

            // ── Téléphones (parité avec /v2/leads/extract) ──
            // Établissement (téléphone extrait de la page) + annuaire du
            // dirigeant (nom + commune). Le pipeline sync construit ce même
            // `Vec<PhoneHit>` (cf. leads_shared : resp_phones). En bulk la
            // donnée Maps n'est pas persistée : on lit le téléphone
            // établissement depuis `leads.data.phone` (regex extractor →
            // source "site") et on dérive la commune depuis `address`.
            let mut phones_vec: Vec<crate::handlers::leads_shared::PhoneHit> = Vec::new();
            if let Some(ph) = data
                .get("phone")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
            {
                phones_vec.push(crate::handlers::leads_shared::PhoneHit {
                    number: ph.to_string(),
                    source: "site".into(),
                    kind: "etablissement".into(),
                    confidence: 0.8,
                    confirmed: true,
                });
            }
            if let Some(dm) = dms.first() {
                let city = data
                    .get("city")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                    .or_else(|| {
                        data.get("address")
                            .and_then(|v| v.as_str())
                            .and_then(crate::handlers::leads_phone_finder::locality_from_address)
                    })
                    .unwrap_or_default();
                if !dm.name.trim().is_empty() && !city.is_empty() {
                    let dphones = crate::handlers::leads_phone_finder::find_director_phones(
                        state, &dm.name, &city,
                    )
                    .await;
                    phones_vec.extend(dphones);
                }
            }

            {
                let addr = data.get("address").and_then(|v| v.as_str());
                let cp = addr.and_then(|a| regex::Regex::new(r"\b(\d{5})\b").ok().and_then(|re| re.captures(a).map(|c| c[1].to_string())));
                let city = data.get("city").and_then(|v| v.as_str()).map(|s| s.to_string())
                    .or_else(|| addr.and_then(crate::handlers::leads_phone_finder::locality_from_address));
                let comp = data.get("company").and_then(|c| c.get("name")).and_then(|v| v.as_str())
                    .or_else(|| data.get("name").and_then(|v| v.as_str()));
                let dmname = dms.first().map(|d| d.name.clone());
                let (pre, no) = match dmname.as_deref().and_then(|s| s.split_once(' ')) {
                    Some((p, n)) => (Some(p.to_string()), Some(n.to_string())),
                    None => (None, dmname.clone()),
                };
                let hits = crate::handlers::leads_contacts_db::enrich_lookup(
                    &state.db_pool, None, None, comp,
                    no.as_deref(), pre.as_deref(), cp.as_deref(), city.as_deref(),
                ).await;
                for h in &hits { phones_vec.extend(h.phones.clone()); }
            }

            // Enrichissement société : même étage que le pipeline sync
            // (/v2/leads/extract → handlers::leads_enrich::enrich_company).
            // INSEE local + fan-out externe conditionnel. Aligne le contrat
            // de sortie async sur le sync (invariant prod-ready).
            use crate::handlers::leads_enrich::{enrich_company, EnrichInput, FieldCandidate};
            let mut seed: Vec<FieldCandidate> = Vec::new();
            if let Some(s) = data.get("siren").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                seed.push(FieldCandidate { field: "siren".into(), value: s.into(), source: "mentions_legales".into(), confidence: 1.0 });
            }
            if let Some(e) = data.get("email").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                seed.push(FieldCandidate { field: "email".into(), value: e.into(), source: "mentions_legales".into(), confidence: 0.9 });
            }
            let enrich_input = EnrichInput {
                company_name: data.get("legal_name").or_else(|| data.get("name")).and_then(|v| v.as_str()).map(String::from),
                siren: seed.iter().find(|c| c.field == "siren").map(|c| c.value.clone()),
                locality: data.get("address").and_then(|v| v.as_str()).map(String::from),
            };
            let enrichment = enrich_company(state, enrich_input, seed).await;
            let enrichment_json = serde_json::to_value(&enrichment).unwrap_or(serde_json::Value::Null);

            // ── Décideurs nommés + inférence email (Cluster leads_decision_makers) ──
            // Parité avec /v2/leads/extract : on reconstruit le Vec<LeadContact>
            // à partir des contacts déjà extraits (persistés dans `leads.data`)
            // puis on appelle resolve_and_enrich, qui fusionne les `dms` (LLM +
            // harvest par rôle + dorking), garantit le dirigeant INSEE comme
            // décideur, et infère/vérifie les emails manquants. Le résultat est
            // sérialisé dans `decision_makers` (sous-ensemble décideurs) et
            // `contacts` (liste complète enrichie) du merge_patch.
            use crate::handlers::leads_shared::LeadContact;
            let mut resolved_contacts: Vec<LeadContact> = data
                .get("contacts")
                .and_then(|v| serde_json::from_value::<Vec<LeadContact>>(v.clone()).ok())
                .unwrap_or_default();
            let dirigeant_for_resolve = enrichment.fields.get("dirigeant").map(|f| f.value.clone());
            crate::handlers::leads_decision_makers::resolve_and_enrich(
                state,
                &mut resolved_contacts,
                dms,
                dirigeant_for_resolve,
                &source_url,
            )
            .await;
            let decision_makers_json: Vec<&LeadContact> = resolved_contacts
                .iter()
                .filter(|c| c.is_decision_maker)
                .collect();

            // Cluster B — vérification email (async, parité avec le sync)
            let email_verif = match data.get("email").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                Some(email) => Some(crate::handlers::leads_enrich::verify_email_cached(state, email).await),
                None => None,
            };

            // Cluster E — dédup CRM + priorité (async, premium)
            let dom_e = crate::dedup::normalize_domain(&source_url);
            let siren_e = enrichment
                .fields
                .get("siren")
                .map(|f| f.value.clone())
                .or_else(|| data.get("siren").and_then(|v| v.as_str()).map(|s| s.to_string()));
            let sirens_e: Vec<String> = siren_e.iter().cloned().collect();
            let existing_e = crate::handlers::leads_crm_dedup::check_against_crm(
                state, &organization_id.to_string(), &[dom_e.clone()], &sirens_e,
            ).await;
            let already_in_crm_e = existing_e.contains(&dom_e, siren_e.as_deref());
            let contactability_e = crate::handlers::leads_crm_dedup::contactability_factor(
                email_verif.as_ref().map(|v| v.status.as_str())
            );
            let priority_e = crate::handlers::leads_crm_dedup::priority_score(
                Some(intent_after_boost), Some(result.industry_fit_score), Some(result.size_fit_score), contactability_e,
            );

            let mut premium_patch = serde_json::json!({
                "intent_score": intent_after_boost,
                "industry_fit_score": result.industry_fit_score,
                "size_fit_score": result.size_fit_score,
                "is_hiring": result.is_hiring,
                "intent_signals": intent_signals,
                "already_in_crm": already_in_crm_e,
                "priority_score": priority_e,
                "timed_signals": serde_json::to_value(&timed_signals_d).unwrap_or(serde_json::Value::Null),
                "signal_freshness": serde_json::to_value(&signal_freshness_d).unwrap_or(serde_json::Value::Null),
                "company_value_proposition": result.value_proposition,
                // Décideurs résolus (harvest par rôle + LLM + dorking + dirigeant
                // INSEE), emails inférés/vérifiés — parité sync /v2/leads/extract.
                "decision_makers": decision_makers_json,
                // Liste complète des contacts enrichie (emails inférés inclus).
                "contacts": resolved_contacts,
                "enrichment": enrichment_json,
                "siren": enrichment.fields.get("siren").map(|f| f.value.clone()),
                "denomination_legale": enrichment.fields.get("denomination_legale").map(|f| f.value.clone()),
                "dirigeant": enrichment.fields.get("dirigeant").map(|f| f.value.clone()),
                "code_naf": enrichment.fields.get("code_naf").map(|f| f.value.clone()),
                "tranche_effectifs": enrichment.fields.get("tranche_effectifs").map(|f| f.value.clone()),
                "categorie_entreprise": enrichment.fields.get("categorie_entreprise").map(|f| f.value.clone()),
                "email_status": email_verif.as_ref().map(|v| v.status.as_str()),
                "email_confidence": email_verif.as_ref().map(|v| v.confidence),
                "email_is_role": email_verif.as_ref().map(|v| v.is_role),
                // Cluster C (async) : le dirigeant INSEE est garanti comme décideur
                // par resolve_and_enrich (parité sync). Conservé pour compat lecteurs.
                "dirigeant_is_decision_maker": enrichment.fields.get("dirigeant").is_some(),
            });

            // N'écrase pas un `phones` existant avec un tableau vide.
            if !phones_vec.is_empty() {
                if let serde_json::Value::Object(map) = &mut premium_patch {
                    map.insert(
                        "phones".to_string(),
                        serde_json::to_value(&phones_vec).unwrap_or(serde_json::Value::Null),
                    );
                }
            }
            premium_patch
        } else {
            serde_json::json!({
                "intent_score": intent_after_boost,
                "industry_fit_score": result.industry_fit_score,
                "size_fit_score": result.size_fit_score,
                "is_hiring": result.is_hiring,
                "intent_signals": intent_signals,
            })
        };

        let _ = sqlx::query(
            "UPDATE leads SET data = data || $1::jsonb, updated_at = NOW() WHERE id = $2"
        )
        .bind(&merge_patch)
        .bind(lead_id)
        .execute(pool)
        .await;
        scored += 1;
    }
    Ok(scored)
}

/// Un tour de scan + push. Retourne le nombre de jobs poussés avec succès.
async fn scan_and_push(
    pool: &PgPool,
    encryption_key: Option<&EncryptionKey>,
) -> anyhow::Result<usize> {
    // `FOR UPDATE SKIP LOCKED` : si N pods de neuro-api tournent en parallèle,
    // chacun verrouille les rows qu'il prend et l'autre pod les skip — pas de
    // double push (qui doublerait les fichiers S3, fire le webhook 2× etc.).
    // Le verrou est tenu dans la transaction explicite ci-dessous et libéré
    // au COMMIT (ou à la fin de la fonction async, ce qui ferme la conn).
    let mut tx = pool.begin().await?;
    let candidates = sqlx::query_as::<_, (Uuid, String, JsonValue)>(
        r#"
        SELECT id, organization_id, export_config
        FROM leads_jobs
        WHERE status = 'completed'
          AND export_config IS NOT NULL
          AND export_pushed_at IS NULL
        ORDER BY updated_at ASC
        LIMIT 20
        FOR UPDATE SKIP LOCKED
        "#,
    )
    .fetch_all(&mut *tx)
    .await?;

    // On commit immédiatement après avoir "réservé" les jobs en marquant
    // `export_pushed_at = '1970-01-01'` (sentinel). Ainsi un autre pod ne
    // les sélectionnera pas pendant qu'on travaille (le filtre `IS NULL` les
    // exclut). Si le push échoue ensuite, on reset à NULL pour retry.
    if candidates.is_empty() {
        tx.commit().await?;
        return Ok(0);
    }
    let ids: Vec<Uuid> = candidates.iter().map(|(id, _, _)| *id).collect();
    sqlx::query(
        r#"
        UPDATE leads_jobs
        SET export_pushed_at = TIMESTAMPTZ 'epoch'
        WHERE id = ANY($1)
        "#,
    )
    .bind(&ids)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    if candidates.is_empty() {
        return Ok(0);
    }

    let mut success_count = 0;
    for (job_id, org_id, config_json) in candidates {
        match push_one_job(pool, encryption_key, job_id, org_id, &config_json).await {
            Ok(_) => {
                success_count += 1;
                let _ = sqlx::query(
                    r#"
                    UPDATE leads_jobs
                    SET export_pushed_at = NOW(),
                        export_error = NULL,
                        updated_at = NOW()
                    WHERE id = $1
                    "#,
                )
                .bind(job_id)
                .execute(pool)
                .await;
                info!("leads_export_sweeper: job {} → push OK", job_id);
            }
            Err(e) => {
                let msg = e.to_string();
                warn!("leads_export_sweeper: job {} → push KO : {}", job_id, msg);
                // Reset export_pushed_at à NULL pour qu'un futur tick retry.
                // Si l'erreur est permanente (NotFound connector, etc.) le
                // retry échouera de la même façon — on accepte ce cas.
                let _ = sqlx::query(
                    r#"
                    UPDATE leads_jobs
                    SET export_pushed_at = NULL,
                        export_error = $2,
                        updated_at = NOW()
                    WHERE id = $1
                    "#,
                )
                .bind(job_id)
                .bind(msg)
                .execute(pool)
                .await;
            }
        }
    }
    Ok(success_count)
}

async fn push_one_job(
    pool: &PgPool,
    encryption_key: Option<&EncryptionKey>,
    job_id: Uuid,
    org_id: String,
    config_json: &JsonValue,
) -> anyhow::Result<()> {
    let target: LeadsExportTarget = serde_json::from_value(config_json.clone())
        .map_err(|e| anyhow::anyhow!("export_config malformé: {e}"))?;

    // Charge tous les leads du job via `leads_job_id` (FK propre, ajoutée par
    // la migration 20260522_leads_add_leads_job_id). Le worker écrit cet UUID
    // depuis `SearchJob.leads_job_id` — voir crates/neuro-worker/src/jobs.rs.
    let rows = sqlx::query_as::<_, (String, JsonValue, chrono::DateTime<chrono::Utc>)>(
        r#"
        SELECT source_url, data, created_at
        FROM leads
        WHERE organization_id = $1
          AND leads_job_id = $2
        ORDER BY created_at ASC
        "#,
    )
    .bind(org_id.clone())
    .bind(job_id)
    .fetch_all(pool)
    .await?;

    if rows.is_empty() {
        anyhow::bail!("aucun lead pour ce job");
    }

    let records: Vec<JsonValue> = rows
        .into_iter()
        .map(|(source_url, mut data, created_at)| {
            // Enrichit le record avec source_url + created_at pour le CSV.
            if let JsonValue::Object(ref mut map) = data {
                map.insert("source_url".to_string(), JsonValue::String(source_url));
                map.insert(
                    "lead_extracted_at".to_string(),
                    JsonValue::String(created_at.to_rfc3339()),
                );
            }
            data
        })
        .collect();

    let filename = target
        .filename
        .clone()
        .unwrap_or_else(|| format!("leads-job-{}", job_id));

    let push_req = connectors::PushRequest {
        format: target.format,
        filename,
        records,
        job_id: Some(job_id),
        job_kind: "leads_jobs".to_string(),
    };

    let result = connectors::push(pool, org_id, target.connector_id, encryption_key, push_req)
        .await
        .map_err(|e| anyhow::anyhow!("connectors::push: {e}"))?;

    if !result.success {
        anyhow::bail!(result.error.unwrap_or_else(|| "push backend KO".to_string()));
    }
    Ok(())
}
