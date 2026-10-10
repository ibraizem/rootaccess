use axum::{
    extract::Request,
    http::StatusCode,
    middleware::Next,
    response::Response,
    routing::{get, post},
    Router,
};
use axum_prometheus::PrometheusMetricLayer;
use prometheus::Encoder;
use std::sync::Arc;
use tower_http::cors::{AllowOrigin, CorsLayer};

/// Préfixes "API" — leurs 404 doivent rester 404 (JSON propre) et ne pas
/// déclencher le SPA fallback.
const API_PREFIXES: &[&str] = &[
    "/health",
    "/metrics",
    "/auth/",
    "/v1/",
    "/v2/",
    "/dashboard/",
    "/admin/",
    "/public/",
    "/billing/",
    "/webhook/",
];

/// Force le statut HTTP 200 quand le SPA fallback (ServeDir → index.html) renvoie
/// 404 sur une route SPA. Restreint aux chemins non-API : si le path commence
/// par un préfixe API, le 404 est préservé pour ne pas masquer les erreurs API.
async fn force_spa_200(req: Request, next: Next) -> Response {
    let is_api_path = {
        let p = req.uri().path();
        API_PREFIXES.iter().any(|prefix| p.starts_with(prefix))
    };
    let mut resp = next.run(req).await;
    if !is_api_path && resp.status() == StatusCode::NOT_FOUND {
        let is_html = resp
            .headers()
            .get(axum::http::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.starts_with("text/html"))
            .unwrap_or(false);
        if is_html {
            *resp.status_mut() = StatusCode::OK;
        }
    }
    resp
}

use crate::auth;
use crate::handlers;
use crate::handlers::chat;
use crate::handlers::neuro_web;
use crate::middleware;
use crate::models::AppState;
use crate::openapi::ApiDoc;
use utoipa::OpenApi;

/// Swagger UI page served at `/api-reference`. Loads the Swagger UI assets from
/// the unpkg CDN and points them at `/api-reference/openapi.json`.
const SWAGGER_UI_HTML: &str = r##"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <title>RootAccess API — Reference</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <style>body { margin: 0; background: #1b1b1b; }</style>
</head>
<body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
        window.onload = () => {
            window.ui = SwaggerUIBundle({
                url: "/api-reference/openapi.json",
                dom_id: "#swagger-ui",
                deepLinking: true,
                presets: [SwaggerUIBundle.presets.apis],
                layout: "BaseLayout",
                tryItOutEnabled: true,
                persistAuthorization: true,
            });
        };
    </script>
</body>
</html>"##;

