/**
 * Scraping tab — 3 panneaux : ra-pilot-fetch (webclaw HTTP), spider (BFS),
 * ra-pilot (V8 JS render stealth).
 *
 * Édite directement `settings` (SystemSettings). Le save est fait par le
 * parent via le bouton "Save settings" affiché quand on est sur Scraping ou
 * Embeddings.
 */

import { Globe, Layers, Shield } from 'lucide-react';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';

interface Props {
    settings: any;
    setSettings: (s: any) => void;
}

export function ScrapingTab({ settings, setSettings }: Props) {
    if (!settings) {
        return <div style={{ padding: 40, textAlign: 'center', color: 'var(--ra-fg-3)' }}>chargement…</div>;
    }

    const set = (k: string, v: any) => setSettings({ ...settings, [k]: v });

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* ─── ra-pilot-fetch (webclaw) ─────────────────────────────────── */}
            <AdminCard
                icon={<Globe size={14} />}
                title="ra-pilot-fetch · HTTP wreq + TLS-fingerprint"
                subtitle="webclaw vendored · /v1/scrape, /v1/batch, /v1/crawl tier 1"
                status={<StatusBadge variant="ok">tier 1</StatusBadge>}
                tone="lime"
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                    <SelectField
                        label="Browser TLS profile"
                        hint="ClientHello signature mimétisée"
                        value={settings.fetch_browser_profile ?? 'chrome'}
                        onChange={(v) => set('fetch_browser_profile', v)}
                        options={[
                            { value: 'chrome',       label: 'Chrome (Linux)' },
                            { value: 'chrome-macos', label: 'Chrome (macOS)' },
                            { value: 'firefox',      label: 'Firefox' },
                            { value: 'safari-ios',   label: 'Safari iOS (anti-DataDome)' },
                            { value: 'edge',         label: 'Edge' },
                        ]}
                    />
                    <NumberField
                        label="Timeout (sec)"
                        hint="abandon après N sec si pas de réponse"
                        value={settings.fetch_timeout_sec ?? 30}
                        onChange={(v) => set('fetch_timeout_sec', v)}
                        min={5} max={120}
                    />
                </div>
                <div style={{ marginTop: 14 }}>
                    <Toggle
                        label="Follow redirects"
                        sub="suivre les 301/302/307 (max 10 hops)"
                        on={settings.fetch_follow_redirects !== false}
                        onChange={(v) => set('fetch_follow_redirects', v)}
                    />
                </div>
            </AdminCard>

            {/* ─── spider (BFS crawl) ────────────────────────────────────────── */}
            <AdminCard
                icon={<Layers size={14} />}
                title="spider · BFS engine"
                subtitle="adaptive concurrency · /v1/crawl/stream"
                status={<StatusBadge variant="ok">v2.51.191</StatusBadge>}
                tone="default"
            >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <NumberField
                        label="Default max pages"
                        hint="cap par défaut (override par req)"
                        value={settings.spider_default_limit ?? 50}
                        onChange={(v) => set('spider_default_limit', v)}
                        min={1} max={500}
                    />
                    <NumberField
                        label="Delay between requests (ms)"
                        hint="politesse anti-rate-limit"
                        value={settings.spider_delay_ms ?? 250}
                        onChange={(v) => set('spider_delay_ms', v)}
                        min={0} max={5000}
                    />
                </div>
                <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Toggle
                        label="Respect robots.txt"
                        sub="default true · désactiver crée le bug 'crawl 1 page seulement' sur certains sites"
                        on={settings.spider_respect_robots !== false}
                        onChange={(v) => set('spider_respect_robots', v)}
                    />
                    <Toggle
                        label="Allow subdomains"
                        sub="crawl blog.x.com depuis x.com — utile avec www/non-www"
                        on={!!settings.spider_allow_subdomains}
                        onChange={(v) => set('spider_allow_subdomains', v)}
                    />
                </div>
            </AdminCard>

            {/* ─── ra-pilot stealth (V8 JS) ──────────────────────────────────── */}
            <AdminCard
                icon={<Shield size={14} />}
                title="ra-pilot · V8 JS render in-process"
                subtitle="deno_core + html5ever · fallback SPA"
                status={
                    <StatusBadge variant={settings.obscura_primary ? 'warn' : 'idle'}>
                        {settings.obscura_primary ? 'tier 1 forcé' : 'fallback'}
                    </StatusBadge>
                }
                tone="saffron"
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <Toggle
                        label="Stealth mode"
                        sub="patches anti-fingerprint (navigator.webdriver, etc.)"
                        on={settings.obscura_stealth !== false}
                        onChange={(v) => set('obscura_stealth', v)}
                    />
                    <Toggle
                        label="Tier 1 primary"
                        sub="force ra-pilot comme moteur principal (au lieu de webclaw fetch en tier 1)"
                        on={!!settings.obscura_primary}
                        onChange={(v) => set('obscura_primary', v)}
                    />
                </div>
                <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                    <TextField
                        label="Proxy URL (legacy single)"
                        hint="préférer ProxyPool — onglet Proxies"
                        placeholder="http://user:pass@proxy:8080"
                        value={settings.obscura_proxy ?? ''}
                        onChange={(v) => set('obscura_proxy', v)}
                    />
                    <TextField
                        label="User-Agent override"
                        hint="laisser vide = dérivé du browser profile"
                        placeholder="Mozilla/5.0 …"
                        value={settings.obscura_user_agent ?? ''}
                        onChange={(v) => set('obscura_user_agent', v)}
                    />
                </div>
            </AdminCard>

            <p style={{ fontSize: 12, color: 'var(--ra-fg-3)', margin: 0, lineHeight: 1.5 }}>
                ⚠️ Penser à cliquer sur <strong style={{ color: 'var(--ra-fg-1)' }}>Save settings</strong> en haut à droite pour persister.
                Les changements prennent effet sur les nouvelles requêtes (existantes terminent avec l'ancien profil).
            </p>
        </div>
    );
}

