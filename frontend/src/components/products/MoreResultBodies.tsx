/**
 * Composants de rendu enrichi partagés (tool dash + product page) pour :
 *   - EmbedResultBody : /v1/embed (BGE-m3 1024-dim vector preview + stats tokens)
 *   - RouteResultBody : /v1/route/classify (best_route + score + threshold)
 *   - DiffResultBody : /v1/diff (text_diff + metadata_changes + links_added/removed)
 *   - BatchResultBody : /v1/batch (pages[] success/fail + agrégats)
 *   - DocumentsResultBody : /v1/documents/parse (doc_type + page_count + word_count + content)
 *   - TranscriptResultBody : /v1/transcript (segments timestamped + total_duration)
 *
 * Chacun expose 100% des champs retournés par le backend Rust.
 */

import type { CSSProperties } from 'react';

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 8,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };
const STATBAR: CSSProperties = {
    display: 'flex', gap: 18, flexWrap: 'wrap',
    fontSize: 11, color: 'var(--ra-fg-3)', ...MONO,
};
const CARD: CSSProperties = {
    border: '1px solid var(--ra-border)',
    background: 'var(--ra-bg-0)',
    padding: '10px 12px',
};

/* ═════════════════════════════════════════════════════════════════════════
   EMBED — /v1/embed
   ═════════════════════════════════════════════════════════════════════════ */

export interface EmbedDatum {
    object?: string;
    index: number;
    embedding: number[];
}
export interface EmbedData {
    object?: string;
    data?: EmbedDatum[];
    model?: string;
    embedding_dim?: number;
    usage?: { prompt_tokens?: number; total_tokens?: number };
}

