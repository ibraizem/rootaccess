/**
 * StatTile — petite tuile statistique (label + valeur + sous-label optionnel).
 *
 * Variant compact dans une grille pour les vues Overview/Hardware.
 */

import type { ReactNode } from 'react';

interface StatTileProps {
    label: string;
    value: ReactNode;
    sub?: string;
    icon?: ReactNode;
    tone?: 'default' | 'lime' | 'saffron' | 'error';
    /** Pourcentage 0-100 affiché en barre. */
    pct?: number;
}

export function StatTile({ label, value, sub, icon, tone = 'default', pct }: StatTileProps) {
    const accentColor = tone === 'lime' ? 'var(--ra-accent)'
        : tone === 'saffron' ? 'var(--ra-warn)'
        : tone === 'error' ? 'var(--ra-error)'
        : 'var(--ra-fg-0)';

    return (
        <div style={{
            background: 'var(--ra-bg-1)',
            border: '1px solid var(--ra-border)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
        }}>
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
            }}>
                <span style={{
                    color: 'var(--ra-fg-3)',
                    fontSize: 9,
                    textTransform: 'uppercase',
                    letterSpacing: '0.14em',
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    {label}
                </span>
                {icon && <span style={{ color: accentColor, flexShrink: 0 }}>{icon}</span>}
            </div>
            <div style={{
                color: accentColor,
                fontSize: 22,
                fontWeight: 600,
                fontFamily: 'var(--ra-font-display, "Fraunces", serif)',
                letterSpacing: '-0.01em',
                lineHeight: 1,
            }}>
                {value}
            </div>
            {sub && (
                <div style={{
                    color: 'var(--ra-fg-3)',
                    fontSize: 10,
                    fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                }}>
                    {sub}
                </div>
            )}
            {pct != null && (
                <div style={{
                    height: 3,
                    background: 'var(--ra-bg-0)',
                    overflow: 'hidden',
                    marginTop: 2,
                }}>
                    <div style={{
                        width: `${Math.max(0, Math.min(100, pct))}%`,
                        height: '100%',
                        background: accentColor,
                        transition: 'width 300ms ease',
                    }} />
                </div>
            )}
        </div>
    );
}
