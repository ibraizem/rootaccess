/**
 * Users & Jobs tab — gestion des utilisateurs/orgs + monitoring des
 * background jobs (Redis Streams scraping worker + monitor + maps).
 *
 * Backend :
 *  - GET /admin/users + PATCH credits/role
 *  - GET /admin/orgs  + PATCH tier
 *  - GET /admin/queues (streams + monitor_jobs + maps_jobs snapshot)
 */

import { useEffect, useState } from 'react';
import { Users, Layers, RefreshCw, Star, AlertTriangle } from 'lucide-react';
import { api } from '../../../../services/api';
import { AdminCard } from '../ui/AdminCard';
import { StatusBadge } from '../ui/StatusBadge';
import { StatTile } from '../ui/StatTile';

export function UsersJobsTab() {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <UsersCard />
            <JobsCard />
        </div>
    );
}

/* ─── Users + Orgs ────────────────────────────────────────────────────── */

function UsersCard() {
    const [users, setUsers] = useState<any[] | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refresh = async () => {
        setRefreshing(true);
        try {
            const data = await api.listUsers();
            setUsers(data ?? []);
        } catch (e: any) {
            setError(e?.message ?? 'failed to load users');
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    const handleCredits = async (userId: string, current: number) => {
        const str = prompt(`Crédits actuels : ${current.toFixed(4)}€\nNouveau montant ?`, current.toFixed(4));
        if (!str) return;
        const v = parseFloat(str);
        if (!Number.isFinite(v)) return alert('valeur invalide');
        try {
            await api.updateUserCredits(userId, v);
            refresh();
        } catch (e: any) {
            alert(e?.message ?? 'update failed');
        }
    };

    const handleRole = async (userId: string, current: string) => {
        const next = prompt(`Rôle actuel : ${current}\nNouveau (user|admin|super_admin) ?`, current);
        if (!next || !['user', 'admin', 'super_admin'].includes(next)) return;
        try {
            await api.updateUserRole(userId, next as any);
            refresh();
        } catch (e: any) {
            alert(e?.message ?? 'update failed');
        }
    };

    return (
        <AdminCard
            icon={<Users size={14} />}
            title={`Utilisateurs (${users?.length ?? '—'})`}
            subtitle="rôles + crédits restants"
            actions={
                <button onClick={refresh} style={BTN_GHOST}>
                    <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} /> Refresh
                </button>
            }
            bodyPadding={0}
        >
            {error && (
                <div style={{ padding: '10px 14px', color: 'var(--ra-error)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            )}

            {!users && !error && (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--ra-fg-3)' }}>chargement…</div>
            )}

            {users && users.length === 0 && !error && (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--ra-fg-3)' }}>aucun user</div>
            )}

            {users && users.length > 0 && (
                <div>
                    {users.map((u, i) => (
                        <div key={u.id ?? i} style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr auto auto auto auto',
                            gap: 12,
                            alignItems: 'center',
                            padding: '10px 14px',
                            borderBottom: i < users.length - 1 ? '1px solid var(--ra-border)' : 'none',
                        }}>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ color: 'var(--ra-fg-0)', fontSize: 13, fontWeight: 500 }}>
                                    {u.email ?? u.id}
                                </div>
                                <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                                    {u.organization_name ?? u.organization_id ?? '—'}
                                </div>
                            </div>
                            <StatusBadge variant={u.role === 'super_admin' ? 'warn' : u.role === 'admin' ? 'info' : 'idle'}>
                                {u.role ?? 'user'}
                            </StatusBadge>
                            <span style={{
                                color: u.credits_remaining > 0 ? 'var(--ra-accent)' : 'var(--ra-error)',
                                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                                fontSize: 12,
                                fontWeight: 600,
                            }}>
                                {(u.credits_remaining ?? 0).toFixed(4)}€
                            </span>
                            <button onClick={() => handleCredits(u.id, u.credits_remaining ?? 0)} style={BTN_GHOST}>
                                <Star size={10} /> credits
                            </button>
                            <button onClick={() => handleRole(u.id, u.role)} style={BTN_GHOST}>role</button>
                        </div>
                    ))}
                </div>
            )}
        </AdminCard>
    );
}

/* ─── Background Jobs (Redis Streams + monitor/maps) ───────────────────── */

function JobsCard() {
    const [snap, setSnap] = useState<any | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = async () => {
        try {
            const data = await api.adminQueues();
            setSnap(data);
        } catch (e: any) {
            setError(e?.message ?? 'failed to load jobs');
        }
    };

    useEffect(() => {
        refresh();
        const id = setInterval(refresh, 3000);
        return () => clearInterval(id);
    }, []);

    if (error) {
        return (
            <AdminCard icon={<Layers size={14} />} title="Background jobs" subtitle="Redis Streams + scheduled" tone="error">
                <div style={{ color: 'var(--ra-error)', fontSize: 13 }}>
                    <AlertTriangle size={12} /> {error}
                </div>
            </AdminCard>
        );
    }

    const mj = snap?.monitor_jobs ?? { pending: 0, running: 0, completed: 0, failed: 0, total: 0 };
    const xj = snap?.maps_jobs    ?? { pending: 0, running: 0, completed: 0, failed: 0, total: 0 };
    const streams = snap?.streams ?? [];

    return (
        <AdminCard
            icon={<Layers size={14} />}
            title="Background jobs"
            subtitle="scraping worker + scheduled monitors + maps bulk batch"
            actions={
                <button onClick={refresh} style={BTN_GHOST}>
                    <RefreshCw size={11} /> Refresh
                </button>
            }
        >
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 10,
                marginBottom: 14,
            }}>
                <StatTile label="Monitor running"  value={mj.running}  tone="lime" />
                <StatTile label="Monitor pending"  value={mj.pending} />
                <StatTile label="Monitor failed"   value={mj.failed}  tone={mj.failed > 0 ? 'error' : 'default'} />
                <StatTile label="Maps running"     value={xj.running}  tone="lime" />
                <StatTile label="Maps pending"     value={xj.pending} />
                <StatTile label="Maps failed"      value={xj.failed}  tone={xj.failed > 0 ? 'error' : 'default'} />
            </div>

            <div>
                <div style={{
                    color: 'var(--ra-fg-3)',
                    fontSize: 10,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em',
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                    marginBottom: 8,
                }}>
                    Redis Streams ({streams.length})
                </div>
                <div style={{
                    background: 'var(--ra-border)',
                    border: '1px solid var(--ra-border)',
                    display: 'grid',
                    gridTemplateColumns: '1fr',
                    gap: 1,
                }}>
                    {streams.length === 0 ? (
                        <div style={{ background: 'var(--ra-bg-1)', padding: 16, color: 'var(--ra-fg-3)', fontSize: 12, textAlign: 'center' }}>
                            Aucun stream actif
                        </div>
                    ) : (
                        streams.map((s: any) => (
                            <div key={s.name} style={{
                                background: 'var(--ra-bg-1)',
                                padding: '8px 12px',
                                display: 'grid',
                                gridTemplateColumns: '1fr auto auto',
                                gap: 8,
                                alignItems: 'center',
                                fontSize: 12,
                                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                            }}>
                                <span style={{ color: 'var(--ra-fg-0)' }}>{s.name}</span>
                                <span style={{ color: 'var(--ra-accent)' }}>{s.length} msgs</span>
                                <span style={{ color: 'var(--ra-fg-3)', fontSize: 11 }}>
                                    {s.groups?.length ?? 0} groups
                                </span>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </AdminCard>
    );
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
