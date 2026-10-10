/**
 * Rendu partagé pour `/v1/answer` (et /public/answer).
 *
 * Le backend stream des SSE events :
 *   - Phase { name, message, ms } : planning | searching | drafting | decomposing | synthesizing
 *   - Subquery { idx, query } (mode deep)
 *   - Sources { sources: SearchResultItem[] }
 *   - Fetching { total, top_k } (Extended RAG)
 *   - SourcesEnriched { stats, methods[] }
 *   - Note { subquery_idx, content, source_indices } (mode deep)
 *   - GapCheck { found_gaps, follow_ups }
 *   - Chunk { text } (token stream)
 *   - Done { sources_count, latency_ms, latency_breakdown: { planning_ms, search_ms, template_ms, generate_ms, total_ms }, permalink? }
 *
 * `<AnswerResultBody>` prend les données ACCUMULÉES côté UI après le stream
 * et les rend en synthèse riche.
 */

import type { CSSProperties } from 'react';

export interface AnswerSource {
    title?: string;
    link?: string;
    url?: string;
    snippet?: string;
    source?: string;
    published_date?: string | null;
    method?: 'http' | 'stealth' | 'snippet' | 'failed' | string;
}

export interface AnswerLatencyBreakdown {
    planning_ms?: number;
    search_ms?: number;
    enrich_ms?: number;
    rerank_ms?: number;
    compress_ms?: number;
    template_ms?: number;
    generate_ms?: number;
    total_ms?: number;
}

export interface AnswerNote {
    subquery_idx: number;
    content: string;
    source_indices?: number[];
}

export interface AnswerEnrichmentStats {
    http_count?: number;
    stealth_count?: number;
    snippet_count?: number;
    failed_count?: number;
    total_ms?: number;
}

export interface AnswerRerankStats {
    kept: number;
    dropped: number;
    top_indices: number[];
}

export interface AnswerCompressionStats {
    count: number;
    dropped: number;
    total_chars_before: number;
    total_chars_after: number;
}

export interface AnswerData {
    sources?: AnswerSource[];
    methods?: string[];
    enrichment_stats?: AnswerEnrichmentStats;
    subqueries?: string[];
    notes?: AnswerNote[];
    gap_checks?: Array<{ found_gaps: boolean; follow_ups?: string[] }>;
    latency_breakdown?: AnswerLatencyBreakdown;
    latency_ms?: number;
    permalink?: string | null;
    depth?: 'fast' | 'balanced' | 'deep' | string;
    model?: string;
    rerank?: AnswerRerankStats | null;
    compression?: AnswerCompressionStats | null;
}

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 8,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };
const CARD: CSSProperties = {
    border: '1px solid var(--ra-border)',
    background: 'var(--ra-bg-0)',
    padding: '10px 12px',
};

function methodBadge(m?: string) {
    const colors: Record<string, string> = {
        http: 'var(--ra-accent)',
        stealth: '#ffb86c',
        snippet: 'var(--ra-fg-3)',
        failed: 'var(--ra-error, #f88)',
    };
    const c = colors[m ?? ''] ?? 'var(--ra-fg-3)';
    return (
        <span style={{
            ...MONO, fontSize: 9, color: c,
            border: `1px solid ${c}`, padding: '1px 5px',
            textTransform: 'uppercase', letterSpacing: '0.06em',
            flexShrink: 0,
        }}>
            {m ?? '?'}
        </span>
    );
}

