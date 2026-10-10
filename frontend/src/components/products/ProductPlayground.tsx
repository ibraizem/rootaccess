/**
 * ProductPlayground — playground live pour les pages publiques `/product/*`.
 *
 * Réutilise les composants `tool-terminal/*` du dashboard (ToolHeader,
 * ToolConsole, ToolPrompt, ToolResponseBlock, ...) mais sans dépendance auth.
 * Appelle directement les endpoints `/public/<api>` côté backend qui sont
 * auth-less + rate-limit IP strict (cf. crates/neuro-api/src/handlers/public).
 *
 * Différences avec `ToolTerminal` du dashboard :
 *  - pas de `useToolPrefs` (visiteurs anonymes, pas de localStorage prefs persistées)
 *  - endpoint pointe vers `/public/<api>` (pas `/v1/<api>`)
 *  - fetch direct sans Authorization header
 *  - banner CTA "Sign up for full API access" en bas
 */

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ToolHeader } from '../dashboard/tools/tool-terminal/ToolHeader';
import { ToolConsole } from '../dashboard/tools/tool-terminal/ToolConsole';
import { ToolPrompt } from '../dashboard/tools/tool-terminal/ToolPrompt';
import {
    ToolRequestBlock,
    ToolResponseBlock,
    ToolErrorBlock,
    ToolReadyBlock,
} from '../dashboard/tools/tool-terminal/ToolOutputBlock';
import '../dashboard/tools/tool-terminal.css';

interface PricingSpec {
    price: string;
    p50?: number;
    p99?: number;
    sla?: number;
    rate?: number;
}

export interface ProductPlaygroundProps<P extends Record<string, unknown>, R> {
    /** Nom de la commande affiché dans le header (`scrape`, `translate`, …). */
    command: string;
    /** Path complet de l'endpoint, ex `/public/scrape` (côté backend public). */
    endpoint: string;
    /** Path affiché dans le tag prompt, défaut = `command`. */
    cwdPath?: string;
    /** Clé racine i18n (ex `products.translate.playground`). */
    i18nKey: string;

    pricing: PricingSpec;

    /** Valeurs initiales des prefs (état local, non persisté). */
    defaultPrefs: P;

    /** Extrait l'input principal de la ligne tapée (URL, query, texte). */
    parsePrimaryInput: (line: string, prefs: P) => string | null;

    /** Construit le body JSON envoyé au backend public. */
    buildRequestPayload: (input: string, prefs: P) => Record<string, unknown>;

    /** Custom: exécute la requête. Par défaut → POST endpoint + body buildRequestPayload. */
    onExecute?: (input: string, prefs: P) => Promise<R>;

    /** Override rendu de la réponse (remplace le JSON pretty). */
    renderResult?: (result: R) => ReactNode;

    /** Mode inline : remplace entièrement le bloc réponse (utile pour cards custom). */
    renderResultInline?: (result: R, latencyMs: number) => ReactNode;

    /** Texte additionnel dans le footer du bloc réponse. */
    deriveFooter?: (result: R) => string | undefined;

    /** Pills affichées dans le prompt selon les prefs actives. */
    derivePills?: (prefs: P) => Array<{ label: string; tone?: 'lime' | 'saffron' }>;

    /** Bloc d'options souris rendu en collapsible sous le grid principal. */
    renderOptions?: (prefs: P, setPrefs: (u: (p: P) => P) => void) => ReactNode;

    /** Limite stricte côté backend public (affichée en banner). Ex "50KB body", "10 req/min". */
    publicLimitsLabel?: string;
}

function fmtTimestamp(d = new Date()): string {
    return d.toTimeString().slice(0, 8);
}

