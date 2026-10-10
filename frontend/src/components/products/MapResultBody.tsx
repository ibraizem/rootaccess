/**
 * Rendu partagé pour `/v1/map` ou `/public/map`.
 *
 * Backend retourne `MapResponse { urls: Vec<String>, total: usize, source: 'sitemap' | 'crawl' }`.
 *
 * Affiche :
 *   - Header avec source (sitemap.xml vs crawl BFS) + total
 *   - Distribution par sous-domaine (app.*, docs.*, blog.*, etc.)
 *   - Distribution par profondeur de path (/, /a, /a/b, ...)
 *   - Liste complète des URLs (groupées par sous-domaine, scroll si > 30)
 *   - Filtre regex live
 */

import { useState, useMemo, type CSSProperties } from 'react';

export interface MapData {
    urls?: string[];
    links?: Array<string | { url: string; title?: string }>;
    total?: number;
    source?: string; // 'sitemap' | 'crawl'
    domain_url?: string;
}

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 8,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };

function normalizeUrls(d: MapData): string[] {
    const raw: Array<string | { url?: string }> = d.urls ?? (d.links as any) ?? [];
    return raw
        .map((u) => (typeof u === 'string' ? u : (u && u.url) || ''))
        .filter((u) => u.length > 0);
}

function parseUrl(u: string): { host: string; subdomain: string; path: string; depth: number } | null {
    try {
        const url = new URL(u);
        const parts = url.hostname.split('.');
        // Subdomain = ce qui précède le dernier TLD + domain principal (2 derniers segments).
        const subdomain = parts.length > 2 ? parts.slice(0, -2).join('.') : '(root)';
        const path = url.pathname;
        const depth = path === '/' ? 0 : path.split('/').filter(Boolean).length;
        return { host: url.hostname, subdomain, path, depth };
    } catch {
        return null;
    }
}

