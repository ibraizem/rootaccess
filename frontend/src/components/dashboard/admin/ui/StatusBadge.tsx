/**
 * StatusBadge — badge compact pour status (online/offline/warn/error/info).
 *
 * Utilisé dans AdminCard.status, dans les listes, etc.
 */

import type { ReactNode } from 'react';

export type StatusVariant = 'ok' | 'warn' | 'error' | 'info' | 'idle';

interface StatusBadgeProps {
    variant: StatusVariant;
    children: ReactNode;
    /** Affiche un point pulsant (live). */
    pulse?: boolean;
}

export function StatusBadge({ variant, children, pulse = false }: StatusBadgeProps) {
    const { dot, fg, bg, border } = COLORS[variant];

    return (
        <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '2px 8px',
            background: bg,
            border: `1px solid ${border}`,
            color: fg,
            fontSize: 10,
            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
        }}>
            <span style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: dot,
                boxShadow: variant === 'ok' || variant === 'warn' ? `0 0 6px ${dot}` : 'none',
                animation: pulse ? 'sb-pulse 1.4s ease-in-out infinite' : undefined,
            }} />
            {children}
            {pulse && (
                <style>{`
                    @keyframes sb-pulse {
                        0%, 100% { opacity: 1; }
                        50% { opacity: 0.4; }
                    }
                `}</style>
            )}
        </span>
    );
}

const COLORS: Record<StatusVariant, { dot: string; fg: string; bg: string; border: string }> = {
    ok:    { dot: 'var(--ra-accent)', fg: 'var(--ra-accent)', bg: 'rgba(214,255,58,0.08)', border: 'rgba(214,255,58,0.3)' },
    warn:  { dot: 'var(--ra-warn)',   fg: 'var(--ra-warn)',   bg: 'rgba(255,157,0,0.08)',  border: 'rgba(255,157,0,0.3)' },
    error: { dot: 'var(--ra-error)',  fg: 'var(--ra-error)',  bg: 'rgba(255,82,82,0.08)',  border: 'rgba(255,82,82,0.3)' },
    info:  { dot: '#5a9ff7',          fg: '#8db6f5',          bg: 'rgba(90,159,247,0.08)', border: 'rgba(90,159,247,0.3)' },
    idle:  { dot: 'var(--ra-fg-3)',   fg: 'var(--ra-fg-3)',   bg: 'transparent',           border: 'var(--ra-border)' },
};