export function ProductPlayground<P extends Record<string, unknown>, R>(
    props: ProductPlaygroundProps<P, R>,
) {
    const {
        command, endpoint, cwdPath, i18nKey,
        pricing, defaultPrefs,
        parsePrimaryInput, buildRequestPayload, onExecute,
        renderResult, renderResultInline, deriveFooter, derivePills,
        renderOptions, publicLimitsLabel,
    } = props;

    const [prefs, setPrefs] = useState<P>(defaultPrefs);
    const [commandLine, setCommandLine] = useState('');
    const [result, setResult] = useState<R | null>(null);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);

    const defaultExecute = async (input: string, p: P): Promise<R> => {
        const payload = buildRequestPayload(input, p);
        const baseUrl = import.meta.env.VITE_API_URL || '';
        const resp = await fetch(`${baseUrl}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        if (!resp.ok) {
            let msg = `HTTP ${resp.status}`;
            try {
                const text = await resp.text();
                const j = JSON.parse(text);
                if (j?.error) msg += ` — ${j.error}`;
                else if (j?.detail) msg += ` — ${j.detail}`;
                else if (j?.message) msg += ` — ${j.message}`;
                else if (text && text.length < 200) msg += ` — ${text}`;
            } catch { /* body non-JSON, garde le code */ }
            throw new Error(msg);
        }
        return resp.json() as Promise<R>;
    };

    const handleExecute = async () => {
        const input = parsePrimaryInput(commandLine, prefs);
        if (!input) return;

        const payload = buildRequestPayload(input, prefs);
        const ts = fmtTimestamp();
        setRequest({ payload, ts });
        setLoading(true);
        setError(null);
        setResult(null);
        const start = performance.now();

        try {
            const exec = onExecute ?? defaultExecute;
            const data = await exec(input, prefs);
            setResult(data);
            setLatency(Math.round(performance.now() - start));
        } catch (err: any) {
            setError(err?.message ?? 'erreur inconnue');
            setLatency(Math.round(performance.now() - start));
        } finally {
            setLoading(false);
        }
    };

    const pills = derivePills ? derivePills(prefs) : [];
    const setPrefsUpdater = (u: (p: P) => P) => setPrefs(u);

    return (
        <div className="tool-terminal">
            <ToolHeader command={command} i18nKey={i18nKey} meta={pricing} />

            {/*
              * Override `grid-template-columns: 1fr 308px` du dashboard
              * (réservé pour `<ToolMiniRail/>`). Ici sur les pages produit
              * on n'a pas de mini-rail → on prend toute la largeur pour le
              * console. Évite le ~308px de vide à droite sur grands écrans.
              */}
            <div className="st-grid" style={{ gridTemplateColumns: '1fr' }}>
                <ToolConsole
                    command={command}
                    latency={latency}
                    loading={loading}
                    footer={
                        <ToolPrompt
                            i18nKey={i18nKey}
                            cwdPath={cwdPath ?? command}
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={loading}
                            user="visitor"
                            pills={pills}
                        />
                    }
                >
                    {!request && !result && !error && (
                        <ToolReadyBlock command={command} />
                    )}

                    {request && (
                        <ToolRequestBlock
                            endpoint={endpoint}
                            timestamp={request.ts}
                            payload={request.payload}
                        />
                    )}

                    {result != null && latency != null && (
                        renderResultInline
                            ? renderResultInline(result, latency)
                            : <ToolResponseBlock
                                data={result}
                                latencyMs={latency}
                                cost={pricing.price}
                                extraFooter={deriveFooter?.(result)}
                                customBody={renderResult ? renderResult(result) : undefined}
                              />
                    )}

                    {error && (
                        <ToolErrorBlock
                            message={error}
                            timestamp={fmtTimestamp()}
                        />
                    )}
                </ToolConsole>
            </div>

            {renderOptions && (
                <div className="st-opts" data-open={optsOpen}>
                    <div
                        className="st-opts-head"
                        onClick={() => setOptsOpen(v => !v)}
                        role="button"
                        tabIndex={0}
                    >
                        <span className="st-opts-caret">▸</span>
                        <span>options démo</span>
                        {pills.length > 0 && (
                            <span className="st-opts-summary">
                                <span>· {pills.length} flag{pills.length > 1 ? 's' : ''}</span>
                            </span>
                        )}
                    </div>
                    <div className="st-opts-body">
                        {renderOptions(prefs, setPrefsUpdater)}
                    </div>
                </div>
            )}

            {/* Footer CTA — visiteur anonyme, limites publiques + lien signup */}
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                marginTop: 4,
                background: 'var(--ra-bg-1, rgba(255,255,255,0.02))',
                border: '1px solid var(--ra-border, rgba(255,255,255,0.06))',
                color: 'var(--ra-fg-3, rgba(255,255,255,0.5))',
                fontSize: 11.5,
                fontFamily: 'var(--ra-font-mono, "JetBrains Mono", monospace)',
                letterSpacing: '0.02em',
            }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--ra-accent, #d6ff3a)',
                        boxShadow: '0 0 6px var(--ra-accent, #d6ff3a)',
                    }} />
                    démo publique · {publicLimitsLabel ?? 'rate-limit IP 10 req/min · body 50KB max'}
                </span>
                <Link
                    to="/signup"
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        color: 'var(--ra-accent, #d6ff3a)',
                        textDecoration: 'none',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                    }}
                >
                    accès API complet
                    <ArrowRight size={11} />
                </Link>
            </div>
        </div>
    );
}
