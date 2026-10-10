/**
 * AuthShell — fenêtre terminal-style pour Login/Signup.
 *
 * Terminal-style window chrome (3 dots colorés + titre + minimize/close),
 * logo ASCII art bordé, command bar simulée,
 * section divider `=== ... ===`, contenu (form/OAuth), footer liens TERMS/
 * PRIVACY/DOCS.
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthShellProps {
    /** Texte de la barre de titre, ex. "ROOTACCESS://AUTH" */
    titleBar: string;
    /** Texte du divider, ex. "AUTHENTICATION REQUIRED" */
    sectionTitle: string;
    /** Contenu de la command bar, ex. "init --auth-required" */
    command: string;
    /** Contenu principal (form, boutons OAuth, ...) */
    children: ReactNode;
    /** Texte du tagline footer, ex. "No credit card required · Start for free" */
    tagline?: string;
}

export function AuthShell({ titleBar, sectionTitle, command, children, tagline }: AuthShellProps) {
    return (
        <div
            className="ra-terminal"
            style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                background: 'var(--ra-bg-0)',
                position: 'relative',
            }}
        >
            {/* Decorative grid background */}
            <div
                aria-hidden
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage:
                        'linear-gradient(var(--ra-border) 1px, transparent 1px), linear-gradient(90deg, var(--ra-border) 1px, transparent 1px)',
                    backgroundSize: '32px 32px',
                    opacity: 0.15,
                    pointerEvents: 'none',
                    maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                    WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
                }}
            />

            {/* Terminal window */}
            <div
                style={{
                    width: '100%',
                    maxWidth: 580,
                    background: 'var(--ra-bg-1)',
                    border: '1px solid var(--ra-border-strong)',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
                    position: 'relative',
                    zIndex: 1,
                    fontFamily: 'inherit',
                }}
            >
                {/* Window chrome */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto 1fr',
                        alignItems: 'center',
                        padding: '8px 14px',
                        borderBottom: '1px solid var(--ra-border)',
                        background: 'var(--ra-bg-2)',
                    }}
                >
                    <div style={{ display: 'flex', gap: 6 }}>
                        <span style={{ width: 11, height: 11, borderRadius: 0, background: '#ff5f56', border: '1px solid #e0443e' }} />
                        <span style={{ width: 11, height: 11, borderRadius: 0, background: '#ffbd2e', border: '1px solid #dea123' }} />
                        <span style={{ width: 11, height: 11, borderRadius: 0, background: '#27c93f', border: '1px solid #1aab29' }} />
                    </div>
                    <div
                        style={{
                            color: 'var(--ra-fg-1)',
                            fontSize: 11,
                            letterSpacing: '0.15em',
                            textTransform: 'uppercase',
                            fontWeight: 500,
                        }}
                    >
                        {titleBar}
                    </div>
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 12,
                            color: 'var(--ra-fg-3)',
                            fontSize: 14,
                            letterSpacing: '0.15em',
                            userSelect: 'none',
                        }}
                    >
                        <span>—</span>
                        <span>□</span>
                        <span>×</span>
                    </div>
                </div>

                {/* Body */}
                <div style={{ padding: '32px 32px 24px' }}>
                    {/* Logo */}
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
                        <div
                            style={{
                                position: 'relative',
                                border: '1px solid var(--ra-accent)',
                                padding: '12px 24px 18px',
                                background: 'rgba(0, 0, 0, 0.3)',
                            }}
                        >
                            <pre
                                style={{
                                    color: 'var(--ra-accent)',
                                    fontSize: 20,
                                    lineHeight: 1,
                                    margin: 0,
                                    fontWeight: 700,
                                    letterSpacing: '0.05em',
                                    fontFamily: 'inherit',
                                    textShadow: '0 0 8px rgba(0, 255, 65, 0.4)',
                                }}
                            >
{`██████   █████
██   ██ ██   ██
██████  ███████
██   ██ ██   ██
██   ██ ██   ██`}
                            </pre>
                            <div
                                style={{
                                    position: 'absolute',
                                    right: 6,
                                    bottom: 4,
                                    color: 'var(--ra-accent-dim)',
                                    fontSize: 9,
                                    letterSpacing: '0.2em',
                                    fontWeight: 700,
                                }}
                            >
                                ROOTACCESS
                            </div>
                        </div>
                    </div>

                    {/* Command bar */}
                    <div
                        style={{
                            background: 'var(--ra-bg-0)',
                            border: '1px solid var(--ra-border)',
                            padding: '10px 14px',
                            marginBottom: 24,
                            fontSize: 12,
                            color: 'var(--ra-fg-1)',
                            display: 'flex',
                            alignItems: 'center',
                        }}
                    >
                        <span style={{ color: 'var(--ra-accent)', marginRight: 6 }}>$</span>
                        <span style={{ color: 'var(--ra-fg-0)' }}>{command}</span>
                        <span className="ra-blink" style={{ color: 'var(--ra-accent)', marginLeft: 2 }}>▌</span>
                    </div>

                    {/* Section divider */}
                    <div
                        style={{
                            textAlign: 'center',
                            margin: '20px 0',
                            color: 'var(--ra-fg-2)',
                            fontSize: 11,
                            letterSpacing: '0.2em',
                            fontWeight: 600,
                        }}
                    >
                        === {sectionTitle} ===
                    </div>

                    {/* Custom content */}
                    {children}

                    {/* Footer */}
                    <div
                        style={{
                            marginTop: 28,
                            paddingTop: 18,
                            borderTop: '1px dashed var(--ra-border)',
                            textAlign: 'center',
                        }}
                    >
                        {tagline && (
                            <div
                                style={{
                                    color: 'var(--ra-accent)',
                                    fontSize: 11,
                                    fontWeight: 600,
                                    marginBottom: 12,
                                    letterSpacing: '0.05em',
                                }}
                            >
                                {tagline}
                            </div>
                        )}
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: 14,
                                fontSize: 10,
                                color: 'var(--ra-fg-3)',
                                letterSpacing: '0.18em',
                                fontWeight: 600,
                            }}
                        >
                            <Link to="/legal/terms" style={{ color: 'inherit', textDecoration: 'none' }}>TERMS</Link>
                            <span>·</span>
                            <Link to="/legal/privacy" style={{ color: 'inherit', textDecoration: 'none' }}>PRIVACY</Link>
                            <span>·</span>
                            <Link to="/docs" style={{ color: 'inherit', textDecoration: 'none' }}>DOCS</Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Bouton OAuth style terminal — large, icône à gauche, label centré, statut à droite. */
