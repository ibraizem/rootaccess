// Client API pour les primitives RA exposées via le proxy CRM `/api/allax/*`.
//
// Architecture wholesale : le frontend Allax CRM ne tape JAMAIS RA en direct.
// Il passe par le crm-backend NestJS qui :
//   - authentifie l'user via cookie better-auth (AuthGuard),
//   - injecte la clé API service-account `RA_ALLAX_API_KEY` côté RA,
//   - tracke l'usage par workspace dans `AllaxUsageRecord` Prisma.
// Cf. `crm-backend/src/ra-api/allax-proxy.controller.ts`.
//
// Côté frontend on garde les chemins `/v1/...`, `/v2/...`, `/dashboard/...`
// inchangés — c'est le proxy qui les forward à RA après strip du préfixe
// `/api/allax`. Aucun JWT n'est manipulé ici : l'auth = cookie de session
// HTTP-only (`withCredentials: true`).

import axios, { AxiosInstance } from 'axios';
import type { SolarEstimate } from './solar-api';

// Statut d'un job solaire batch côté RA (preview non persisté, via proxy).
export interface SolarJobStatusRA {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total: number;
  completed: number;
  results: Array<{
    lead_id: string;
    status: string;
    error?: string;
    estimate?: SolarEstimate;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface SolarEstimateBody {
  lat?: number;
  lon?: number;
  address?: string;
  peak_kwc?: number;
  surface_m2?: number;
  tilt?: number;
  azimuth?: number;
  system_loss_pct?: number;
  exploitable_factor?: number;
  kwc_per_m2?: number;
  grid_factor_kg_per_kwh?: number;
  assumptions: Record<string, unknown>;
}

export interface SolarJobItem {
  lead_id: string;
  lat?: number;
  lon?: number;
  address?: string;
  surface_m2?: number;
  peak_kwc?: number;
}

const host = globalThis.location?.hostname || 'localhost';
const RA_API_URL =
  (import.meta as any).env?.VITE_RA_API_URL ||
  `http://${host}:3001/api/allax`;

// ── Client axios RA (via proxy CRM) ────────────────────────────────────

const raClient: AxiosInstance = axios.create({
  baseURL: RA_API_URL,
  timeout: 60_000,
  // Envoie le cookie better-auth → AuthGuard côté crm-backend.
  withCredentials: true,
});

// ── Types DTO ──────────────────────────────────────────────────────────

export interface LeadScoreContext {
  target_industry?: string;
  target_size?: string;
  seller_pitch?: string;
}

export interface LeadDecisionMaker {
  name?: string;
  role?: string;
  email?: string;
  phone?: string;
  linkedin?: string;
  social_links?: string[];
  siret?: string;
  siren?: string;
  address?: string;
  activity_code?: string;
  activity_label?: string;
  source_url?: string;
  legal_name?: string;
  legal_form?: string;
  rcs_number?: string;
  tva_number?: string;
  capital?: string;
  director_name?: string;
  mx_valid?: boolean;
  email_status?: 'deliverable' | 'risky' | 'invalid' | 'unknown';
  email_confidence?: number;
  email_is_role?: boolean;
  is_decision_maker?: boolean;
}

export interface LeadSignalEvidence {
  signal: string;
  snippet: string;
}

export interface LeadGoogleMaps {
  name?: string;
  rating?: number;
  review_count?: number;
  google_maps_url: string;
  category?: string;
  categories?: string[];
  verified_address?: string;
  verified_phone?: string;
  hours_text?: string;
  status?: string;
  thumbnail_url?: string;
}

export interface PhoneHit {
  number: string;
  source: string;
  kind: string;
  confidence: number;
  confirmed: boolean;
}

export interface ContactHit {
  nom?: string; prenom?: string; fonction?: string; societe?: string;
  siren?: string; siret?: string; email?: string;
  phones: PhoneHit[]; kind: string; source_file: string; confidence: number;
}

export interface LeadExtractData {
  domain: string;
  company: {
    name?: string;
    website?: string;
    industry?: string;
    size_hint?: string;
    logo_url?: string;
    favicon_url?: string;
    og_image?: string;
    brand_colors?: string[];
    fonts?: string[];
    description?: string;
    value_proposition?: string;
    legal_form?: string;
    capital?: string;
    google_rating?: number;
    google_review_count?: number;
    siren?: string;
    denomination_legale?: string;
    dirigeant?: string;
    code_naf?: string;
    tranche_effectifs?: string;
    categorie_entreprise?: string;
    date_creation?: string;
  };
  contacts: LeadDecisionMaker[];
  signals: {
    is_hiring?: boolean;
    tech_stack: string[];
    social_links?: string[];
    intent_score?: number;
    industry_fit_score?: number;
    size_fit_score?: number;
    intent_signals?: string[];
    signals_evidence?: LeadSignalEvidence[];
    timed_signals?: { signal: string; snippet: string; source_url: string; date?: string; recency: 'hot' | 'warm' | 'aging' | 'recent_unknown' | 'cold' }[];
    signal_freshness?: 'hot' | 'warm' | 'aging' | 'recent_unknown' | 'cold';
  };
  stats: {
    pages_crawled: number;
    pages_discovered: number;
    latency_ms: number;
    cost: number;
    contacts_found?: number;
  };
  google_maps?: LeadGoogleMaps | null;
  from_cache: boolean;
  cache_age_seconds?: number | null;
  enrichment?: {
    siren_confirmed: boolean;
    sources_used: string[];
    fields: Record<string, { value: string; source: string; confidence: number }>;
  };
  already_in_crm?: boolean;
  priority_score?: number;
  phones?: PhoneHit[];
}

export interface DiscoverDomain {
  domain?: string;
  google_maps?: LeadGoogleMaps | null;
}

export interface LeadsDiscoverResponse {
  domains: DiscoverDomain[];
  total: number;
  sources: { maps_count: number; search_count: number };
  latency_ms: number;
}

// Maps Search — POIs avec lat/lng réels (pas besoin de géocodage côté solaire).
// Forme RÉELLE de /v1/maps/search (vérifiée sur la réponse RA) :
// top-level { query, count, pois[], latency_ms, cost, cached } ; item = `title`
// (PAS `name`), `lat`/`lng`, `address`, `google_url` (PAS de `place_id`).
export interface MapsPoi {
  title?: string;
  category?: string;
  address?: string;
  rating?: number;
  phone?: string;
  website?: string;
  lat?: number;
  lng?: number;
  google_url?: string;
}

export interface MapsSearchResponse {
  query?: string;
  count: number;
  pois: MapsPoi[];
  latency_ms: number;
  cost?: number;
  cached?: boolean;
}

export interface LeadsJobStatus {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  total: number;
  completed: number;
  language: string;
  max_leads_per_query: number;
  queries: Array<{ query: string; city?: string; activity?: string }>;
  results: Array<{
    query: string;
    city?: string;
    activity?: string;
    contacts_count?: number;
    finished_at?: string;
  }>;
  total_cost: number;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface LeadRow {
  id: string;
  search_id: string;
  source_url: string;
  data: Record<string, unknown>;
  status: string;
  created_at: string;
}

// Research workspaces (Brain)
export interface Workspace {
  id: string;
  name: string;
  description?: string | null;
  document_count: number;
  search_count: number;
  last_used_at?: string | null;
  created_at: string;
  updated_at: string;
  settings: Record<string, unknown>;
}

export interface IngestPayload {
  source: 'url' | 'text';
  url?: string;
  text?: string;
  title?: string;
  mime_type?: string;
}

export interface IngestResult {
  document_id: string;
  filename: string;
  chunks_inserted: number;
  token_count: number;
  cost: number;
}

export interface ResearchSource {
  kind: 'web' | 'corpus';
  title: string;
  url?: string | null;
  chunk_id?: string | null;
  snippet: string;
  score: number;
}

export interface ResearchSession {
  id: string;
  workspace_id: string;
  query: string;
  depth: 'fast' | 'balanced' | 'deep';
  include_web: boolean;
  answer: string | null;
  answer_html?: string | null;
  synthesis_model?: string | null;
  sources: ResearchSource[];
  cost: number;
  duration_ms?: number | null;
  status: string;
  created_at: string;
}

export interface WorkspaceLibrary {
  documents: Array<{
    id: string;
    filename: string;
    mime_type: string;
    token_count?: number | null;
    created_at: string;
  }>;
}

// Connectors
export type ConnectorKind = 's3' | 'gcs' | 'sheets' | 'supabase' | 'webhook';
export type ConnectorFormat = 'csv' | 'json' | 'jsonl' | 'parquet';
export type SheetsMode = 'append' | 'replace';

export type ConnectorConfig =
  | { kind: 's3'; region: string; bucket: string; prefix?: string; endpoint?: string }
  | { kind: 'gcs'; bucket: string; prefix?: string }
  | { kind: 'sheets'; spreadsheet_id: string; sheet_name?: string; mode?: SheetsMode }
  | { kind: 'supabase'; project_url: string; bucket: string; prefix?: string }
  | { kind: 'webhook'; url: string; method?: string; headers?: Record<string, string> };

export type ConnectorCredentials =
  | { kind: 's3'; access_key_id: string; secret_access_key: string; session_token?: string }
  | { kind: 'gcs'; service_account_json: string }
  | { kind: 'sheets'; service_account_json: string }
  | { kind: 'supabase'; service_role_key: string }
  | { kind: 'webhook'; authorization?: string; hmac_secret?: string };

export interface ConnectorRow {
  id: string;
  name: string;
  kind: ConnectorKind;
  config: ConnectorConfig;
  default_format: ConnectorFormat;
  enabled: boolean;
  has_credentials: boolean;
  last_test_at?: string | null;
  last_test_ok?: boolean | null;
  last_test_error?: string | null;
  last_push_at?: string | null;
  push_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConnectorTestResult {
  ok: boolean;
  message?: string | null;
  latency_ms?: number | null;
}

// API keys (programmatic)
export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  status: 'active' | 'revoked';
  created_at: string;
  last_used_at?: string | null;
  rate_limit_rpm?: number | null;
  allowed_endpoints?: string[] | null;
  ip_whitelist?: string[] | null;
  expires_at?: string | null;
}

export interface ApiKeyCreated {
  id: string;
  name: string;
  secret_key: string;
  created_at: string;
}

// Usage
export interface UsageDaily {
  date: string;
  models_cost: number;
  rootaccess_cost: number;
  input_tokens: number;
  output_tokens: number;
  requests: number;
}

export interface UsageModelBreakdown {
  model: string;
  cost: number;
  requests: number;
  pct: number;
}

export interface UsageResponse {
  total_cost: number;
  models_cost: number;
  rootaccess_cost: number;
  total_requests: number;
  daily: UsageDaily[];
  by_model: UsageModelBreakdown[];
  last_updated: string;
}

// ── Helpers ────────────────────────────────────────────────────────────

/** Normalise un domaine brut en URL complète avec schéma.
 *  `acme.fr` → `https://acme.fr`, `http://acme.fr` → inchangé. */
function ensureScheme(domain: string): string {
  const d = domain.trim();
  if (/^https?:\/\//i.test(d)) return d;
  return `https://${d}`;
}

export interface LeadsExportTarget {
  connector_id: string;
  format?: ConnectorFormat;
  filename?: string;
}

// ── API surface ────────────────────────────────────────────────────────

export const raApi = {
  // Leads — Discover (free, loss-leader)
  async leadsDiscover(
    params: {
      industry: string;
      location?: string;
      keywords?: string[];
      limit?: number;
      language?: string;
      include_web?: boolean;
    },
    isMaxMode: boolean,
  ): Promise<LeadsDiscoverResponse> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.post<LeadsDiscoverResponse>(`/${v}/leads/discover`, params);
    return r.data;
  },

  // Maps Search — retourne des POIs avec lat/lng (pas de géocodage nécessaire).
  async mapsSearch(params: {
    query: string;
    location?: string;
    language?: string;
    limit?: number;
  }): Promise<MapsSearchResponse> {
    const r = await raClient.post<MapsSearchResponse>('/v1/maps/search', params);
    return r.data;
  },

  // Leads — Extract (single-domain, full pipeline)
  async leadsExtract(
    params: {
      domain: string;
      contact_types?: Array<'email' | 'phone' | 'linkedin' | 'siret'>;
      max_pages_to_crawl?: number;
      country?: string;
      stealth?: boolean;
      score_context?: LeadScoreContext;
      export_to?: LeadsExportTarget;
      target_roles?: string[];
    },
    isMaxMode: boolean,
  ): Promise<LeadExtractData> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.post<LeadExtractData>(`/${v}/leads/extract`, {
      ...params,
      domain: ensureScheme(params.domain),
    });
    return r.data;
  },

  // Enrichissement téléphone à la demande (annuaire Pages Blanches / PagesJaunes
  // via nom + adresse, avec garde anti-homonyme). V2 uniquement.
  async leadsEnrichPhone(
    params: { name: string; address?: string; city?: string; company?: string; siren?: string; siret?: string },
  ): Promise<{ phones: PhoneHit[]; contacts: ContactHit[] }> {
    const r = await raClient.post<{ phones: PhoneHit[]; contacts: ContactHit[] }>(
      `/v2/leads/enrich-phone`, params,
    );
    return r.data;
  },

  // Leads — Bulk jobs (async via Redis Streams)
  async leadsJobsCreate(
    params: {
      queries: Array<{ query: string; city?: string; activity?: string }>;
      max_leads_per_query?: number;
      language?: string;
      score_context?: LeadScoreContext;
      export_to?: LeadsExportTarget;
      target_roles?: string[];
    },
    isMaxMode: boolean,
  ): Promise<{ id: string }> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.post<{ id: string }>(`/${v}/leads/jobs`, params);
    return r.data;
  },

  async leadsJobsList(isMaxMode: boolean): Promise<LeadsJobStatus[]> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.get<LeadsJobStatus[]>(`/${v}/leads/jobs`);
    return r.data;
  },

