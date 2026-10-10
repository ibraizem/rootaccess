/**
 * APIs tab — 19 endpoints facturables + kill-switch admin.
 *
 * Backend : GET /admin/apis + POST /admin/apis/:endpoint/toggle
 * (cf. crates/neuro-api/src/handlers/admin.rs::admin_list_apis / admin_toggle_api)
 */

import { useEffect, useState } from 'react';
import { Boxes, RefreshCw, Power, AlertTriangle } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import type { ApiEndpointInfo } from '../types';

export function ApisTab() {
    const [endpoints, setEndpoints] = useState<ApiEndpointInfo[] | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [toggling, setToggling] = useState<string | null>(null);

    const refresh = async () => {
        setRefreshing(true);
        setError(null);
        try {
            const list = await api.listApis();
            setEndpoints(list);
        } catch (e: any) {
            setError(e?.message ?? 'failed to load apis');
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    const handleToggle = async (key: string, current: boolean) => {
        setToggling(key);
        try {
            await api.toggleApi(key, !current);
            setEndpoints((prev) => prev?.map(e =>
                e.key === key ? { ...e, enabled: !current } : e
            ) ?? null);
        } catch (e: any) {
            setError(e?.message ?? 'toggle failed');
        } finally {
            setToggling(null);
        }
    };

    const disabledCount = endpoints?.filter(e => !e.enabled).length ?? 0;

    return (
        <AdminCard
            icon={<Boxes size={14} />}
            title="API endpoints facturables"
            subtitle={`${endpoints?.length ?? '—'} primitives publiques · ${disabledCount} suspendu${disabledCount > 1 ? 's' : ''}`}
            status={
                <StatusBadge variant={disabledCount === 0 ? 'ok' : 'warn'}>
                    {disabledCount === 0 ? 'tout opérationnel' : `${disabledCount} off`}
                </StatusBadge>
            }
            actions={
                <button
                    onClick={refresh}
                    disabled={refreshing}
                    style={REFRESH_BTN_STYLE}
                >
                    <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} /> Refresh
                </button>
            }
            bodyPadding={0}
        >
            {error && (
                <div style={{
                    padding: '10px 14px',
                    background: 'rgba(255,82,82,0.08)',
                    color: 'var(--ra-error)',
                    fontSize: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    borderBottom: '1px solid rgba(255,82,82,0.3)',
                }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            )}

            {!endpoints && !error && (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--ra-fg-3)' }}>
                    chargement des endpoints…
                </div>
            )}

            {endpoints && (
                <div>
                    {endpoints.map((ep, i) => (
                        <div
                            key={ep.key}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '100px 1fr auto',
                                gap: 14,
                                alignItems: 'center',
                                padding: '12px 16px',
                                borderBottom: i < endpoints.length - 1 ? '1px solid var(--ra-border)' : 'none',
                                background: ep.enabled ? 'transparent' : 'rgba(255,82,82,0.04)',
                            }}
                        >
                            <span style={{
                                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                fontSize: 11,
                                color: ep.enabled ? 'var(--ra-accent)' : 'var(--ra-error)',
                            }}>
                                {ep.method} {ep.path}
                            </span>
                            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                <span style={{
                                    color: 'var(--ra-fg-0)',
                                    fontSize: 13,
                                    fontWeight: 500,
                                }}>
                                    {ep.description}
                                </span>
                                <span style={{
                                    color: 'var(--ra-fg-3)',
                                    fontSize: 11,
                                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                    marginTop: 2,
                                }}>
                                    {ep.pricing}
                                </span>
                            </div>
                            <button
                                onClick={() => handleToggle(ep.key, ep.enabled)}
                                disabled={toggling === ep.key}
                                style={{
                                    background: ep.enabled ? 'transparent' : 'rgba(255,82,82,0.1)',
                                    border: `1px solid ${ep.enabled ? 'var(--ra-border)' : 'var(--ra-error)'}`,
                                    color: ep.enabled ? 'var(--ra-fg-1)' : 'var(--ra-error)',
                                    padding: '6px 12px',
                                    cursor: toggling === ep.key ? 'wait' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    fontSize: 11,
                                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.06em',
                                    minWidth: 90,
                                    justifyContent: 'center',
                                }}
                            >
                                <Power size={10} />
                                {toggling === ep.key ? '…' : ep.enabled ? 'enabled' : 'suspended'}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </AdminCard>
    );
}

const REFRESH_BTN_STYLE: React.CSSProperties = {
    background: 'transparent',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-2)',
    padding: '5px 10px',
    cursor: 'pointer',
    fontSize: 11,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    fontFamily: 'inherit',
};
