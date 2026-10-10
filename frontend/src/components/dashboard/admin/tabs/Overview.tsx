/**
 * Overview tab — diagnostic hardware + capabilities matrix réelle.
 * (Anciennement DiagnosticsTab dans le monolithe.)
 */

import { Cpu, Database, Activity, Zap, Shield, ChevronRight } from 'lucide-react';
import { AdminCard } from '../ui/AdminCard';
import { StatTile } from '../ui/StatTile';
import { StatusBadge } from '../ui/StatusBadge';
import type { Diag } from '../types';

export function OverviewTab({ diag }: { diag: Diag | null }) {
    if (!diag) {
        return (
            <div style={{
                height: 240,
                background: 'var(--ra-bg-1)',
                border: '1px solid var(--ra-border)',
                animation: 'ov-pulse 1.4s ease-in-out infinite',
            }}>
                <style>{`@keyframes ov-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
            </div>
        );
    }

    const memPct = Math.round((diag.used_memory_mb / Math.max(1, diag.total_memory_mb)) * 100);
    const cbPct = diag.total_seq_capacity > 0
        ? Math.round((diag.total_active_seqs / diag.total_seq_capacity) * 100)
        : 0;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 10,
            }}>
                <StatTile
                    label="CPU"
                    value={diag.cpu_arch || '—'}
                    sub={diag.simd_active ? 'SIMD active' : 'no SIMD'}
                    icon={<Cpu size={14} />}
                    tone={diag.simd_active ? 'lime' : 'default'}
                />
                <StatTile
                    label="Memory"
                    value={`${memPct}%`}
                    sub={`${Math.round(diag.used_memory_mb / 1024)}G / ${Math.round(diag.total_memory_mb / 1024)}G`}
                    icon={<Database size={14} />}
                    tone={memPct > 85 ? 'error' : memPct > 70 ? 'saffron' : 'lime'}
                    pct={memPct}
                />
                <StatTile
                    label="Engines"
                    value={diag.engines_loaded_count}
                    sub={diag.default_model_name ? `default · ${diag.default_model_name}` : 'no default'}
                    icon={<Activity size={14} />}
                    tone={diag.engines_loaded_count > 0 ? 'lime' : 'default'}
                />
                <StatTile
                    label="Continuous Batching"
                    value={`${diag.total_active_seqs}/${diag.total_seq_capacity}`}
                    sub={`${cbPct}% utilisé`}
                    icon={<Zap size={14} />}
                    tone={cbPct > 80 ? 'saffron' : 'lime'}
                    pct={cbPct}
                />
            </div>

            <AdminCard
                icon={<Shield size={14} />}
                title="Capabilities matrix"
                subtitle="hardware + features détectées en runtime"
                tone="default"
            >
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 1,
                    background: 'var(--ra-border)',
                    border: '1px solid var(--ra-border)',
                }}>
                    <Capability label="AVX-512" active={diag.avx512_support} />
                    <Capability label="AVX2" active={diag.avx2_support} />
                    <Capability label="GPU detected" active={diag.gpu_detected} note="CUDA/ROCm" />
                    <Capability label="SIMD active" active={diag.simd_active} />
                    <Capability label="Engines loaded" active={diag.engines_loaded_count > 0} note={`${diag.engines_loaded_count} pool(s)`} />
                    <Capability label="CB sequences" active={diag.total_active_seqs > 0} note={`${diag.total_active_seqs} active`} />
                </div>
            </AdminCard>

            <AdminCard
                icon={<ChevronRight size={14} />}
                title="Uptime + activité"
                subtitle="process metrics"
            >
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: 1,
                    background: 'var(--ra-border)',
                    border: '1px solid var(--ra-border)',
                    fontSize: 12,
                }}>
                    {[
                        ['uptime', fmtUptime(diag.uptime_seconds)],
                        ['main model', diag.active_main_model ?? '—'],
                        ['default model', diag.default_model_name ?? '—'],
                        ['total seqs served', '—'],
                    ].map(([k, v]) => (
                        <div key={k} style={{
                            background: 'var(--ra-bg-1)',
                            padding: '10px 14px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 12,
                        }}>
                            <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                {k}
                            </span>
                            <span style={{ color: 'var(--ra-fg-0)', fontWeight: 600, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                                {v}
                            </span>
                        </div>
                    ))}
                </div>
            </AdminCard>
        </div>
    );
}

function Capability({ label, active, note }: { label: string; active: boolean; note?: string }) {
    return (
        <div style={{
            background: 'var(--ra-bg-1)',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
        }}>
            <StatusBadge variant={active ? 'ok' : 'idle'}>
                {active ? 'yes' : 'no'}
            </StatusBadge>
            <span style={{ color: 'var(--ra-fg-1)', fontSize: 12, flex: 1 }}>
                {label}
            </span>
            {note && (
                <span style={{ color: 'var(--ra-fg-3)', fontSize: 10, fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' }}>
                    {note}
                </span>
            )}
        </div>
    );
}

function fmtUptime(s: number): string {
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}
