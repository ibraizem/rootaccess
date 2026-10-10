import type { ReactNode } from 'react';

interface ToolConsoleProps {
    command: string;          // ex 'scrape', 'search'
    latency: number | null;
    loading: boolean;
    children: ReactNode;
    footer: ReactNode;
}

export function ToolConsole({ command, latency, loading, children, footer }: ToolConsoleProps) {
    return (
        <div className="st-console">
            <div className="st-console-bar">
                <span className="st-lights">
                    <span className="l-r" />
                    <span className="l-y" />
                    <span className="l-g" />
                </span>
                <span className="st-console-title">tty/0 · /v1/{command}</span>
                <span className="st-console-right">
                    <span>utf-8</span>
                    {latency != null && <span>{(latency / 1000).toFixed(3)}s</span>}
                    <span className="st-live">{loading ? 'streaming' : 'idle'}</span>
                </span>
            </div>
            <div className="st-console-body" aria-live="polite">
                {children}
            </div>
            {footer}
        </div>
    );
}
