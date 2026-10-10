/**
 * Composant de rendu partagé pour le résultat de `/v1/brand` ou `/public/brand`.
 *
 * Utilisé par :
 *   - BrandTool (dashboard) : composants/dashboard/tools/BrandTool.tsx
 *   - BrandPlayground (page produit) : composants/products/playgrounds.tsx
 *
 * Expose 100% des champs du backend `ra-pilot-core::BrandIdentity` :
 *   - name, url
 *   - colors[] groupées par usage (Primary / Secondary / Accent / Background / Text / Unknown)
 *   - logos[] grid avec leur kind (favicon, apple-touch-icon, logo, svg, og-image)
 *   - logo_url (fallback chain : logos[0].url, favicon_url, og_image)
 *   - favicon_url, og_image (URLs directes)
 *   - fonts[] rendues avec leur propre font-family
 */

import type { CSSProperties } from 'react';

export interface BrandColor {
    hex: string;
    usage?: string;
    count?: number;
    value?: string;
}

export interface BrandLogoVariant {
    url?: string;
    src?: string;
    kind?: string;
}

export interface BrandData {
    url?: string;
    name?: string;
    brand_name?: string;
    colors?: Array<string | BrandColor>;
    fonts?: string[];
    logos?: BrandLogoVariant[];
    logo_url?: string | null;
    favicon_url?: string | null;
    og_image?: string | null;
    theme_color?: string | null;
}

/** Résout l'URL du logo principal avec fallback chain. */
export function resolveLogoUrl(d: BrandData): string | null {
    const variants = d.logos ?? [];
    return (
        d.logo_url
        || variants.find((l) => l?.url)?.url
        || variants.find((l) => l?.src)?.src
        || d.favicon_url
        || d.og_image
        || null
    );
}

const LABEL_STYLE: CSSProperties = {
    color: 'var(--ra-fg-3)',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: '0.18em',
    marginBottom: 6,
};

const MONO: CSSProperties = {
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
};