export function EmbedResultBody({ data }: { data: EmbedData }) {
    const items = data.data ?? [];
    const dim = data.embedding_dim ?? items[0]?.embedding?.length ?? 0;
    const usage = data.usage ?? {};

    // Stats sur le premier vecteur (norm + min/max/mean) pour donner un aperçu.
    const v0 = items[0]?.embedding ?? [];
    const norm = v0.length ? Math.sqrt(v0.reduce((s, x) => s + x * x, 0)) : 0;
    const min = v0.length ? Math.min(...v0) : 0;
    const max = v0.length ? Math.max(...v0) : 0;
    const mean = v0.length ? v0.reduce((s, x) => s + x, 0) / v0.length : 0;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                <span><span style={{ color: 'var(--ra-accent)' }}>vecteurs</span> · {items.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>dim</span> · {dim.toLocaleString('fr-FR')}</span>
                {data.model && <span><span style={{ color: 'var(--ra-accent)' }}>modèle</span> · {data.model}</span>}
                {usage.prompt_tokens != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>tokens prompt</span> · {usage.prompt_tokens.toLocaleString('fr-FR')}</span>
                )}
                {usage.total_tokens != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>total tokens</span> · {usage.total_tokens.toLocaleString('fr-FR')}</span>
                )}
            </div>

            {v0.length > 0 && (
                <div>
                    <div style={LABEL}>stats vecteur #1</div>
                    <div style={{ ...STATBAR, color: 'var(--ra-fg-2)' }}>
                        <span><span style={{ color: 'var(--ra-accent)' }}>‖v‖₂</span> · {norm.toFixed(4)}</span>
                        <span><span style={{ color: 'var(--ra-accent)' }}>min</span> · {min.toFixed(4)}</span>
                        <span><span style={{ color: 'var(--ra-accent)' }}>max</span> · {max.toFixed(4)}</span>
                        <span><span style={{ color: 'var(--ra-accent)' }}>mean</span> · {mean.toFixed(4)}</span>
                    </div>
                </div>
            )}

            {items.length > 0 && (
                <div>
                    <div style={LABEL}>vecteurs ({items.length}) — preview 8 premières dims</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {items.slice(0, 10).map((d, i) => (
                            <div key={i} style={{
                                display: 'flex', alignItems: 'center', gap: 8,
                                padding: '4px 10px', ...CARD, fontSize: 10.5, ...MONO,
                            }}>
                                <span style={{ color: 'var(--ra-fg-3)', minWidth: 32 }}>
                                    #{String(i + 1).padStart(2, '0')}
                                </span>
                                <span style={{ color: 'var(--ra-fg-1)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    [{d.embedding.slice(0, 8).map((v) => v.toFixed(4)).join(', ')}, … {d.embedding.length} dims]
                                </span>
                            </div>
                        ))}
                        {items.length > 10 && (
                            <div style={{ fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center' }}>
                                + {items.length - 10} autres vecteurs (cf. raw JSON)
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   ROUTE — /v1/route/classify
   ═════════════════════════════════════════════════════════════════════════ */

export interface RouteData {
    best_route?: string;
    score?: number;
    below_threshold?: boolean;
    all_scores?: Array<{ name: string; score: number }>;
    targets?: string[];
    threshold?: number;
    latency_ms?: number;
}

export function RouteResultBody({ data }: { data: RouteData }) {
    const score = data.score ?? 0;
    const scorePct = (score * 100).toFixed(1);
    const below = data.below_threshold ?? false;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                <span><span style={{ color: 'var(--ra-accent)' }}>best</span> · {data.best_route ?? '—'}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>score</span> · {scorePct} %</span>
                {data.threshold != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>threshold</span> · {(data.threshold * 100).toFixed(0)} %</span>
                )}
                <span style={{ color: below ? 'var(--ra-error, #f88)' : 'var(--ra-accent)' }}>
                    {below ? '⚠ below threshold' : '✓ above threshold'}
                </span>
                {data.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {data.latency_ms} ms</span>
                )}
            </div>

            {data.all_scores && data.all_scores.length > 0 && (
                <div>
                    <div style={LABEL}>scores par target</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {[...data.all_scores]
                            .sort((a, b) => b.score - a.score)
                            .map((s) => {
                                const isBest = s.name === data.best_route;
                                return (
                                    <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, ...MONO }}>
                                        <span style={{
                                            color: isBest ? 'var(--ra-accent)' : 'var(--ra-fg-2)',
                                            minWidth: 140, fontWeight: isBest ? 600 : 400,
                                        }}>
                                            {isBest ? '▶ ' : '  '}{s.name}
                                        </span>
                                        <div style={{ flex: 1, background: 'var(--ra-bg-1, rgba(255,255,255,0.04))', height: 14 }}>
                                            <div style={{
                                                width: `${(s.score * 100).toFixed(1)}%`, height: '100%',
                                                background: isBest ? 'var(--ra-accent)' : 'var(--ra-fg-3)',
                                                opacity: isBest ? 0.85 : 0.4,
                                            }} />
                                        </div>
                                        <span style={{ color: 'var(--ra-fg-2)', minWidth: 50, textAlign: 'right' }}>
                                            {(s.score * 100).toFixed(1)}%
                                        </span>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   DIFF — /v1/diff
   ═════════════════════════════════════════════════════════════════════════ */

export interface DiffData {
    url?: string;
    status?: string; // "Unchanged" | "Changed" | "NewSnapshot"
    text_diff?: string;
    metadata_changes?: Record<string, { before?: string; after?: string }>;
    links_added?: string[];
    links_removed?: string[];
    word_count_delta?: number;
    current_markdown?: string;
    latency_ms?: number;
}

export function DiffResultBody({ data }: { data: DiffData }) {
    const added = data.links_added ?? [];
    const removed = data.links_removed ?? [];
    const meta = data.metadata_changes ?? {};
    const statusColor =
        data.status === 'Changed' ? 'var(--ra-accent)' :
        data.status === 'NewSnapshot' ? 'var(--ra-fg-2)' :
        'var(--ra-fg-3)';

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                <span style={{ color: statusColor }}>
                    <span style={{ color: 'var(--ra-accent)' }}>status</span> · {data.status ?? '—'}
                </span>
                <span><span style={{ color: 'var(--ra-accent)' }}>liens ajoutés</span> · {added.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>liens supprimés</span> · {removed.length}</span>
                {data.word_count_delta != null && (
                    <span>
                        <span style={{ color: 'var(--ra-accent)' }}>Δ mots</span> ·{' '}
                        <span style={{ color: data.word_count_delta > 0 ? 'var(--ra-accent)' : 'var(--ra-error, #f88)' }}>
                            {data.word_count_delta > 0 ? '+' : ''}{data.word_count_delta}
                        </span>
                    </span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>meta changes</span> · {Object.keys(meta).length}</span>
                {data.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {data.latency_ms} ms</span>
                )}
            </div>

            {Object.keys(meta).length > 0 && (
                <div>
                    <div style={LABEL}>metadata changes ({Object.keys(meta).length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {Object.entries(meta).map(([k, v]) => (
                            <div key={k} style={CARD}>
                                <div style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', marginBottom: 4 }}>{k}</div>
                                <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-error, #f88)' }}>− {v.before ?? '(absent)'}</div>
                                <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-accent)' }}>+ {v.after ?? '(supprimé)'}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {(added.length > 0 || removed.length > 0) && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    {added.length > 0 && (
                        <div>
                            <div style={{ ...LABEL, color: 'var(--ra-accent)' }}>+ liens ajoutés ({added.length})</div>
                            <div style={{ ...CARD, maxHeight: 200, overflowY: 'auto' }}>
                                {added.slice(0, 30).map((l, i) => (
                                    <div key={i} style={{ ...MONO, fontSize: 10.5, color: 'var(--ra-fg-2)', wordBreak: 'break-all', padding: '2px 0' }}>
                                        + {l}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {removed.length > 0 && (
                        <div>
                            <div style={{ ...LABEL, color: 'var(--ra-error, #f88)' }}>− liens supprimés ({removed.length})</div>
                            <div style={{ ...CARD, maxHeight: 200, overflowY: 'auto' }}>
                                {removed.slice(0, 30).map((l, i) => (
                                    <div key={i} style={{ ...MONO, fontSize: 10.5, color: 'var(--ra-fg-2)', wordBreak: 'break-all', padding: '2px 0' }}>
                                        − {l}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {data.text_diff && (
                <div>
                    <div style={LABEL}>text diff (unified)</div>
                    <pre style={{
                        margin: 0, padding: 10, ...MONO, fontSize: 10.5,
                        background: 'var(--ra-bg-1, rgba(0,0,0,0.3))',
                        border: '1px solid var(--ra-border)',
                        maxHeight: 360, overflow: 'auto',
                        color: 'var(--ra-fg-2)',
                    }}>
                        {(data.text_diff || '').split('\n').slice(0, 200).map((line, i) => {
                            let color = 'var(--ra-fg-2)';
                            if (line.startsWith('+') && !line.startsWith('+++')) color = 'var(--ra-accent)';
                            else if (line.startsWith('-') && !line.startsWith('---')) color = 'var(--ra-error, #f88)';
                            else if (line.startsWith('@@')) color = 'var(--ra-fg-3)';
                            return <div key={i} style={{ color }}>{line}</div>;
                        })}
                    </pre>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   BATCH — /v1/batch
   ═════════════════════════════════════════════════════════════════════════ */

export interface BatchPage {
    url: string;
    ok: boolean;
    title?: string;
    content?: string;
    status?: number;
    elapsed_ms?: number;
    error?: string;
}
export interface BatchData {
    total?: number;
    successful?: number;
    pages?: BatchPage[];
    total_latency_ms?: number;
    cost?: number;
}

export function BatchResultBody({ data }: { data: BatchData }) {
    const pages = data.pages ?? [];
    const ok = pages.filter((p) => p.ok);
    const fail = pages.filter((p) => !p.ok);
    const totalChars = ok.reduce((s, p) => s + (p.content?.length ?? 0), 0);
    const avgLatency = ok.length > 0
        ? Math.round(ok.reduce((s, p) => s + (p.elapsed_ms ?? 0), 0) / ok.length)
        : 0;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                <span><span style={{ color: 'var(--ra-accent)' }}>total</span> · {data.total ?? pages.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>réussis</span> · {ok.length}</span>
                {fail.length > 0 && (
                    <span><span style={{ color: 'var(--ra-error, #f88)' }}>échoués</span> · {fail.length}</span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>chars totaux</span> · {totalChars.toLocaleString('fr-FR')}</span>
                {avgLatency > 0 && <span><span style={{ color: 'var(--ra-accent)' }}>avg latency</span> · {avgLatency} ms</span>}
                {data.total_latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>total</span> · {(data.total_latency_ms / 1000).toFixed(2)} s</span>
                )}
                {data.cost != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>coût</span> · {data.cost.toFixed(4)} €</span>
                )}
            </div>

            {pages.length > 0 && (
                <div>
                    <div style={LABEL}>pages ({pages.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {pages.slice(0, 50).map((p, i) => (
                            <div key={i} style={{
                                ...CARD, borderColor: p.ok ? 'var(--ra-border)' : 'var(--ra-error, #f88)',
                                opacity: p.ok ? 1 : 0.85,
                            }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                    <span style={{ ...MONO, fontSize: 10, color: p.ok ? 'var(--ra-accent)' : 'var(--ra-error, #f88)' }}>
                                        {p.ok ? '✓' : '✗'} {String(i + 1).padStart(2, '0')}
                                    </span>
                                    <span style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-0)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.title || p.url}
                                    </span>
                                    {p.status != null && (
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>HTTP {p.status}</span>
                                    )}
                                    {p.elapsed_ms != null && (
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>{p.elapsed_ms} ms</span>
                                    )}
                                    {p.content && (
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>
                                            {p.content.length.toLocaleString('fr-FR')} chars
                                        </span>
                                    )}
                                </div>
                                <div style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', marginTop: 2, opacity: 0.7, wordBreak: 'break-all' }}>
                                    {p.url}
                                </div>
                                {p.error && (
                                    <div style={{ fontSize: 11, color: 'var(--ra-error, #f88)', marginTop: 4 }}>{p.error}</div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   DOCUMENTS — /v1/documents/parse
   ═════════════════════════════════════════════════════════════════════════ */

export interface DocumentsData {
    url?: string;
    title?: string;
    content?: string;
    doc_type?: string; // 'pdf' | 'html' | 'text' | 'office'
    page_count?: number | null;
    word_count?: number;
    latency_ms?: number;
}

export function DocumentsResultBody({ data }: { data: DocumentsData }) {
    const content = data.content ?? '';
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                <span><span style={{ color: 'var(--ra-accent)' }}>type</span> · {data.doc_type ?? '—'}</span>
                {data.page_count != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>pages</span> · {data.page_count}</span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>mots</span> · {(data.word_count ?? 0).toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>chars</span> · {content.length.toLocaleString('fr-FR')}</span>
                {data.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {data.latency_ms} ms</span>
                )}
            </div>
            {data.url && (
                <div>
                    <div style={LABEL}>URL source</div>
                    <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-accent)', wordBreak: 'break-all' }}>{data.url}</div>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   TRANSCRIPT — /v1/transcript
   ═════════════════════════════════════════════════════════════════════════ */

export interface TranscriptSegment {
    start: number;
    duration: number;
    text: string;
}
export interface TranscriptData {
    video_id?: string;
    title?: string;
    transcript?: TranscriptSegment[];
    segments?: TranscriptSegment[];
    detected_lang?: string;
}

function fmtTime(s: number): string {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    return h > 0
        ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${m}:${String(sec).padStart(2, '0')}`;
}

export function TranscriptResultBody({ data }: { data: TranscriptData }) {
    const segs = data.transcript ?? data.segments ?? [];
    const totalDuration = segs.reduce((s, x) => Math.max(s, x.start + x.duration), 0);
    const totalChars = segs.reduce((s, x) => s + x.text.length, 0);
    const totalWords = segs.reduce((s, x) => s + (x.text.match(/\b[\p{L}\p{N}]+\b/gu) || []).length, 0);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                {data.video_id && <span><span style={{ color: 'var(--ra-accent)' }}>video</span> · {data.video_id}</span>}
                <span><span style={{ color: 'var(--ra-accent)' }}>segments</span> · {segs.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>durée</span> · {fmtTime(totalDuration)}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>mots</span> · {totalWords.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>chars</span> · {totalChars.toLocaleString('fr-FR')}</span>
                {data.detected_lang && <span><span style={{ color: 'var(--ra-accent)' }}>lang</span> · {data.detected_lang}</span>}
            </div>

            {segs.length > 0 && (
                <div>
                    <div style={LABEL}>segments timestamped ({segs.length})</div>
                    <div style={{
                        maxHeight: 480, overflowY: 'auto',
                        border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                    }}>
                        {segs.slice(0, 500).map((s, i) => (
                            <div
                                key={i}
                                style={{
                                    display: 'flex', alignItems: 'baseline', gap: 10,
                                    padding: '5px 10px', borderBottom: '1px solid rgba(255,255,255,0.04)',
                                }}
                            >
                                <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', minWidth: 60, opacity: 0.85 }}>
                                    {fmtTime(s.start)}
                                </span>
                                <span style={{ color: 'var(--ra-fg-1)', fontSize: 12, lineHeight: 1.45, flex: 1 }}>
                                    {s.text}
                                </span>
                            </div>
                        ))}
                        {segs.length > 500 && (
                            <div style={{ padding: 10, fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center' }}>
                                + {segs.length - 500} autres segments (cf. raw JSON)
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

/* ═════════════════════════════════════════════════════════════════════════
   MAPS — /v1/maps/search (Google Maps POIs)
   ═════════════════════════════════════════════════════════════════════════ */

export interface MapsPoi {
    title: string;
    category?: string;
    address?: string;
    rating?: number;
    review_count?: number;
    phone?: string;
    website?: string;
    hours_text?: string;
    lat?: number;
    lng?: number;
    google_url: string;
    price_range?: string;
    thumbnail_url?: string;
}

export interface MapsData {
    query?: string;
    location?: string | null;
    count?: number;
    pois?: MapsPoi[];
    results?: MapsPoi[];
    latency_ms?: number;
    cost?: number;
    cached?: boolean;
}

export function MapsResultBody({ data }: { data: MapsData }) {
    const pois = data.pois ?? data.results ?? [];
    const ratedPois = pois.filter((p) => p.rating != null);
    const avgRating = ratedPois.length > 0
        ? ratedPois.reduce((s, p) => s + (p.rating ?? 0), 0) / ratedPois.length
        : 0;
    const withPhone = pois.filter((p) => p.phone).length;
    const withWebsite = pois.filter((p) => p.website).length;
    const totalReviews = pois.reduce((s, p) => s + (p.review_count ?? 0), 0);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={STATBAR}>
                {data.query && <span><span style={{ color: 'var(--ra-accent)' }}>query</span> · "{data.query}"</span>}
                {data.location && <span><span style={{ color: 'var(--ra-accent)' }}>location</span> · {data.location}</span>}
                <span><span style={{ color: 'var(--ra-accent)' }}>POIs</span> · {pois.length}</span>
                {avgRating > 0 && <span><span style={{ color: 'var(--ra-accent)' }}>note moyenne</span> · ★ {avgRating.toFixed(2)}</span>}
                <span><span style={{ color: 'var(--ra-accent)' }}>total reviews</span> · {totalReviews.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>avec téléphone</span> · {withPhone}/{pois.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>avec website</span> · {withWebsite}/{pois.length}</span>
                {data.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {(data.latency_ms / 1000).toFixed(2)} s</span>
                )}
                {data.cost != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>coût</span> · {data.cost.toFixed(4)} $</span>
                )}
                {data.cached && <span style={{ color: 'var(--ra-accent)' }}>★ cached</span>}
            </div>

            {pois.length > 0 && (
                <div>
                    <div style={LABEL}>POIs ({pois.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {pois.slice(0, 30).map((p, i) => (
                            <div key={i} style={CARD}>
                                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                                    {p.thumbnail_url ? (
                                        <img
                                            src={p.thumbnail_url}
                                            alt={p.title}
                                            style={{ width: 64, height: 64, objectFit: 'cover', border: '1px solid var(--ra-border)', flexShrink: 0 }}
                                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                                        />
                                    ) : (
                                        <div style={{
                                            width: 64, height: 64, background: 'var(--ra-bg-1, rgba(255,255,255,0.04))',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            color: 'var(--ra-fg-3)', fontSize: 24, ...MONO, flexShrink: 0,
                                        }}>
                                            {p.title.charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
                                            <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)', minWidth: 24 }}>
                                                #{String(i + 1).padStart(2, '0')}
                                            </span>
                                            <a
                                                href={p.google_url} target="_blank" rel="noreferrer"
                                                style={{ color: 'var(--ra-fg-0)', fontWeight: 500, fontSize: 13, textDecoration: 'none' }}
                                            >
                                                {p.title}
                                            </a>
                                            {p.rating != null && (
                                                <span style={{ ...MONO, fontSize: 10, color: '#ffb86c' }}>
                                                    ★ {p.rating.toFixed(1)}{p.review_count != null && ` (${p.review_count.toLocaleString('fr-FR')})`}
                                                </span>
                                            )}
                                            {p.price_range && (
                                                <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)' }}>{p.price_range}</span>
                                            )}
                                        </div>
                                        {p.category && (
                                            <div style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', opacity: 0.8 }}>{p.category}</div>
                                        )}
                                        {p.address && (
                                            <div style={{ fontSize: 12, color: 'var(--ra-fg-2)', marginTop: 2 }}>📍 {p.address}</div>
                                        )}
                                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4, fontSize: 11, color: 'var(--ra-fg-3)' }}>
                                            {p.phone && <span style={MONO}>☎ {p.phone}</span>}
                                            {p.website && (
                                                <a href={p.website} target="_blank" rel="noreferrer" style={{ color: 'var(--ra-accent)', ...MONO }}>
                                                    🌐 {p.website.replace(/^https?:\/\//, '').slice(0, 40)}
                                                </a>
                                            )}
                                            {p.hours_text && <span>🕐 {p.hours_text}</span>}
                                            {p.lat != null && p.lng != null && (
                                                <span style={{ opacity: 0.7, ...MONO }}>📌 {p.lat.toFixed(4)}, {p.lng.toFixed(4)}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {pois.length > 30 && (
                            <div style={{ fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center', paddingTop: 6 }}>
                                + {pois.length - 30} autres POIs
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