export function AnswerResultBody({ data }: { data: AnswerData }) {
    const sources = data.sources ?? [];
    const methods = data.methods ?? [];
    const breakdown = data.latency_breakdown ?? {};
    const subqueries = data.subqueries ?? [];
    const notes = data.notes ?? [];
    const gaps = data.gap_checks ?? [];
    const stats = data.enrichment_stats ?? {};

    // Timeline data
    const phases: Array<[string, number, string]> = [
        ['planning', breakdown.planning_ms ?? 0, '#8be9fd'],
        ['search', breakdown.search_ms ?? 0, 'var(--ra-accent)'],
        ['enrich', breakdown.enrich_ms ?? 0, '#50fa7b'],
        ['rerank', breakdown.rerank_ms ?? 0, '#f1fa8c'],
        ['compress', breakdown.compress_ms ?? 0, '#ff79c6'],
        ['template', breakdown.template_ms ?? 0, '#bd93f9'],
        ['generate', breakdown.generate_ms ?? 0, '#ffb86c'],
    ];
    const totalMs = breakdown.total_ms ?? data.latency_ms ?? phases.reduce((s, [, ms]) => s + ms, 0);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header global */}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                {data.depth && <span><span style={{ color: 'var(--ra-accent)' }}>depth</span> · {data.depth}</span>}
                {data.model && <span><span style={{ color: 'var(--ra-accent)' }}>modèle</span> · {data.model}</span>}
                <span><span style={{ color: 'var(--ra-accent)' }}>sources</span> · {sources.length}</span>
                {subqueries.length > 0 && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>sub-queries</span> · {subqueries.length}</span>
                )}
                {notes.length > 0 && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>notes</span> · {notes.length}</span>
                )}
                {totalMs > 0 && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>total</span> · {(totalMs / 1000).toFixed(2)} s</span>
                )}
                {data.permalink && (
                    <span>
                        <span style={{ color: 'var(--ra-accent)' }}>permalink</span>{' '}
                        ·{' '}
                        <a href={data.permalink} style={{ color: 'var(--ra-accent)' }}>{data.permalink}</a>
                    </span>
                )}
            </div>

            {/* Timeline phases */}
            {totalMs > 0 && (
                <div>
                    <div style={LABEL}>timeline phases ({(totalMs / 1000).toFixed(2)} s)</div>
                    <div style={{ display: 'flex', height: 24, border: '1px solid var(--ra-border)', overflow: 'hidden' }}>
                        {phases.map(([name, ms, color]) => {
                            const widthPct = totalMs > 0 ? (ms / totalMs) * 100 : 0;
                            if (widthPct < 0.5) return null;
                            return (
                                <div
                                    key={name}
                                    title={`${name}: ${ms} ms`}
                                    style={{
                                        width: `${widthPct}%`,
                                        background: color, opacity: 0.85,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        ...MONO, fontSize: 10, color: '#000',
                                        overflow: 'hidden', whiteSpace: 'nowrap',
                                    }}
                                >
                                    {widthPct > 8 ? `${name} ${ms}ms` : ''}
                                </div>
                            );
                        })}
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6, ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>
                        {phases.map(([name, ms, color]) => (
                            <span key={name} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span style={{ width: 8, height: 8, background: color, display: 'inline-block' }} />
                                {name}: <span style={{ color: 'var(--ra-fg-1)' }}>{ms} ms</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Stats enrichissement Extended RAG */}
            {(stats.http_count != null || stats.stealth_count != null || stats.snippet_count != null) && (
                <div>
                    <div style={LABEL}>extended RAG enrichment</div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                        {stats.http_count != null && stats.http_count > 0 && (
                            <span><span style={{ color: 'var(--ra-accent)' }}>http</span> · {stats.http_count}</span>
                        )}
                        {stats.stealth_count != null && stats.stealth_count > 0 && (
                            <span><span style={{ color: '#ffb86c' }}>stealth (V8)</span> · {stats.stealth_count}</span>
                        )}
                        {stats.snippet_count != null && stats.snippet_count > 0 && (
                            <span><span style={{ color: 'var(--ra-fg-3)' }}>snippet only</span> · {stats.snippet_count}</span>
                        )}
                        {stats.failed_count != null && stats.failed_count > 0 && (
                            <span><span style={{ color: 'var(--ra-error, #f88)' }}>failed</span> · {stats.failed_count}</span>
                        )}
                        {stats.total_ms != null && (
                            <span><span style={{ color: 'var(--ra-accent)' }}>fetch latence</span> · {(stats.total_ms / 1000).toFixed(2)} s</span>
                        )}
                    </div>
                </div>
            )}

            {/* Sub-queries (deep mode) */}
            {subqueries.length > 0 && (
                <div>
                    <div style={LABEL}>décomposition ({subqueries.length} sub-queries)</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {subqueries.map((q, i) => (
                            <div key={i} style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-2)', padding: '4px 10px', ...CARD }}>
                                <span style={{ color: 'var(--ra-accent)' }}>#{i + 1}</span> {q}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Gap-checks (deep mode) */}
            {gaps.length > 0 && (
                <div>
                    <div style={LABEL}>gap-check rounds ({gaps.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {gaps.map((g, i) => (
                            <div key={i} style={CARD}>
                                <div style={{ ...MONO, fontSize: 10, color: g.found_gaps ? 'var(--ra-accent)' : 'var(--ra-fg-3)', marginBottom: 4 }}>
                                    round #{i + 1} · {g.found_gaps ? `${(g.follow_ups ?? []).length} follow-up(s) générées` : 'pas de gap détecté'}
                                </div>
                                {(g.follow_ups ?? []).map((f, j) => (
                                    <div key={j} style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-2)' }}>· {f}</div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Notes intermédiaires (deep mode) */}
            {notes.length > 0 && (
                <div>
                    <div style={LABEL}>notes de synthèse ({notes.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {notes.slice(0, 12).map((n, i) => (
                            <div key={i} style={CARD}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                                    <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)' }}>
                                        sub-query #{n.subquery_idx + 1}
                                    </span>
                                    {n.source_indices && n.source_indices.length > 0 && (
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>
                                            ↳ sources [{n.source_indices.join(', ')}]
                                        </span>
                                    )}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--ra-fg-1)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                    {n.content}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Rerank sémantique */}
            {data.rerank && (data.rerank.kept > 0 || data.rerank.dropped > 0) && (
                <div>
                    <div style={LABEL}>tri sémantique</div>
                    <div style={CARD}>
                        <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-2)' }}>
                            <span style={{ color: 'var(--ra-accent)' }}>{data.rerank.kept}</span> source{data.rerank.kept > 1 ? 's' : ''} gardée{data.rerank.kept > 1 ? 's' : ''}
                            {' · '}
                            <span style={{ color: 'var(--ra-fg-3)' }}>{data.rerank.dropped}</span> écartée{data.rerank.dropped > 1 ? 's' : ''}
                        </div>
                        {data.rerank.top_indices.length > 0 && (
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                                {data.rerank.top_indices.slice(0, 12).map((srcIdx, rank) => (
                                    <span
                                        key={rank}
                                        style={{
                                            ...MONO, fontSize: 10,
                                            color: 'var(--ra-accent)',
                                            border: '1px solid var(--ra-border)',
                                            padding: '1px 5px',
                                        }}
                                        title={`source pré-rerank #${srcIdx} → rang #${rank + 1}`}
                                    >
                                        [{srcIdx}→{rank + 1}]
                                    </span>
                                ))}
                                {data.rerank.top_indices.length > 12 && (
                                    <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>
                                        +{data.rerank.top_indices.length - 12}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Compression contexte */}
            {data.compression && data.compression.count > 0 && (
                <div>
                    <div style={LABEL}>compression contexte</div>
                    <div style={CARD}>
                        <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-2)' }}>
                            <span style={{ color: 'var(--ra-accent)' }}>{data.compression.count}</span> source{data.compression.count > 1 ? 's' : ''} résumée{data.compression.count > 1 ? 's' : ''}
                            {' · '}
                            <span style={{ color: 'var(--ra-fg-1)' }}>{data.compression.total_chars_before.toLocaleString()}</span>
                            {' → '}
                            <span style={{ color: 'var(--ra-fg-1)' }}>{data.compression.total_chars_after.toLocaleString()}</span>
                            {' chars '}
                            <span style={{ color: 'var(--ra-accent)' }}>
                                (≈{Math.round(data.compression.total_chars_before / Math.max(1, data.compression.total_chars_after))}×)
                            </span>
                            {data.compression.dropped > 0 && (
                                <>
                                    {' · '}
                                    <span style={{ color: 'var(--ra-fg-3)' }}>{data.compression.dropped} ignorée{data.compression.dropped > 1 ? 's' : ''}</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Sources enrichies */}
            {sources.length > 0 && (
                <div>
                    <div style={LABEL}>sources ({sources.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {sources.slice(0, 30).map((s, i) => {
                            const url = s.link ?? s.url ?? '';
                            const m = methods[i] ?? s.method;
                            let host = '';
                            try { host = new URL(url).hostname; } catch { /* malformed URL — no favicon */ }
                            return (
                                <div key={i} style={CARD}>
                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                        {host && (
                                            <img
                                                src={`https://www.google.com/s2/favicons?sz=32&domain=${host}`}
                                                alt=""
                                                loading="lazy"
                                                onError={(e) => (e.currentTarget.style.display = 'none')}
                                                style={{
                                                    width: 14, height: 14, borderRadius: 2,
                                                    flexShrink: 0, alignSelf: 'center',
                                                }}
                                            />
                                        )}
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', minWidth: 28 }}>
                                            [{i + 1}]
                                        </span>
                                        <a
                                            href={url} target="_blank" rel="noreferrer"
                                            style={{
                                                color: 'var(--ra-fg-0)', fontWeight: 500, fontSize: 13,
                                                textDecoration: 'none', flex: 1, minWidth: 0,
                                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {s.title || '(sans titre)'}
                                        </a>
                                        {methodBadge(m)}
                                        {s.published_date && (
                                            <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>{s.published_date}</span>
                                        )}
                                    </div>
                                    <div style={{ ...MONO, fontSize: 10, color: 'var(--ra-accent)', wordBreak: 'break-all', opacity: 0.8 }}>
                                        {url}
                                    </div>
                                    {s.snippet && (
                                        <div style={{ color: 'var(--ra-fg-2)', fontSize: 12, lineHeight: 1.5, marginTop: 4 }}>
                                            {s.snippet}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        {sources.length > 30 && (
                            <div style={{ fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center', paddingTop: 6 }}>
                                + {sources.length - 30} autres sources
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
