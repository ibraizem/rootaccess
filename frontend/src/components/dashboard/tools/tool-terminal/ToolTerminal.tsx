import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useToolPrefs } from '../../../../hooks/useToolPrefs';
import { ToolHeader } from './ToolHeader';
import { ToolConsole } from './ToolConsole';
import { ToolPrompt } from './ToolPrompt';
import { ToolMiniRail } from './ToolMiniRail';
import {
    ToolRequestBlock,
    ToolResponseBlock,
    ToolErrorBlock,
    ToolReadyBlock,
} from './ToolOutputBlock';
import '../tool-terminal.css';

interface PricingSpec {
    price: string;
    p50?: number;
    p99?: number;
    sla?: number;
    rate?: number;
}

export interface ToolTerminalProps<P extends Record<string, unknown>, R> {
    /** Nom de la commande, ex 'scrape', 'search'. Affiché dans le titre, le tag
     *  du prompt, le path tty. */
    command: string;
    /** Path complet de l'endpoint, ex '/v1/scrape' ou '/v1/route/classify'. */
    endpoint: string;
    /** Path affiché dans le tag prompt, ex 'scrape', 'route'. Si omis, `command`. */
    cwdPath?: string;
    /** Clé racine i18n, ex 'tools.scrape'. */
    i18nKey: string;
    /** Stockage des prefs (clé localStorage `ra:prefs:<storageKey>`). */
    storageKey: string;

    pricing: PricingSpec;

    /** Valeurs par défaut des prefs (forme T). */
    defaultPrefs: P;

    /** Extrait l'input principal de la ligne tapée (URL, query, text...).
     *  Doit gérer URL nue, `--input ...`, etc. Retourne null si rien. */
    parsePrimaryInput: (line: string, prefs: P) => string | null;

    /** Extrait les overrides de prefs depuis les flags `--xxx val` de la ligne. */
    parseFlags?: (line: string, prefs: P) => Partial<P>;

    /** Construit le corps de la requête envoyée à l'API (affichée dans le bloc requête). */
    buildRequestPayload: (input: string, prefs: P) => Record<string, unknown>;

    /** Exécute l'appel API. Retourne le résultat brut ou throw. */
    onExecute: (input: string, prefs: P, apiKey?: string) => Promise<R>;

    /** Override du rendu de la réponse. Si fourni, remplace le JSON pretty
     *  par un ReactNode custom (palette, liste cliquable, etc.). */
    renderResult?: (result: R) => ReactNode;

    /** Mode inline : remplace ENTIÈREMENT le bloc `┌─ réponse ─┐` par le
     *  ReactNode retourné (utile pour rendre un <ResultCard> sans double-cadre).
     *  Prioritaire sur `renderResult` quand les deux sont fournis. */
    renderResultInline?: (result: R, latencyMs: number) => ReactNode;

    /** Texte additionnel dans le footer du bloc réponse, ex 'cache miss',
     *  'cached', '23 URLs'. */
    deriveFooter?: (result: R) => string | undefined;

    /** Pills affichées dans le prompt selon les prefs actives. */
    derivePills?: (prefs: P) => Array<{ label: string; tone?: 'lime' | 'saffron' }>;

    /** Bloc d'options souris rendu en collapsible sous le grid principal. */
    renderOptions?: (prefs: P, setPrefs: (u: (p: P) => P) => void) => ReactNode;
}

function fmtTimestamp(d = new Date()): string {
    return d.toTimeString().slice(0, 8);
}

export function ToolTerminal<P extends Record<string, unknown>, R>(props: ToolTerminalProps<P, R>) {
    const {
        command, endpoint, cwdPath, i18nKey, storageKey,
        pricing, defaultPrefs,
        parsePrimaryInput, parseFlags,
        buildRequestPayload, onExecute,
        renderResult, renderResultInline, deriveFooter, derivePills,
        renderOptions,
    } = props;
    const { t } = useTranslation();
    const [prefs, setPrefs] = useToolPrefs<P>(storageKey, defaultPrefs);

    const [commandLine, setCommandLine] = useState('');
    const [result, setResult] = useState<R | null>(null);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);

    const handleExecute = async () => {
        const overrides = parseFlags ? parseFlags(commandLine, prefs) : {};
        const merged: P = { ...prefs, ...overrides } as P;
        const input = parsePrimaryInput(commandLine, merged);
        if (!input) return;

        const payload = buildRequestPayload(input, merged);
        const ts = fmtTimestamp();
        setRequest({ payload, ts });
        setLoading(true);
        setError(null);
        setResult(null);
        const start = performance.now();

        try {
            const data = await onExecute(input, merged);
            setResult(data);
            setLatency(Math.round(performance.now() - start));
        } catch (err: any) {
            setError(err?.message ?? t('tool_terminal.error_unknown', 'erreur inconnue'));
            setLatency(Math.round(performance.now() - start));
        } finally {
            setLoading(false);
        }
    };

    const pills = derivePills ? derivePills(prefs) : [];
    const setPrefsUpdater = (u: (p: P) => P) => setPrefs(u as any);

    return (
        <div className="tool-terminal">
            <ToolHeader command={command} i18nKey={i18nKey} meta={pricing} />

            <div className="st-grid">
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

                <ToolMiniRail i18nKey={i18nKey} />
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
                        <span>{t(`${i18nKey}.options.title`, t('tool_terminal.options', 'options souris'))}</span>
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
        </div>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Helpers pour construire les champs d'options de façon uniforme.
   ──────────────────────────────────────────────────────────────────────────── */

interface FieldSelectProps<V extends string> {
    label: string;
    value: V;
    onChange: (v: V) => void;
    options: Array<{ value: V; label: string }>;
}

export function FieldSelect<V extends string>({ label, value, onChange, options }: FieldSelectProps<V>) {
    return (
        <div className="st-field">
            <label>{label}</label>
            <select
                className="st-select"
                value={value}
                onChange={(e) => onChange(e.target.value as V)}
            >
                {options.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                ))}
            </select>
        </div>
    );
}

interface FieldInputProps {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    type?: 'text' | 'number' | 'url';
}

export function FieldInput({ label, value, onChange, placeholder, type = 'text' }: FieldInputProps) {
    return (
        <div className="st-field">
            <label>{label}</label>
            <input
                className="st-input-opt"
                type={type}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
            />
        </div>
    );
}

interface FieldToggleProps {
    label: string;
    sub?: string;
    on: boolean;
    onToggle: () => void;
}

export function FieldToggle({ label, sub, on, onToggle }: FieldToggleProps) {
    return (
        <div
            className="st-toggle"
            data-on={on}
            onClick={onToggle}
            role="switch"
            aria-checked={on}
        >
            <span className="box" />
            <span className="lab">
                <span>{label}</span>
                {sub && <span className="sub">{sub}</span>}
            </span>
        </div>
    );
}

interface FieldTextareaProps {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    rows?: number;
}

export function FieldTextarea({ label, value, onChange, placeholder, rows = 4 }: FieldTextareaProps) {
    return (
        <div className="st-field" style={{ gridColumn: '1 / -1' }}>
            <label>{label}</label>
            <textarea
                className="st-input-opt"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                rows={rows}
                style={{ resize: 'vertical', minHeight: 80, fontFamily: 'inherit' }}
            />
        </div>
    );
}
