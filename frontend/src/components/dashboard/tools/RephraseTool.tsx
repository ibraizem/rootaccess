import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToolPrefs } from '../../../hooks/useToolPrefs';
import { ToolHeader } from './tool-terminal/ToolHeader';
import { ToolConsole } from './tool-terminal/ToolConsole';
import { ToolPrompt } from './tool-terminal/ToolPrompt';
import { ToolMiniRail } from './tool-terminal/ToolMiniRail';
import {
    ToolRequestBlock,
    ToolErrorBlock,
    ToolReadyBlock,
} from './tool-terminal/ToolOutputBlock';
import { ResultCard } from './tool-terminal/ResultCard';
import {
    FieldSelect,
    FieldTextarea,
} from './tool-terminal/ToolTerminal';
import './tool-terminal.css';

type Style = 'default' | 'academic' | 'business' | 'casual' | 'simple' | 'concise';
type Tone = 'default' | 'enthusiastic' | 'friendly' | 'confident' | 'diplomatic';
type ModelTier = 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';

type RephrasePrefs = {
    targetLang: string;
    style: Style;
    tone: Tone;
    context: string;
    model: ModelTier;
    [k: string]: unknown;
};

const DEFAULT_PREFS: RephrasePrefs = {
    targetLang: 'auto',
    style: 'default',
    tone: 'default',
    context: '',
    model: 'ra_rapide',
};

const TARGET_LANGS: { code: string; label: string }[] = [
    { code: 'auto',    label: 'auto (préserve la source)' },
    { code: 'EN-US',   label: 'English (US)' },
    { code: 'EN-GB',   label: 'English (UK)' },
    { code: 'FR',      label: 'Français' },
    { code: 'DE',      label: 'Deutsch' },
    { code: 'ES',      label: 'Español' },
    { code: 'IT',      label: 'Italiano' },
    { code: 'PT-BR',   label: 'Português (BR)' },
    { code: 'NL',      label: 'Nederlands' },
    { code: 'JA',      label: '日本語' },
    { code: 'ZH-HANS', label: '中文 (简)' },
];

