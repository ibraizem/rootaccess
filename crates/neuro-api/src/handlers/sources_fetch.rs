//! Extended RAG — Enrichissement des sources websurfx par fan-out fetch.
//!
//! # Pipeline conceptuel
//!
//! ```text
//! websurfx.search(query)          → Vec<SearchResultItem>  (URL + snippet ~150 chars)
//!         │
//!         ▼
//! enrich_sources(sources, depth)  → fan-out parallèle sur top-K URLs
//!     ├─ tier 1: ra-pilot-fetch::fetch_and_extract_batch   (HTTP rapide, parallèle)
//!     └─ tier 2: ra-pilot V8 (PilotClient)                 (anti-bot/SPA, séquentiel)
//!         │
//!         ▼
//! Vec<EnrichedSource>             → {snippet} OU {snippet + markdown 3-4k chars}
//!         │
//!         ▼
//! build_context_for_llm(sources, query) → prompt RAG riche au lieu de snippets-only
//! ```
//!
//! # Modes (alignés `AnswerDepth`)
//!
//! - **Fast**     : `fetch_top_k = 0`. Aucun fetch, snippets-only. Latence ~1s.
//! - **Balanced** : `fetch_top_k = 3`, V8 fallback OFF. Latence ~2-3s.
//! - **Deep**     : `fetch_top_k = 5`, V8 fallback ON. Latence ~5-10s.
//!
//! # Budget caractères
//!
//! Chaque source fetched est tronquée à `char_budget_per_source` (truncate au
//! dernier paragraphe pour préserver la cohérence). Sans budget, un site verbeux
//! écraserait le prompt LLM et masquerait les autres sources.
//!
//! # Observabilité
//!
//! Logs structurés `info!` / `warn!` par tier et par source. Métriques
//! Prometheus à brancher (`record_fetch_tier` à venir si demandé).

use std::time::{Duration, Instant};

use ra_pilot_core::ExtractionResult;
use serde::Serialize;
use tracing::{debug, info, warn};

use crate::models::SearchResultItem;
use crate::user_prefs::AnswerDepth;

/// Source enrichie. Le champ `content` est `Some(markdown)` quand le fetch a
/// réussi et que l'extraction a produit du contenu utile. Sinon `None`, et le
/// caller doit fallback sur `snippet` seul.
#[derive(Debug, Clone, Serialize)]
pub struct EnrichedSource {
    pub title: String,
    pub link: String,
    pub snippet: String,

    /// Markdown propre extrait via ra-pilot-core (Readability + JSON-LD +
    /// __NEXT_DATA__ + Open Graph). Tronqué à `char_budget_per_source`.
    /// `None` = pas fetché (mode fast) ou fetch/extraction échoué.
    pub content: Option<String>,

    /// Résumé query-oriented (≤300 chars) produit par un mini-call LLM
    /// post-rerank. Si présent, le prompt builder l'utilise À LA PLACE de
    /// `content` pour réduire le bruit injecté au LLM principal.
    /// `None` = compression désactivée (mode Fast), failed, ou timeout.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compressed: Option<String>,

    /// Méthode utilisée pour récupérer le contenu :
    /// - `"snippet"` : pas de fetch (mode fast ou top-K non atteint)
    /// - `"http"`    : ra-pilot-fetch (tier 1, ~200-500ms par URL)
    /// - `"stealth"` : PilotClient V8 (tier 2 fallback, ~1-3s par URL)
    /// - `"failed"`  : tous les tiers ont échoué, `content = None`
    pub fetch_method: &'static str,

    /// Latence du fetch en ms. `None` si `fetch_method == "snippet"`.
    pub fetch_ms: Option<u64>,

    /// Nombre de mots dans `content` (0 si `content.is_none()`).
    pub word_count: usize,
}

