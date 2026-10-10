/**
 * Rendu partagé pour `/v1/translate`, `/v1/rephrase` (et /public/* équivalents).
 *
 * Les 2 endpoints retournent une structure quasi-identique :
 *   - items[] : { detected_source_lang, [target_lang], text, billed_characters }
 *   - total_characters, cost, model, cached, latency_ms
 *   - rephrase ajoute : style, tone
 *
 * Affiche :
 *   - Header metadata (model, style/tone, total_chars, cost, cached, latency)
 *   - Détection langue source (badges si plusieurs langues détectées)
 *   - Liste items avec : langue source → cible, char count, texte transformé
 */

import type { CSSProperties } from 'react';

export interface TextTransformItem {
    detected_source_lang?: string;
    target_lang?: string;
    text: string;
    billed_characters?: number;
}

export interface TextTransformData {
    /** `translations` (translate) ou `rephrases` (rephrase) */
    translations?: TextTransformItem[];
    rephrases?: TextTransformItem[];
    /** override : utilise directement items[] si fourni */
    items?: TextTransformItem[];
    total_characters?: number;
    cost?: number;
    model?: string;
    cached?: boolean;
    latency_ms?: number;
    /** rephrase only */
    style?: string;
    tone?: string;
    /** translate only */
    target_lang?: string;
}

const LABEL: CSSProperties = {
    color: 'var(--ra-fg-3)', fontSize: 10,
    textTransform: 'uppercase', letterSpacing: '0.18em',
    marginBottom: 8,
};
const MONO: CSSProperties = { fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)' };

function getItems(d: TextTransformData): TextTransformItem[] {
    return d.items ?? d.translations ?? d.rephrases ?? [];
}

export function TextTransformResultBody({ data }: { data: TextTransformData }) {
    const items = getItems(data);
    const isRephrase = !!data.style || !!data.tone || !!data.rephrases;

    // Distribution langues détectées
    const langCount: Record<string, number> = {};
    for (const it of items) {
        const l = it.detected_source_lang || '?';
        langCount[l] = (langCount[l] || 0) + 1;
    }
    const langs = Object.entries(langCount).sort((a, b) => b[1] - a[1]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header metadata */}
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 11, ...MONO, color: 'var(--ra-fg-3)' }}>
                <span><span style={{ color: 'var(--ra-accent)' }}>items</span> · {items.length}</span>
                {data.model && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>modèle</span> · {data.model}</span>
                )}
                {isRephrase && data.style && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>style</span> · {data.style}</span>
                )}
                {isRephrase && data.tone && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>tone</span> · {data.tone}</span>
                )}
                {!isRephrase && data.target_lang && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>target</span> · {data.target_lang}</span>
                )}
                {data.total_characters != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>chars facturés</span> · {data.total_characters.toLocaleString('fr-FR')}</span>
                )}
                {data.cost != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>coût</span> · {data.cost.toFixed(5)} €</span>
                )}
                {data.cached && <span style={{ color: 'var(--ra-accent)' }}>★ cached (gratuit)</span>}
                {data.latency_ms != null && (
                    <span><span style={{ color: 'var(--ra-accent)' }}>latence</span> · {data.latency_ms} ms</span>
                )}
            </div>

            {/* Langues détectées (badges) */}
            {langs.length > 0 && (
                <div>
                    <div style={LABEL}>langues source détectées</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {langs.map(([lang, n]) => (
                            <span
                                key={lang}
                                style={{
                                    border: '1px solid var(--ra-border)',
                                    background: 'var(--ra-bg-0)',
                                    padding: '3px 8px', fontSize: 11, ...MONO, color: 'var(--ra-fg-1)',
                                }}
                            >
                                <span style={{ color: 'var(--ra-accent)' }}>{lang}</span>
                                {' · '}
                                <span>{n}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Items individuels */}
            {items.length > 0 && (
                <div>
                    <div style={LABEL}>résultats ({items.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {items.map((it, i) => {
                            const direction = it.target_lang
                                ? `${it.detected_source_lang || '?'} → ${it.target_lang}`
                                : (it.detected_source_lang || '?');
                            const words = (it.text.match(/\b[\p{L}\p{N}]+\b/gu) || []).length;
                            return (
                                <div
                                    key={i}
                                    style={{
                                        border: '1px solid var(--ra-border)',
                                        background: 'var(--ra-bg-0)',
                                        padding: '10px 12px',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                                        <span style={{ ...MONO, fontSize: 10, color: 'var(--ra-fg-3)', minWidth: 24 }}>
                                            #{String(i + 1).padStart(2, '0')}
                                        </span>
                                        <span style={{ ...MONO, fontSize: 11, color: 'var(--ra-accent)' }}>
                                            {direction}
                                        </span>
                                        <span style={{ marginLeft: 'auto', ...MONO, fontSize: 10, color: 'var(--ra-fg-3)' }}>
                                            {it.billed_characters?.toLocaleString('fr-FR') ?? it.text.length} chars · {words.toLocaleString('fr-FR')} mots
                                        </span>
                                    </div>
                                    <div style={{ color: 'var(--ra-fg-1)', fontSize: 13, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                                        {it.text}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

export function textTransformExportMarkdown(data: TextTransformData): string {
    const items = getItems(data);
    const isRephrase = !!data.style || !!data.rephrases;
    const lines: string[] = [
        `# ${isRephrase ? 'Rephrase' : 'Translate'} — ${items.length} items`,
        data.model ? `Model: ${data.model}` : '',
        data.style ? `Style: ${data.style}` : '',
        data.tone ? `Tone: ${data.tone}` : '',
        data.total_characters != null ? `Chars facturés: ${data.total_characters}` : '',
        data.cost != null ? `Coût: ${data.cost.toFixed(5)} €` : '',
        '',
        ...items.map((it, i) => {
            const dir = it.target_lang ? `${it.detected_source_lang || '?'} → ${it.target_lang}` : (it.detected_source_lang || '?');
            return [
                `## ${i + 1}. ${dir}`,
                `(${it.billed_characters ?? it.text.length} chars facturés)`,
                '',
                it.text,
                '',
            ].join('\n');
        }),
    ];
    return lines.filter(Boolean).join('\n');
}
