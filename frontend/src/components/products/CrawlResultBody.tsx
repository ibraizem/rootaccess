/**
 * Rendu partagé pour `/v1/crawl/stream` ou `/public/crawl`.
 *
 * Expose 100% du backend SSE events :
 *   - Started { root_url, max_pages, max_depth }
 *   - Page { index, page: CrawlPage { url, title, content, depth, links_found } }
 *   - PageError { index, url, error }
 *   - Done { total_pages, latency_ms, cost }
 *
 * Affiche :
 *   - Stats globales : total pages, total chars, total links, latence, depths
 *   - Cards par page avec preview content + meta (depth, links)
 *   - Section erreurs séparée
 *   - Distribution depth (histogramme léger)
 */

import type { CSSProperties } from 'react';

export interface CrawlPage {
    url: string;
    title?: string;
    content?: string;
    markdown?: string;
    depth?: number;
    links_found?: number;
}

export interface CrawlPageError {
    url: string;
    error: string;
}

export interface CrawlDoneInfo {
    total_pages?: number;
    latency_ms?: number;
    cost?: number;
}

export interface CrawlData {
    pages?: CrawlPage[];
    errors?: CrawlPageError[];
    done?: CrawlDoneInfo;
    root_url?: string;
    max_pages?: number;
    max_depth?: number;
    /** Quand l'API retourne le bloc complet (non-stream) */
    total_pages?: number;
    latency_ms?: number;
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

function getPageContent(p: CrawlPage): string {
    return p.content ?? p.markdown ?? '';
}

export function CrawlResultBody({ data }: { data: CrawlData }) {
    const pages = data.pages ?? [];
    const errors = data.errors ?? [];
    const done = data.done ?? {};

    // Agrégats
    const totalChars = pages.reduce((s, p) => s + getPageContent(p).length, 0);
    const totalLinks = pages.reduce((s, p) => s + (p.links_found ?? 0), 0);
    const avgChars = pages.length > 0 ? Math.round(totalChars / pages.length) : 0;

    // Distribution depth
    const depthBuckets: Record<number, number> = {};
    for (const p of pages) {
        const d = p.depth ?? 0;
        depthBuckets[d] = (depthBuckets[d] || 0) + 1;
    }
    const maxDepth = Math.max(0, ...Object.keys(depthBuckets).map(Number));
    const maxBucket = Math.max(0, ...Object.values(depthBuckets));

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Stats globales */}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                <span><span style={{ color: 'var(--ra-accent)' }}>pages</span> · {pages.length}</span>
                {errors.length > 0 && (
                    <span><span style={{ color: 'var(--ra-error, #f88)' }}>erreurs</span> · {errors.length}</span>
                )}
                <span><span style={{ color: 'var(--ra-accent)' }}>total chars</span> · {totalChars.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>avg/page</span> · {avgChars.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>total liens</span> · {totalLinks.toLocaleString('fr-FR')}</span>
                {(done.latency_ms ?? data.latency_ms) != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {((done.latency_ms ?? data.latency_ms ?? 0) / 1000).toFixed(2)} s</span>
                )}
                {done.cost != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>coût</span> · {done.cost.toFixed(4)} €</span>
                )}
            </div>

            {/* Distribution depth (histogramme léger) */}
            {pages.length > 0 && maxDepth >= 0 && (
                <div>
                    <div style={LABEL}>distribution depth</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {Array.from({ length: maxDepth + 1 }, (_, d) => d).map((d) => {
                            const count = depthBuckets[d] || 0;
                            const widthPct = maxBucket > 0 ? (count / maxBucket) * 100 : 0;
                            return (
                                <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, ...MONO }}>
                                    <span style={{ color: 'var(--ra-fg-3)', minWidth: 60 }}>depth {d}</span>
                                    <div style={{ flex: 1, background: 'var(--ra-bg-1, rgba(255,255,255,0.04))', height: 14, position: 'relative' }}>
                                        <div style={{
                                            width: `${widthPct}%`, height: '100%',
                                            background: 'var(--ra-accent)',
                                            opacity: 0.75,
                                        }} />
                                    </div>
                                    <span style={{ color: 'var(--ra-fg-2)', minWidth: 36, textAlign: 'right' }}>{count}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Cards par page (preview + meta) */}
            {pages.length > 0 && (
                <div>
                    <div style={LABEL}>pages crawlées ({pages.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {pages.slice(0, 30).map((p, i) => {
                            const c = getPageContent(p);
                            const preview = c.replace(/\s+/g, ' ').slice(0, 180);
                            return (
                                <div key={i} style={CARD}>
                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                                        <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, ...MONO, minWidth: 24 }}>
                                            #{String(i + 1).padStart(2, '0')}
                                        </span>
                                        <span style={{ color: 'var(--ra-fg-0)', fontSize: 13, fontWeight: 500, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {p.title || '(sans titre)'}
                                        </span>
                                        <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, ...MONO }}>
                                            depth {p.depth ?? 0} · {p.links_found ?? 0} liens · {c.length.toLocaleString('fr-FR')} chars
                                        </span>
                                    </div>
                                    <div style={{ color: 'var(--ra-accent)', fontSize: 10, ...MONO, wordBreak: 'break-all', marginBottom: 6, opacity: 0.8 }}>
                                        {p.url}
                                    </div>
                                    {preview && (
                                        <div style={{ color: 'var(--ra-fg-2)', fontSize: 12, lineHeight: 1.5 }}>
                                            {preview}{c.length > 180 ? '…' : ''}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        {pages.length > 30 && (
                            <div style={{ fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center', paddingTop: 4 }}>
                                + {pages.length - 30} autres pages (cf. raw JSON)
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Erreurs si présentes */}
            {errors.length > 0 && (
                <div>
                    <div style={{ ...LABEL, color: 'var(--ra-error, #f88)' }}>
                        erreurs ({errors.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {errors.slice(0, 12).map((e, i) => (
                            <div key={i} style={{ ...CARD, borderColor: 'var(--ra-error, #f88)', opacity: 0.85 }}>
                                <div style={{ color: 'var(--ra-error, #f88)', fontSize: 10, ...MONO, wordBreak: 'break-all' }}>
                                    {e.url}
                                </div>
                                <div style={{ color: 'var(--ra-fg-2)', fontSize: 12, marginTop: 2 }}>
                                    {e.error}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

/** Markdown export pour copy/download (concatène toutes les pages + meta). */
export function crawlExportMarkdown(data: CrawlData): string {
    const pages = data.pages ?? [];
    const errors = data.errors ?? [];
    const done = data.done ?? {};
    const lines: string[] = [
        `# Crawl results — ${pages.length} pages`,
        data.root_url ? `Root: ${data.root_url}` : '',
        done.latency_ms != null ? `Latency: ${(done.latency_ms / 1000).toFixed(2)}s` : '',
        done.cost != null ? `Cost: ${done.cost.toFixed(4)} €` : '',
        '',
    ];
    for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        lines.push(`---\n\n## ${i + 1}. ${p.title || '(sans titre)'}\n`);
        lines.push(`URL: ${p.url}`);
        lines.push(`Depth: ${p.depth ?? 0}  ·  Links: ${p.links_found ?? 0}`);
        lines.push('');
        lines.push(getPageContent(p) || '_(contenu vide)_');
        lines.push('');
    }
    if (errors.length > 0) {
        lines.push(`---\n\n## Errors (${errors.length})\n`);
        for (const e of errors) lines.push(`- [${e.url}] ${e.error}`);
    }
    return lines.filter((l) => l !== null && l !== undefined).join('\n');
}
