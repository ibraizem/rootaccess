/**
 * @rootaccess/sdk — Official TypeScript SDK for RootAccess.
 *
 * Quick start :
 *   import { RootAccess } from '@rootaccess/sdk';
 *   const ra = new RootAccess({ apiKey: 'sk-ra-...' });
 *   const result = await ra.search({ query: 'restaurants paris 11' });
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface RootAccessOptions {
  /** API key (`sk-ra-...`) ou JWT (`eyJ...`). Header auto choisi par préfixe. */
  apiKey: string;
  /** Base URL. Défaut : `https://api.rootaccess.io`. */
  baseUrl?: string;
  /** Timeout en ms par requête. Défaut : 60000. */
  timeoutMs?: number;
  /** Fetch custom (pour tests/proxy). Défaut : globalThis.fetch. */
  fetch?: FetchLike;
}

export class RootAccessError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'RootAccessError';
  }
}

// ─── Request/Response types — 1:1 backend models.rs ────────────────────────

export interface SearchRequest {
  query: string;
  search_type?: 'general' | 'news' | 'images' | 'videos' | 'shopping' | 'academic';
  country?: string;
  freshness?: 'hour' | 'day' | 'week' | 'month' | 'year';
  lang?: string;
  domains?: string;
  page?: number;
  limit?: number;
  denoise?: boolean;
  expand?: boolean;
  mode?: 'pro' | 'standard';
  cluster?: boolean;
  rerank?: boolean;
}

export interface ScrapeRequest {
  url: string;
  format?: 'markdown' | 'text' | 'html';
  main_content_only?: boolean;
  include_images?: boolean;
  include_links?: boolean;
  advanced_proxy?: boolean;
  stealth?: boolean;
  proxy_country?: string;
}

export interface CrawlRequest {
  url: string;
  max_depth?: number;
  max_pages?: number;
  format?: 'markdown' | 'text' | 'html';
  stealth?: boolean;
  use_sitemap?: boolean;
  include_patterns?: string[];
  exclude_patterns?: string[];
  browser_profile?: 'chrome' | 'chrome-macos' | 'firefox' | 'safari' | 'safari-ios' | 'edge';
  keywords?: string[];
  proxy_country?: string;
}

export interface AnswerRequest {
  query: string;
  model?: string;
  search_type?: string;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  return_sources?: boolean;
  return_images?: boolean;
  include_citations?: boolean;
  system_prompt?: string;
  format?: 'markdown' | 'text' | 'json';
}

export interface EmbedRequest {
  input: string | string[];
  model?: string;
}

export interface BrandRequest { url: string; }

export interface DiffRequest {
  url: string;
  previous_url?: string;
  previous_content?: string;
}

export interface BatchRequest {
  urls: string[];
  format?: 'markdown' | 'text' | 'html';
}

export interface MapRequest {
  domain_url: string;
  url_limit?: number;
  timeout?: number;
  max_depth?: number;
  search_filter?: string;
  ignore_sitemap?: boolean;
  include_subdomains?: boolean;
}

export interface MapsSearchRequest {
  query: string;
  location?: string;
  limit?: number;
  language?: string;
}

export interface MapsReviewsRequest {
  google_url: string;
  limit?: number;
}

export interface MapsJobRequest {
  queries: string[];
  language?: string;
  limit_per_query?: number;
}

export interface TranscriptRequest {
  video_url: string;
  lang?: string;
}

export interface DocumentsRequest {
  url: string;
  format?: 'markdown' | 'text';
}

export interface TranslateRequest {
  text: string | string[];
  target_lang: string;
  source_lang?: string;
  formality?: 'default' | 'more' | 'less';
  context?: string;
  preserve_formatting?: boolean;
  model?: string;
  glossary?: Record<string, string>;
}

export interface RephraseRequest {
  text: string | string[];
  target_lang: string;
  style?: string;
  tone?: string;
  context?: string;
  model?: string;
}

export interface RouteRequest {
  query: string;
  targets: string[];
  threshold?: number;
}

export interface MonitorCreateRequest {
  kind: 'scrape' | 'search' | 'map';
  query: string;
  params?: Record<string, unknown>;
  webhook_url: string;
  webhook_secret?: string;
  frequency_seconds?: number;
}

// ─── SSE event for streaming endpoints ──────────────────────────────────────

export interface SseEvent {
  event: string;
  data: any;
}

// ─── Client ─────────────────────────────────────────────────────────────────

export class RootAccess {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: FetchLike;

