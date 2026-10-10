import type { ReactNode } from 'react';
import { Terminal, Clock, Play, Loader2 } from 'lucide-react';

interface ToolLayoutProps {
    title: string;
    description: string;
    icon: ReactNode;
    color: 'blue' | 'purple' | 'green' | 'orange' | 'red' | 'pink';

    settings: ReactNode;
    inputSection: ReactNode;

    onExecute: () => void;
    isLoading: boolean;
    isDisabled?: boolean;

    results: any;
    error: string | null;
    latency: number | null;
    renderResult: (data: any) => ReactNode;
    /// Optional content rendu sous les résultats (ex: liste CRUD pour
    /// MonitorTool). Toujours affiché, même quand pas de results.
    footer?: ReactNode;
}

// Style terminal/htop cohérent avec /playground et le reste du Dashboard.
// `color` n'est plus utilisé pour les gradients (pas de gradient en terminal),
// gardé en signature pour compat avec les call sites existants.
export function ToolLayout({
    title, description, icon,
    settings, inputSection,
    onExecute, isLoading, isDisabled,
    results, error, latency, renderResult,
    footer,
}: ToolLayoutProps) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1, minHeight: 0 }}>
            {/* Header */}
            <header style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                <div className="ra-card-icon">{icon}</div>
                <div>
                    <div className="ra-card-title" style={{ fontSize: 16 }}>{title}</div>
                    <div className="ra-helper" style={{ marginTop: 2 }}>{description}</div>
                </div>
            </header>

            {/* Layout : settings sidebar + main — prend toute la hauteur restante */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(260px, 320px) 1fr',
                    gap: 12,
                    flex: 1,
                    minHeight: 0,
                }}
            >
                {/* Sidebar Configuration — scroll interne si trop long */}
                <aside
                    className="ra-card"
                    style={{ overflowY: 'auto', alignSelf: 'stretch' }}
                >
                    <div className="ra-section-title" style={{ marginBottom: 12 }}>configuration</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {settings}
                    </div>
                </aside>

                {/* Main */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                    {/* Input + Run */}
                    <div
                        className="ra-card"
                        style={{ display: 'flex', alignItems: 'stretch', gap: 8, padding: 8, flexShrink: 0 }}
                    >
                        <div style={{ flex: 1, minWidth: 0 }}>{inputSection}</div>
                        <button
                            onClick={onExecute}
                            disabled={isLoading || isDisabled}
                            className="ra-btn-primary"
                            style={{ flexShrink: 0 }}
                        >
                            {isLoading ? <Loader2 className="animate-spin" size={14} /> : <Play size={14} />}
                            {isLoading ? 'running' : 'execute'}
                        </button>
                    </div>

                    {/* Console output — prend toute la hauteur restante */}
                    <div
                        className="ra-card"
                        style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            padding: 0,
                            overflow: 'hidden',
                            minHeight: 0,
                        }}
                    >
                        {/* Console header */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '6px 12px',
                                borderBottom: '1px solid var(--ra-border)',
                                background: 'var(--ra-bg-2)',
                            }}
                        >
                            <span className="ra-tiny" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <Terminal size={11} /> console output
                            </span>
                            {latency !== null && (
                                <span
                                    className="ra-pill ra-pill-active"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                    <Clock size={10} /> {latency}ms
                                </span>
                            )}
                        </div>

                        {/* Console body */}
                        <div
                            style={{
                                flex: 1,
                                padding: 16,
                                overflow: 'auto',
                                fontSize: 12,
                                fontFamily: 'inherit',
                            }}
                        >
                            {error ? (
                                <div className="ra-banner ra-banner-error" style={{ whiteSpace: 'pre-wrap' }}>
                                    <strong style={{ display: 'block', marginBottom: 4 }}>execution failed</strong>
                                    {error}
                                </div>
                            ) : results ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                    <div
                                        style={{
                                            color: 'var(--ra-fg-3)',
                                            paddingBottom: 8,
                                            borderBottom: '1px dashed var(--ra-border)',
                                            fontSize: 11,
                                        }}
                                    >
                                        // request {Math.random().toString(36).substring(7).toUpperCase()} — status 200 OK
                                    </div>
                                    {renderResult(results)}
                                    <div style={{ color: 'var(--ra-fg-3)', textAlign: 'center', fontStyle: 'italic', paddingTop: 12 }}>
                                        // end of stream
                                    </div>
                                </div>
                            ) : (
                                <div
                                    style={{
                                        height: '100%',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--ra-fg-3)',
                                        gap: 12,
                                        userSelect: 'none',
                                    }}
                                >
                                    <Terminal size={32} style={{ opacity: 0.3 }} />
                                    <div className="ra-tiny">ready :: configure parameters and run</div>
                                </div>
                            )}
                            {footer}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function OptionSelect({ label, value, onChange, options }: any) {
    return (
        <div className="ra-field">
            <label className="ra-label">{label}</label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="ra-select"
            >
                {options.map((opt: any) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

export function OptionInput({ label, value, onChange, type = 'text', placeholder }: any) {
    return (
        <div className="ra-field">
            <label className="ra-label">{label}</label>
            <input
                type={type}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="ra-input"
            />
        </div>
    );
}

interface ToggleProps {
    icon: React.ReactNode;
    label: string;
    sublabel?: string;
    checked: boolean;
    onChange: (v: boolean) => void;
}

export function Toggle({ icon, label, sublabel, checked, onChange }: ToggleProps) {
    return (
        <div className="ra-toggle-row" onClick={() => onChange(!checked)} style={{ cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: 1, minWidth: 0 }}>
                <span style={{ color: 'var(--ra-accent)', flexShrink: 0, marginTop: 2 }}>{icon}</span>
                <div className="ra-toggle-row-text">
                    <div className="ra-toggle-row-label">{label}</div>
                    {sublabel && <div className="ra-toggle-row-desc">{sublabel}</div>}
                </div>
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
                className="ra-toggle"
            />
        </div>
    );
}