impl EnrichedSource {
    /// Construit un EnrichedSource "snippet-only" (pas de fetch).
    fn snippet_only(item: SearchResultItem) -> Self {
        Self {
            title: item.title,
            link: item.link,
            snippet: item.snippet,
            content: None,
            compressed: None,
            fetch_method: "snippet",
            fetch_ms: None,
            word_count: 0,
        }
    }
}

/// Configuration du fan-out fetch, dérivée du `AnswerDepth` du user.
#[derive(Debug, Clone, Copy)]
pub struct EnrichmentConfig {
    /// Nombre de sources top-K à fetcher en contenu complet. Au-delà = snippet only.
    pub fetch_top_k: usize,

    /// Budget caractères par source après extraction (truncate intelligente).
    pub char_budget_per_source: usize,

    /// Concurrence parallèle pour `fetch_and_extract_batch`.
    pub concurrency: usize,

    /// Timeout global du batch (toutes les sources). Les sources timeout
    /// individuellement gérées par le client interne wreq (FetchConfig.timeout).
    pub batch_timeout: Duration,

    /// Seuil en caractères de contenu pour considérer le tier 1 (HTTP) suffisant.
    /// En dessous → fallback tier 2 (V8) si `allow_v8_fallback`.
    pub min_content_chars: usize,

    /// Autorise le fallback V8 in-process (PilotClient) quand HTTP retourne
    /// trop peu de contenu (anti-bot, SPA pure). Coût latence : ~1-3s par URL.
    pub allow_v8_fallback: bool,
}

impl EnrichmentConfig {
    /// Config par défaut dérivée du depth user.
    ///
    /// **Budgets calibrés pour `n_ctx = 4096`** (limite du LLM local par défaut) :
    /// - Réservation max_output_tokens (~2000 = ~8k chars) + system prompt + template (~1500 chars).
    /// - Reste pour le contexte sources : ~6k chars total.
    ///
    /// Si l'utilisateur charge un modèle avec `n_ctx` plus grand (8k, 16k, 128k),
    /// les budgets restent conservateurs. L'overflow LLM (`llama_decode rc=1`)
    /// arrive si on dépasse n_ctx — ce qui était le cas avec K=3×3000=9k chars.
    ///
    /// - `Fast`     : pas de fetch (snippets-only, latence minimale)
    /// - `Balanced` : 3 sources fetch HTTP, 1500 chars/source = 4500 chars max
    /// - `Deep`     : 5 sources fetch HTTP + V8 fallback, 1500 chars/source = 7500 chars
    ///   (deep suppose un modèle avec n_ctx >= 8k)
    pub fn for_depth(depth: AnswerDepth) -> Self {
        match depth {
            AnswerDepth::Fast => Self {
                fetch_top_k: 0,
                char_budget_per_source: 0,
                concurrency: 1,
                batch_timeout: Duration::from_secs(1),
                min_content_chars: 0,
                allow_v8_fallback: false,
            },
            AnswerDepth::Balanced => Self {
                // V8 fallback activé : beaucoup de sites mainstream (e-commerce, SaaS,
                // SPA React) renvoient du HTML quasi-vide en HTTP — sans V8 on
                // tombe en snippet-only et la réponse est plate. Latence
                // additionnelle ≤2-3s par fallback, acceptable en Balanced.
                fetch_top_k: 3,
                char_budget_per_source: 2000,
                concurrency: 3,
                batch_timeout: Duration::from_secs(10),
                min_content_chars: 300,
                allow_v8_fallback: true,
            },
            AnswerDepth::Deep => Self {
                // Calibré pour `n_ctx >= 8192` (recommandé). En 4096 le pipeline
                // deep peut saturer le KV cache et provoquer `init_batch: failed`
                // côté llama.cpp — l'admin doit charger un modèle 8k+ pour Deep.
                fetch_top_k: 5,
                char_budget_per_source: 2500,
                concurrency: 5,
                batch_timeout: Duration::from_secs(15),
                min_content_chars: 300,
                allow_v8_fallback: true,
            },
        }
    }
}

