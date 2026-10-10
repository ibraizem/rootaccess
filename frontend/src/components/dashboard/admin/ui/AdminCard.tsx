/**
 * AdminCard — composant partagé pour les panneaux admin.
 *
 * Aligné sur le design system des tools : variables `var(--ra-bg-*)`,
 * `var(--ra-accent)`, `var(--ra-border)`, fonts Geist/Fraunces/JetBrains Mono.
 *
 * Structure :
 *  ┌───────────────────────────────────────────────────────┐
 *  │ [icon] TITRE                          [actions]       │
 *  │        sous-titre                                     │
 *  ├───────────────────────────────────────────────────────┤
 *  │ <children>                                            │
 *  └───────────────────────────────────────────────────────┘
 */

import type { ReactNode, CSSProperties } from 'react';

export interface AdminCardProps {
    icon?: ReactNode;
    title: string;
    subtitle?: string;
    /** Badge status à droite du titre (ex: <StatusBadge variant="ok">online</StatusBadge>) */
    status?: ReactNode;
    /** Boutons d'action à droite (refresh, save, etc.) */
    actions?: ReactNode;
    children: ReactNode;
    /** Variant de couleur pour la bordure top (accent visuel). */
    tone?: 'default' | 'lime' | 'saffron' | 'error';
    /** Padding du body. Défaut "16px". */
    bodyPadding?: string | number;
    /** Style additionnel sur le wrapper. */
    style?: CSSProperties;
}

export function AdminCard({
    icon,
    title,
    subtitle,
    status,
    actions,
    children,
    tone = 'default',
    bodyPadding = '16px',
    style,
}: AdminCardProps) {
    const accent = tone === 'lime' ? 'var(--ra-accent)'
        : tone === 'saffron' ? 'var(--ra-warn)'
        : tone === 'error' ? 'var(--ra-error)'
        : 'var(--ra-border)';

    return (
        <article style={{
            background: 'var(--ra-bg-1)',
            border: '1px solid var(--ra-border)',
            borderTop: `2px solid ${accent}`,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            ...style,
        }}>
            <header style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                padding: '12px 16px',
                background: 'var(--ra-bg-2)',
                borderBottom: '1px solid var(--ra-border)',
            }}>
                {icon && (
                    <span style={{
                        flexShrink: 0,
                        padding: 6,
                        background: 'var(--ra-bg-0)',
                        border: '1px solid var(--ra-border)',
                        color: tone === 'lime' ? 'var(--ra-accent)' : 'var(--ra-fg-1)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}>
                        {icon}
                    </span>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                        color: 'var(--ra-fg-0)',
                        fontSize: 13,
                        fontWeight: 600,
                        fontFamily: 'var(--ra-font-display, "Fraunces", serif)',
                        letterSpacing: '-0.005em',
                        lineHeight: 1.2,
                    }}>
                        {title}
                    </div>
                    {subtitle && (
                        <div style={{
                            color: 'var(--ra-fg-3)',
                            fontSize: 10,
                            textTransform: 'uppercase',
                            letterSpacing: '0.12em',
                            marginTop: 4,
                            fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                        }}>
                            {subtitle}
                        </div>
                    )}
                </div>
                {status && <div style={{ flexShrink: 0 }}>{status}</div>}
                {actions && <div style={{ flexShrink: 0, display: 'flex', gap: 6 }}>{actions}</div>}
            </header>
            <div style={{ padding: bodyPadding, flex: 1 }}>
                {children}
            </div>
        </article>
    );
}
