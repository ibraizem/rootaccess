//! OpenAPI 3.0 spec for the public RootAccess API.
//!
//! The spec is exposed as JSON at `/api-reference/openapi.json` and rendered
//! by Swagger UI at `/api-reference`. Both routes are mounted unauthenticated
//! in [`crate::router`].
//!
//! The spec is auto-generated from `#[utoipa::path(...)]` annotations on each
//! handler and from `#[derive(ToSchema)]` on the request/response structs
//! (`crate::models`, `crate::auth::handlers`, `crate::handlers::stripe`).
//!
//! Adding a new endpoint to the spec is a 2-step process :
//!   1. Annotate the handler function with `#[utoipa::path(...)]`.
//!   2. Register it under `paths(...)` in the [`ApiDoc`] derive below.
//!
//! Adding a new schema (DTO) is a 2-step process :
//!   1. `#[derive(ToSchema)]` on the struct/enum.
//!   2. Register it under `components(schemas(...))` in [`ApiDoc`].

use utoipa::{
    openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme},
    Modify, OpenApi,
};

/// Adds the Bearer JWT and X-API-Key security schemes to the generated spec.
pub struct SecurityAddon;

impl Modify for SecurityAddon {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        if let Some(components) = openapi.components.as_mut() {
            components.add_security_scheme(
                "bearer_jwt",
                SecurityScheme::Http(
                    HttpBuilder::new()
                        .scheme(HttpAuthScheme::Bearer)
                        .bearer_format("JWT")
                        .description(Some(
                            "Short-lived JWT issued by /auth/login or /auth/register",
                        ))
                        .build(),
                ),
            );
            components.add_security_scheme(
                "api_key",
                SecurityScheme::ApiKey(utoipa::openapi::security::ApiKey::Header(
                    utoipa::openapi::security::ApiKeyValue::new("X-API-Key"),
                )),
            );
        }
    }
}