export function MapResultBody({ data }: { data: MapData }) {
    const urls = useMemo(() => normalizeUrls(data), [data]);
    const [filter, setFilter] = useState('');

    // Distribution par sous-domaine
    const subdomainGroups = useMemo(() => {
        const groups = new Map<string, string[]>();
        for (const u of urls) {
            const p = parseUrl(u);
            const key = p?.subdomain || '(autre)';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(u);
        }
        return Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
    }, [urls]);

    // Distribution par profondeur path
    const depthBuckets = useMemo(() => {
        const buckets: Record<number, number> = {};
        for (const u of urls) {
            const p = parseUrl(u);
            if (p) buckets[p.depth] = (buckets[p.depth] || 0) + 1;
        }
        return buckets;
    }, [urls]);

    const maxDepth = Math.max(0, ...Object.keys(depthBuckets).map(Number));
    const maxBucket = Math.max(0, ...Object.values(depthBuckets));

    // Filtre live
    const filteredUrls = useMemo(() => {
        if (!filter.trim()) return urls;
        try {
            const re = new RegExp(filter, 'i');
            return urls.filter((u) => re.test(u));
        } catch {
            // Filter invalide : fallback substring match.
            const f = filter.toLowerCase();
            return urls.filter((u) => u.toLowerCase().includes(f));
        }
    }, [urls, filter]);

    const sourceBadge = data.source === 'sitemap' ? 'sitemap.xml' : data.source === 'crawl' ? 'BFS crawl' : (data.source ?? '?');

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header stats */}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                <span><span style={{ color: 'var(--ra-accent)' }}>URLs</span> · {urls.length.toLocaleString('fr-FR')}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>source</span> · {sourceBadge}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>sous-domaines</span> · {subdomainGroups.length}</span>
                <span><span style={{ color: 'var(--ra-accent)' }}>profondeur max</span> · {maxDepth}</span>
                {data.domain_url && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>racine</span> · {data.domain_url}</span>
                )}
            </div>

            {/* Distribution par sous-domaine */}
            {subdomainGroups.length > 1 && (
                <div>
                    <div style={LABEL}>sous-domaines ({subdomainGroups.length})</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {subdomainGroups.slice(0, 12).map(([sub, list]) => (
                            <span
                                key={sub}
                                style={{
                                    border: '1px solid var(--ra-border)',
                                    background: 'var(--ra-bg-0)',
                                    color: 'var(--ra-fg-1)',
                                    padding: '3px 8px', fontSize: 11, ...MONO,
                                }}
                            >
                                <span style={{ color: 'var(--ra-accent)' }}>{sub}</span>
                                {' · '}
                                <span>{list.length}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Distribution profondeur path */}
            {urls.length > 0 && (
                <div>
                    <div style={LABEL}>profondeur path</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {Array.from({ length: maxDepth + 1 }, (_, d) => d).map((d) => {
                            const count = depthBuckets[d] || 0;
                            const widthPct = maxBucket > 0 ? (count / maxBucket) * 100 : 0;
                            return (
                                <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, ...MONO }}>
                                    <span style={{ color: 'var(--ra-fg-3)', minWidth: 56 }}>
                                        {d === 0 ? '/' : '/'.repeat(d).split('').map((_, i) => i === 0 ? '/' : '/x').join('').slice(0, 12)}
                                    </span>
                                    <div style={{ flex: 1, background: 'var(--ra-bg-1, rgba(255,255,255,0.04))', height: 14 }}>
                                        <div style={{
                                            width: `${widthPct}%`, height: '100%',
                                            background: 'var(--ra-accent)', opacity: 0.75,
                                        }} />
                                    </div>
                                    <span style={{ color: 'var(--ra-fg-2)', minWidth: 36, textAlign: 'right' }}>{count}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Filtre + liste */}
            {urls.length > 0 && (
                <div>
                    <div style={{ ...LABEL, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <span>liste URLs ({filteredUrls.length}{filteredUrls.length !== urls.length ? ` / ${urls.length}` : ''})</span>
                    </div>
                    <input
                        type="text"
                        placeholder="filtre regex ou substring — ex: /blog/|/docs/"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        style={{
                            width: '100%', boxSizing: 'border-box',
                            background: 'var(--ra-bg-0)', color: 'var(--ra-fg-0)',
                            border: '1px solid var(--ra-border)', padding: '6px 10px',
                            fontSize: 11, ...MONO, marginBottom: 8, outline: 'none',
                        }}
                    />
                    <div style={{
                        maxHeight: 360, overflowY: 'auto',
                        border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                    }}>
                        {filteredUrls.slice(0, 500).map((u, i) => {
                            const p = parseUrl(u);
                            return (
                                <div
                                    key={i}
                                    style={{
                                        display: 'flex', alignItems: 'baseline', gap: 8,
                                        padding: '4px 10px', fontSize: 11, ...MONO,
                                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                                    }}
                                >
                                    <span style={{ color: 'var(--ra-fg-3)', minWidth: 32 }}>
                                        {String(i + 1).padStart(3, '0')}
                                    </span>
                                    <span style={{ color: 'var(--ra-fg-3)', minWidth: 60, opacity: 0.6 }}>
                                        d{p?.depth ?? '?'}
                                    </span>
                                    <a
                                        href={u} target="_blank" rel="noreferrer"
                                        style={{ color: 'var(--ra-accent)', textDecoration: 'none', wordBreak: 'break-all', flex: 1 }}
                                    >
                                        {u}
                                    </a>
                                </div>
                            );
                        })}
                        {filteredUrls.length > 500 && (
                            <div style={{ padding: '8px 10px', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)', textAlign: 'center' }}>
                                + {filteredUrls.length - 500} autres (raffine le filtre)
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

/** Markdown export pour copy/download. */
export function mapExportMarkdown(data: MapData): string {
    const urls = normalizeUrls(data);
    return [
        `# Sitemap — ${urls.length} URLs`,
        data.domain_url ? `Root: ${data.domain_url}` : '',
        data.source ? `Source: ${data.source}` : '',
        '',
        ...urls.map((u) => `- ${u}`),
    ].filter(Boolean).join('\n');
}
