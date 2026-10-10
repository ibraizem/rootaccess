/**
 * Rendu partagé pour `/v1/search` ou `/public/search`.
 *
 * Backend `SearchResponse` :
 *   - results: [{ title, link, snippet, source, published_date }]
 *   - metadata: { query, total_results, latency_ms, page, limit, search_type, language_used }
 *   - clusters: Option<[{ label, results: [...] }]>
 *
 * Affiche :
 *   - Header metadata (query, total, latency, page/limit, search_type, lang)
 *   - Distribution par source (DDG, Google, Bing) — badges
 *   - Clusters si présents (sinon liste plate)
 *   - Résultats avec preview snippet + date + source badge
 */

import type { CSSProperties } from 'react';

export interface SearchResultItem {
    title: string;
    link: string;
    snippet: string;
    source?: string;
    published_date?: string | null;
}

export interface SearchCluster {
    label: string;
    results: SearchResultItem[];
}

export interface SearchMetadata {
    query?: string;
    total_results?: number;
    latency_ms?: number;
    page?: number;
    limit?: number;
    search_type?: string;
    language_used?: string | null;
}

export interface SearchData {
    results?: SearchResultItem[];
    metadata?: SearchMetadata;
    clusters?: SearchCluster[];
    query?: string;
    cached?: boolean;
    source?: string;
}

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 8,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };

function ResultRow({ r, i }: { r: SearchResultItem; i: number }) {
    return (
        <div style={{
            display: 'flex', flexDirection: 'column', gap: 4,
            padding: '10px 12px', border: '1px solid var(--ra-border)',
            background: 'var(--ra-bg-0)',
        }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, ...MONO, minWidth: 24 }}>
                    #{String(i + 1).padStart(2, '0')}
                </span>
                <a
                    href={r.link} target="_blank" rel="noreferrer"
                    style={{
                        color: 'var(--ra-fg-0)', fontWeight: 500, fontSize: 13,
                        textDecoration: 'none', flex: 1, minWidth: 0,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}
                >
                    {r.title || '(sans titre)'}
                </a>
                {r.source && (
                    <span style={{
                        ...MONO, fontSize: 9, color: 'var(--ra-accent)',
                        border: '1px solid var(--ra-accent)', padding: '1px 5px',
                        textTransform: 'uppercase', letterSpacing: '0.06em',
                        flexShrink: 0,
                    }}>
                        {r.source}
                    </span>
                )}
                {r.published_date && (
                    <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)', flexShrink: 0 }}>
                        {r.published_date}
                    </span>
                )}
            </div>
            <div style={{ color: 'var(--ra-accent)', fontSize: 10, ...MONO, wordBreak: 'break-all', opacity: 0.8 }}>
                {r.link}
            </div>
            {r.snippet && (
                <div style={{ color: 'var(--ra-fg-2)', fontSize: 12, lineHeight: 1.5 }}>
                    {r.snippet}
                </div>
            )}
        </div>
    );
}

export function SearchResultBody({ data }: { data: SearchData }) {
    const results = data.results ?? [];
    const clusters = data.clusters ?? [];
    const meta = data.metadata ?? {};

    // Distribution par source
    const sourceCount: Record<string, number> = {};
    for (const r of results) {
        const s = r.source || '?';
        sourceCount[s] = (sourceCount[s] || 0) + 1;
    }
    const sourceEntries = Object.entries(sourceCount).sort((a, b) => b[1] - a[1]);

    // Distribution par date présence
    const withDate = results.filter((r) => !!r.published_date).length;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header metadata */}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                {meta.query && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>query</span> · "{meta.query}"</span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>results</span> · {results.length}{meta.total_results != null && meta.total_results > results.length ? ` / ${meta.total_results}` : ''}</span>
                {meta.search_type && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>type</span> · {meta.search_type}</span>
                )}
                {meta.page != null && meta.limit != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>page</span> · {meta.page} × {meta.limit}</span>
                )}
                {meta.language_used && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>lang</span> · {meta.language_used}</span>
                )}
                {meta.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {meta.latency_ms} ms</span>
                )}
                {data.cached && (
                    <span style={{ color: 'var(--ra-accent)' }}>★ cached</span>
                )}
                {withDate > 0 && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>avec date</span> · {withDate}/{results.length}</span>
                )}
            </div>

            {/* Sources */}
            {sourceEntries.length > 0 && (
                <div>
                    <div style={LABEL}>sources ({sourceEntries.length})</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {sourceEntries.map(([src, n]) => (
                            <span
                                key={src}
                                style={{
                                    border: '1px solid var(--ra-border)',
                                    background: 'var(--ra-bg-0)',
                                    padding: '3px 8px', fontSize: 11, ...MONO, color: 'var(--ra-fg-1)',
                                }}
                            >
                                <span style={{ color: 'var(--ra-accent)' }}>{src}</span>
                                {' · '}
                                <span>{n}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Clusters si présents, sinon liste plate */}
            {clusters.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={LABEL}>clusters thématiques ({clusters.length})</div>
                    {clusters.map((c, ci) => (
                        <div key={ci}>
                            <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-1)', marginBottom: 6 }}>
                                <span style={{ color: 'var(--ra-accent)' }}>▸ {c.label}</span>
                                <span style={{ opacity: 0.6 }}> · {c.results.length} résultat{c.results.length > 1 ? 's' : ''}</span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingLeft: 10 }}>
                                {c.results.slice(0, 8).map((r, i) => (
                                    <ResultRow key={i} r={r} i={i} />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                results.length > 0 && (
                    <div>
                        <div style={LABEL}>résultats ({results.length})</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {results.slice(0, 30).map((r, i) => (
                                <ResultRow key={i} r={r} i={i} />
                            ))}
                            {results.length > 30 && (
                                <div style={{ fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center', paddingTop: 6 }}>
                                    + {results.length - 30} autres (cf. raw JSON)
                                </div>
                            )}
                        </div>
                    </div>
                )
            )}
        </div>
    );
}

export function searchExportMarkdown(data: SearchData): string {
    const results = data.results ?? [];
    const meta = data.metadata ?? {};
    const lines: string[] = [
        `# Search results — ${results.length} résultats`,
        meta.query ? `Query: "${meta.query}"` : '',
        meta.search_type ? `Type: ${meta.search_type}` : '',
        meta.latency_ms != null ? `Latency: ${meta.latency_ms} ms` : '',
        '',
        ...results.map((r, i) => {
            const parts = [
                `${i + 1}. **${r.title}**`,
                `   ${r.link}`,
                r.source ? `   source: ${r.source}` : '',
                r.published_date ? `   date: ${r.published_date}` : '',
                r.snippet ? `   ${r.snippet}` : '',
                '',
            ];
            return parts.filter(Boolean).join('\n');
        }),
    ];
    return lines.filter(Boolean).join('\n');
}