  constructor(opts: RootAccessOptions) {
    if (!opts.apiKey) throw new Error('RootAccess: apiKey is required');
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? 'https://api.rootaccess.io').replace(/\/$/, '');
    this.timeoutMs = opts.timeoutMs ?? 60000;
    this.fetchFn = opts.fetch ?? (globalThis.fetch as FetchLike);
  }

  // ─── 1. Web search ────────────────────────────────────────────────────────
  async search(req: SearchRequest): Promise<any> {
    return this.post('/v1/search', req);
  }

  // ─── 2. Single-page scrape ────────────────────────────────────────────────
  async scrape(req: ScrapeRequest): Promise<any> {
    return this.post('/v1/scrape', req);
  }

  // ─── 3. Multi-page crawl (sync) ───────────────────────────────────────────
  async crawl(req: CrawlRequest): Promise<any> {
    return this.post('/v1/crawl', req);
  }

  // ─── 4. Multi-page crawl streaming (SSE) ──────────────────────────────────
  async *crawlStream(req: CrawlRequest): AsyncGenerator<SseEvent, void, void> {
    yield* this.postSse('/v1/crawl/stream', req);
  }

  // ─── 5. Sitemap discovery ─────────────────────────────────────────────────
  async map(req: MapRequest): Promise<any> {
    return this.post('/v1/map', req);
  }

  // ─── 6. RAG answer ────────────────────────────────────────────────────────
  async answer(req: AnswerRequest): Promise<any> {
    return this.post('/v1/answer', req);
  }

  /** Streaming version (compat OpenAI SSE chunks). */
  async *answerStream(req: AnswerRequest): AsyncGenerator<SseEvent, void, void> {
    yield* this.postSse('/v1/answer', { ...req, stream: true });
  }

  // ─── 7. YouTube transcript ────────────────────────────────────────────────
  async transcript(req: TranscriptRequest): Promise<any> {
    return this.post('/v1/transcript', req);
  }

  // ─── 8. PDF/Office/HTML doc parse ─────────────────────────────────────────
  async documents(req: DocumentsRequest): Promise<any> {
    return this.post('/v1/documents/parse', req);
  }

  // ─── 9-11. Google Maps ────────────────────────────────────────────────────
  async mapsSearch(req: MapsSearchRequest): Promise<any> {
    return this.post('/v1/maps/search', req);
  }
  async mapsReviews(req: MapsReviewsRequest): Promise<any> {
    return this.post('/v1/maps/reviews', req);
  }
  async mapsJob(req: MapsJobRequest): Promise<any> {
    return this.post('/v1/maps/jobs', req);
  }
  async mapsJobStatus(id: string): Promise<any> {
    return this.get(`/v1/maps/jobs/${encodeURIComponent(id)}`);
  }

  // ─── 12. Embeddings ───────────────────────────────────────────────────────
  async embed(req: EmbedRequest): Promise<any> {
    return this.post('/v1/embed', req);
  }

  // ─── 13. Zero-shot classification ─────────────────────────────────────────
  async route(req: RouteRequest): Promise<any> {
    return this.post('/v1/route/classify', req);
  }

  // ─── 14. Brand identity ───────────────────────────────────────────────────
  async brand(req: BrandRequest): Promise<any> {
    return this.post('/v1/brand', req);
  }

  // ─── 15. Content diff ─────────────────────────────────────────────────────
  async diff(req: DiffRequest): Promise<any> {
    return this.post('/v1/diff', req);
  }

  // ─── 16. Batch scrape ─────────────────────────────────────────────────────
  async batch(req: BatchRequest): Promise<any> {
    return this.post('/v1/batch', req);
  }

  // ─── 17. Translate ────────────────────────────────────────────────────────
  async translate(req: TranslateRequest): Promise<any> {
    return this.post('/v1/translate', req);
  }

  // ─── 18. Rephrase ─────────────────────────────────────────────────────────
  async rephrase(req: RephraseRequest): Promise<any> {
    return this.post('/v1/rephrase', req);
  }

  // ─── 19. Monitor CRUD ─────────────────────────────────────────────────────
  async monitorCreate(req: MonitorCreateRequest): Promise<any> {
    return this.post('/v1/monitor', req);
  }
  async monitorList(): Promise<any> {
    return this.get('/v1/monitor');
  }
  async monitorGet(id: string): Promise<any> {
    return this.get(`/v1/monitor/${encodeURIComponent(id)}`);
  }
  async monitorDelete(id: string): Promise<void> {
    await this.request(`/v1/monitor/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  // ─── Models discovery (compat OpenAI /v1/models) ──────────────────────────
  async listModels(): Promise<any> {
    return this.get('/v1/models');
  }

  // ─── Internals ────────────────────────────────────────────────────────────

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': '@rootaccess/sdk-ts/0.1.0',
    };
    // JWT (eyJ...) → Authorization Bearer ; sinon clé API → X-API-Key
    if (this.apiKey.startsWith('eyJ')) {
      h['Authorization'] = `Bearer ${this.apiKey}`;
    } else {
      h['X-API-Key'] = this.apiKey;
    }
    return h;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const resp = await this.fetchFn(`${this.baseUrl}${path}`, {
        ...init,
        headers: { ...this.headers(), ...(init.headers || {}) },
        signal: ctrl.signal,
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        let parsed: any = null;
        try { parsed = JSON.parse(body); } catch { /* ignore */ }
        throw new RootAccessError(
          resp.status,
          parsed?.error ?? String(resp.status),
          parsed?.message ?? body.slice(0, 200) ?? resp.statusText,
          parsed,
        );
      }
      return resp;
    } finally {
      clearTimeout(timer);
    }
  }

  private async post(path: string, body: unknown): Promise<any> {
    const resp = await this.request(path, { method: 'POST', body: JSON.stringify(body) });
    return resp.json();
  }

  private async get(path: string): Promise<any> {
    const resp = await this.request(path, { method: 'GET' });
    return resp.json();
  }

  private async *postSse(path: string, body: unknown): AsyncGenerator<SseEvent, void, void> {
    const resp = await this.request(path, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Accept': 'text/event-stream' },
    });
    if (!resp.body) throw new RootAccessError(0, 'no_body', 'Empty response body for SSE');
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() ?? '';
      for (const raw of parts) {
        const eventLine = raw.match(/^event:\s*(.+)$/m);
        const dataLine = raw.match(/^data:\s*(.+)$/m);
        if (!dataLine) continue;
        let data: any = dataLine[1];
        try { data = JSON.parse(data); } catch { /* keep raw string */ }
        yield { event: eventLine?.[1] ?? data?.event ?? 'message', data };
      }
    }
  }
}

export default RootAccess;
