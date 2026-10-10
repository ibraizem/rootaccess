/**
 * InlineResponseHeader — petit en-tête méta (latence/coût/status) affiché AU-DESSUS
 * d'un <ResultCard> quand on utilise `renderResultInline` dans ToolTerminal.
 *
 * Remplace le cadre ASCII `┌─ réponse ─┐` du ToolResponseBlock dans les tools
 * archétype B (single-result avec contenu rendu en cards à tabs).
 */

import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';

export interface InlineResponseHeaderProps {
    latencyMs: number;
    cost?: string;
    extraLabel?: string;
    rightSlot?: ReactNode;
}

export function InlineResponseHeader({ latencyMs, cost, extraLabel, rightSlot }: InlineResponseHeaderProps) {
    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 2px',
            borderBottom: '1px dashed var(--ra-border)',
            marginBottom: 10,
            color: 'var(--ra-fg-3)',
            fontSize: 11,
        }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                    width: 7, height: 7, borderRadius: '50%',
                    background: 'var(--ra-accent)',
                    boxShadow: '0 0 6px var(--ra-accent)',
                }} />
                <span style={{ color: 'var(--ra-fg-2)', fontWeight: 500 }}>200 OK</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={10} />
                    <span>{latencyMs} ms</span>
                </span>
                {cost && <span>· {cost}</span>}
                {extraLabel && <span>· {extraLabel}</span>}
            </span>
            {rightSlot}
        </div>
    );
}