/// Stats globales du fan-out (pour log + futur metrics Prometheus + SSE event).
#[derive(Debug, Default, Clone, Serialize)]
pub struct EnrichmentStats {
    pub total_sources: usize,
    pub fetched_http: usize,
    pub fetched_stealth: usize,
    pub failed: usize,
    pub snippet_only: usize,
    pub total_fetch_ms: u64,
}

/// Fan-out fetch principal. Prend les sources websurfx ordonnées par
/// pertinence, fetch en parallèle les top-K via ra-pilot-fetch, fallback V8
/// per-source si applicable. Retourne `Vec<EnrichedSource>` dans le même
/// ordre que l'entrée (ranking websurfx préservé).
///
/// **Garanties** :
/// - Ne panic jamais. Toute erreur de fetch/extraction → fallback `snippet_only`.
/// - Le timeout global empêche un site lent de bloquer tout le pipeline.
/// - Le contenu est tronqué proprement (sur saut de paragraphe) à `char_budget_per_source`.
pub async fn enrich_sources(
    sources: Vec<SearchResultItem>,
    config: EnrichmentConfig,
) -> (Vec<EnrichedSource>, EnrichmentStats) {
    let total = sources.len();

    // Fast path : pas de fetch demandé, retour direct.
    if config.fetch_top_k == 0 || sources.is_empty() {
        let mut stats = EnrichmentStats::default();
        stats.total_sources = total;
        stats.snippet_only = total;
        let enriched: Vec<EnrichedSource> = sources.into_iter().map(EnrichedSource::snippet_only).collect();
        return (enriched, stats);
    }

    let fetch_count = config.fetch_top_k.min(total);
    info!(
        "📚 Extended RAG: enrich {} sources (top {} fetch, {} snippet-only, V8 fallback={})",
        total, fetch_count, total - fetch_count, config.allow_v8_fallback
    );

    let batch_start = Instant::now();

    // Split : top-K à fetcher, reste à laisser en snippet-only.
    let (to_fetch, tail) = split_at_take(sources, fetch_count);
    let fetch_urls: Vec<String> = to_fetch.iter().map(|s| s.link.clone()).collect();

    // Tier 1 : fetch_and_extract_batch via ra-pilot-fetch (parallèle natif).
    // Le timeout global encadre le batch entier.
    let urls_refs: Vec<&str> = fetch_urls.iter().map(|s| s.as_str()).collect();
    let fetch_client = crate::handlers::crawl::shared_fetch_client_arc().clone();

    let batch_results = match tokio::time::timeout(
        config.batch_timeout,
        fetch_client.fetch_and_extract_batch(&urls_refs, config.concurrency),
    )
    .await
    {
        Ok(results) => results,
        Err(_) => {
            warn!("⏱️ batch fetch timeout après {:?} — fallback snippet-only complet", config.batch_timeout);
            let mut stats = EnrichmentStats::default();
            stats.total_sources = total;
            stats.snippet_only = total;
            stats.failed = fetch_count;
            stats.total_fetch_ms = batch_start.elapsed().as_millis() as u64;
            let mut all = to_fetch;
            all.extend(tail);
            let enriched: Vec<EnrichedSource> = all.into_iter().map(EnrichedSource::snippet_only).collect();
            return (enriched, stats);
        }
    };

    let mut stats = EnrichmentStats {
        total_sources: total,
        ..Default::default()
    };

    // Map les résultats batch (par URL) vers les sources originales (par ordre).
    // Phase 1 : classer les sources en HTTP-success vs V8-needed (parallèle).
    let mut enriched_top: Vec<Option<EnrichedSource>> = Vec::with_capacity(fetch_count);
    let mut v8_indices: Vec<(usize, &SearchResultItem)> = Vec::new(); // indices needing V8 fallback

    for (idx, original) in to_fetch.iter().enumerate() {
        let extracted = batch_results.get(idx)
            .and_then(|r| r.result.as_ref().ok());

        match extracted {
            Some(extraction) => {
                let content_raw = extract_content_text(extraction);
                let content_trimmed = truncate_at_paragraph(&content_raw, config.char_budget_per_source);
                let word_count = count_words(&content_trimmed);

                if content_trimmed.chars().count() >= config.min_content_chars {
                    debug!("  ✓ HTTP {} chars — {}", content_trimmed.len(), original.link);
                    stats.fetched_http += 1;
                    enriched_top.push(Some(EnrichedSource {
                        title: extraction.metadata.title.clone().unwrap_or(original.title.clone()),
                        link: original.link.clone(),
                        snippet: original.snippet.clone(),
                        content: Some(content_trimmed),
                        compressed: None,
                        fetch_method: "http",
                        fetch_ms: None, // set after V8 batch
                        word_count,
                    }));
                } else if config.allow_v8_fallback {
                    enriched_top.push(None); // placeholder — V8 fallback needed
                    v8_indices.push((idx, original));
                } else {
                    debug!("  • contenu HTTP insuffisant ({} chars) — snippet-only", content_trimmed.chars().count());
                    stats.failed += 1;
                    enriched_top.push(Some(failed_source(original.clone(), 0)));
                }
            }
            None => {
                if config.allow_v8_fallback {
                    enriched_top.push(None); // placeholder — V8 fallback needed
                    v8_indices.push((idx, original));
                } else {
                    debug!("  ✗ HTTP KO (V8 désactivé) — {}", original.link);
                    stats.failed += 1;
                    enriched_top.push(Some(failed_source(original.clone(), 0)));
                }
            }
        };
    }

    // Phase 2 : V8 fallback en PARALLÈLE pour toutes les sources qui en ont besoin.
    // Au lieu de séquentiel (1→2→3…), on lance toutes les navigations V8 en même temps.
    if !v8_indices.is_empty() {
        info!("  🚀 V8 fallback parallèle pour {} sources", v8_indices.len());
        let v8_start = Instant::now();
        let v8_futures: Vec<_> = v8_indices.iter()
            .map(|(_, original)| {
                let url = original.link.clone();
                let budget = config.char_budget_per_source;
                async move { fetch_via_stealth(&url, budget).await }
            })
            .collect();
        let v8_results = futures::future::join_all(v8_futures).await;
        let v8_elapsed = v8_start.elapsed().as_millis() as u64;

        for ((idx, original), v8_result) in v8_indices.iter().zip(v8_results) {
            match v8_result {
                Ok((title, content)) => {
                    let wc = count_words(&content);
                    info!("  ✓ V8 parallel {} chars ({}ms) — {}", content.len(), v8_elapsed, original.link);
                    stats.fetched_stealth += 1;
                    enriched_top[*idx] = Some(EnrichedSource {
                        title: title.unwrap_or(original.title.clone()),
                        link: original.link.clone(),
                        snippet: original.snippet.clone(),
                        content: Some(content),
                        compressed: None,
                        fetch_method: "stealth",
                        fetch_ms: Some(v8_elapsed / v8_indices.len() as u64), // avg per source
                        word_count: wc,
                    });
                }
                Err(e) => {
                    warn!("  ✗ V8 parallel failed {} — {}", e, original.link);
                    stats.failed += 1;
                    enriched_top[*idx] = Some(failed_source((*original).clone(), v8_elapsed));
                }
            }
        }
    }

    // Unwrap all Option<EnrichedSource> — les placeholders None ne restent jamais.
    let mut enriched_top: Vec<EnrichedSource> = enriched_top.into_iter().enumerate().map(|(idx, opt)| {
        opt.unwrap_or_else(|| {
            // Should never happen — defensive fallback
            let original = &to_fetch[idx];
            failed_source(original.clone(), 0)
        })
    }).collect();

    // Append le reste en snippet-only (pas dans le top-K).
    let tail_len = tail.len();
    let tail_enriched: Vec<EnrichedSource> = tail.into_iter().map(EnrichedSource::snippet_only).collect();
    stats.snippet_only = tail_len;
    enriched_top.extend(tail_enriched);

    stats.total_fetch_ms = batch_start.elapsed().as_millis() as u64;
    info!(
        "📚 Extended RAG done in {}ms · http={} stealth={} failed={} snippet_only={}",
        stats.total_fetch_ms, stats.fetched_http, stats.fetched_stealth, stats.failed, stats.snippet_only
    );

    (enriched_top, stats)
}