function fmtTimestamp(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

type ItemLiveState = {
    sourceChars: number;
    liveText: string;
    finalText: string | null;
    error: string | null;
};

export function RephraseTool() {
    const { t } = useTranslation();
    const [prefs, setPrefs] = useToolPrefs<RephrasePrefs>('rephrase', DEFAULT_PREFS);

    const [commandLine, setCommandLine] = useState('');
    const [items, setItems] = useState<Map<number, ItemLiveState>>(new Map());
    const [streaming, setStreaming] = useState(false);
    const [done, setDone] = useState<{ totalChars: number; cost: number; latencyMs: number; cached: boolean } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => () => { abortRef.current?.abort(); }, []);

    const handleExecute = async () => {
        if (streaming) {
            abortRef.current?.abort();
            return;
        }

        // Parse the command line for text and flag overrides
        const overrides: Partial<RephrasePrefs> = {};
        const tokens = commandLine.trim().split(/\s+/);
        const textParts: string[] = [];

        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (tok === 'rephrase') continue;
            if (tok === '--to' && tokens[i + 1]) { overrides.targetLang = tokens[++i].toUpperCase(); continue; }
            if (tok === '--style' && tokens[i + 1]) {
                const v = tokens[++i].toLowerCase();
                if (['default', 'academic', 'business', 'casual', 'simple', 'concise'].includes(v))
                    overrides.style = v as Style;
                continue;
            }
            if (tok === '--tone' && tokens[i + 1]) {
                const v = tokens[++i].toLowerCase();
                if (['default', 'enthusiastic', 'friendly', 'confident', 'diplomatic'].includes(v))
                    overrides.tone = v as Tone;
                continue;
            }
            if (tok === '--model' && tokens[i + 1]) {
                const v = tokens[++i].toLowerCase();
                if (v === 'ra_rapide' || v === 'ra_equilibre' || v === 'ra_profonde' || v === 'ra_max' || v === 'rootaccess-fast') {
                    overrides.model = v as ModelTier;
                }
                continue;
            }
            if (tok === '--text' && tokens[i + 1]) {
                // Handle --text "..." with quoted string
                const rest = tokens.slice(i + 1).join(' ');
                const m = rest.match(/^"([^"]*)"/);
                if (m) { textParts.push(m[1]); break; }
                textParts.push(tokens[++i]);
                continue;
            }
            if (!tok.startsWith('--')) textParts.push(tok);
        }

        const inputText = textParts.join(' ');
        if (!inputText) return;

        const merged: RephrasePrefs = { ...prefs, ...overrides };

        const payload: Record<string, unknown> = {
            text: inputText,
            target_lang: merged.targetLang,
            style: merged.style,
            tone: merged.tone,
            model: merged.model,
            ...(merged.context.trim() ? { context: merged.context.trim() } : {}),
        };

        setItems(new Map());
        setDone(null);
        setError(null);
        setLatency(null);
        setRequest({ payload, ts: fmtTimestamp() });
        setStreaming(true);

        const start = performance.now();
        const ac = new AbortController();
        abortRef.current = ac;

        try {
            await api.rephraseStream(
                {
                    text: inputText,
                    target_lang: merged.targetLang,
                    style: merged.style,
                    tone: merged.tone,
                    model: merged.model,
                    context: merged.context.trim() || undefined,
                },
                {
                    onItemStart: (index, sourceChars) => {
                        setItems(prev => {
                            const next = new Map(prev);
                            next.set(index, { sourceChars, liveText: '', finalText: null, error: null });
                            return next;
                        });
                    },
                    onChunk: (index, chunk) => {
                        setItems(prev => {
                            const next = new Map(prev);
                            const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                            next.set(index, { ...cur, liveText: cur.liveText + chunk });
                            return next;
                        });
                    },
                    onItemEnd: (index, text) => {
                        setItems(prev => {
                            const next = new Map(prev);
                            const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                            next.set(index, { ...cur, finalText: text });
                            return next;
                        });
                    },
                    onItemError: (index, message) => {
                        setItems(prev => {
                            const next = new Map(prev);
                            const cur = next.get(index) ?? { sourceChars: 0, liveText: '', finalText: null, error: null };
                            next.set(index, { ...cur, error: message });
                            return next;
                        });
                    },
                    onDone: (totalChars, cost, latencyMs, cached) => {
                        setDone({ totalChars, cost, latencyMs, cached });
                        setLatency(Math.round(performance.now() - start));
                        setStreaming(false);
                    },
                    onError: (message) => {
                        if (!ac.signal.aborted) {
                            setError(message);
                        }
                        setLatency(Math.round(performance.now() - start));
                        setStreaming(false);
                    },
                },
                ac.signal,
            );
        } catch (err: unknown) {
            const e = err as { name?: string; message?: string };
            if (e.name !== 'AbortError') {
                setError(e.message || t('tools.rephrase.error_failed', 'reformulation échouée'));
            }
            setLatency(Math.round(performance.now() - start));
            setStreaming(false);
        } finally {
            abortRef.current = null;
        }
    };

    const handleStop = () => {
        abortRef.current?.abort();
        setStreaming(false);
    };

    const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
    if (prefs.style !== 'default') pills.push({ label: prefs.style });
    if (prefs.tone !== 'default')  pills.push({ label: prefs.tone });
    if (prefs.targetLang !== 'auto') pills.push({ label: `→ ${prefs.targetLang}` });
    if (prefs.model !== 'ra_rapide') pills.push({ label: prefs.model });

    const hasResults = items.size > 0;

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="rephrase"
                i18nKey="tools.rephrase"
                meta={{ price: '0.005€/1k chars', p50: 620, p99: 1800, sla: 99.9, rate: 60 }}
            />

            <div className="st-grid">
                <ToolConsole
                    command="rephrase"
                    latency={latency}
                    loading={streaming}
                    footer={
                        <ToolPrompt
                            i18nKey="tools.rephrase"
                            cwdPath="rephrase"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={false}
                            pills={pills}
                        />
                    }
                >
                    {!request && !error && !hasResults && (
                        <ToolReadyBlock command="rephrase" />
                    )}

                    {request && (
                        <ToolRequestBlock
                            endpoint="/v1/rephrase/stream"
                            timestamp={request.ts}
                            payload={request.payload}
                        />
                    )}

                    {/* Stream progress bar — visible dès qu'un item arrive ou pendant le streaming */}
                    {(hasResults || streaming) && (
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '10px 0',
                            borderBottom: '1px dashed var(--ra-border)',
                            marginBottom: 12,
                            flexWrap: 'wrap',
                            gap: 8,
                            color: 'var(--ra-fg-2)',
                            fontSize: 11,
                        }}>
                            <div style={{ color: 'var(--ra-fg-1)', display: 'flex', alignItems: 'center', gap: 6 }}>
                                {streaming && (
                                    <span style={{
                                        display: 'inline-block',
                                        width: 7,
                                        height: 7,
                                        borderRadius: '50%',
                                        background: 'var(--ra-accent)',
                                        boxShadow: '0 0 8px var(--ra-accent)',
                                        animation: 'st-breathe 1.4s ease-in-out infinite',
                                    }} />
                                )}
                                <span>{t('tools.rephrase.streaming', 'reformulation en cours…')}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <span>{items.size} item{items.size > 1 ? 's' : ''}</span>
                                {done && (
                                    <>
                                        <span>{done.totalChars.toLocaleString('fr-FR')} chars</span>
                                        <span style={{ color: 'var(--ra-warn)' }}>{done.cost.toFixed(5)}€</span>
                                        {done.cached && (
                                            <span style={{ color: 'var(--ra-accent)', fontWeight: 600 }}>
                                                {t('tools.rephrase.cached_instant', 'cached')}
                                            </span>
                                        )}
                                    </>
                                )}
                                {streaming && (
                                    <button
                                        type="button"
                                        onClick={handleStop}
                                        style={{
                                            background: 'transparent',
                                            border: '1px solid var(--ra-error)',
                                            color: 'var(--ra-error)',
                                            font: '700 10px/1 inherit',
                                            letterSpacing: '0.14em',
                                            textTransform: 'uppercase',
                                            padding: '4px 10px',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 4,
                                        }}
                                    >
                                        <X size={11} /> {t('tools.rephrase.stop', 'stop')}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Item cards — one ResultCard per rephrased item */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {Array.from(items.entries())
                            .sort(([a], [b]) => a - b)
                            .map(([index, st]) => {
                                // During streaming before finalText: show liveText + cursor
                                const isLive = st.finalText === null && !st.error;
                                const displayContent = st.error
                                    ? `[erreur] ${st.error}`
                                    : (st.finalText ?? st.liveText);
                                return (
                                    <ResultCard
                                        key={index}
                                        index={items.size > 1 ? index + 1 : undefined}
                                        title={`${prefs.style} · ${prefs.tone}`}
                                        contextLine={
                                            st.sourceChars > 0
                                                ? `${st.sourceChars} chars source`
                                                : undefined
                                        }
                                        content={displayContent}
                                        format="text"
                                        tone={st.error ? 'error' : undefined}
                                        stats={
                                            st.finalText != null
                                                ? [
                                                    ['style', prefs.style],
                                                    ['ton', prefs.tone],
                                                    ['modèle', prefs.model],
                                                    ['langue cible', prefs.targetLang],
                                                    ['chars source', st.sourceChars],
                                                    ['chars reformulés', st.finalText.length],
                                                ]
                                                : undefined
                                        }
                                        downloadFilename={`rephrase-${prefs.style}-${index}`}
                                        hideTabs={isLive ? ['stats', 'json'] : undefined}
                                        defaultView="preview"
                                        extraFooter={
                                            isLive && streaming
                                                ? (
                                                    <span style={{
                                                        display: 'inline-block',
                                                        animation: 'st-breathe 1s ease-in-out infinite',
                                                        color: 'var(--ra-accent)',
                                                        fontSize: 14,
                                                        lineHeight: 1,
                                                    }}>▍</span>
                                                )
                                                : undefined
                                        }
                                    />
                                );
                            })
                        }
                    </div>

                    {error && (
                        <ToolErrorBlock
                            message={error}
                            timestamp={fmtTimestamp()}
                        />
                    )}
                </ToolConsole>

                <ToolMiniRail i18nKey="tools.rephrase" />
            </div>

            <div className="st-opts" data-open={optsOpen}>
                <div
                    className="st-opts-head"
                    onClick={() => setOptsOpen(v => !v)}
                    role="button"
                    tabIndex={0}
                >
                    <span className="st-opts-caret">▸</span>
                    <span>{t('tools.rephrase.options.title', 'options reformulation')}</span>
                    {pills.length > 0 && (
                        <span className="st-opts-summary">
                            <span>· {pills.length} flag{pills.length > 1 ? 's' : ''}</span>
                        </span>
                    )}
                </div>
                <div className="st-opts-body">
                    <FieldSelect<string>
                        label={t('tools.rephrase.options.target', 'langue cible')}
                        value={prefs.targetLang}
                        onChange={(v) => setPrefs(p => ({ ...p, targetLang: v }))}
                        options={TARGET_LANGS.map(l => ({ value: l.code, label: l.label }))}
                    />
                    <FieldSelect<Style>
                        label={t('tools.rephrase.options.style', 'style')}
                        value={prefs.style}
                        onChange={(v) => setPrefs(p => ({ ...p, style: v }))}
                        options={[
                            { value: 'default',  label: 'default' },
                            { value: 'academic', label: 'academic' },
                            { value: 'business', label: 'business' },
                            { value: 'casual',   label: 'casual' },
                            { value: 'simple',   label: 'simple' },
                            { value: 'concise',  label: 'concise' },
                        ]}
                    />
                    <FieldSelect<Tone>
                        label={t('tools.rephrase.options.tone', 'ton')}
                        value={prefs.tone}
                        onChange={(v) => setPrefs(p => ({ ...p, tone: v }))}
                        options={[
                            { value: 'default',      label: 'default' },
                            { value: 'enthusiastic', label: 'enthusiastic' },
                            { value: 'friendly',     label: 'friendly' },
                            { value: 'confident',    label: 'confident' },
                            { value: 'diplomatic',   label: 'diplomatic' },
                        ]}
                    />
                    <FieldSelect<ModelTier>
                        label={t('tools.rephrase.options.model', 'modèle')}
                        value={prefs.model}
                        onChange={(v) => setPrefs(p => ({ ...p, model: v }))}
                        options={[
                            { value: 'ra_rapide',      label: 'Rapide' },
                            { value: 'ra_equilibre',   label: 'Équilibré' },
                            { value: 'ra_profonde',    label: 'Profond' },
                            { value: 'ra_max',         label: 'Max' },
                            { value: 'rootaccess-fast', label: 'rootaccess-fast · pro' },
                        ]}
                    />
                    <FieldTextarea
                        label={t('tools.rephrase.options.context', 'contexte (cadrage)')}
                        value={prefs.context}
                        onChange={(v) => setPrefs(p => ({ ...p, context: v }))}
                        placeholder="ex: e-mail de bienvenue B2B SaaS"
                        rows={2}
                    />
                </div>
            </div>
        </div>
    );
}