  async leadsJobsGet(id: string, isMaxMode: boolean): Promise<LeadsJobStatus> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.get<LeadsJobStatus>(`/${v}/leads/jobs/${id}`);
    return r.data;
  },

  async leadsJobsDrill(
    id: string,
    isMaxMode: boolean,
    page = 1,
    pageSize = 200,
  ): Promise<LeadRow[]> {
    const v = isMaxMode ? 'v2' : 'v1';
    const r = await raClient.get<LeadRow[]>(
      `/${v}/leads/jobs/${id}/leads?page=${page}&page_size=${pageSize}`,
    );
    return r.data;
  },

  // Workspaces (Allax Research)
  async workspacesList(): Promise<Workspace[]> {
    const r = await raClient.get<Workspace[]>('/v1/workspaces');
    return r.data;
  },

  async workspaceCreate(payload: {
    name: string;
    description?: string;
    settings?: Record<string, unknown>;
  }): Promise<Workspace> {
    const r = await raClient.post<Workspace>('/v1/workspaces', payload);
    return r.data;
  },

  async workspaceGet(id: string): Promise<Workspace> {
    const r = await raClient.get<Workspace>(`/v1/workspaces/${id}`);
    return r.data;
  },

  async workspaceDelete(id: string): Promise<void> {
    await raClient.delete(`/v1/workspaces/${id}`);
  },

  async workspaceIngest(id: string, payload: IngestPayload): Promise<IngestResult> {
    const r = await raClient.post<IngestResult>(`/v1/workspaces/${id}/ingest`, payload);
    return r.data;
  },

  async workspaceSearch(
    id: string,
    payload: {
      query: string;
      depth?: 'fast' | 'balanced' | 'deep';
      include_web?: boolean;
    },
  ): Promise<ResearchSession> {
    const r = await raClient.post<ResearchSession>(`/v1/workspaces/${id}/search`, payload);
    return r.data;
  },

  async workspaceSessions(id: string): Promise<ResearchSession[]> {
    const r = await raClient.get<ResearchSession[]>(`/v1/workspaces/${id}/sessions`);
    return r.data;
  },

  async workspaceLibrary(id: string): Promise<WorkspaceLibrary> {
    const r = await raClient.get<WorkspaceLibrary>(`/v1/workspaces/${id}/library`);
    return r.data;
  },

  async workspaceDocumentDelete(id: string, docId: string): Promise<void> {
    await raClient.delete(`/v1/workspaces/${id}/documents/${docId}`);
  },

  /** URL d'export (md / pdf / pptx). Le cookie better-auth est envoyé
   *  automatiquement sur même-origine ; pour un fetch cross-origin il faut
   *  `credentials: 'include'`. Pour un téléchargement direct, préférer
   *  `workspaceSessionExportBlob` qui passe par axios + withCredentials. */
  workspaceSessionExportUrl(
    id: string,
    sessionId: string,
    format: 'md' | 'html' | 'pdf' | 'pptx',
  ): string {
    return `${RA_API_URL}/v1/workspaces/${id}/sessions/${sessionId}/export?format=${format}`;
  },

  async workspaceSessionExportBlob(
    workspaceId: string,
    sessionId: string,
    format: 'md' | 'html' | 'pdf' | 'pptx',
  ): Promise<Blob> {
    const r = await raClient.get(
      `/v1/workspaces/${workspaceId}/sessions/${sessionId}/export?format=${format}`,
      { responseType: 'blob' },
    );
    return r.data as Blob;
  },

  // Connectors
  async connectorsList(): Promise<ConnectorRow[]> {
    const r = await raClient.get<ConnectorRow[]>('/v1/connectors');
    return r.data;
  },

  async connectorCreate(payload: {
    name: string;
    config: ConnectorConfig;
    credentials?: ConnectorCredentials;
    default_format?: ConnectorFormat;
  }): Promise<ConnectorRow> {
    const r = await raClient.post<ConnectorRow>('/v1/connectors', payload);
    return r.data;
  },

  async connectorDelete(id: string): Promise<void> {
    await raClient.delete(`/v1/connectors/${id}`);
  },

  async connectorTest(id: string): Promise<ConnectorTestResult> {
    const r = await raClient.post<ConnectorTestResult>(`/v1/connectors/${id}/test`, {});
    return r.data;
  },

  // API keys (programmatic)
  async apiKeysList(): Promise<ApiKey[]> {
    const r = await raClient.get<ApiKey[]>('/dashboard/keys');
    return r.data;
  },

  async apiKeyCreate(name: string): Promise<ApiKeyCreated> {
    const r = await raClient.post<ApiKeyCreated>('/dashboard/keys', { name });
    return r.data;
  },

  async apiKeyRevoke(id: string): Promise<void> {
    await raClient.delete(`/dashboard/keys/${id}`);
  },

  // Usage / billing tracking
  async getUsage(month?: string): Promise<UsageResponse> {
    const q = month ? `?month=${encodeURIComponent(month)}` : '';
    const r = await raClient.get<UsageResponse>(`/dashboard/usage${q}`);
    return r.data;
  },

  // ── Solar Hunting (preview non persisté via proxy `/v1/solar/*`) ──────

  // Estimation solaire unitaire (résolution adresse → lat/lon → production →
  // simulation financière) en un seul appel synchrone.
  async solarEstimate(body: SolarEstimateBody): Promise<SolarEstimate> {
    const r = await raClient.post<SolarEstimate>('/v1/solar/estimate', body);
    return r.data;
  },

  // Crée un job batch solaire (async). `items` = leads à estimer.
  async solarJobsCreate(
    items: SolarJobItem[],
    assumptions: Record<string, unknown>,
  ): Promise<{ id: string }> {
    const r = await raClient.post<{ id: string }>('/v1/solar/jobs', {
      items,
      assumptions,
    });
    return r.data;
  },

  async solarJobStatus(id: string): Promise<SolarJobStatusRA> {
    const r = await raClient.get<SolarJobStatusRA>(`/v1/solar/jobs/${id}`);
    return r.data;
  },

  async solarJobResults(
    id: string,
    page = 1,
    pageSize = 200,
  ): Promise<SolarJobStatusRA['results']> {
    const r = await raClient.get<SolarJobStatusRA['results']>(
      `/v1/solar/jobs/${id}/results?page=${page}&page_size=${pageSize}`,
    );
    return r.data;
  },
};

export default raApi;