/// Construit le contexte texte injecté dans le prompt LLM, avec contenu enrichi.
///
/// Format par source :
/// ```text
/// [1] Titre de la source
/// https://exemple.com/article
/// > Snippet websurfx (résumé court 150 chars)
///
/// Contenu :
/// <markdown extrait jusqu'à char_budget_per_source>
/// ───
/// [2] ...
/// ```
///
/// Quand `content.is_none()`, on tombe sur le snippet seul (mode fast ou
/// source non-fetchable).
pub fn build_context_for_llm(sources: &[EnrichedSource]) -> String {
    if sources.is_empty() {
        return String::from("(aucune source disponible — réponds sur tes connaissances générales)\n");
    }
    let mut buf = String::with_capacity(8192);
    for (i, s) in sources.iter().enumerate() {
        let n = i + 1;
        buf.push_str(&format!("[{}] {}\n{}\n", n, s.title, s.link));
        if !s.snippet.trim().is_empty() {
            buf.push_str(&format!("> {}\n", s.snippet.trim()));
        }
        // Préférence : compressed (≤300 chars query-oriented) > content
        // (markdown brut 1500-3000 chars) > snippet (≤150 chars websurfx).
        // compressed est généré par compress_source_for_query après le rerank ;
        // s'il est présent ET non blanc, il remplace le content brut pour
        // réduire le bruit injecté au LLM final.
        let compressed_trim = s.compressed.as_deref().map(str::trim).filter(|c| !c.is_empty());
        if let Some(trimmed) = compressed_trim {
            buf.push('\n');
            buf.push_str("Résumé orienté requête :\n");
            buf.push_str(trimmed);
            buf.push('\n');
        } else if let Some(content) = &s.content {
            // Hard cap fallback : si pas de compression, on tronque le content
            // brut à 1500 chars pour éviter de saturer le KV cache LLM avec
            // 8 × 3500 chars = ~28k tokens de contexte.
            let capped: String = content.chars().take(1500).collect();
            buf.push('\n');
            buf.push_str("Contenu :\n");
            buf.push_str(&capped);
            buf.push('\n');
        }
        buf.push_str("───\n");
    }
    buf
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                       Helpers internes (privés)                          */
/* ─────────────────────────────────────────────────────────────────────── */

/// Choisit le contenu textuel à utiliser depuis `ExtractionResult`. Préfère
/// markdown (le LLM le lit mieux) avec fallback sur `plain_text`.
fn extract_content_text(extraction: &ExtractionResult) -> String {
    if !extraction.content.markdown.trim().is_empty() {
        extraction.content.markdown.clone()
    } else {
        extraction.content.plain_text.clone()
    }
}

/// Truncate intelligente : coupe au dernier saut de paragraphe (`\n\n`)
/// sous `max_chars`. Préserve la cohérence sémantique (pas de phrase coupée).
fn truncate_at_paragraph(s: &str, max_chars: usize) -> String {
    if max_chars == 0 {
        return String::new();
    }
    if s.chars().count() <= max_chars {
        return s.to_string();
    }
    // On travaille en bytes via char_indices pour rester UTF-8 safe.
    let truncated_byte_end = match s.char_indices().nth(max_chars) {
        Some((idx, _)) => idx,
        None => s.len(),
    };
    let prefix = &s[..truncated_byte_end];
    // Cherche le dernier `\n\n` dans le prefix. Si introuvable, retombe sur
    // le dernier `. ` (phrase). Sinon coupe au bord brut.
    if let Some(last_para) = prefix.rfind("\n\n") {
        return format!("{}\n\n[…tronqué…]", &prefix[..last_para]);
    }
    if let Some(last_sent) = prefix.rfind(". ") {
        return format!("{}. […tronqué…]", &prefix[..last_sent]);
    }
    format!("{}…", prefix)
}

/// Compte les mots (Unicode word boundaries).
fn count_words(s: &str) -> usize {
    s.split_whitespace().count()
}

/// Sépare le vec à `n` éléments. Plus simple que `split_at` qui prend des slices.
fn split_at_take<T>(mut v: Vec<T>, n: usize) -> (Vec<T>, Vec<T>) {
    if n >= v.len() {
        return (v, Vec::new());
    }
    let tail = v.split_off(n);
    (v, tail)
}

/// Construit un EnrichedSource avec content=None mais en gardant le marker
/// "failed" + fetch_ms pour la stats (le snippet seul reste utilisable).
fn failed_source(item: SearchResultItem, fetch_ms: u64) -> EnrichedSource {
    EnrichedSource {
        title: item.title,
        link: item.link,
        snippet: item.snippet,
        content: None,
        compressed: None,
        fetch_method: "failed",
        fetch_ms: Some(fetch_ms),
        word_count: 0,
    }
}

/// Fetch via PilotClient V8 (ra-pilot, tier 2). Navigate + render JS + extract
/// le content text. Coût latence ~1-3s par URL — réservé aux cas où HTTP a
/// échoué ou retourné trop peu de contenu.
///
/// Retourne `(title, markdown)` ou une erreur lisible. Le markdown est tronqué
/// à `char_budget` (truncate au paragraphe).
async fn fetch_via_stealth(url: &str, char_budget: usize) -> Result<(Option<String>, String), String> {
    let client = crate::pilot::PilotClient::shared();

    // Timeout dur sur le navigate (la latence V8 est variable selon le site).
    let navigate = tokio::time::timeout(
        Duration::from_secs(10),
        client.navigate(url),
    )
    .await
    .map_err(|_| "navigate timeout 10s".to_string())?
    .map_err(|e| format!("navigate: {}", e))?;
    let _ = navigate; // côté ra-pilot, navigate consume avant get_html

    let html = client.get_html().await.map_err(|e| format!("get_html: {}", e))?;

    let extraction = ra_pilot_core::extract(&html, Some(url))
        .map_err(|e| format!("extract: {}", e))?;
    let content = extract_content_text(&extraction);
    let content = truncate_at_paragraph(&content, char_budget);
    Ok((extraction.metadata.title, content))
}

/* ─────────────────────────────────────────────────────────────────────── */
/*                               Tests                                       */
/* ─────────────────────────────────────────────────────────────────────── */

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn truncate_keeps_full_when_short() {
        let s = "Hello world";
        assert_eq!(truncate_at_paragraph(s, 100), "Hello world");
    }

    #[test]
    fn truncate_at_paragraph_boundary() {
        let s = "Para un.\n\nPara deux.\n\nPara trois — beaucoup de texte.";
        let truncated = truncate_at_paragraph(s, 20);
        // Doit couper APRÈS "Para un" (dernier \n\n sous 20 chars).
        assert!(truncated.starts_with("Para un."));
        assert!(truncated.contains("tronqué"));
    }

    #[test]
    fn count_words_basic() {
        assert_eq!(count_words("Hello world"), 2);
        assert_eq!(count_words("  spaces   between  "), 2);
        assert_eq!(count_words(""), 0);
    }

    #[test]
    fn split_at_take_correct() {
        let v: Vec<i32> = vec![1, 2, 3, 4, 5];
        let (head, tail) = split_at_take(v.clone(), 3);
        assert_eq!(head, vec![1, 2, 3]);
        assert_eq!(tail, vec![4, 5]);

        let (head, tail) = split_at_take(v.clone(), 10);
        assert_eq!(head, vec![1, 2, 3, 4, 5]);
        assert!(tail.is_empty());

        let (head, tail) = split_at_take(v, 0);
        assert!(head.is_empty());
        assert_eq!(tail, vec![1, 2, 3, 4, 5]);
    }

    /// Helper test : forge un EnrichedSource minimal.
    fn mk_source(
        title: &str,
        link: &str,
        snippet: &str,
        content: Option<String>,
        compressed: Option<String>,
    ) -> EnrichedSource {
        EnrichedSource {
            title: title.to_string(),
            link: link.to_string(),
            snippet: snippet.to_string(),
            content,
            compressed,
            fetch_method: "snippet",
            fetch_ms: None,
            word_count: 0,
        }
    }

    #[test]
    fn build_context_prefers_compressed_over_content() {
        let src = mk_source(
            "T",
            "https://x",
            "snip",
            Some("LONG CONTENT BODY".repeat(200)),
            Some("Compressed sentence factual.".to_string()),
        );
        let ctx = build_context_for_llm(&[src]);
        assert!(ctx.contains("Compressed sentence factual."));
        assert!(!ctx.contains("LONG CONTENT BODY"));
        assert!(ctx.contains("Résumé orienté requête"));
    }

    #[test]
    fn build_context_falls_back_to_content_when_no_compressed() {
        let src = mk_source(
            "T",
            "https://x",
            "snip",
            Some("Some markdown body.".to_string()),
            None,
        );
        let ctx = build_context_for_llm(&[src]);
        assert!(ctx.contains("Contenu :"));
        assert!(ctx.contains("Some markdown body."));
        assert!(!ctx.contains("Résumé orienté requête"));
    }

    #[test]
    fn build_context_falls_back_to_snippet_when_neither() {
        let src = mk_source("T", "https://x", "Only snippet here", None, None);
        let ctx = build_context_for_llm(&[src]);
        assert!(ctx.contains("> Only snippet here"));
        assert!(!ctx.contains("Contenu :"));
        assert!(!ctx.contains("Résumé orienté requête"));
    }

    #[test]
    fn build_context_caps_raw_content_at_1500_chars() {
        // 5000 chars → cap doit kick in (le résultat doit contenir <= 1500 chars
        // de body, plus le préfixe + ligne de séparation).
        let long: String = "a".repeat(5000);
        let src = mk_source("T", "https://x", "snip", Some(long), None);
        let ctx = build_context_for_llm(&[src]);
        // On vérifie qu'aucune séquence > 1500 'a' consécutifs n'apparaît :
        // la troncature char-based limite à 1500.
        let max_run = ctx
            .as_bytes()
            .iter()
            .fold((0usize, 0usize), |(cur, max), &b| {
                if b == b'a' {
                    let c = cur + 1;
                    (c, max.max(c))
                } else {
                    (0, max)
                }
            })
            .1;
        assert!(max_run <= 1500, "got run of {} 'a's, expected ≤ 1500", max_run);
    }

    #[test]
    fn build_context_ignores_blank_compressed() {
        // compressed = whitespace only → tomber sur content
        let src = mk_source(
            "T",
            "https://x",
            "snip",
            Some("Raw body content.".to_string()),
            Some("   \n   ".to_string()),
        );
        let ctx = build_context_for_llm(&[src]);
        assert!(ctx.contains("Raw body content."));
        // Pas de bloc "Résumé orienté requête" pour un compressed blanc.
        assert!(!ctx.contains("Résumé orienté requête"));
    }

    #[test]
    fn enrichment_config_for_depth() {
        let fast = EnrichmentConfig::for_depth(AnswerDepth::Fast);
        assert_eq!(fast.fetch_top_k, 0);

        let balanced = EnrichmentConfig::for_depth(AnswerDepth::Balanced);
        assert_eq!(balanced.fetch_top_k, 3);
        assert!(balanced.allow_v8_fallback);

        let deep = EnrichmentConfig::for_depth(AnswerDepth::Deep);
        assert_eq!(deep.fetch_top_k, 5);
        assert!(deep.allow_v8_fallback);
    }
}