/* ─── Form helpers ────────────────────────────────────────────────────── */

function SelectField({ label, hint, value, onChange, options }: {
    label: string; hint?: string; value: string; onChange: (v: string) => void;
    options: Array<{ value: string; label: string }>;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={FIELD_LABEL}>{label}</span>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                style={FIELD_INPUT}
            >
                {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {hint && <span style={FIELD_HINT}>{hint}</span>}
        </div>
    );
}

function NumberField({ label, hint, value, onChange, min, max }: {
    label: string; hint?: string; value: number; onChange: (v: number) => void; min?: number; max?: number;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={FIELD_LABEL}>{label}</span>
            <input
                type="number"
                value={value}
                min={min}
                max={max}
                onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
                style={FIELD_INPUT}
            />
            {hint && <span style={FIELD_HINT}>{hint}</span>}
        </div>
    );
}

function TextField({ label, hint, placeholder, value, onChange }: {
    label: string; hint?: string; placeholder?: string; value: string; onChange: (v: string) => void;
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={FIELD_LABEL}>{label}</span>
            <input
                type="text"
                value={value}
                placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)}
                style={FIELD_INPUT}
            />
            {hint && <span style={FIELD_HINT}>{hint}</span>}
        </div>
    );
}

function Toggle({ label, sub, on, onChange }: {
    label: string; sub?: string; on: boolean; onChange: (v: boolean) => void;
}) {
    return (
        <div
            onClick={() => onChange(!on)}
            role="switch"
            aria-checked={on}
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                background: 'var(--ra-bg-0)',
                border: '1px solid var(--ra-border)',
                cursor: 'pointer',
                userSelect: 'none',
            }}
        >
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: 'var(--ra-fg-0)', fontSize: 13, fontWeight: 500 }}>
                    {label}
                </div>
                {sub && (
                    <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, marginTop: 2 }}>
                        {sub}
                    </div>
                )}
            </div>
            <div style={{
                width: 36,
                height: 18,
                background: on ? 'var(--ra-accent)' : 'var(--ra-border)',
                position: 'relative',
                transition: 'background 120ms linear',
                flexShrink: 0,
            }}>
                <div style={{
                    position: 'absolute',
                    top: 2,
                    left: on ? 20 : 2,
                    width: 14,
                    height: 14,
                    background: on ? '#000' : 'var(--ra-fg-1)',
                    transition: 'left 120ms linear',
                }} />
            </div>
        </div>
    );
}

const FIELD_LABEL: React.CSSProperties = {
    color: 'var(--ra-fg-3)',
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
};
const FIELD_INPUT: React.CSSProperties = {
    background: 'var(--ra-bg-0)',
    color: 'var(--ra-fg-0)',
    border: '1px solid var(--ra-border)',
    padding: '8px 10px',
    fontSize: 13,
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    outline: 'none',
};
const FIELD_HINT: React.CSSProperties = {
    color: 'var(--ra-fg-3)',
    fontSize: 11,
    lineHeight: 1.4,
};
