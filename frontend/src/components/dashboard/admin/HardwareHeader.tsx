/**
 * Sticky hardware header — affiché sur TOUS les tabs admin.
 *
 * Refondu sur le design system : var(--ra-*) + Geist + JetBrains Mono.
 * NB : pas de transform/animation sur ce wrapper, sinon `position: sticky`
 * est cassé (un parent avec transform devient le containing block).
 */

import { Cpu, Database, Boxes, Activity, Star, Server } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Diag } from './types';

interface Props {
    diag: Diag | null;
}

export function HardwareHeader({ diag }: Props) {
    if (!diag) {
        return (
            <div style={STICKY_STYLE}>
                <div style={{
                    height: 30,
                    background: 'var(--ra-bg-1)',
                    animation: 'hh-pulse 1.4s ease-in-out infinite',
                }} />
                <style>{`@keyframes hh-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }`}</style>
            </div>
        );
    }

    const memPct = diag.total_memory_mb > 0
        ? Math.round((diag.used_memory_mb / diag.total_memory_mb) * 100)
        : 0;
    const memCritical = memPct > 85;
    const cbCapacity = diag.total_seq_capacity > 0
        ? `${diag.total_active_seqs}/${diag.total_seq_capacity}`
        : '—';
    const seqLoaded = diag.total_active_seqs > 0;

    return (
        <div style={STICKY_STYLE}>
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0 22px',
                rowGap: 6,
                fontSize: 11,
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                color: 'var(--ra-fg-2)',
            }}>
                <Badge
                    icon={<Cpu size={12} style={{ color: '#5a9ff7' }} />}
                    label="CPU"
                    value={`${diag.cpu_arch} · ${diag.simd_active ? 'simd' : '—'}`}
                />
                <Badge
                    icon={<Database size={12} style={{ color: memCritical ? 'var(--ra-error)' : 'var(--ra-accent)' }} />}
                    label="MEM"
                    value={`${memPct}% (${Math.round(diag.used_memory_mb / 1024)}G / ${Math.round(diag.total_memory_mb / 1024)}G)`}
                    tone={memCritical ? 'error' : 'normal'}
                />
                <Badge
                    icon={<Boxes size={12} style={{ color: 'var(--ra-accent)' }} />}
                    label="ENGINES"
                    value={`${diag.engines_loaded_count}`}
                />
                <Badge
                    icon={<Activity size={12} style={{ color: seqLoaded ? '#c084fc' : 'var(--ra-fg-3)' }} />}
                    label="CB"
                    value={cbCapacity}
                />
                <Badge
                    icon={<Star size={12} style={{ color: 'var(--ra-warn)' }} />}
                    label="DEFAULT"
                    value={diag.default_model_name ?? '—'}
                />
                <Badge
                    icon={<Server size={12} style={{ color: 'var(--ra-fg-3)' }} />}
                    label="UPTIME"
                    value={fmtUptime(diag.uptime_seconds)}
                />
            </div>
        </div>
    );
}

function Badge({ icon, label, value, tone = 'normal' }: {
    icon: ReactNode;
    label: string;
    value: string;
    tone?: 'normal' | 'error';
}) {
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {icon}
            <span style={{
                color: 'var(--ra-fg-3)',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
            }}>
                {label}
            </span>
            <span style={{
                color: tone === 'error' ? 'var(--ra-error)' : 'var(--ra-fg-0)',
                fontWeight: 600,
            }}>
                {value}
            </span>
        </span>
    );
}

function fmtUptime(s: number): string {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}

const STICKY_STYLE: React.CSSProperties = {
    position: 'sticky',
    top: 0,
    zIndex: 30,
    marginLeft: -24,
    marginRight: -24,
    paddingLeft: 24,
    paddingRight: 24,
    paddingTop: 10,
    paddingBottom: 10,
    background: 'color-mix(in srgb, var(--ra-bg-0) 85%, transparent)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    borderBottom: '1px solid var(--ra-border)',
};