export function OAuthButton({
    icon,
    label,
    status = 'soon',
    onClick,
}: {
    icon: ReactNode;
    label: string;
    status?: 'ready' | 'soon' | 'beta';
    onClick?: () => void;
}) {
    const isReady = status === 'ready';
    const statusColor =
        status === 'ready' ? 'var(--ra-accent)' : status === 'beta' ? 'var(--ra-info)' : 'var(--ra-warn)';
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={!isReady && !onClick}
            style={{
                width: '100%',
                background: 'var(--ra-bg-0)',
                border: '1px solid var(--ra-border-strong)',
                color: 'var(--ra-fg-0)',
                padding: '12px 16px',
                display: 'grid',
                gridTemplateColumns: '24px 1fr auto',
                alignItems: 'center',
                gap: 14,
                cursor: isReady || onClick ? 'pointer' : 'not-allowed',
                opacity: isReady || onClick ? 1 : 0.55,
                fontFamily: 'inherit',
                fontSize: 13,
                transition: 'border-color 100ms linear, background 100ms linear',
            }}
            onMouseEnter={(e) => {
                if (isReady || onClick) {
                    (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-accent)';
                    (e.currentTarget as HTMLButtonElement).style.background = 'var(--ra-bg-2)';
                }
            }}
            onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--ra-border-strong)';
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--ra-bg-0)';
            }}
        >
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
            <span style={{ fontWeight: 600, textAlign: 'center' }}>{label}</span>
            <span
                style={{
                    color: statusColor,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                }}
            >
                [{status.toUpperCase()}]
            </span>
        </button>
    );
}