export function BrandResultBody({ data }: { data: BrandData }) {
    const resolvedLogo = resolveLogoUrl(data);
    const displayName = data.name || data.brand_name || data.url || 'Brand';
    const colors = data.colors ?? [];
    const fonts = data.fonts ?? [];
    const logoVariants = data.logos ?? [];

    // Palette groupée par usage (Primary / Secondary / Accent / Background / Text / Unknown)
    const normalizedColors: BrandColor[] = colors.map((c) =>
        typeof c === 'string'
            ? { hex: c }
            : { hex: c.hex || c.value || '', usage: c.usage, count: c.count }
    );
    const usageOrder = ['Primary', 'Secondary', 'Accent', 'Background', 'Text', 'Unknown'];
    const groupedColors = usageOrder
        .map((u) => ({
            usage: u,
            items: normalizedColors.filter((c) => (c.usage || 'Unknown') === u && c.hex),
        }))
        .filter((g) => g.items.length > 0);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header : logo principal (ou placeholder initiale) + nom + thème + nb variants */}
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                {resolvedLogo ? (
                    <img
                        src={resolvedLogo}
                        alt="logo"
                        style={{
                            width: 56, height: 56, objectFit: 'contain',
                            background: 'var(--ra-bg-0)', border: '1px solid var(--ra-border)', padding: 6,
                        }}
                        onError={(e) => {
                            const img = e.currentTarget;
                            img.style.display = 'none';
                            const ph = img.nextElementSibling as HTMLElement | null;
                            if (ph) ph.style.display = 'flex';
                        }}
                    />
                ) : null}
                <div
                    style={{
                        display: resolvedLogo ? 'none' : 'flex',
                        alignItems: 'center', justifyContent: 'center',
                        width: 56, height: 56,
                        background: data.theme_color || 'var(--ra-bg-2, #1a1a20)',
                        border: '1px solid var(--ra-border)',
                        color: '#fff', fontWeight: 700, fontSize: 24,
                        textTransform: 'uppercase', ...MONO,
                    }}
                >
                    {displayName.toString().trim().charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: 'var(--ra-fg-0)', fontWeight: 500, fontSize: 14 }}>
                        {displayName}
                    </div>
                    {data.theme_color && (
                        <div style={{ color: data.theme_color, fontSize: 11, marginTop: 4 }}>
                            thème · {data.theme_color}
                        </div>
                    )}
                    {logoVariants.length > 1 && (
                        <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, marginTop: 2 }}>
                            {logoVariants.length} variants logo détectés
                        </div>
                    )}
                </div>
            </div>

            {/* Palette groupée par usage */}
            {groupedColors.length > 0 && (
                <div>
                    <div style={LABEL_STYLE}>palette ({colors.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {groupedColors.map((g) => (
                            <div key={g.usage}>
                                <div style={{ color: 'var(--ra-fg-3)', fontSize: 10, marginBottom: 4 }}>
                                    {g.usage.toLowerCase()} <span style={{ opacity: 0.5 }}>· {g.items.length}</span>
                                </div>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingBottom: 18 }}>
                                    {g.items.slice(0, 16).map((c, i) => (
                                        <div
                                            key={`${g.usage}-${i}`}
                                            title={`${c.hex}${c.count ? ` · ${c.count} occurrences` : ''}`}
                                            onClick={() => navigator.clipboard?.writeText(c.hex).catch(() => {})}
                                            style={{
                                                width: 36, height: 36, background: c.hex,
                                                border: '1px solid var(--ra-border)',
                                                position: 'relative', cursor: 'pointer',
                                            }}
                                        >
                                            <span style={{
                                                position: 'absolute', bottom: -14, left: 0,
                                                fontSize: 9, color: 'var(--ra-fg-3)', whiteSpace: 'nowrap', ...MONO,
                                            }}>{c.hex}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Logo variants grid */}
            {logoVariants.length > 0 && (
                <div>
                    <div style={LABEL_STYLE}>logo variants ({logoVariants.length})</div>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                        gap: 8,
                    }}>
                        {logoVariants.slice(0, 24).map((l, i) => (
                            <div
                                key={i}
                                title={`${l.kind ?? '?'} — ${l.url ?? l.src ?? ''}`}
                                style={{
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                                    padding: 6, border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                                }}
                            >
                                <img
                                    src={l.url ?? l.src ?? ''}
                                    alt={l.kind ?? 'logo'}
                                    style={{ width: 48, height: 48, objectFit: 'contain' }}
                                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2'; }}
                                />
                                <div style={{
                                    fontSize: 9, color: 'var(--ra-fg-3)',
                                    textTransform: 'uppercase', letterSpacing: '0.08em',
                                    ...MONO,
                                    textAlign: 'center', width: '100%',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                }}>
                                    {l.kind ?? '?'}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* OG image (preview hero) */}
            {data.og_image && (
                <div>
                    <div style={LABEL_STYLE}>og image (preview social)</div>
                    <img
                        src={data.og_image}
                        alt="og:image"
                        style={{
                            maxWidth: '100%', maxHeight: 200, objectFit: 'contain',
                            border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                        }}
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                </div>
            )}

            {/* Fonts rendues avec leur propre font-family */}
            {fonts.length > 0 && (
                <div>
                    <div style={LABEL_STYLE}>fonts ({fonts.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {fonts.slice(0, 12).map((f, i) => (
                            <div
                                key={i}
                                style={{
                                    display: 'flex', alignItems: 'baseline', gap: 12,
                                    padding: '6px 10px',
                                    border: '1px solid var(--ra-border)', background: 'var(--ra-bg-0)',
                                }}
                            >
                                <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, ...MONO, minWidth: 24 }}>
                                    {String(i + 1).padStart(2, '0')}
                                </span>
                                <span style={{
                                    color: 'var(--ra-fg-0)', fontSize: 16,
                                    fontFamily: `"${f.replace(/"/g, '')}", inherit`,
                                }}>
                                    {f}
                                </span>
                                <span style={{ marginLeft: 'auto', color: 'var(--ra-fg-3)', fontSize: 10, ...MONO }}>
                                    {f}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* URLs directes */}
            {(data.favicon_url || data.og_image || resolvedLogo) && (
                <div>
                    <div style={LABEL_STYLE}>URLs directes</div>
                    <div style={{ ...MONO, fontSize: 11, color: 'var(--ra-fg-2)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {resolvedLogo && <div><span style={{ color: 'var(--ra-accent)' }}>logo</span> · {resolvedLogo}</div>}
                        {data.favicon_url && <div><span style={{ color: 'var(--ra-accent)' }}>favicon</span> · {data.favicon_url}</div>}
                        {data.og_image && <div><span style={{ color: 'var(--ra-accent)' }}>og:image</span> · {data.og_image}</div>}
                    </div>
                </div>
            )}
        </div>
    );
}

/** Markdown export pour copy/download. */
export function brandExportMarkdown(data: BrandData): string {
    const resolvedLogo = resolveLogoUrl(data);
    const colors = data.colors ?? [];
    const fonts = data.fonts ?? [];
    const logoVariants = data.logos ?? [];
    return [
        `# ${data.name || data.brand_name || data.url || 'Brand'}`,
        data.url ? `URL: ${data.url}` : null,
        data.theme_color ? `Thème: ${data.theme_color}` : null,
        resolvedLogo ? `Logo: ${resolvedLogo}` : null,
        data.favicon_url ? `Favicon: ${data.favicon_url}` : null,
        data.og_image ? `OG image: ${data.og_image}` : null,
        '',
        '## Palette',
        ...colors.map((c) => {
            if (typeof c === 'string') return `- ${c}`;
            const u = c.usage ? ` — ${c.usage}` : '';
            const n = c.count ? ` × ${c.count}` : '';
            return `- ${c.hex || c.value}${u}${n}`;
        }),
        '',
        '## Fonts',
        ...fonts.map((f) => `- ${f}`),
        logoVariants.length > 1 ? '\n## Variants logo' : null,
        ...logoVariants.slice(0, 16).map((l) => l?.url ? `- [${l.kind ?? 'logo'}] ${l.url}` : null),
    ].filter((l) => l !== null).join('\n');
}