/// Construction du routeur principal (Neuro API's)
pub fn create_router(state: Arc<AppState>) -> Router {
    // 1. Métriques Prometheus
    let (prometheus_layer, _metric_handle) = PrometheusMetricLayer::pair();

    // 2. CORS — Localhost toujours autorisé + origines configurables
    let allowed_origins_str = std::env::var("ALLOWED_ORIGINS")
        .unwrap_or_else(|_| "https://api.rootaccess.io,https://app.rootaccess.io".to_string());
    let allowed_origins: Vec<String> = allowed_origins_str
        .split(',')
        .map(|s| s.trim().to_string())
        .collect();

    // CORS : les navigateurs récents (FF 90+, Chrome 102+) IGNORENT
    // `Access-Control-Allow-Headers: *` quand le client envoie l'en-tête
    // `Authorization`. Il FAUT lister explicitement les headers requis.
    // Cf. https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Headers
    use axum::http::{header, Method};
    let cors = CorsLayer::default()
        .allow_origin(AllowOrigin::predicate(move |origin, _| {
            let origin_str = origin.to_str().unwrap_or("");
            // Localhost toujours autorisé (dev + test)
            if origin_str.starts_with("http://localhost")
                || origin_str.starts_with("http://127.0.0.1")
                || origin_str.starts_with("http://0.0.0.0")
            {
                return true;
            }
            // Check contre la liste configurée
            allowed_origins.iter().any(|allowed| allowed == origin_str)
        }))
        .allow_methods([
            Method::GET, Method::POST, Method::PUT, Method::PATCH,
            Method::DELETE, Method::OPTIONS, Method::HEAD,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::ORIGIN,
            header::USER_AGENT,
            header::CACHE_CONTROL,
            // Headers custom RootAccess
            header::HeaderName::from_static("x-api-key"),
            header::HeaderName::from_static("x-requested-with"),
        ])
        .expose_headers([
            header::CONTENT_TYPE,
            header::CONTENT_LENGTH,
            // Permet au frontend de lire les headers de rate-limit / billing.
            header::HeaderName::from_static("x-ratelimit-remaining"),
            header::HeaderName::from_static("x-ratelimit-reset"),
            header::HeaderName::from_static("x-credits-remaining"),
        ])
        .max_age(std::time::Duration::from_secs(3600));

    // 3. Préparation Middleware
    // Le Rate Limiting dynamique est injecté plus bas via `middleware::rate_limit`

    // 4. Routes Publiques (Health, Auth, Metrics, OpenAPI/Swagger)
    let public_routes = Router::new()
        // OpenAPI spec served as JSON for SDK generators (Stainless, Postman, Insomnia…)
        .route(
            "/api-reference/openapi.json",
            get(|| async { axum::Json(ApiDoc::openapi()) }),
        )
        // Swagger UI — human-friendly explorer of the API
        .route(
            "/api-reference",
            get(|| async {
                (
                    [(axum::http::header::CONTENT_TYPE, "text/html; charset=utf-8")],
                    SWAGGER_UI_HTML,
                )
            }),
        )
        .route("/health", get(handlers::health_check))
        .route("/v1/status", get(handlers::status::status_handler))
        .route("/v1/model/info", get(handlers::model_info))
        // Liste des modèles dispo (multi-pool local + distants si clés OK).
        // Public (compat OpenAI `/v1/models`), pas de billing dessus.
        .route("/v1/models", get(handlers::list_models::list_models_handler))
        .route("/auth/register", post(auth::handlers::register))
        .route("/auth/login", post(auth::handlers::login))
        .route("/webhook/stripe", post(handlers::stripe::webhook_handler))
        .route(
            "/public/neuro-web/stream",
            post(neuro_web::neuro_web_stream),
        )
        .route("/public/neuro-web/chat", post(chat::neuro_chat_stream))
        // /public/leads/sample — Free tool LP Allax (3 leads gratuit). Gates
        // intégrés au handler : fingerprint + email + IP + cookie. Pas de
        // middleware public_demo_gate ici car les gates et l'INSERT audit
        // demandent le body parsé.
        .route(
            "/public/leads/sample",
            post(handlers::public_leads::public_leads_sample_handler),
        )
        // ── Démos publiques /public/<api> ──────────────────────────────────
        // Auth-less, rate-limit IP strict (10 req/min/IP, env
        // `PUBLIC_RATE_LIMIT_PER_MIN`), body 50KB max. Le middleware
        // `public_demo_gate` injecte un Claims anonyme (Uuid::nil()) →
        // les handlers `/v1/*` réutilisés skip silencieusement le billing
        // (cf. api_log.rs::log_usage early-return).
        .merge(
            Router::new()
                .route("/public/translate", post(handlers::translate::translate_handler))
                .route("/public/rephrase", post(handlers::rephrase::rephrase_handler))
                .route("/public/scrape", post(handlers::scrape_handler))
                .route("/public/crawl", post(handlers::crawl_handler))
                .route("/public/map", post(handlers::map_handler))
                .route("/public/search", post(handlers::search_handler))
                .route("/public/transcript", post(handlers::transcript_handler))
                .route("/public/route/classify", post(handlers::route_handler))
                .route("/public/embed", post(handlers::embed::embed_handler))
                .route("/public/brand", post(handlers::brand::brand_handler))
                .route("/public/diff", post(handlers::diff::diff_handler))
                .route("/public/batch", post(handlers::batch::batch_handler))
                .route("/public/documents/parse", post(handlers::documents_handler))
                .route("/public/maps/search", post(handlers::maps::maps_search_handler))
                .layer(tower_http::limit::RequestBodyLimitLayer::new(64 * 1024))
                .layer(axum::middleware::from_fn_with_state(
                    state.clone(),
                    middleware::public_demo::public_demo_gate,
                )),
        )
        .route("/v1/tts", post(handlers::tts::tts_handler).layer(axum::extract::DefaultBodyLimit::max(50 * 1024 * 1024)))
        .route("/v1/tts/extract-speaker", post(handlers::tts::extract_speaker_handler).layer(axum::extract::DefaultBodyLimit::max(50 * 1024 * 1024)))
        .route("/v1/tts/history", get(handlers::tts::tts_history))
        .route("/v1/tts/files/:id", get(handlers::tts::tts_file))
        .route("/v1/tts/speakers/:id", get(handlers::tts::tts_speaker_file))
        .route("/v1/tts/speakers", get(handlers::tts::tts_list_speakers))
        .route("/v1/tts/speakers/:id/rename", axum::routing::patch(handlers::tts::tts_rename_speaker))
        .route("/v1/tts/speakers/:id", axum::routing::delete(handlers::tts::tts_delete_speaker))
        .route("/v1/answer/ws", get(handlers::answer_ws::answer_ws_handler))
        .route("/r/:slug", get(handlers::permalink_handler))
        .route("/c/:slug", get(handlers::conversations::public_conversation_html_handler))
        .route(
            "/metrics",
            get(move || async move {
                let encoder = prometheus::TextEncoder::new();
                let mut buffer = Vec::new();
                encoder.encode(&prometheus::gather(), &mut buffer).unwrap();
                String::from_utf8(buffer).unwrap()
            }),
        );

    // 5. Routes API V1 (Protégées par JWT + Rate Limit)
    let mut api_routes = Router::new()
        // Auth Info
        .route("/auth/me", get(auth::handlers::me))
        // Dashboard
        .route(
            "/dashboard/stats",
            get(handlers::dashboard::get_dashboard_stats),
        )
        .route(
            "/dashboard/settings",
            axum::routing::patch(handlers::dashboard::update_org_settings),
        )
        .route(
            "/dashboard/keys",
            get(handlers::keys::list_keys).post(handlers::keys::create_key),
        )
        .route(
            "/dashboard/keys/:id",
            axum::routing::delete(handlers::keys::revoke_key).patch(handlers::keys::update_key),
        )
        // BYOK : clés API tierces (OpenAI/Anthropic/Cerebras) apportées par
        // l'utilisateur. Auth requis, pas facturé (la gestion des clés est gratuite).
        .route(
            "/v1/byok/keys",
            get(handlers::byok::list_keys).post(handlers::byok::register_key),
        )
        .route(
            "/v1/byok/keys/:id",
            axum::routing::delete(handlers::byok::revoke_key),
        )
        // User preferences (answer_depth + extras) — read par /v1/answer pour
        // appliquer les défauts user-side. Auth requise, non facturé.
        .route(
            "/v1/user/preferences",
            get(handlers::user_preferences::get_preferences)
                .patch(handlers::user_preferences::patch_preferences),
        )
        .route("/dashboard/usage", get(handlers::usage_handler))
        // History des permalinks (lecture, non facturé)
        .route(
            "/v1/answers/recent",
            get(handlers::permalink::recent_answers_handler),
        )
        // Conversations multi-tours (lecture, non facturé)
        .route(
            "/v1/conversations/recent",
            get(handlers::conversations::recent_conversations_handler),
        )
        .route(
            "/v1/conversations/:slug",
            get(handlers::conversations::get_conversation_json_handler),
        )
        .route(
            "/v1/conversations/:slug/fork",
            post(handlers::conversations::fork_conversation_handler),
        )
        // RAG corpus privé (auth, non facturé : CRUD + ingestion)
        .route(
            "/v1/corpus",
            get(handlers::corpus::list_corpora_handler)
                .post(handlers::corpus::create_corpus_handler),
        )
        .route(
            "/v1/corpus/:id",
            axum::routing::delete(handlers::corpus::delete_corpus_handler),
        )
        .route(
            "/v1/corpus/:id/documents",
            post(handlers::corpus::upload_document_handler),
        )
        .route(
            "/v1/corpus/chunks/:id",
            get(handlers::corpus::get_chunk_handler),
        )
        // Billing (Stripe — PAYG only, no subscription mode)
        .route(
            "/billing/portal",
            post(handlers::stripe::create_portal_session),
        )
        .route(
            "/billing/add-funds",
            post(handlers::stripe::create_add_funds_session),
        );

    // --- APIs RootAccess (Facturables) ---
    let root_access = Router::new()
        .route("/v1/search", post(handlers::search_handler))
        .route("/v1/scrape", post(handlers::scrape_handler))
        .route("/v1/scrape/compare", post(handlers::compare::compare_handler))
        .route("/v1/map", post(handlers::map_handler))
        .route("/v1/translate", post(handlers::translate::translate_handler))
        .route("/v1/translate/stream", post(handlers::translate::translate_stream_handler))
        .route("/v1/rephrase", post(handlers::rephrase::rephrase_handler))
        .route("/v1/rephrase/stream", post(handlers::rephrase::rephrase_stream_handler))
        .route("/v1/maps/search", post(handlers::maps::maps_search_handler))
        .route("/v1/maps/reviews", post(handlers::maps::maps_reviews_handler))
        .route("/v1/maps/photos", post(handlers::maps::maps_photos_handler))
        .route(
            "/v1/maps/jobs",
            post(handlers::maps_jobs::enqueue_handler)
                .get(handlers::maps_jobs::list_jobs_handler),
        )
        .route(
            "/v1/maps/jobs/:id",
            get(handlers::maps_jobs::get_job_handler),
        )
        .route("/v1/answer", post(handlers::answer_handler))
        .route("/v1/chat", post(chat::neuro_chat_stream))
        .route("/v1/transcript", post(handlers::transcript_handler))
        .route("/v1/transcribe", post(handlers::whisper::transcribe_handler))
        .route("/v1/whisper/info", get(handlers::whisper::whisper_info_handler))
        .route("/v1/crawl", post(handlers::crawl_handler))
        .route("/v1/crawl/stream", post(handlers::crawl_stream::crawl_stream_handler))
        // F10 — Brand identity / diff snapshot / batch multi-URLs
        .route("/v1/brand", post(handlers::brand::brand_handler))
        .route("/v1/diff", post(handlers::diff::diff_handler))
        .route("/v1/batch", post(handlers::batch::batch_handler))
        // Candle BGE-m3 embeddings API publique (compatible OpenAI /v1/embeddings).
        .route("/v1/embed", post(handlers::embed::embed_handler))
        .route("/v1/documents/parse", post(handlers::documents_handler))
        .route("/v1/documents/parse-bytes", post(handlers::parse_bytes_handler))
        .route("/v1/route/classify", post(handlers::route_handler))
        .route("/v1/mcp", post(crate::mcp::mcp_handler))
        .route(
            "/v1/monitor",
            post(handlers::monitor::create_monitor)
                .get(handlers::monitor::list_monitors),
        )
        .route(
            "/v1/monitor/:id",
            axum::routing::patch(handlers::monitor::update_monitor_status)
                .delete(handlers::monitor::delete_monitor),
        )
        // /v1/leads/* — Lead generation pipeline (discover + extract + bulk async jobs).
        // Compose map+embed+scrape+brand+LeadExtractor en interne. Worker
        // `neuro-worker` consomme les jobs bulk via Redis Streams.
        .route("/v1/leads/discover", post(handlers::leads::leads_discover_handler))
        .route("/v1/leads/extract", post(handlers::leads::leads_extract_handler))
        .route(
            "/v1/leads/jobs",
            post(handlers::leads::leads_jobs_create_handler)
                .get(handlers::leads::leads_jobs_list_handler),
        )
        .route(
            "/v1/leads/jobs/:id",
            get(handlers::leads::leads_jobs_get_handler),
        )
        .route(
            "/v1/leads/jobs/:id/leads",
            get(handlers::leads::leads_jobs_drill_handler),
        )
        // /v1/solar/* — analyse PVGIS + simulation économique FR (Allax CRM).
        .route("/v1/solar/analyze", post(handlers::solar::solar_analyze_handler))
        .route("/v1/solar/simulate", post(handlers::solar::solar_simulate_handler))
        .route("/v1/solar/estimate", post(handlers::solar::solar_estimate_handler))
        // /v1/solar/jobs — batch async (pattern leads_jobs, stream neuro:solar:estimate).
        .route(
            "/v1/solar/jobs",
            post(handlers::solar::solar_jobs_create_handler)
                .get(handlers::solar::solar_jobs_list_handler),
        )
        .route("/v1/solar/jobs/:id", get(handlers::solar::solar_jobs_get_handler))
        .route(
            "/v1/solar/jobs/:id/results",
            get(handlers::solar::solar_jobs_results_handler),
        )
        // /v2/leads/* — Premium AI Lead generation pipeline (Allax)
        .route(
            "/v2/leads/discover",
            post(handlers::leads_v2::leads_discover_handler),
        )
        .route(
            "/v2/leads/extract",
            post(handlers::leads_v2::leads_extract_handler),
        )
        .route(
            "/v2/leads/enrich-phone",
            post(handlers::leads_v2::leads_enrich_phone_handler),
        )
        .route(
            "/v2/leads/jobs",
            post(handlers::leads_v2::leads_jobs_create_handler)
                .get(handlers::leads_v2::leads_jobs_list_handler),
        )
        .route(
            "/v2/leads/jobs/:id",
            get(handlers::leads_v2::leads_jobs_get_handler),
        )
        .route(
            "/v2/leads/jobs/:id/leads",
            get(handlers::leads_v2::leads_jobs_drill_handler),
        )
        // /v2/extract — multi-mode web extraction API
        .route(
            "/v2/extract",
            post(handlers::extract::extract_handler),
        )
        // /v1/workspaces/* — Allax Research "Brain" workspaces : CRUD +
        // ingestion URL/texte + deep search fusion web+corpus + historique
        // sessions + export markdown.
        .route(
            "/v1/workspaces",
            post(handlers::workspaces::create_workspace_handler)
                .get(handlers::workspaces::list_workspaces_handler),
        )
        .route(
            "/v1/workspaces/:id",
            get(handlers::workspaces::get_workspace_handler)
                .patch(handlers::workspaces::update_workspace_handler)
                .delete(handlers::workspaces::delete_workspace_handler),
        )
        .route(
            "/v1/workspaces/:id/ingest",
            post(handlers::workspaces::ingest_workspace_handler),
        )
        .route(
            "/v1/workspaces/:id/search",
            post(handlers::workspaces::search_workspace_handler),
        )
        .route(
            "/v1/workspaces/:id/library",
            get(handlers::workspaces::library_workspace_handler),
        )
        .route(
            "/v1/workspaces/:id/documents/:doc_id",
            axum::routing::delete(handlers::workspaces::delete_document_handler),
        )
        .route(
            "/v1/workspaces/:id/sessions",
            get(handlers::workspaces::list_sessions_handler),
        )
        .route(
            "/v1/workspaces/:id/sessions/:session_id",
            get(handlers::workspaces::get_session_handler),
        )
        .route(
            "/v1/workspaces/:id/sessions/:session_id/export",
            get(handlers::workspaces::export_session_handler),
        )
        // /v1/connectors/* — Destinations d'export config par org (S3 / GCS /
        // Sheets / Supabase / Webhook). Réutilisé par /v1/leads/jobs,
        // /v1/maps/jobs, /v1/crawl/stream pour pousser les résultats en fin
        // de job. Credentials chiffrés AES-256-GCM via BYOK master key.
        .route(
            "/v1/connectors",
            post(handlers::connectors::create_connector)
                .get(handlers::connectors::list_connectors),
        )
        .route(
            "/v1/connectors/:id",
            get(handlers::connectors::get_connector)
                .patch(handlers::connectors::update_connector)
                .delete(handlers::connectors::delete_connector),
        )
        .route(
            "/v1/connectors/:id/test",
            post(handlers::connectors::test_connector),
        )
        .route(
            "/v1/connectors/:id/push",
            post(handlers::connectors::push_to_connector),
        )
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            middleware::billing::check_credits,
        ))
        // Kill-switch admin par endpoint (`admin:api:<endpoint>:enabled` Redis).
        // Appliqué AVANT billing dans l'exécution (= AVANT dans la chaîne tower =
        // ajouté APRÈS dans le code) pour qu'un endpoint suspendu retourne 503
        // sans débit ni résolution d'idempotency.
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            middleware::api_enabled::api_enabled_layer,
        ))
        // Idempotency-Key middleware (Stripe-style). DOIT être appliqué APRÈS
        // billing dans le code (donc en outer wrapper dans la chaîne tower) :
        // sur cache hit, le handler ET billing::check_credits sont court-circuités,
        // donc pas de double débit sur retry.
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            middleware::idempotency::idempotency,
        ));

    let admin_routes = Router::new()
        .route("/stats", get(handlers::admin::admin_stats))
        .route("/users", get(handlers::admin::admin_list_users))
        .route(
            "/users/:id/credits",
            axum::routing::patch(handlers::admin::admin_update_credits),
        )
        .route(
            "/users/:id/role",
            axum::routing::patch(handlers::admin::admin_update_role),
        )
        .route("/orgs", get(handlers::admin::admin_list_orgs))
        .route(
            "/orgs/:id/tier",
            axum::routing::patch(handlers::admin::admin_update_tier),
        )
        .route("/usage", get(handlers::admin::admin_usage))
        .route("/rate-limits", get(handlers::admin::admin_rate_limits))
        .route(
            "/system/diagnostics",
            get(handlers::admin::admin_system_diagnostics),
        )
        .route(
            "/system/settings",
            get(handlers::admin::admin_get_system_settings)
                .patch(handlers::admin::admin_update_system_settings),
        )
        // Gestion des modèles AIC
        .route(
            "/lab/model/import",
            post(handlers::admin::admin_import_model)
                .layer(axum::extract::DefaultBodyLimit::disable()),
        )
        .route(
            "/lab/model/import-direct",
            post(handlers::admin::admin_import_aic_direct)
                .layer(axum::extract::DefaultBodyLimit::disable()),
        )
        .route("/lab/model/load", post(handlers::admin::admin_load_model))
        // Slots LLM publics V3 (ra_rapide / ra_equilibre) : configure / clear / list.
        // Remplace progressivement /engines (legacy, retiré en phase E).
        .route("/llm/slots", get(handlers::admin_slots::list_slots))
        .route(
            "/llm/slots/:slot_name",
            post(handlers::admin_slots::configure_slot)
                .delete(handlers::admin_slots::clear_slot),
        )
        // Multi-engine V2 (legacy) : liste live, unload, set-default
        .route("/engines", get(handlers::admin::admin_list_engines))
        .route(
            "/engines/:name",
            axum::routing::delete(handlers::admin::admin_unload_engine),
        )
        .route(
            "/engines/:name/default",
            axum::routing::put(handlers::admin::admin_set_default_engine),
        )
        .route("/lab/models", get(handlers::admin::admin_list_models))
        .route(
            "/lab/models/:id",
            axum::routing::delete(handlers::admin::admin_delete_model),
        )
        // Scan FS : détecte les .gguf déposés à la main dans models/
        .route("/lab/scan", get(handlers::admin::admin_scan_models))
        .route("/lab/scan/register", post(handlers::admin::admin_register_orphan))
        // ra-pilot proxy pool : monitoring + blacklist manuel
        .route("/pilot/proxies", get(handlers::admin::admin_pilot_proxies_stats))
        .route("/pilot/proxies/blacklist", post(handlers::admin::admin_pilot_blacklist_proxy))
        // Kill-switch APIs : liste + toggle d'un endpoint /v1/* (admin only).
        .route("/apis", get(handlers::admin::admin_list_apis))
        .route("/apis/:endpoint/toggle", post(handlers::admin::admin_toggle_api))
        // Slots embeddings publics V3 (allax_embed_fast / allax_embed_multi) :
        // symétrique slots LLM. List / configure / clear / set-default.
        .route(
            "/embedding/slots",
            get(handlers::admin_embedding_slots::list_embedding_slots),
        )
        .route(
            "/embedding/slots/:slot_name",
            post(handlers::admin_embedding_slots::configure_embedding_slot)
                .delete(handlers::admin_embedding_slots::clear_embedding_slot),
        )
        .route(
            "/embedding/default",
            post(handlers::admin_embedding_slots::set_default_embedding_slot),
        )
        // Provider keys remote (cerebras/groq/gemini/openai/anthropic) chiffrées.
        .route("/providers", get(handlers::admin::admin_list_providers))
        .route(
            "/providers/:provider",
            axum::routing::put(handlers::admin::admin_upsert_provider_key)
                .delete(handlers::admin::admin_delete_provider_key),
        )
        .route("/providers/:provider/test", post(handlers::admin::admin_test_provider_key))
        // Bull Board-équivalent : snapshot streams Redis + monitor_jobs + maps_jobs
        .route("/queues", get(handlers::admin::admin_queues))
        .route(
            "/queues/streams/:name/trim",
            post(handlers::admin::admin_queues_trim_stream),
        )
        .route_layer(axum::middleware::from_fn(
            middleware::admin_guard::require_admin,
        ));

    api_routes = api_routes
        .merge(root_access)
        .nest("/admin", admin_routes)
        // Rate Limiting Dynamique (Free/Pro/Enterprise).
        // `route_layer` (vs `layer`) attache le middleware UNIQUEMENT aux routes
        // déjà définies dans ce Router. Sans ça, axum propage le middleware au
        // fallback global (ServeDir SPA) → toute requête vers `/`, `/assets/*`
        // ou `/product/*` se voit retourner 401 par jwt_auth.
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            middleware::rate_limit_lua::rate_limit,
        ))
        // Middleware Auth (Bearer Token JWT ou X-API-Key).
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            middleware::auth::jwt_auth,
        ));

    // 6. Frontends statiques (Vite builds).
    //
    // Deux LP servies par le même binaire :
    //  - `/`        → rootaccess.io (developer-facing). FRONTEND_DIST, défaut "frontend/dist".
    //  - `/allax/*` → allax.com (CEO/business-facing). ALLAX_LP_DIST, défaut "allax_lead/dist".
    //
    // En prod un reverse proxy peut router par Host header :
    //  - rootaccess.io → forward to /
    //  - allax.com     → forward to /allax/
    // En dev local, on accède à `http://localhost:3000/allax/` directement.
    //
    // Chaque LP est servie en SPA fallback (404 → index.html). Vite doit builder
    // allax_lead avec `base: '/allax/'` pour que les URLs des assets soient correctes.
    let frontend_dist = std::env::var("FRONTEND_DIST")
        .unwrap_or_else(|_| "frontend/dist".to_string());
    let serve_frontend = std::path::Path::new(&frontend_dist).is_dir();

    let allax_lp_dist = std::env::var("ALLAX_LP_DIST")
        .unwrap_or_else(|_| "allax_lead/dist".to_string());
    let serve_allax_lp = std::path::Path::new(&allax_lp_dist).is_dir();

    // 7. Assemblage
    let mut app = Router::new()
        .merge(public_routes)
        .merge(api_routes);

    if serve_allax_lp {
        use tower_http::services::{ServeDir, ServeFile};
        let index_path = std::path::Path::new(&allax_lp_dist).join("index.html");
        let serve_dir = ServeDir::new(&allax_lp_dist)
            .not_found_service(ServeFile::new(index_path));
        // nest_service strip le prefix `/allax` avant lookup dans le dist.
        app = app.nest_service("/allax", serve_dir);
        tracing::info!("🌐 LP Allax servie depuis '{}' sur /allax/*", allax_lp_dist);
    }

    if serve_frontend {
        use tower_http::services::{ServeDir, ServeFile};
        let index_path = std::path::Path::new(&frontend_dist).join("index.html");
        // SPA fallback : tout 404 dans ServeDir tombe sur index.html → React Router gère.
        // Le statut est rectifié en 200 par le middleware `force_spa_200` ci-dessous,
        // car les API JSON renvoient leurs propres 404 (différencié par content-type).
        let serve_dir = ServeDir::new(&frontend_dist)
            .not_found_service(ServeFile::new(index_path));
        app = app
            .fallback_service(serve_dir)
            .layer(axum::middleware::from_fn(force_spa_200));
        tracing::info!("🌐 Frontend rootaccess servi depuis '{}'", frontend_dist);
    }

    app
        // Le CORS doit TOUJOURS être le layer le plus externe
        .layer(cors)
        .layer(prometheus_layer)
        .with_state(state)
}
