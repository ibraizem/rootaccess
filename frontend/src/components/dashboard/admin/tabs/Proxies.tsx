/**
 * Proxies tab — ProxyPool ra-pilot (rotation country routing + blacklist).
 *
 * Backend :
 *  - GET  /admin/pilot/proxies            → stats pool + per-proxy
 *  - POST /admin/pilot/proxies/blacklist  → marquer un proxy comme bloqué
 *
 * Le pool est alimenté par l'env `OBSCURA_PROXY_POOL` (CSV d'URLs proxy).
 * Pas d'ajout via UI : c'est config-via-deploy. L'UI permet juste le monitoring
 * + blacklist temporaire en cas d'incident.
 */

import { useEffect, useState } from 'react';
import { Plug, RefreshCw, ShieldOff, AlertTriangle } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import { StatTile } from '../ui/StatTile';

interface ProxyStat {
    url: string;
    is_blacklisted: boolean;
    success_count?: number;
    error_count?: number;
    last_used_at?: string;
}

interface PoolStats {
    enabled: boolean;
    total: number;
    active: number;
    blacklisted: number;
    proxies: ProxyStat[];
}

export function ProxiesTab() {
    const [stats, setStats] = useState<PoolStats | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [blacklisting, setBlacklisting] = useState<string | null>(null);

    const refresh = async () => {
        setRefreshing(true);
        setError(null);
        try {
            const s = await api.pilotProxiesStats();
            // Normalise la shape — le backend peut retourner enabled:false sans proxies.
            const normalized: PoolStats = {
                enabled: s.enabled ?? false,
                total: s.total ?? 0,
                active: s.active ?? 0,
                blacklisted: s.blacklisted ?? 0,
                proxies: s.proxies ?? [],
            };
            setStats(normalized);
        } catch (e: any) {
            setError(e?.message ?? 'failed to load proxies');
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    const handleBlacklist = async (url: string) => {
        setBlacklisting(url);
        try {
            await api.pilotBlacklistProxy(url);
            await refresh();
        } catch (e: any) {
            setError(e?.message ?? 'blacklist failed');
        } finally {
            setBlacklisting(null);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <AdminCard
                icon={<Plug size={14} />}
                title="ProxyPool ra-pilot"
                subtitle="rotation par requête · alimenté par env OBSCURA_PROXY_POOL"
                status={
                    stats ? (
                        <StatusBadge variant={stats.enabled ? 'ok' : 'idle'}>
                            {stats.enabled ? 'pool actif' : 'pool désactivé'}
                        </StatusBadge>
                    ) : null
                }
                actions={
                    <button onClick={refresh} disabled={refreshing} style={BTN_GHOST}>
                        <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} /> Refresh
                    </button>
                }
            >
                {!stats?.enabled && !error && (
                    <div style={{
                        padding: 20,
                        textAlign: 'center',
                        color: 'var(--ra-fg-3)',
                        fontSize: 13,
                    }}>
                        Aucun proxy configuré. Set <code style={CODE}>OBSCURA_PROXY_POOL</code> en env
                        (CSV d'URLs format <code style={CODE}>http://user:pass@host:port</code>) puis redémarre.
                    </div>
                )}

                {stats?.enabled && (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: 10,
                    }}>
                        <StatTile label="Total" value={stats.total} icon={<Plug size={12} />} />
                        <StatTile label="Actifs" value={stats.active} tone="lime" />
                        <StatTile label="Blacklistés" value={stats.blacklisted} tone={stats.blacklisted > 0 ? 'error' : 'default'} />
                    </div>
                )}
            </AdminCard>

            {error && (
                <div style={{
                    padding: '10px 14px',
                    border: '1px solid var(--ra-error)',
                    background: 'rgba(255,82,82,0.08)',
                    color: 'var(--ra-error)',
                    fontSize: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            )}

            {stats?.enabled && stats.proxies.length > 0 && (
                <AdminCard
                    icon={<ShieldOff size={14} />}
                    title={`Proxies individuels (${stats.proxies.length})`}
                    subtitle="success rate, dernière utilisation, action blacklist"
                    bodyPadding={0}
                >
                    <div>
                        {stats.proxies.map((p, i) => {
                            const total = (p.success_count ?? 0) + (p.error_count ?? 0);
                            const successRate = total > 0
                                ? Math.round(((p.success_count ?? 0) / total) * 100)
                                : null;
                            return (
                                <div
                                    key={i}
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: '1fr auto auto',
                                        gap: 14,
                                        alignItems: 'center',
                                        padding: '10px 16px',
                                        borderBottom: i < stats.proxies.length - 1 ? '1px solid var(--ra-border)' : 'none',
                                        background: p.is_blacklisted ? 'rgba(255,82,82,0.05)' : 'transparent',
                                    }}
                                >
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{
                                            color: p.is_blacklisted ? 'var(--ra-error)' : 'var(--ra-fg-0)',
                                            fontSize: 12,
                                            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {maskProxyUrl(p.url)}
                                        </div>
                                        <div style={{
                                            color: 'var(--ra-fg-3)',
                                            fontSize: 11,
                                            marginTop: 2,
                                            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                        }}>
                                            {p.success_count ?? 0} ok · {p.error_count ?? 0} err
                                            {successRate != null && ` · ${successRate}% success`}
                                        </div>
                                    </div>
                                    <StatusBadge variant={p.is_blacklisted ? 'error' : 'ok'}>
                                        {p.is_blacklisted ? 'blacklisté' : 'actif'}
                                    </StatusBadge>
                                    <button
                                        onClick={() => handleBlacklist(p.url)}
                                        disabled={p.is_blacklisted || blacklisting === p.url}
                                        style={{
                                            background: 'transparent',
                                            border: '1px solid var(--ra-border)',
                                            color: p.is_blacklisted ? 'var(--ra-fg-3)' : 'var(--ra-error)',
                                            padding: '5px 10px',
                                            cursor: p.is_blacklisted ? 'not-allowed' : 'pointer',
                                            fontSize: 10,
                                            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.06em',
                                            opacity: p.is_blacklisted ? 0.4 : 1,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                        }}
                                    >
                                        <ShieldOff size={10} />
                                        {blacklisting === p.url ? '…' : 'blacklist'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </AdminCard>
            )}

            <AdminCard title="Notes opérationnelles" subtitle="config & comportement">
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ra-fg-2)', fontSize: 13, lineHeight: 1.7 }}>
                    <li>Pool alimenté par env <code style={CODE}>OBSCURA_PROXY_POOL</code> au boot (CSV d'URLs).</li>
                    <li>Rotation : 1 proxy par requête sortante via <code style={CODE}>ra-pilot-fetch</code>.</li>
                    <li>Le blacklist est volatile (mémoire process) — un restart le réinitialise.</li>
                    <li>Pour country routing : utiliser <code style={CODE}>proxy_country</code> dans les payloads <code style={CODE}>/v1/scrape</code>, <code style={CODE}>/v1/crawl</code>.</li>
                </ul>
            </AdminCard>
        </div>
    );
}

function maskProxyUrl(url: string): string {
    // Masque le password dans http://user:pass@host:port → http://user:***@host:port
    return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@');
}

const BTN_GHOST: React.CSSProperties = {
    background: 'transparent',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-2)',
    padding: '5px 10px',
    cursor: 'pointer',
    fontSize: 11,
    fontFamily: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
};
const CODE: React.CSSProperties = {
    background: 'var(--ra-bg-0)',
    color: 'var(--ra-accent)',
    padding: '1px 6px',
    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
    fontSize: 11,
};
