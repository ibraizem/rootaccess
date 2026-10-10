/** Types partagés pour les tabs admin. Ne contient AUCUNE logique. */

export type TabKey =
    | 'overview'
    | 'llms'
    | 'scraping'
    | 'embeddings'
    | 'proxies'
    | 'lab'
    | 'apis'
    | 'usersjobs';

export type Diag = {
    cpu_arch: string;
    simd_active: boolean;
    avx512_support: boolean;
    avx2_support: boolean;
    total_memory_mb: number;
    used_memory_mb: number;
    gpu_detected: boolean;
    uptime_seconds: number;
    active_main_model: string | null;
    conversion_status: Record<string, number>;
    engines_loaded_count: number;
    default_model_name: string | null;
    total_active_seqs: number;
    total_seq_capacity: number;
};

export type EngineInfo = {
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
};

export type ApiEndpointInfo = {
    key: string;
    path: string;
    method: string;
    pricing: string;
    enabled: boolean;
    description: string;
};

export type ProviderKeyInfo = {
    provider: string;
    configured: boolean;
    default_model: string | null;
    last_test_at: string | null;
    last_test_ok: boolean | null;
    last_ping_ms: number | null;
};

export type EmbeddingSlotName = 'allax_embed_fast' | 'allax_embed_multi' | 'ra_embed';

export type EmbeddingSlotConfig = {
    mode?: string;
    // Candle mode
    hf_repo?: string | null;
    hf_revision?: string | null;
    max_seq_len?: number | null;
    // GGUF mode
    main_gguf_path?: string | null;
    n_ctx?: number | null;
    kv_mode?: string | null;
    n_seq_max?: number | null;
};

export type EmbeddingSlotStatus = {
    name: EmbeddingSlotName | string;
    configured: boolean;
    config?: EmbeddingSlotConfig;
    embedding_dim?: number | null;
    is_default: boolean;
};

export type EmbeddingSlotsList = {
    slots: EmbeddingSlotStatus[];
    default_slot: string | null;
};
