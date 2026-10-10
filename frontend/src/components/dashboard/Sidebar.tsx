import { Link } from 'react-router-dom';
import { Loader2, LogOut, Sun, Moon, PanelLeftClose } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { useTheme } from '../../contexts/ThemeContext';

/* ────────────────────────────────────────────────────────────────────────────
   Sidebar — aligné avec le pattern tool-terminal (tree-view ASCII, kicker
   uppercase letter-spacing, ASCII boxes, palette --ra-* phosphor).
   Logique inchangée : props (activeTab/setActiveTab/onClose), useAuth, useTheme,
   credits live via api.getDashboardStats, i18n keys conservées.
   ──────────────────────────────────────────────────────────────────────────── */

interface SidebarProps {
    activeTab: string;
    setActiveTab: (tab: string) => void;
    /** Callback déclenché par le bouton X dans le header sidebar (optionnel —
     *  si absent, le bouton n'est pas affiché). */
    onClose?: () => void;
}

interface NavEntry {
    id: string;
    label: string;
    /** prix affiché à droite (constants côté front — phase 2 = bridge backend) */
    price?: string;
    /** si présent, ouvre une vraie route Vite au lieu de setActiveTab */
    routeTo?: string;
}

export function Sidebar({ activeTab, setActiveTab, onClose }: SidebarProps) {
    const { t, i18n } = useTranslation();
    const { user, logout } = useAuth();
    const { theme, toggle: toggleTheme } = useTheme();
    const [credits, setCredits] = useState<number | null>(null);
    const sym = i18n.language?.startsWith('fr') ? '€' : '$';

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const stats = await api.getDashboardStats();
                setCredits(stats.credits_remaining);
            } catch { /* silent */ }
        };
        fetchStats();
        const interval = setInterval(fetchStats, 30000);
        return () => clearInterval(interval);
    }, []);

    const apiSuite: NavEntry[] = [
        { id: 'tool-search',     label: t('sidebar.tools.search', 'search'),         price: '0.001€' },
        { id: 'tool-answer',     label: t('sidebar.tools.answer', 'answer'),         price: '0.0035€' },
        { id: 'tool-scrape',     label: t('sidebar.tools.scraper', 'scrape'),        price: '0.0005€' },
        { id: 'tool-crawl',      label: t('sidebar.tools.crawler', 'crawl'),         price: '0.0005€' },
        { id: 'tool-map',        label: t('sidebar.tools.map', 'map'),               price: '0.001€' },
        { id: 'tool-maps',       label: t('sidebar.tools.maps', 'maps'),             price: '0.005€' },
        { id: 'tool-transcript', label: t('sidebar.tools.transcript', 'transcript'), price: '0.0015€' },
        { id: 'tool-documents',  label: t('sidebar.tools.documents', 'documents'),   price: '0.002€' },
        { id: 'tool-translate',  label: t('sidebar.tools.translate', 'translate'),   price: '0.005€' },
        { id: 'tool-rephrase',   label: t('sidebar.tools.rephrase', 'write'),        price: '0.005€' },
        { id: 'tool-embed',      label: t('sidebar.tools.embed', 'embed'),           price: '0.0001€' },
        { id: 'tool-brand',      label: t('sidebar.tools.brand', 'brand'),           price: '0.003€' },
        { id: 'tool-diff',       label: t('sidebar.tools.diff', 'diff'),             price: '0.004€' },
        { id: 'tool-batch',      label: t('sidebar.tools.batch', 'batch'),           price: '0.002€' },
        { id: 'tool-route',      label: t('sidebar.tools.route', 'route'),           price: '0.0001€' },
        { id: 'tool-monitor',    label: t('sidebar.tools.monitor', 'monitor'),       price: '0.0005€' },
    ];
    const management: NavEntry[] = [
        { id: 'api-keys',    label: t('sidebar.nav.dashboard_keys', 'keys') },
        { id: 'byok',        label: t('sidebar.nav.byok', 'byok') },
        { id: 'connectors',  label: t('sidebar.nav.connectors', 'connectors') },
        { id: 'usage',       label: t('sidebar.nav.usage', 'usage') },
        { id: 'usage-tools', label: t('sidebar.nav.usage_tools', 'usage/tools') },
        { id: 'billing',     label: t('sidebar.nav.billing', 'billing') },
        { id: 'settings',    label: t('sidebar.nav.settings', 'settings') },
    ];
    if (user?.role === 'super_admin' || user?.role === 'admin') {
        management.push({ id: 'admin', label: t('sidebar.nav.admin', 'admin') });
    }
    const resources: NavEntry[] = [
        { id: 'docs', label: t('sidebar.resources.docs', 'documentation'), routeTo: '/docs' },
    ];

    return (
        <aside
            className="ra-mono"
            style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                background: 'var(--ra-bg-1)',
                borderRight: '1px solid var(--ra-border)',
                fontSize: 12.5,
            }}
        >
            {/* ── HEADER : brand + status box ───────────────────────────────── */}
            <header
                style={{
                    padding: '12px 14px',
                    borderBottom: '1px solid var(--ra-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Link
                        to="/"
                        style={{
                            color: 'var(--ra-fg-0)',
                            textDecoration: 'none',
                            flex: 1,
                            minWidth: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <span style={{
                            color: 'var(--ra-accent)',
                            fontWeight: 700,
                            textShadow: '0 0 8px var(--ra-accent-bg)',
                            letterSpacing: '0.02em',
                        }}>▌▌</span>
                        <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: '0.02em' }}>
                            RootAccess
                        </span>
                        <span style={{ color: 'var(--ra-fg-3)', fontSize: 10 }}>v2.0.0</span>
                    </Link>
                    {onClose && (
                        <button
                            onClick={onClose}
                            aria-label="Close sidebar"
                            title={t('sidebar.close', 'fermer le panneau')}
                            style={{
                                width: 24,
                                height: 24,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: 'transparent',
                                border: '1px solid var(--ra-border)',
                                color: 'var(--ra-fg-2)',
                                cursor: 'pointer',
                                transition: 'all 100ms linear',
                            }}
                            onMouseEnter={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.color = 'var(--ra-accent)';
                                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-accent)';
                            }}
                            onMouseLeave={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.color = 'var(--ra-fg-2)';
                                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-border)';
                            }}
                        >
                            <PanelLeftClose size={12} />
                        </button>
                    )}
                </div>

                {/* Status box ASCII */}
                <div style={{
                    border: '1px solid var(--ra-border)',
                    background: 'var(--ra-bg-0)',
                    fontSize: 10,
                    fontFamily: 'inherit',
                    color: 'var(--ra-fg-2)',
                    padding: '6px 8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                }}>
                    <KV k={t('sidebar.status.status', 'status')} v="online" tone="ok" />
                    <KV k={t('sidebar.status.mode', 'mode')}     v="production" />
                    <KV k={t('sidebar.status.uptime', 'uptime')} v="99.99%" />
                </div>
            </header>

            {/* ── NAVIGATION : tree-view ASCII ──────────────────────────────── */}
            <nav style={{
                flex: 1,
                overflowY: 'auto',
                padding: '12px 0',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
            }}>
                <Tree
                    section="~/v1/"
                    items={apiSuite}
                    activeId={activeTab}
                    onPick={setActiveTab}
                />
                <Tree
                    section="~/manage/"
                    items={management}
                    activeId={activeTab}
                    onPick={setActiveTab}
                />
                <Tree
                    section="~/resources/"
                    items={resources}
                    activeId={activeTab}
                    onPick={setActiveTab}
                />
            </nav>

            {/* ── FOOTER : credits + toolbar + user ─────────────────────────── */}
            <footer style={{ borderTop: '1px solid var(--ra-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Credits ASCII card */}
                <div style={{
                    border: '1px solid var(--ra-border)',
                    background: 'var(--ra-bg-0)',
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <div>
                        <div style={{ color: 'var(--ra-fg-3)', fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.18em' }}>
                            {t('sidebar.footer.credits', 'crédits')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 2, marginTop: 2 }}>
                            <span style={{ color: 'var(--ra-accent)', fontSize: 9 }}>{sym}</span>
                            <span style={{
                                color: 'var(--ra-fg-0)',
                                fontSize: 14,
                                fontWeight: 700,
                                fontVariantNumeric: 'tabular-nums',
                            }}>
                                {credits !== null
                                    ? credits.toFixed(2)
                                    : <Loader2 size={11} className="animate-spin" style={{ color: 'var(--ra-fg-3)' }} />}
                            </span>
                        </div>
                    </div>
                    <span style={{
                        color: 'var(--ra-accent)',
                        fontSize: 9,
                        textTransform: 'uppercase',
                        letterSpacing: '0.14em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                    }}>
                        <span style={{
                            width: 5, height: 5, borderRadius: '50%',
                            background: 'var(--ra-accent)',
                            boxShadow: '0 0 6px var(--ra-accent)',
                        }} />
                        live
                    </span>
                </div>

                {/* Toolbar : theme + lang */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <ToolbarBtn onClick={toggleTheme}>
                        {theme === 'dark' ? <Sun size={11} /> : <Moon size={11} />}
                        {theme === 'dark' ? ' light' : ' dark'}
                    </ToolbarBtn>
                    <ToolbarBtn onClick={() => {
                        const next = i18n.language?.startsWith('fr') ? 'en' : 'fr';
                        i18n.changeLanguage(next);
                    }}>
                        lang:{i18n.language?.startsWith('fr') ? 'fr' : 'en'}
                    </ToolbarBtn>
                </div>

                {/* User */}
                <div style={{
                    border: '1px solid var(--ra-border)',
                    background: 'var(--ra-bg-0)',
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <div style={{
                        width: 26,
                        height: 26,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'var(--ra-accent)',
                        color: 'var(--ra-bg-0)',
                        fontWeight: 700,
                        fontSize: 10,
                    }}>
                        {user?.organization_name?.substring(0, 2).toUpperCase() || '$_'}
                    </div>
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{
                            color: 'var(--ra-fg-0)',
                            fontSize: 11,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                            {user?.organization_name || '—'}
                        </div>
                        <div style={{
                            color: 'var(--ra-fg-3)',
                            fontSize: 9,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                            {user?.email || ''}
                        </div>
                    </div>
                    <button
                        onClick={logout}
                        title={t('sidebar.footer.logout', 'logout')}
                        style={{
                            width: 22,
                            height: 22,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'transparent',
                            border: '1px solid var(--ra-border)',
                            color: 'var(--ra-fg-2)',
                            cursor: 'pointer',
                        }}
                    >
                        <LogOut size={11} />
                    </button>
                </div>
            </footer>
        </aside>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Sous-composants
   ──────────────────────────────────────────────────────────────────────────── */

function KV({ k, v, tone }: { k: string; v: string; tone?: 'ok' | 'warn' }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ color: 'var(--ra-fg-3)', textTransform: 'uppercase', letterSpacing: '0.14em' }}>
                {k}
            </span>
            <span style={{
                color: tone === 'ok' ? 'var(--ra-accent)' : tone === 'warn' ? 'var(--ra-warn)' : 'var(--ra-fg-1)',
                fontVariantNumeric: 'tabular-nums',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
            }}>
                {tone === 'ok' && (
                    <span style={{
                        width: 5, height: 5, borderRadius: '50%',
                        background: 'var(--ra-accent)',
                        boxShadow: '0 0 6px var(--ra-accent)',
                    }} />
                )}
                {v}
            </span>
        </div>
    );
}

function Tree({
    section, items, activeId, onPick,
}: {
    section: string;
    items: NavEntry[];
    activeId: string;
    onPick: (id: string) => void;
}) {
    return (
        <div>
            <div style={{
                padding: '0 14px 6px',
                color: 'var(--ra-fg-3)',
                fontSize: 10,
                textTransform: 'uppercase',
                letterSpacing: '0.22em',
            }}>
                {section}
            </div>
            <div>
                {items.map((entry, i) => {
                    const isLast = i === items.length - 1;
                    const isActive = activeId === entry.id;
                    const glyph = isActive
                        ? '  ▸ '
                        : isLast ? '  └─' : '  ├─';
                    return entry.routeTo ? (
                        <Link
                            key={entry.id}
                            to={entry.routeTo}
                            style={treeRowStyle(false)}
                        >
                            <TreeRow glyph={'  └─'} label={entry.label} price="↗" active={false} />
                        </Link>
                    ) : (
                        <button
                            key={entry.id}
                            onClick={() => onPick(entry.id)}
                            style={treeRowStyle(isActive)}
                            onMouseEnter={(e) => {
                                if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'var(--ra-bg-2)';
                            }}
                            onMouseLeave={(e) => {
                                if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                            }}
                        >
                            <TreeRow
                                glyph={glyph}
                                label={entry.label}
                                price={entry.price}
                                active={isActive}
                            />
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function treeRowStyle(active: boolean): React.CSSProperties {
    return {
        width: '100%',
        textAlign: 'left',
        background: active ? 'var(--ra-accent-bg)' : 'transparent',
        border: 'none',
        borderLeft: active ? '2px solid var(--ra-accent)' : '2px solid transparent',
        padding: '4px 12px 4px 0',
        cursor: 'pointer',
        font: 'inherit',
        color: 'inherit',
        textDecoration: 'none',
        display: 'block',
        boxShadow: active ? 'inset 0 0 12px var(--ra-accent-bg)' : 'none',
        transition: 'background 80ms linear',
    };
}

function TreeRow({
    glyph, label, price, active,
}: {
    glyph: string;
    label: string;
    price?: string;
    active: boolean;
}) {
    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr auto',
            alignItems: 'center',
            gap: 6,
            color: active ? 'var(--ra-accent)' : 'var(--ra-fg-1)',
            fontSize: 12,
        }}>
            <span style={{
                color: active ? 'var(--ra-accent)' : 'var(--ra-fg-3)',
                fontFamily: 'inherit',
                whiteSpace: 'pre',
                textShadow: active ? '0 0 8px var(--ra-accent-bg)' : 'none',
            }}>
                {glyph}
            </span>
            <span style={{
                textShadow: active ? '0 0 6px var(--ra-accent-bg)' : 'none',
                fontWeight: active ? 500 : 400,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
            }}>
                {label}
                {active && (
                    <span style={{
                        marginLeft: 8,
                        color: 'var(--ra-accent)',
                        fontSize: 9,
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                    }}>
                        [active]
                    </span>
                )}
            </span>
            {price && (
                <span style={{
                    color: active ? 'var(--ra-accent)' : 'var(--ra-fg-3)',
                    fontSize: 10,
                    fontVariantNumeric: 'tabular-nums',
                    paddingRight: 4,
                }}>
                    {price}
                </span>
            )}
        </div>
    );
}

function ToolbarBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                padding: '5px 8px',
                fontSize: 10,
                color: 'var(--ra-fg-2)',
                background: 'var(--ra-bg-0)',
                border: '1px solid var(--ra-border)',
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'color 80ms linear, border-color 80ms linear',
            }}
            onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--ra-fg-0)';
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-border-strong)';
            }}
            onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--ra-fg-2)';
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-border)';
            }}
        >
            {children}
        </button>
    );
}
