
// ── SSE streaming types & helpers ────────────────────────────────────────────
// Utilisés par translateStream / rephraseStream.
// Exception documentée à l'invariant #14 (no direct fetch in components) :
// EventSource ne supporte pas POST+JSON ; les helpers SSE restent privés à ce module.

export type StreamCallbacks = {
    onItemStart?: (index: number, sourceChars: number) => void;
    onChunk?: (index: number, chunk: string) => void;
    onItemEnd?: (index: number, text: string) => void;
    onItemError?: (index: number, message: string) => void;
    onDone?: (totalChars: number, cost: number, latencyMs: number, cached: boolean) => void;
    onError?: (message: string) => void;
};

// SSE frame parser : reads `data: <JSON>\n\n` frames from a fetch Response body.
// Dispatches to the appropriate StreamCallbacks based on the JSON `event` field.
//
// NOTE: this is the documented exception to the "no direct fetch in components"
// rule (invariant prod-ready #14) — EventSource does NOT support POST with JSON body,
// so SSE clients must hand-roll the reader. Kept private to this module.
async function consumeSse(
    response: Response,
    callbacks: StreamCallbacks,
    signal?: AbortSignal,
): Promise<void> {
    if (!response.body) {
        callbacks.onError?.('response has no body');
        return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
        while (true) {
            if (signal?.aborted) {
                await reader.cancel();
                return;
            }
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            let sep: number;
            while ((sep = buffer.indexOf('\n\n')) >= 0) {
                const frame = buffer.slice(0, sep);
                buffer = buffer.slice(sep + 2);
                for (const line of frame.split('\n')) {
                    if (!line.startsWith('data:')) continue;
                    const payload = line.slice(5).trim();
                    if (!payload) continue;
                    try {
                        const ev = JSON.parse(payload);
                        dispatchSseEvent(ev, callbacks);
                    } catch (e) {
                        callbacks.onError?.(`bad SSE frame: ${(e as Error).message}`);
                    }
                }
            }
        }
    } catch (e) {
        if ((e as Error).name !== 'AbortError') {
            callbacks.onError?.(`stream error: ${(e as Error).message}`);
        }
    }
}

