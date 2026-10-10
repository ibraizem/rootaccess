/**
 * Rendu partagé pour `/v1/scrape` ou `/public/scrape`.
 *
 * Utilisé par :
 *   - ScrapeTool (dashboard)
 *   - ScrapePlayground (page /product/scrape)
 *
 * Expose 100% du backend `ScrapeResponse` :
 *   - url, title, content
 *   - metadata.{content_type, token_count, latency_ms}
 *   - structured.{json_ld[], next_data, open_graph, twitter, meta}
 */

import type { CSSProperties } from 'react';

export interface ScrapeData {
    url?: string;
    title?: string;
    content?: string;
    format?: string;
    tier_used?: string;
    elapsed_ms?: number;
    metadata?: {
        content_type?: string;
        token_count?: number;
        latency_ms?: number;
    };
    structured?: {
        json_ld?: any[];
        next_data?: any;
        open_graph?: Record<string, string>;
        twitter?: Record<string, string>;
        meta?: Record<string, string>;
    };
}

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 6,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };

function MetaKV({ data }: { data: Record<string, string> }) {
    const entries = Object.entries(data).filter(([_, v]) => v && v.length > 0);
    if (entries.length === 0) return null;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {entries.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 8, fontSize: 11, ...MONO }}>
                    <span style={{ color: 'var(--ra-accent)', minWidth: 100, flexShrink: 0 }}>{k}</span>
                    <span style={{ color: 'var(--ra-fg-2)', wordBreak: 'break-word' }}>{v}</span>
                </div>
            ))}
        </div>
    );
}

export function ScrapeResultBody({ data }: { data: ScrapeData }) {
    const wordCount = (data.content ?? '').match(/\b[\p{L}\p{N}]+\b/gu)?.length ?? 0;
    const charCount = (data.content ?? '').length;
    const og = data.structured?.open_graph ?? {};
    const tw = data.structured?.twitter ?? {};
    const meta = data.structured?.meta ?? {};
    const jsonLd = data.structured?.json_ld ?? [];
    const nextData = data.structured?.next_data;
    const ogImage = og['image'] || og['og:image'] || meta['og:image'];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Metrics row */}
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                {data.tier_used && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>tier</span> · {data.tier_used}</span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>format</span> · {data.metadata?.content_type || data.format || '—'}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>chars</span> · {charCount.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>mots</span> · {wordCount.toLocaleString('fr-FR')}</span>
                {data.metadata?.token_count != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>tokens</span> · {data.metadata.token_count.toLocaleString('fr-FR')}</span>
                )}
                {data.metadata?.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence backend</span> · {data.metadata.latency_ms} ms</span>
                )}
                {data.elapsed_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>elapsed total</span> · {data.elapsed_ms} ms</span>
                )}
            </div>

            {/* OG image preview si présent */}
            {ogImage && (
                <div>
                    <div style={LABEL}>og:image (preview social)</div>
                    <img
                        src={ogImage}
                        alt="og:image"
                        style={{
                            maxWidth: '100%', maxHeight: 240, objectFit: 'contain',
                            border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                        }}
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                </div>
            )}

            {/* Open Graph metadata */}
            {Object.keys(og).length > 0 && (
                <div>
                    <div style={LABEL}>open graph ({Object.keys(og).length})</div>
                    <MetaKV data={og} />
                </div>
            )}

            {/* Twitter Card metadata */}
            {Object.keys(tw).length > 0 && (
                <div>
                    <div style={LABEL}>twitter card ({Object.keys(tw).length})</div>
                    <MetaKV data={tw} />
                </div>
            )}

            {/* Meta tags génériques (description, keywords, author, canonical, etc.) */}
            {Object.keys(meta).length > 0 && (
                <div>
                    <div style={LABEL}>meta tags ({Object.keys(meta).length})</div>
                    <MetaKV data={meta} />
                </div>
            )}

            {/* JSON-LD (schema.org) */}
            {jsonLd.length > 0 && (
                <div>
                    <div style={LABEL}>json-ld schema.org ({jsonLd.length} bloc{jsonLd.length > 1 ? 's' : ''})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {jsonLd.slice(0, 5).map((block, i) => {
                            const type = (block && (block['@type'] || (Array.isArray(block) && block[0]?.['@type']))) || 'Unknown';
                            const preview = JSON.stringify(block, null, 2);
                            return (
                                <details key={i} style={{ border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)' }}>
                                    <summary style={{
                                        padding: '6px 10px', cursor: 'pointer', fontSize: 11, ...MONO,
                                        color: 'var(--ra-fg-2)',
                                        display: 'flex', justifyContent: 'space-between',
                                    }}>
                                        <span>
                                            <span style={{ color: 'var(--ra-accent)' }}>#{i + 1}</span>
                                            {' '}@type: <span style={{ color: 'var(--ra-fg-0)' }}>{type}</span>
                                        </span>
                                        <span style={{ opacity: 0.5 }}>{preview.length.toLocaleString('fr-FR')} chars</span>
                                    </summary>
                                    <pre style={{
                                        margin: 0, padding: 10, fontSize: 10.5, ...MONO,
                                        color: 'var(--ra-fg-1)', overflowX: 'auto',
                                        background: 'var(--ra-bg-1, rgba(0,0,0,0.3))',
                                        maxHeight: 320,
                                    }}>
                                        {preview.length > 4000 ? preview.slice(0, 4000) + '\n... (tronqué)' : preview}
                                    </pre>
                                </details>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* __NEXT_DATA__ (state Next.js si présent) */}
            {nextData && (
                <div>
                    <div style={LABEL}>__NEXT_DATA__ (Next.js app state)</div>
                    <details style={{ border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)' }}>
                        <summary style={{ padding: '6px 10px', cursor: 'pointer', fontSize: 11, ...MONO, color: 'var(--ra-fg-2)' }}>
                            <span style={{ color: 'var(--ra-accent)' }}>buildId</span>
                            {' '}{nextData.buildId ?? '—'}
                            {nextData.page && <span> · <span style={{ color: 'var(--ra-accent)' }}>page</span> {nextData.page}</span>}
                        </summary>
                        <pre style={{
                            margin: 0, padding: 10, fontSize: 10.5, ...MONO,
                            color: 'var(--ra-fg-1)', overflowX: 'auto',
                            background: 'var(--ra-bg-1, rgba(0,0,0,0.3))',
                            maxHeight: 320,
                        }}>
                            {JSON.stringify(nextData, null, 2).slice(0, 4000)}
                        </pre>
                    </details>
                </div>
            )}
        </div>
    );
}