#[derive(OpenApi)]
#[openapi(
    info(
        title = "RootAccess API",
        version = "2.0.0",
        description = "The Web API for AI Agents — search, scrape, answer, crawl, map, MCP, and more. Pay-per-use, no subscription. €2 free credits on signup.\n\n**Idempotency-Key** (Stripe-style replay safety): every POST/PATCH/DELETE accepts the `Idempotency-Key: <uuid>` request header. The first successful JSON 2xx response is cached for 24h, scoped by (organization, method, path, key). Retries with the same key return the cached body verbatim with `Idempotent-Replayed: true` — no double billing, no duplicate side effects. Replays carrying a **different body** for the same key are rejected with `422 idempotency_key_in_use`.",
        contact(
            name = "RootAccess",
            url = "https://rootaccess.io",
            email = "support@rootaccess.io",
        ),
        license(name = "Proprietary"),
    ),
    servers(
        (url = "https://rootaccess.io", description = "Production"),
        (url = "http://localhost:3000",  description = "Local development"),
    ),
    paths(
        // Auth
        crate::auth::handlers::register,
        crate::auth::handlers::login,
        crate::auth::handlers::me,

        // RootAccess APIs (billable)
        crate::handlers::search::search_handler,
        crate::handlers::scrape::scrape_handler,
        crate::handlers::map::map_handler,
        crate::handlers::answer::answer_handler,
        crate::handlers::transcript::transcript_handler,
        crate::handlers::crawl::crawl_handler,
        crate::handlers::documents::documents_handler,
        crate::handlers::translate::translate_handler,
        crate::handlers::translate::translate_stream_handler,
        crate::handlers::rephrase::rephrase_handler,
        crate::handlers::rephrase::rephrase_stream_handler,

        // Maps (Google Maps POIs, reviews, bulk jobs)
        crate::handlers::maps::maps_search_handler,
        crate::handlers::maps::maps_reviews_handler,
        crate::handlers::maps_jobs::enqueue_handler,
        crate::handlers::maps_jobs::list_jobs_handler,
        crate::handlers::maps_jobs::get_job_handler,

        // Smart Router
        crate::handlers::route::route_handler,

        // Brand identity / diff / batch
        crate::handlers::brand::brand_handler,
        crate::handlers::diff::diff_handler,
        crate::handlers::batch::batch_handler,

        // MCP server (JSON-RPC 2.0 endpoint exposing 17 tools 1:1 with billable APIs)
        crate::mcp::protocol::mcp_handler,

        // Public status page feed
        crate::handlers::status::status_handler,

        // Trigger-based monitoring
        crate::handlers::monitor::create_monitor,
        crate::handlers::monitor::list_monitors,
        crate::handlers::monitor::update_monitor_status,
        crate::handlers::monitor::delete_monitor,

        // Lead generation pipeline (discover + extract + bulk async)
        crate::handlers::leads::leads_discover_handler,
        crate::handlers::leads::leads_extract_handler,
        crate::handlers::leads::leads_jobs_create_handler,
        crate::handlers::leads::leads_jobs_list_handler,
        crate::handlers::leads::leads_jobs_get_handler,
        crate::handlers::leads::leads_jobs_drill_handler,
        crate::handlers::leads_v2::leads_enrich_phone_handler,

        // Export connectors (S3 / GCS / Sheets / Supabase / Webhook).
        // Réutilisé par /v1/leads/jobs, /v1/maps/jobs, /v1/crawl/stream via
        // le sweeper background pour push les résultats en fin de job.
        crate::handlers::connectors::create_connector,
        crate::handlers::connectors::list_connectors,
        crate::handlers::connectors::get_connector,
        crate::handlers::connectors::update_connector,
        crate::handlers::connectors::delete_connector,
        crate::handlers::connectors::test_connector,
        crate::handlers::connectors::push_to_connector,

        // Free tool LP Allax (public, no auth, gated by fingerprint+email+IP+cookie)
        crate::handlers::public_leads::public_leads_sample_handler,

        // Solar Intelligence — PVGIS analysis + economic simulation FR (Allax CRM)
        crate::handlers::solar::solar_analyze_handler,
        crate::handlers::solar::solar_simulate_handler,
        crate::handlers::solar::solar_estimate_handler,
        crate::handlers::solar::solar_jobs_create_handler,
        crate::handlers::solar::solar_jobs_list_handler,
        crate::handlers::solar::solar_jobs_get_handler,
        crate::handlers::solar::solar_jobs_results_handler,

        // /v2/extract — multi-mode web extraction API
        crate::handlers::extract::extract_handler,

        // Allax Research workspaces ("Brain" — ingest + deep search + sessions + export)
        crate::handlers::workspaces::create_workspace_handler,
        crate::handlers::workspaces::list_workspaces_handler,
        crate::handlers::workspaces::get_workspace_handler,
        crate::handlers::workspaces::update_workspace_handler,
        crate::handlers::workspaces::delete_workspace_handler,
        crate::handlers::workspaces::ingest_workspace_handler,
        crate::handlers::workspaces::search_workspace_handler,
        crate::handlers::workspaces::library_workspace_handler,
        crate::handlers::workspaces::delete_document_handler,
        crate::handlers::workspaces::list_sessions_handler,
        crate::handlers::workspaces::get_session_handler,
        crate::handlers::workspaces::export_session_handler,
    ),
    components(schemas(
        // Auth
        crate::auth::handlers::RegisterRequest,
        crate::auth::handlers::LoginRequest,
        crate::auth::handlers::AuthResponse,
        crate::auth::handlers::UserResponse,

        // Search
        crate::models::SearchRequest,
        crate::models::SearchResponse,
        crate::models::SearchCluster,
        crate::models::SearchResultItem,
        crate::models::SearchMetadata,

        // Scrape
        crate::models::ScrapeRequest,
        crate::models::ScrapeResponse,
        crate::models::ScrapeMetadata,

        // Map
        crate::models::MapRequest,
        crate::models::MapResponse,

        // Answer
        crate::models::AnswerRequest,
        crate::models::AnswerResponse,
        crate::models::AnswerMetadata,

        // Transcript
        crate::models::TranscriptRequest,
        crate::models::TranscriptResponse,
        crate::models::TranscriptSegment,

        // Crawl
        crate::models::CrawlRequest,
        crate::models::CrawlResponse,
        crate::models::CrawlPage,

        // Documents
        crate::models::DocumentRequest,
        crate::models::DocumentResponse,

        // Translate
        crate::models::TranslateRequest,
        crate::models::TranslateResponse,
        crate::models::TranslationItem,
        crate::models::TranslateInput,

        // Rephrase (Write API)
        crate::models::RephraseRequest,
        crate::models::RephraseResponse,
        crate::models::RephraseItem,
        crate::models::RephraseInput,

        // Maps
        crate::models::MapsSearchRequest,
        crate::models::MapsSearchResponse,
        crate::models::PoiDTO,
        crate::models::MapsReviewsRequest,
        crate::models::MapsReviewsResponse,
        crate::models::ReviewDTO,
        crate::models::MapsJobRequest,
        crate::models::MapsJobCreated,
        crate::models::MapsJobQueryResult,
        crate::models::MapsJobStatusDTO,

        // Route
        crate::handlers::route::RouteRequest,
        crate::handlers::route::RouteResponse,

        // Brand / Diff / Batch
        crate::handlers::brand::BrandRequest,
        crate::handlers::diff::DiffRequest,
        crate::handlers::batch::BatchRequest,

        // Status
        crate::handlers::status::ServiceStatus,
        crate::handlers::status::RegionStatus,
        crate::handlers::status::StatusResponse,

        // Monitor
        crate::handlers::monitor::CreateMonitorRequest,
        crate::handlers::monitor::MonitorJob,
        crate::handlers::monitor::UpdateMonitorStatusRequest,

        // Leads (DTOs publics du pipeline lead-gen)
        crate::handlers::leads::LeadsDiscoverRequest,
        crate::handlers::leads::LeadsDiscoverResponse,
        crate::handlers::leads::DiscoverDomain,
        crate::handlers::leads::GoogleMapsData,
        crate::handlers::leads::ReviewSummary,
        crate::handlers::leads::DiscoverSources,
        crate::handlers::leads::LeadsExtractRequest,
        crate::handlers::leads::LeadsExtractResponse,
        crate::handlers::leads::LeadContact,
        crate::handlers::leads::LeadSignals,
        crate::handlers::leads::CompanyEnriched,
        crate::handlers::leads::EnrichedField,
        crate::handlers::leads::EnrichmentBlock,
        crate::handlers::leads::ExtractStats,
        crate::handlers::leads::LeadJobQuery,
        crate::handlers::leads::LeadsJobCreateRequest,
        crate::handlers::leads::LeadsJobCreated,
        crate::handlers::leads::LeadsJobStatusDTO,
        crate::handlers::leads::LeadsJobQueryProgress,
        crate::handlers::leads::LeadRowDTO,
        crate::handlers::leads::SignalEvidence,
        crate::handlers::leads::PhoneHit,
        crate::handlers::leads_v2::EnrichPhoneRequest,
        crate::handlers::leads_v2::EnrichPhoneResponse,
        crate::handlers::leads_contacts_db::ContactHit,
        crate::handlers::leads::TimedSignal,
        crate::handlers::leads::Recency,
        crate::handlers::leads::LeadsExportTarget,

        // Connectors (export destinations)
        crate::handlers::connectors::CreateConnectorRequest,
        crate::handlers::connectors::UpdateConnectorRequest,
        crate::handlers::connectors::ConnectorRowDto,
        crate::connectors::config::ConnectorConfig,
        crate::connectors::config::ConnectorCredentials,
        crate::connectors::config::Kind,
        crate::connectors::config::Format,
        crate::connectors::config::SheetsMode,
        crate::connectors::PushRequest,
        crate::connectors::PushResult,
        crate::connectors::TestResult,

        // Scoring (lead enrichment context)
        crate::scoring::ScoreContext,

        // Free tool LP (3 free leads)
        crate::handlers::public_leads::PublicLeadsSampleRequest,
        crate::handlers::public_leads::PublicLeadsSampleResponse,
        crate::handlers::public_leads::LeadSample,

        // Solar Intelligence (PVGIS + economic simulation FR) — moteur dans neuro-lib
        neuro_lib::solar::SolarInput,
        neuro_lib::solar::ResolvedInput,
        neuro_lib::solar::AnalyzeResponse,
        neuro_lib::solar::SimulateRequest,
        neuro_lib::solar::SimulateResponse,
        neuro_lib::solar::EstimateRequest,
        neuro_lib::solar::EstimateResponse,
        neuro_lib::solar::economics::Assumptions,
        neuro_lib::solar::economics::PowerTier,
        neuro_lib::solar::economics::Simulation,
        neuro_lib::solar::pvgis::AnalysisResult,
        crate::handlers::solar::SolarBatchItem,
        crate::handlers::solar::SolarJobCreateRequest,
        crate::handlers::solar::SolarJobCreated,
        crate::handlers::solar::SolarJobItemResult,
        crate::handlers::solar::SolarJobStatusDTO,

        // /v2/extract — multi-mode web extraction API
        crate::handlers::extract::ExtractRequest,
        crate::handlers::extract::ExtractResponse,
        crate::handlers::extract::ExtractModeResults,
        crate::handlers::extract::LinkItem,

        // Allax Research workspaces
        crate::handlers::workspaces::WorkspaceDTO,
        crate::handlers::workspaces::CreateWorkspaceRequest,
        crate::handlers::workspaces::UpdateWorkspaceRequest,
        crate::handlers::workspaces::IngestRequest,
        crate::handlers::workspaces::IngestResponse,
        crate::handlers::workspaces::WorkspaceSearchRequest,
        crate::handlers::workspaces::ResearchSessionDTO,
        crate::handlers::workspaces::SearchSource,
        crate::handlers::workspaces::WorkspaceLibrary,
        crate::handlers::workspaces::LibraryDocument,
    )),
    modifiers(&SecurityAddon),
    security(
        ("bearer_jwt" = []),
        ("api_key" = []),
    ),
    tags(
        (name = "auth",        description = "Account creation and authentication"),
        (name = "answer",      description = "Web-grounded LLM answers with citations"),
        (name = "search",      description = "Raw web search results"),
        (name = "scrape",      description = "Single-page content extraction"),
        (name = "crawl",       description = "Multi-page streaming crawler"),
        (name = "map",         description = "URL discovery on a domain"),
        (name = "documents",   description = "PDF and Office text extraction"),
        (name = "translate",   description = "Multi-language translation with formality, context, and glossary"),
        (name = "rephrase",    description = "AI rewriting / grammar / style adjustment (Write API)"),
        (name = "transcript",  description = "YouTube transcripts"),
        (name = "maps",        description = "Google Maps POIs, reviews, and bulk jobs"),
        (name = "route",       description = "Smart endpoint classifier"),
        (name = "brand",       description = "Brand identity snapshot (logo, palette, fonts, favicon)"),
        (name = "diff",        description = "Diff between two URL snapshots"),
        (name = "batch",       description = "Batch N scrape requests in one round-trip"),
        (name = "mcp",         description = "Model Context Protocol bridge"),
        (name = "status",      description = "Public platform health"),
        (name = "monitor",     description = "Trigger-based recurring monitoring with webhook delivery"),
        (name = "leads",       description = "Lead generation pipeline (discover + extract + bulk async jobs)"),
        (name = "connectors",  description = "Export destinations (S3 / GCS / Sheets / Supabase / Webhook) for async jobs"),
        (name = "workspaces",  description = "Research workspaces: ingest URL/text into a workspace, deep search fusing web + private corpus, session history, markdown export"),
        (name = "solar",       description = "Solar intelligence: PVGIS analysis, economic simulation FR (Allax CRM)"),
        (name = "extract",     description = "Multi-mode web extraction: structured JSON, summary, Q&A, links, brand identity"),
    ),
)]
pub struct ApiDoc;