function dispatchSseEvent(ev: any, cb: StreamCallbacks): void {
    switch (ev.event) {
        case 'ItemStart':
            cb.onItemStart?.(ev.index, ev.source_chars);
            break;
        case 'AnswerChunk':
            cb.onChunk?.(ev.index ?? 0, ev.chunk);
            break;
        case 'ItemEnd':
            cb.onItemEnd?.(ev.index, ev.text);
            break;
        case 'ItemError':
            cb.onItemError?.(ev.index, ev.message);
            break;
        case 'Done':
            cb.onDone?.(
                ev.total_characters ?? 0,
                ev.cost ?? 0,
                ev.latency_ms ?? 0,
                ev.cached ?? false,
            );
            break;
        case 'Error':
            cb.onError?.(ev.message ?? 'unknown error');
            break;
    }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * RootAccess API Service
 * Handles authentication headers, error management, and real-time data fetching.
 */
class ApiService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    }

    private getHeaders(): HeadersInit {
        const token = localStorage.getItem('zl_token');
        return {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        };
    }

    private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            ...options,
            headers: {
                ...this.getHeaders(),
                ...options.headers,
            },
        });

        if (!response.ok) {
            if (response.status === 401) {
                localStorage.removeItem('zl_token');
                window.location.href = '/login';
            }
            const raw = await response.text().catch(() => '');
            let message: string | undefined;
            try {
                const parsed = JSON.parse(raw);
                message = parsed.message || parsed.error || parsed.detail;
            } catch {
                message = raw.slice(0, 200).trim() || undefined;
            }
            throw new Error(`${response.status} ${response.statusText} — ${message ?? endpoint}`);
        }

        return response.json();
    }

    get<T>(endpoint: string) {
        return this.request<T>(endpoint, { method: 'GET' });
    }

    post<T>(endpoint: string, data: any) {
        return this.request<T>(endpoint, {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    delete<T = void>(endpoint: string) {
        return this.request<T>(endpoint, { method: 'DELETE' });
    }

    patch<T>(endpoint: string, data: any) {
        return this.request<T>(endpoint, {
            method: 'PATCH',
            body: JSON.stringify(data),
        });
    }

    // --- User preferences ---

    async getUserPreferences() {
        return this.get<{ answer_depth: 'fast' | 'balanced' | 'deep'; extra: Record<string, unknown> }>(
            '/v1/user/preferences',
        );
    }

    async patchUserPreferences(patch: { answer_depth?: 'fast' | 'balanced' | 'deep'; extra?: Record<string, unknown> }) {
        return this.patch<{ answer_depth: 'fast' | 'balanced' | 'deep'; extra: Record<string, unknown> }>(
            '/v1/user/preferences',
            patch,
        );
    }

    // --- Dashboard & Keys ---

    async getDashboardStats() {
        return this.get<any>('/dashboard/stats');
    }

    async updateOrgSettings(name: string) {
        return this.request('/dashboard/settings', {
            method: 'PATCH',
            body: JSON.stringify({ name })
        });
    }

    async getKeys() {
        return this.get<any[]>('/dashboard/keys');
    }

    async createKey(params: {
        name: string;
        rate_limit_rpm?: number | null;
        allowed_endpoints?: string[] | null;
        ip_whitelist?: string[] | null;
        expires_at?: string | null;
    }) {
        return this.post<any>('/dashboard/keys', params);
    }

    async updateKey(id: string, params: {
        name?: string;
        rate_limit_rpm?: number | null;
        allowed_endpoints?: string[] | null;
        ip_whitelist?: string[] | null;
        expires_at?: string | null;
    }) {
        return this.request<any>(`/dashboard/keys/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(params),
        });
    }

    async revokeKey(id: string) {
        return this.request(`/dashboard/keys/${id}`, { method: 'DELETE' });
    }

    // Billing
    async createAddFundsSession(amountUsd: number) {
        return this.request<{ url: string }>('/billing/add-funds', {
            method: 'POST',
            body: JSON.stringify({
                amount_usd: amountUsd,
                success_url: window.location.origin + '/dashboard?billing=success',
                cancel_url: window.location.origin + '/dashboard?billing=cancel'
            })
        });
    }

    async createPortalSession() {
        return this.request<{ url: string }>('/billing/portal', {
            method: 'POST',
            body: JSON.stringify({
                return_url: window.location.origin + '/dashboard'
            })
        });
    }

    // --- Core Engine APIs (RootAccess Primitives) ---

    // Helper interne : POST + JSON body. Aligné Spider Cloud standard
    // (cf. https://spider.cloud/docs/api). Tous les endpoints "primitives"
    // RootAccess (answer/search/scrape/crawl/map/transcript) sont en
    // `#[utoipa::path(post)]` + `Json<XxxRequest>` côté backend.
    private async postJson<T>(path: string, body: any, apiKey?: string): Promise<T> {
        const headers: HeadersInit = {
            'Content-Type': 'application/json',
            ...(apiKey ? { 'X-API-Key': apiKey } : {}),
        };
        return this.request<T>(path, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
        });
    }

    async answer(params: any, apiKey?: string) {
        return this.postJson<any>('/v1/answer', params, apiKey);
    }

    async search(params: any, apiKey?: string) {
        return this.postJson<any>('/v1/search', params, apiKey);
    }

    async scrape(opts: {
        url: string;
        format?: 'markdown' | 'text' | 'html';
        main_content_only?: boolean;
        include_images?: boolean;
        include_links?: boolean;
        advanced_proxy?: boolean;
        stealth?: boolean;
    }, apiKey?: string) {
        return this.postJson<any>('/v1/scrape', opts, apiKey);
    }

    async crawl(opts: {
        url: string;
        max_depth?: number;
        max_pages?: number;
        format?: 'markdown' | 'text' | 'html';
        stealth?: boolean;
    }, apiKey?: string) {
        return this.postJson<any>('/v1/crawl', opts, apiKey);
    }

    async map(domain_url: string, opts?: {
        url_limit?: number;
        timeout?: number;
        max_depth?: number;
        search_filter?: string;
        ignore_sitemap?: boolean;
        include_subdomains?: boolean;
    }) {
        return this.postJson<any>('/v1/map', { domain_url, ...(opts || {}) });
    }

    async transcript(video_url: string, lang?: string) {
        return this.postJson<any>('/v1/transcript', { video_url, ...(lang ? { lang } : {}) });
    }

    async documents(url: string, format?: 'markdown' | 'text') {
        // Backend = POST /v1/documents/parse (cf. router.rs). Path renommé,
        // method POST + JSON body aligné Spider Cloud standard.
        return this.postJson<any>('/v1/documents/parse', {
            url,
            ...(format ? { format } : {}),
        });
    }

    // --- APIs étendues (webclaw-inspired + candle ML) ---

    async embed(input: string | string[], model?: string) {
        return this.postJson<any>('/v1/embed', {
            input,
            ...(model ? { model } : {}),
        });
    }

    async brand(url: string) {
        return this.postJson<any>('/v1/brand', { url });
    }

    async diff(url: string, previous_url?: string, previous_content?: string) {
        return this.postJson<any>('/v1/diff', {
            url,
            ...(previous_url ? { previous_url } : {}),
            ...(previous_content ? { previous_content } : {}),
        });
    }

    async batch(urls: string[], format?: 'markdown' | 'text' | 'html') {
        return this.postJson<any>('/v1/batch', {
            urls,
            ...(format ? { format } : {}),
        });
    }

    async routeClassify(query: string, targets: string[], threshold = 0.5) {
        return this.postJson<any>('/v1/route/classify', { query, targets, threshold });
    }

    // --- Lead Generation pipeline (/v1/leads/*) ---
    // Cf. crates/neuro-api/src/handlers/leads.rs : 4 endpoints composés
    // (search+maps / map+rank+scrape+brand+LeadExtractor / Redis Streams bulk).

    async leadsDiscover(params: {
        industry: string;
        location?: string;
        keywords?: string[];
        limit?: number;
        language?: string;
    }, apiKey?: string) {
        return this.postJson<any>('/v1/leads/discover', params, apiKey);
    }

    async leadsExtract(params: {
        domain: string;
        contact_types?: Array<'email' | 'phone' | 'linkedin' | 'siret'>;
        max_pages_to_crawl?: number;
        country?: string;
        stealth?: boolean;
    }, apiKey?: string) {
        return this.postJson<any>('/v1/leads/extract', params, apiKey);
    }

    async leadsJobsCreate(params: {
        queries: Array<{ query: string; city?: string; activity?: string }>;
        max_leads_per_query?: number;
        language?: string;
    }, apiKey?: string) {
        return this.postJson<any>('/v1/leads/jobs', params, apiKey);
    }

    async leadsJobsList() {
        return this.request<any[]>('/v1/leads/jobs', { method: 'GET' });
    }

    async leadsJobsGet(id: string) {
        return this.request<any>(`/v1/leads/jobs/${id}`, { method: 'GET' });
    }

    async leadsJobsDrill(id: string, page = 1, pageSize = 50) {
        return this.request<any[]>(
            `/v1/leads/jobs/${id}/leads?page=${page}&page_size=${pageSize}`,
            { method: 'GET' },
        );
    }

    // /v1/monitor CRUD : list, create, get, delete.
    async monitorList() {
        return this.request<any>('/v1/monitor', { method: 'GET' });
    }
    async monitorCreate(body: {
        kind: string;
        query: string;
        params?: any;
        webhook_url: string;
        webhook_secret?: string;
        /** Cadence en minutes (backend = `CreateMonitorRequest.frequency_minutes`,
         *  range 5..=1440). */
        frequency_minutes: number;
        condition?: string;
    }) {
        return this.postJson<any>('/v1/monitor', body);
    }
    async monitorGet(id: string) {
        return this.request<any>(`/v1/monitor/${id}`, { method: 'GET' });
    }
    async monitorDelete(id: string) {
        return this.request<any>(`/v1/monitor/${id}`, { method: 'DELETE' });
    }

    /* ── Research Workspaces (/v1/workspaces/*) ────────────────────────────
       Ingest URL/text → corpus chunké + embed → deep search hybride
       (web + corpus) → sessions historique → export markdown/HTML/PDF/PPTX. */

    async workspacesList() {
        return this.request<any[]>('/v1/workspaces', { method: 'GET' });
    }
    async workspacesCreate(body: { name: string; description?: string }) {
        return this.postJson<any>('/v1/workspaces', body);
    }
    async workspacesGet(id: string) {
        return this.request<any>(`/v1/workspaces/${id}`, { method: 'GET' });
    }
    async workspacesDelete(id: string) {
        return this.request<any>(`/v1/workspaces/${id}`, { method: 'DELETE' });
    }
    async workspacesIngest(id: string, body:
        | { source: 'url'; url: string; title?: string }
        | { source: 'text'; text: string; title?: string; mime_type?: string }
    ) {
        return this.postJson<any>(`/v1/workspaces/${id}/ingest`, body);
    }
    async workspacesSearch(id: string, body: {
        query: string;
        depth?: 'fast' | 'balanced' | 'deep';
        include_web?: boolean;
    }) {
        return this.postJson<any>(`/v1/workspaces/${id}/search`, body);
    }
    async workspacesLibrary(id: string) {
        return this.request<any>(`/v1/workspaces/${id}/library`, { method: 'GET' });
    }
    async workspacesDeleteDoc(id: string, docId: string) {
        return this.request<any>(`/v1/workspaces/${id}/documents/${docId}`, { method: 'DELETE' });
    }
    async workspacesSessions(id: string) {
        return this.request<any[]>(`/v1/workspaces/${id}/sessions`, { method: 'GET' });
    }
    async workspacesSessionExport(id: string, sessionId: string, format: 'md' | 'html' | 'pdf' | 'pptx' = 'md') {
        return this.request<any>(`/v1/workspaces/${id}/sessions/${sessionId}/export?format=${format}`, { method: 'GET' });
    }

    /* ── Connectors (S3 / GCS / Sheets / Supabase / Webhook) ──────────────
       Destinations d'export configurables par org pour les jobs async leads /
       maps / crawl. Credentials chiffrés AES-256-GCM via BYOK master key. */
    async connectorsList() {
        return this.request<any[]>(`/v1/connectors`, { method: 'GET' });
    }
    async connectorsGet(id: string) {
        return this.request<any>(`/v1/connectors/${id}`, { method: 'GET' });
    }
    async connectorsCreate(body: {
        name: string;
        config: any; // ConnectorConfig discriminated by `kind`
        credentials?: any; // ConnectorCredentials discriminated by `kind`
        default_format?: 'csv' | 'json' | 'jsonl' | 'parquet';
    }) {
        return this.request<any>(`/v1/connectors`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }
    async connectorsUpdate(id: string, body: {
        name?: string;
        config?: any;
        credentials?: any;
        default_format?: 'csv' | 'json' | 'jsonl' | 'parquet';
        enabled?: boolean;
    }) {
        return this.request<any>(`/v1/connectors/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
        });
    }
    async connectorsDelete(id: string) {
        return this.request<void>(`/v1/connectors/${id}`, { method: 'DELETE' });
    }
    async connectorsTest(id: string) {
        return this.request<{ success: boolean; latency_ms: number; error?: string }>(`/v1/connectors/${id}/test`, {
            method: 'POST',
        });
    }
    async connectorsPush(id: string, body: {
        format?: 'csv' | 'json' | 'jsonl' | 'parquet';
        filename: string;
        records: any[];
        job_id?: string;
        job_kind?: string;
    }) {
        return this.request<any>(`/v1/connectors/${id}/push`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    async translate(body: {
        text: string | string[];
        target_lang: string;
        source_lang?: string;
        formality?: 'default' | 'more' | 'less';
        context?: string;
        preserve_formatting?: boolean;
        model?: 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';
        glossary?: Record<string, string>;
    }) {
        return this.request<any>(`/v1/translate`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    async rephrase(body: {
        text: string | string[];
        target_lang?: string;
        style?: 'default' | 'academic' | 'business' | 'casual' | 'simple' | 'concise';
        tone?: 'default' | 'enthusiastic' | 'friendly' | 'confident' | 'diplomatic';
        context?: string;
        model?: 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';
    }) {
        return this.request<any>(`/v1/rephrase`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    // ── Streaming variants (SSE) ──────────────────────────────────────────────
    // Exception documentée à l'invariant #14 : EventSource ne supporte pas POST+JSON.
    // Le fetch direct est encapsulé ici (module-private via consumeSse) et exposé
    // uniquement via ces helpers typés — jamais appelé directement depuis les composants.

    async translateStream(
        body: {
            text: string | string[];
            target_lang: string;
            source_lang?: string;
            formality?: 'default' | 'more' | 'less';
            context?: string;
            preserve_formatting?: boolean;
            model?: 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';
            glossary?: Record<string, string>;
        },
        callbacks: StreamCallbacks,
        signal?: AbortSignal,
    ): Promise<void> {
        const response = await fetch(`${this.baseUrl}/v1/translate/stream`, {
            method: 'POST',
            headers: {
                ...this.getHeaders(),
                'Accept': 'text/event-stream',
            },
            body: JSON.stringify(body),
            signal,
        });
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            let msg = `HTTP ${response.status}`;
            try {
                const parsed = JSON.parse(text);
                msg = parsed.message || parsed.detail || parsed.error || msg;
            } catch { /* use status-only fallback */ }
            callbacks.onError?.(msg);
            return;
        }
        await consumeSse(response, callbacks, signal);
    }

    async rephraseStream(
        body: {
            text: string | string[];
            target_lang?: string;
            style?: 'default' | 'academic' | 'business' | 'casual' | 'simple' | 'concise';
            tone?: 'default' | 'enthusiastic' | 'friendly' | 'confident' | 'diplomatic';
            context?: string;
            model?: 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';
        },
        callbacks: StreamCallbacks,
        signal?: AbortSignal,
    ): Promise<void> {
        const response = await fetch(`${this.baseUrl}/v1/rephrase/stream`, {
            method: 'POST',
            headers: {
                ...this.getHeaders(),
                'Accept': 'text/event-stream',
            },
            body: JSON.stringify(body),
            signal,
        });
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            let msg = `HTTP ${response.status}`;
            try {
                const parsed = JSON.parse(text);
                msg = parsed.message || parsed.detail || parsed.error || msg;
            } catch { /* use status-only fallback */ }
            callbacks.onError?.(msg);
            return;
        }
        await consumeSse(response, callbacks, signal);
    }

    /**
     * Récupère le dashboard usage du mois.
     * Le 3e param filtre par endpoint (substring ILIKE côté DB). Le param HTTP
     * sous-jacent s'appelle `model=` pour compat backend mais le filtre porte
     * sur la colonne `endpoint` de la table `api_logs` (cf. handlers/usage.rs:96).
     */
    async getUsage(month: string, apiKeyId?: string, endpoint?: string) {
        const params = new URLSearchParams({ month });
        if (apiKeyId && apiKeyId !== 'all') params.set('api_key_id', apiKeyId);
        if (endpoint && endpoint !== 'all') params.set('model', endpoint);
        return this.get<any>(`/dashboard/usage?${params}`);
    }

    // --- Model Management ---
    async getSystemSettings() {
        return this.get<any>('/admin/system/settings');
    }

    async updateSystemSettings(settings: any) {
        return this.request<any>('/admin/system/settings', {
            method: 'PATCH',
            body: JSON.stringify(settings)
        });
    }

    async importLaboratoryModel(formData: FormData) {
        const token = localStorage.getItem('zl_token');
        const headers: Record<string, string> = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch(`${this.baseUrl}/admin/lab/model/import`, {
            method: 'POST',
            headers,
            body: formData,
        });

        if (!response.ok) {
            if (response.status === 401) {
                localStorage.removeItem('zl_token');
                window.location.href = '/login';
            }
            const raw = await response.text().catch(() => '');
            let message: string | undefined;
            try {
                const parsed = JSON.parse(raw);
                message = parsed.message || parsed.error || parsed.detail;
            } catch {
                message = raw.slice(0, 200).trim() || undefined;
            }
            throw new Error(`${response.status} ${response.statusText} — ${message ?? '/admin/lab/model/import'}`);
        }

        return response.json();
    }

    async importDirectLaboratoryModel(formData: FormData) {
        const token = localStorage.getItem('zl_token');
        const headers: Record<string, string> = {};
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const endpoint = '/admin/lab/model/import-direct';
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
            method: 'POST',
            headers,
            body: formData,
        });

        if (!response.ok) {
            const raw = await response.text().catch(() => '');
            let message: string | undefined;
            try {
                const parsed = JSON.parse(raw);
                message = parsed.message || parsed.error || parsed.detail;
            } catch {
                message = raw.slice(0, 200).trim() || undefined;
            }
            throw new Error(`${response.status} ${response.statusText} — ${message ?? endpoint}`);
        }

        return response.json();
    }

    async loadLaboratoryModel(params: {
        gguf_path: string;
        name?: string;
        n_ctx?: number;
        n_threads?: number;
        kv_mode?: string;
        n_seq_max?: number;
        mmproj_path?: string;
        draft_gguf_path?: string;
        set_as_default?: boolean;
    }) {
        return this.request<any>('/admin/lab/model/load', {
            method: 'POST',
            body: JSON.stringify(params)
        });
    }

    /* ── LLM Slots V3 (ra_rapide / ra_equilibre / ra_profonde / ra_max) ────
       Nouvelle API qui remplace `loadLaboratoryModel` + `listEngines` + ...
       Le user ne voit que les noms publics stables ; admin choisit derrière. */
    async llmSlotsList() {
        return this.request<{
            slots: Array<{
                name: string;
                configured: boolean;
                config?: {
                    main_gguf_path: string;
                    draft_gguf_path?: string;
                    mmproj_path?: string;
                    n_ctx: number;
                    kv_mode?: string;
                    n_seq_max: number;
                    threads?: number;
                };
                stats?: {
                    active_seqs: number;
                    pending_submits: number;
                    pending_vision: number;
                    pending_spec: number;
                    n_seq_max: number;
                    total_decode_ticks: number;
                    total_seqs_served: number;
                    drain_barrier_ticks: number;
                    vision_wait_p99_ms: number;
                };
                has_draft: boolean;
                has_vision: boolean;
            }>;
        }>('/admin/llm/slots', { method: 'GET' });
    }

    async llmSlotsConfigure(slotName: string, body: {
        main_gguf_path: string;
        draft_gguf_path?: string;
        mmproj_path?: string;
        n_ctx?: number;
        kv_mode?: string;
        n_seq_max?: number;
        threads?: number;
    }) {
        return this.request<any>(`/admin/llm/slots/${slotName}`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    async llmSlotsClear(slotName: string) {
        return this.request<void>(`/admin/llm/slots/${slotName}`, {
            method: 'DELETE',
        });
    }

    /** Liste live des moteurs chargés avec stats CB + spec decoding. */
    async listEngines() {
        return this.get<{
            engines: Array<{
                name: string;
                is_default: boolean;
                n_seq_max: number;
                active_seqs: number;
                pending_submits: number;
                n_ctx: number;
                vocab_size: number;
                total_seqs_served: number;
                total_decode_ticks: number;
                has_vision: boolean;
                has_draft: boolean;
                spec_drafted: number;
                spec_accepted: number;
                spec_requests: number;
            }>;
            default_model_name: string | null;
        }>('/admin/engines');
    }

    /** Unload un moteur — les requêtes en vol terminent avant libération. */
    async unloadEngine(name: string) {
        return this.request<any>(`/admin/engines/${encodeURIComponent(name)}`, {
            method: 'DELETE',
        });
    }

    /** Promote un moteur déjà chargé comme default. */
    async setDefaultEngine(name: string) {
        return this.request<any>(
            `/admin/engines/${encodeURIComponent(name)}/default`,
            { method: 'PUT' }
        );
    }

    async getSystemDiagnostics() {
        return this.get<any>('/admin/system/diagnostics');
    }

    /** Endpoint public — état du moteur LLM (sans auth). */
    async getModelInfo() {
        return this.get<{
            loaded: boolean;
            name: string | null;
            path: string | null;
            n_ctx: number;
            n_threads: number;
            kv_mode: string | null;
        }>('/v1/model/info');
    }

    async listLaboratoryModels() {
        return this.get<any[]>('/admin/lab/models');
    }

    async deleteLaboratoryModel(id: string) {
        return this.request<any>(`/admin/lab/models/${id}`, {
            method: 'DELETE'
        });
    }

    /** Scan des modèles présents sur disque non encore enregistrés en DB. */
    async scanLaboratoryOrphans() {
        return this.get<{
            orphans: Array<{
                path: string;
                size_bytes: number;
                mtime: number | null;
                name_hint: string;
            }>;
            models_dir: string;
        }>('/admin/lab/scan');
    }

    /** Enregistre en DB un modèle orphelin détecté par scan. */
    async registerOrphan(params: {
        path: string;
        name?: string;
        target?: 'main' | 'draft';
        precision?: string;
    }) {
        return this.request<any>('/admin/lab/scan/register', {
            method: 'POST',
            body: JSON.stringify(params),
        });
    }

    // ── /admin/apis ─────────────────────────────────────────────────────
    async listApis() {
        return this.get<Array<{ key: string; path: string; method: string; pricing: string; enabled: boolean; description: string }>>('/admin/apis');
    }

    async toggleApi(endpoint: string, enabled: boolean) {
        return this.request<any>(`/admin/apis/${encodeURIComponent(endpoint)}/toggle`, {
            method: 'POST',
            body: JSON.stringify({ enabled }),
        });
    }

    // ── /admin/embedding/slots ─────────────────────────────────────────
    // Slots embedding V3 (allax_embed_fast, allax_embed_multi, ra_embed).
    async listEmbeddingSlots() {
        return this.get<{
            slots: Array<{
                name: string;
                configured: boolean;
                config?: {
                    mode?: string;
                    hf_repo?: string | null;
                    hf_revision?: string | null;
                    max_seq_len?: number | null;
                    main_gguf_path?: string | null;
                    n_ctx?: number | null;
                    kv_mode?: string | null;
                    n_seq_max?: number | null;
                };
                embedding_dim?: number | null;
                is_default: boolean;
            }>;
            default_slot: string | null;
        }>('/admin/embedding/slots');
    }

    async configureEmbeddingSlot(
        slotName: string,
        body: {
            mode?: string;
            hf_repo?: string;
            hf_revision?: string;
            max_seq_len?: number;
            main_gguf_path?: string;
            n_ctx?: number;
            kv_mode?: string;
            n_seq_max?: number;
            set_as_default?: boolean;
        },
    ) {
        return this.request<any>(`/admin/embedding/slots/${slotName}`, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    async clearEmbeddingSlot(slotName: string) {
        return this.request<any>(`/admin/embedding/slots/${slotName}`, {
            method: 'DELETE',
        });
    }

    async setDefaultEmbeddingSlot(slotName: string) {
        return this.request<any>('/admin/embedding/default', {
            method: 'POST',
            body: JSON.stringify({ slot_name: slotName }),
        });
    }

    // ── /admin/providers ────────────────────────────────────────────────
    async listProviders() {
        return this.get<Array<{
            provider: string;
            configured: boolean;
            default_model: string | null;
            last_test_at: string | null;
            last_test_ok: boolean | null;
            last_ping_ms: number | null;
        }>>('/admin/providers');
    }

    async upsertProviderKey(provider: string, params: { api_key: string; default_model?: string }) {
        return this.request<any>(`/admin/providers/${encodeURIComponent(provider)}`, {
            method: 'PUT',
            body: JSON.stringify(params),
        });
    }

    async deleteProviderKey(provider: string) {
        return this.request<any>(`/admin/providers/${encodeURIComponent(provider)}`, {
            method: 'DELETE',
        });
    }

    async testProviderKey(provider: string) {
        return this.request<any>(`/admin/providers/${encodeURIComponent(provider)}/test`, {
            method: 'POST',
        });
    }

    // ── /admin/pilot/proxies ────────────────────────────────────────────
    async pilotProxiesStats() {
        return this.get<any>('/admin/pilot/proxies');
    }

    async pilotBlacklistProxy(proxy_url: string) {
        return this.request<any>('/admin/pilot/proxies/blacklist', {
            method: 'POST',
            body: JSON.stringify({ proxy_url }),
        });
    }

    // ── /admin/users + /admin/orgs ──────────────────────────────────────
    async listUsers() {
        return this.get<any[]>('/admin/users');
    }

    async updateUserCredits(userId: string, credits: number) {
        return this.request<any>(`/admin/users/${encodeURIComponent(userId)}/credits`, {
            method: 'PATCH',
            body: JSON.stringify({ credits }),
        });
    }

    async updateUserRole(userId: string, role: 'user' | 'admin' | 'super_admin') {
        return this.request<any>(`/admin/users/${encodeURIComponent(userId)}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role }),
        });
    }

    async listOrgs() {
        return this.get<any[]>('/admin/orgs');
    }

    async updateOrgTier(orgId: string, tier: string) {
        return this.request<any>(`/admin/orgs/${encodeURIComponent(orgId)}/tier`, {
            method: 'PATCH',
            body: JSON.stringify({ tier }),
        });
    }

    async adminQueues() {
        return this.get<any>('/admin/queues');
    }
}

export const api = new ApiService();
