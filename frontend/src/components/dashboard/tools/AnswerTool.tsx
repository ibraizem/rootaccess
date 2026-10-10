import { useEffect, useRef, useState, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Zap, Telescope, Sparkles, Check } from 'lucide-react';
import { api } from '../../../services/api';
import { useToolPrefs } from '../../../hooks/useToolPrefs';
import { useUserPreferences, type AnswerDepth } from '../../../contexts/UserPreferencesContext';
import { ToolHeader } from './tool-terminal/ToolHeader';
import { ToolConsole } from './tool-terminal/ToolConsole';
import { ToolPrompt } from './tool-terminal/ToolPrompt';
import { ToolMiniRail } from './tool-terminal/ToolMiniRail';
import { ColorizedJson } from './tool-terminal/ToolOutputBlock';
import { ResultCard, type ResultFormat } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { AnswerResultBody, type AnswerData } from '../../products/AnswerResultBody';
import {
    FieldInput,
    FieldSelect,
    FieldTextarea,
    FieldToggle,
} from './tool-terminal/ToolTerminal';
import './tool-terminal.css';

type AnswerFormat = 'markdown' | 'html' | 'json';
type SearchType = 'general' | 'news' | 'finance' | 'academic';

type AnswerPrefs = {
    searchType: SearchType;
    location: string;
    language: string;
    recency: string;
    domainFilter: string;
    temperature: string;
    maxTokens: string;
    systemPrompt: string;
    format: AnswerFormat;
    includeCitations: boolean;
    returnSources: boolean;
    streamMode: boolean;
    [k: string]: unknown;
};

const DEFAULT_PREFS: AnswerPrefs = {
    searchType: 'general',
    location: 'us',
    language: 'auto',
    recency: 'any',
    domainFilter: '',
    temperature: '0.7',
    maxTokens: '2000',
    systemPrompt: '',
    format: 'markdown',
    includeCitations: true,
    returnSources: true,
    streamMode: false,
};

interface AnswerSource {
    title: string;
    link: string;
    snippet?: string;
}

interface AnswerResult {
    answer: string;
    sources?: AnswerSource[];
    metadata?: {
        model?: string;
        format?: string;
        search_type?: string;
        sources_count?: number;
        tokens?: number | null;
    };
    latency_ms?: number;
    // Extra SSE event data accumulated during stream (cf. AnswerSseEvent backend)
    subqueries?: string[];
    notes?: Array<{ subquery_idx: number; content: string; source_indices?: number[] }>;
    gap_checks?: Array<{ found_gaps: boolean; follow_ups?: string[] }>;
    methods?: string[];
    enrichment_stats?: { http_count?: number; stealth_count?: number; snippet_count?: number; failed_count?: number; total_ms?: number };
    latency_breakdown?: { planning_ms?: number; search_ms?: number; enrich_ms?: number; rerank_ms?: number; compress_ms?: number; template_ms?: number; generate_ms?: number; total_ms?: number };
    permalink?: string | null;
    rerank?: { kept: number; dropped: number; top_indices: number[] } | null;
    compression?: { count: number; dropped: number; total_chars_before: number; total_chars_after: number } | null;
}

function fmtTimestamp(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

export function AnswerTool() {
    const { t } = useTranslation();
    const { prefs: userPrefs, setAnswerDepth } = useUserPreferences();
    const [prefs, setPrefs] = useToolPrefs<AnswerPrefs>('answer', DEFAULT_PREFS);

    const [commandLine, setCommandLine] = useState('');
    const [result, setResult] = useState<AnswerResult | null>(null);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [doneReceived, setDoneReceived] = useState(false);
    const [optsOpen, setOptsOpen] = useState(false);
    const [llmOnline, setLlmOnline] = useState<boolean | null>(null);
    const [depthOverride, setDepthOverride] = useState<AnswerDepth | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    const effectiveDepth: AnswerDepth = depthOverride ?? userPrefs.answer_depth;

    useEffect(() => {
        api.getModelInfo()
            .then((m: { loaded: boolean }) => setLlmOnline(m.loaded))
            .catch(() => setLlmOnline(false));
        return () => { abortRef.current?.abort(); };
    }, []);

    const handleExecute = async () => {
        if (loading) { abortRef.current?.abort(); return; }
        const query = commandLine.trim().replace(/^answer\s+/, '').trim();
        if (!query) return;

        const parsedMaxTokens = parseInt(prefs.maxTokens, 10);
        const parsedTemperature = parseFloat(prefs.temperature);

        const payload: Record<string, any> = {
            query,
            format: prefs.format,
            search_type: prefs.searchType,
            country: prefs.location,
            language: prefs.language,
            depth: effectiveDepth,
            recency: prefs.recency,
            max_output_tokens: Number.isFinite(parsedMaxTokens) ? parsedMaxTokens : 2000,
            temperature: Number.isFinite(parsedTemperature) ? parsedTemperature : 0.7,
            domain_filter: prefs.domainFilter || undefined,
            system_prompt: prefs.systemPrompt || undefined,
            include_citations: prefs.includeCitations,
            return_sources: prefs.returnSources,
        };

        setRequest({ payload, ts: fmtTimestamp() });
        setError(null);
        setResult(null);
        setLatency(null);
        setDoneReceived(false);
        setLoading(true);
        const start = performance.now();

        try {
            if (prefs.streamMode) {
                // Stream SSE via POST/JSON (Spider Cloud aligned).
                payload.stream = true;
                const token = localStorage.getItem('zl_token') || '';
                const headers: Record<string, string> = {
                    'Accept': 'text/event-stream',
                    'Content-Type': 'application/json',
                };
                if (token) headers.Authorization = `Bearer ${token}`;
                const ac = new AbortController();
                abortRef.current = ac;
                const resp = await fetch('/v1/answer', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(payload),
                    signal: ac.signal,
                });
                if (!resp.ok || !resp.body) {
                    throw new Error(`SSE ${resp.status} ${resp.statusText}`);
                }
                const reader = resp.body.getReader();
                const decoder = new TextDecoder();
                let buf = '';
                let collectedText = '';
                let collectedSources: AnswerSource[] = [];
                const collectedSubqueries: string[] = [];
                const collectedNotes: Array<{ subquery_idx: number; content: string; source_indices?: number[] }> = [];
                const collectedGaps: Array<{ found_gaps: boolean; follow_ups?: string[] }> = [];
                let collectedMethods: string[] = [];
                let collectedStats: any = {};
                let collectedBreakdown: any = {};
                let collectedPermalink: string | null = null;
                let collectedRerank: { kept: number; dropped: number; top_indices: number[] } | null = null;
                let collectedCompression: { count: number; dropped: number; total_chars_before: number; total_chars_after: number } | null = null;

                const emit = () => {
                    setResult({
                        answer: collectedText,
                        sources: collectedSources,
                        subqueries: collectedSubqueries,
                        notes: collectedNotes,
                        gap_checks: collectedGaps,
                        methods: collectedMethods,
                        enrichment_stats: collectedStats,
                        latency_breakdown: collectedBreakdown,
                        permalink: collectedPermalink,
                        rerank: collectedRerank,
                        compression: collectedCompression,
                    });
                    // Latence provisoire live : pas plus de null avant `done`.
                    setLatency(Math.round(performance.now() - start));
                };

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buf += decoder.decode(value, { stream: true });
                    const events = buf.split('\n\n');
                    buf = events.pop() || '';
                    for (const ev of events) {
                        const evt = ev.match(/^event: (\w+)$/m)?.[1];
                        const dataLine = ev.match(/^data: (.+)$/m)?.[1];
                        if (!dataLine) continue;
                        try {
                            const parsed = JSON.parse(dataLine);
                            const pl = parsed.data || parsed;
                            if (evt === 'sources' && pl.sources) {
                                collectedSources = pl.sources;
                                emit();
                            } else if (evt === 'subquery' && pl.query) {
                                collectedSubqueries[pl.idx ?? collectedSubqueries.length] = pl.query;
                                emit();
                            } else if (evt === 'sources_enriched' || evt === 'sourcesenriched') {
                                if (pl.stats) collectedStats = pl.stats;
                                if (pl.methods) collectedMethods = pl.methods;
                                emit();
                            } else if (evt === 'note' && pl.content) {
                                collectedNotes.push({
                                    subquery_idx: pl.subquery_idx ?? 0,
                                    content: pl.content,
                                    source_indices: pl.source_indices,
                                });
                                emit();
                            } else if (evt === 'gap_check' || evt === 'gapcheck') {
                                collectedGaps.push({
                                    found_gaps: !!pl.found_gaps,
                                    follow_ups: pl.follow_ups,
                                });
                                emit();
                            } else if (evt === 'reranked' && pl) {
                                collectedRerank = {
                                    kept: pl.kept ?? 0,
                                    dropped: pl.dropped ?? 0,
                                    top_indices: Array.isArray(pl.top_indices) ? pl.top_indices : [],
                                };
                                emit();
                            } else if (evt === 'compressed' && pl) {
                                collectedCompression = {
                                    count: pl.count ?? 0,
                                    dropped: pl.dropped ?? 0,
                                    total_chars_before: pl.total_chars_before ?? 0,
                                    total_chars_after: pl.total_chars_after ?? 0,
                                };
                                emit();
                            } else if (evt === 'answer_start') {
                                // Signal backend : tout ce qui a été streamé avant
                                // était du scratchpad. La vraie réponse commence ici.
                                collectedText = '';
                                emit();
                            } else if (evt === 'chunk' && pl.text) {
                                collectedText += pl.text;
                                emit();
                            } else if (evt === 'done') {
                                if (pl.latency_breakdown) collectedBreakdown = pl.latency_breakdown;
                                if (pl.permalink) collectedPermalink = pl.permalink;
                                setDoneReceived(true);
                                emit();
                            } else if (evt === 'error') {
                                setError(pl.message || 'streaming error');
                            }
                        } catch { /* ignore */ }
                    }
                }
                setLatency(Math.round(performance.now() - start));
            } else {
                const data = await api.answer(payload) as AnswerResult;
                setResult(data);
                setLatency(Math.round(performance.now() - start));
                setDoneReceived(true);
            }
        } catch (err: any) {
            if (err?.name !== 'AbortError') {
                setError(err?.message ?? 'execution failed');
            }
            setLatency(Math.round(performance.now() - start));
        } finally {
            setLoading(false);
            abortRef.current = null;
        }
    };

    const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
    pills.push({ label: effectiveDepth, tone: effectiveDepth === 'deep' ? 'saffron' : 'lime' });
    if (prefs.searchType !== 'general') pills.push({ label: prefs.searchType });
    if (prefs.format !== 'markdown') pills.push({ label: prefs.format });
    if (prefs.streamMode) pills.push({ label: 'stream' });
    if (prefs.recency !== 'any') pills.push({ label: prefs.recency });

    const llmDot = llmOnline === null ? 'var(--ra-fg-3)' : llmOnline ? 'var(--ra-accent)' : 'var(--ra-error)';

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="answer"
                i18nKey="tools.answer"
                meta={{ price: '0.0035€', p50: 1200, p99: 6500, sla: 99.5, rate: 30 }}
            />

            <div className="st-grid">
                <ToolConsole
                    command="answer"
                    latency={latency}
                    loading={loading}
                    footer={
                        <ToolPrompt
                            i18nKey="tools.answer"
                            cwdPath="answer"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={false}
                            pills={pills}
                        />
                    }
                >
                    {!request && !error && !result && (
                        <div className="st-console-empty">
                            <pre className="st-ascii">{`
   ╭──────────────────────────────╮
   │   /v1/answer  ▸  prêt        │
   │   pose ta question puis ↵    │
   ╰──────────────────────────────╯
`}</pre>
                            <div className="st-ready">
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ width: 6, height: 6, background: llmDot }} />
                                    LLM {llmOnline === null ? '…' : llmOnline ? 'online' : 'offline'}
                                </span>
                                <span style={{ margin: '0 8px', color: 'var(--ra-fg-3)' }}>·</span>
                                {t('tools.answer.output.ready', 'pose une question puis Entrée')}
                            </div>
                        </div>
                    )}

                    {request && (
                        <pre className="st-block st-block-req">
                            <span className="st-com">// requête</span>{'\n'}
                            <span className="st-box">{'┌─ POST /v1/answer ────────────────────── '}</span>
                            <span className="st-warn">{request.ts}</span>
                            <span className="st-box">{' ─┐'}</span>{'\n'}
                            {JSON.stringify(request.payload, null, 2).split('\n').map((line, i) => (
                                <Fragment key={i}>
                                    <span className="st-box">│ </span>
                                    <ColorizedJson value={line} />
                                    {'\n'}
                                </Fragment>
                            ))}
                            <span className="st-box">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}

                    {result && (latency != null || loading) && (
                        <>
                            <InlineResponseHeader
                                latencyMs={latency ?? 0}
                                cost={effectiveDepth === 'deep' ? '0.0045€' : '0.0035€'}
                                extraLabel={[
                                    effectiveDepth,
                                    result.metadata?.tokens ? `${result.metadata.tokens} tokens` : null,
                                    result.sources ? `${result.sources.length} sources` : null,
                                    loading && !doneReceived ? t('tools.answer.output.streaming', 'streaming…') : null,
                                ].filter(Boolean).join(' · ')}
                            />
                            {loading && !result.answer && (
                                <div
                                    className="ra-mono"
                                    style={{
                                        padding: '8px 12px',
                                        color: 'var(--ra-fg-3)',
                                        fontSize: 11,
                                        fontStyle: 'italic',
                                        animation: 'st-breathe 1.4s ease-in-out infinite',
                                    }}
                                >
                                    {t('tools.answer.output.streaming', 'streaming…')}
                                    <span className="st-cursor" />
                                </div>
                            )}
                            <ResultCard
                                title={`Réponse — ${effectiveDepth}`}
                                contextLine={result.metadata?.model ? `modèle ${result.metadata.model}` : undefined}
                                content={
                                    loading && !doneReceived && result.answer
                                        ? `${result.answer}▍`
                                        : (result.answer || '')
                                }
                                format={prefs.format as ResultFormat}
                                rawData={result}
                                stats={[
                                    ['profondeur', effectiveDepth],
                                    ['format', prefs.format],
                                    ['type recherche', prefs.searchType],
                                    ['sources', result.sources?.length ?? 0],
                                    ['sub-queries', result.subqueries?.length ?? 0],
                                    ['notes', result.notes?.length ?? 0],
                                    ['gap-check rounds', result.gap_checks?.length ?? 0],
                                    ['tokens', result.metadata?.tokens ?? '—'],
                                    ['latence', latency != null ? `${latency} ms` : '…'],
                                    ['permalink', result.permalink ?? '—'],
                                ]}
                                downloadFilename={`answer-${(commandLine.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)) || 'result'}`}
                                extraFooter={
                                    <AnswerResultBody data={{
                                        sources: result.sources as AnswerData['sources'],
                                        methods: result.methods,
                                        enrichment_stats: result.enrichment_stats,
                                        subqueries: result.subqueries,
                                        notes: result.notes,
                                        gap_checks: result.gap_checks,
                                        latency_breakdown: result.latency_breakdown,
                                        latency_ms: latency ?? undefined,
                                        permalink: result.permalink,
                                        depth: effectiveDepth,
                                        model: result.metadata?.model,
                                        rerank: result.rerank,
                                        compression: result.compression,
                                    }} />
                                }
                            />
                        </>
                    )}

                    {error && (
                        <pre className="st-block st-block-err">
                            <span className="st-com">// erreur</span>{'\n'}
                            <span className="st-err">{'┌─ échec d\'exécution '}</span>
                            <span className="st-err">{'─'.repeat(58)}</span>
                            <span className="st-err">{'┐'}</span>{'\n'}
                            <span className="st-err">│ </span>
                            <span className="st-fg-ink">{error}</span>{'\n'}
                            <span className="st-err">{'└' + '─'.repeat(78) + '┘'}</span>
                        </pre>
                    )}
                </ToolConsole>

                <ToolMiniRail i18nKey="tools.answer" />
            </div>

            <div className="st-opts" data-open={optsOpen}>
                <div className="st-opts-head" onClick={() => setOptsOpen(v => !v)} role="button" tabIndex={0}>
                    <span className="st-opts-caret">▸</span>
                    <span>{t('tools.answer.options.title', 'options souris')}</span>
                </div>
                <div className="st-opts-body">
                    {/* Depth picker — override per-request + bouton save default */}
                    <DepthPicker
                        value={effectiveDepth}
                        userPref={userPrefs.answer_depth}
                        isOverride={depthOverride !== null}
                        onPick={(d) => setDepthOverride(d === userPrefs.answer_depth ? null : d)}
                        onSavePref={async (d) => { await setAnswerDepth(d); setDepthOverride(null); }}
                        t={t}
                    />

                    <FieldSelect<SearchType>
                        label={t('tools.answer.options.search_type', 'type de recherche')}
                        value={prefs.searchType}
                        onChange={(v) => setPrefs(p => ({ ...p, searchType: v }))}
                        options={[
                            { value: 'general', label: 'general' },
                            { value: 'news', label: 'news' },
                            { value: 'finance', label: 'finance' },
                            { value: 'academic', label: 'academic' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.answer.options.recency', 'fraîcheur')}
                        value={prefs.recency}
                        onChange={(v) => setPrefs(p => ({ ...p, recency: v }))}
                        options={[
                            { value: 'any', label: 'toute période' },
                            { value: 'hour', label: 'dernière heure' },
                            { value: 'day', label: 'dernier jour' },
                            { value: 'week', label: 'dernière semaine' },
                            { value: 'month', label: 'dernier mois' },
                            { value: 'year', label: 'dernière année' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.answer.options.location', 'pays')}
                        value={prefs.location}
                        onChange={(v) => setPrefs(p => ({ ...p, location: v }))}
                        options={[
                            { value: 'us', label: 'us · États-Unis' },
                            { value: 'fr', label: 'fr · France' },
                            { value: 'gb', label: 'gb · Royaume-Uni' },
                            { value: 'de', label: 'de · Allemagne' },
                            { value: 'es', label: 'es · Espagne' },
                            { value: 'ca', label: 'ca · Canada' },
                            { value: 'jp', label: 'jp · Japon' },
                            { value: 'br', label: 'br · Brésil' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.answer.options.language', 'langue')}
                        value={prefs.language}
                        onChange={(v) => setPrefs(p => ({ ...p, language: v }))}
                        options={[
                            { value: 'auto', label: 'auto' },
                            { value: 'en', label: 'English' },
                            { value: 'fr', label: 'Français' },
                            { value: 'de', label: 'Deutsch' },
                            { value: 'es', label: 'Español' },
                            { value: 'it', label: 'Italiano' },
                        ]}
                    />
                    <FieldSelect<AnswerFormat>
                        label={t('tools.answer.options.format', 'format de sortie')}
                        value={prefs.format}
                        onChange={(v) => setPrefs(p => ({ ...p, format: v }))}
                        options={[
                            { value: 'markdown', label: 'markdown' },
                            { value: 'html', label: 'html' },
                            { value: 'json', label: 'json' },
                        ]}
                    />
                    <FieldInput
                        label={t('tools.answer.options.max_tokens', 'max tokens')}
                        value={prefs.maxTokens}
                        onChange={(v) => setPrefs(p => ({ ...p, maxTokens: v }))}
                        type="number"
                    />
                    <FieldInput
                        label={t('tools.answer.options.temperature', 'temperature')}
                        value={prefs.temperature}
                        onChange={(v) => setPrefs(p => ({ ...p, temperature: v }))}
                        type="number"
                        placeholder="0.7"
                    />
                    <FieldInput
                        label={t('tools.answer.options.domain_filter', 'filtre domaines')}
                        value={prefs.domainFilter}
                        onChange={(v) => setPrefs(p => ({ ...p, domainFilter: v }))}
                        placeholder="example.com, -excluded.com"
                    />
                    <FieldTextarea
                        label={t('tools.answer.options.system_prompt', 'system prompt')}
                        value={prefs.systemPrompt}
                        onChange={(v) => setPrefs(p => ({ ...p, systemPrompt: v }))}
                        placeholder="contexte additionnel envoyé au modèle…"
                        rows={3}
                    />
                    <FieldToggle
                        label={t('tools.answer.options.citations', 'inclure citations')}
                        sub={t('tools.answer.options.citations_sub', 'numérote les sources dans la réponse [1] [2]…')}
                        on={prefs.includeCitations}
                        onToggle={() => setPrefs(p => ({ ...p, includeCitations: !p.includeCitations }))}
                    />
                    <FieldToggle
                        label={t('tools.answer.options.sources', 'retourner sources')}
                        sub={t('tools.answer.options.sources_sub', 'liste cliquable des sources sous la réponse')}
                        on={prefs.returnSources}
                        onToggle={() => setPrefs(p => ({ ...p, returnSources: !p.returnSources }))}
                    />
                    <FieldToggle
                        label={t('tools.answer.options.stream', 'streaming SSE')}
                        sub={t('tools.answer.options.stream_sub', 'la réponse est affichée au fur et à mesure')}
                        on={prefs.streamMode}
                        onToggle={() => setPrefs(p => ({ ...p, streamMode: !p.streamMode }))}
                    />
                </div>
            </div>
        </div>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Sub-components
   ──────────────────────────────────────────────────────────────────────────── */

/* SourcesList retirée : remplacée par <AnswerResultBody> qui rend les sources
 * enrichies avec methods (http/stealth/snippet/failed) + permalinks + dates. */

/* DepthPicker repris de l'ancien AnswerTool — override per-request + save default
   qui PATCH /v1/user/preferences. */
interface DepthPickerProps {
    value: AnswerDepth;
    userPref: AnswerDepth;
    isOverride: boolean;
    onPick: (d: AnswerDepth) => void;
    onSavePref: (d: AnswerDepth) => Promise<void>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    t: any;
}
function DepthPicker({ value, userPref, isOverride, onPick, onSavePref, t }: DepthPickerProps) {
    const [saving, setSaving] = useState(false);

    const OPTIONS: ReadonlyArray<{ value: AnswerDepth; label: string; latency: string; Icon: typeof Zap }> = [
        { value: 'fast',     label: t('tools.answer.depth.fast', 'Rapide'),     latency: '~1,5–2 s', Icon: Zap },
        { value: 'balanced', label: t('tools.answer.depth.balanced', 'Équilibré'), latency: '~2–3 s',   Icon: Sparkles },
        { value: 'deep',     label: t('tools.answer.depth.deep', 'Profonde'),   latency: '~15–25 s', Icon: Telescope },
    ];

    const handleSaveDefault = async () => {
        setSaving(true);
        try { await onSavePref(value); } finally { setSaving(false); }
    };

    return (
        <div className="st-field" style={{ gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <label style={{ margin: 0 }}>
                    {t('tools.answer.depth.label', 'Profondeur de recherche')}
                </label>
                {isOverride && (
                    <button
                        type="button"
                        onClick={handleSaveDefault}
                        disabled={saving}
                        className="ra-mono"
                        style={{
                            fontSize: 10,
                            background: 'transparent',
                            border: '1px solid var(--ra-border)',
                            color: 'var(--ra-fg-2)',
                            padding: '2px 6px',
                            borderRadius: 4,
                            cursor: saving ? 'wait' : 'pointer',
                        }}
                        title={t('tools.answer.depth.save_as_default', 'Enregistrer comme valeur par défaut dans Settings')}
                    >
                        {saving ? '...' : t('tools.answer.depth.save_default_short', 'set default')}
                    </button>
                )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {OPTIONS.map(({ value: v, label, latency, Icon }) => {
                    const active = v === value;
                    const isUserPref = v === userPref;
                    return (
                        <button
                            key={v}
                            type="button"
                            onClick={() => onPick(v)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '7px 10px',
                                border: active ? '1px solid var(--ra-accent)' : '1px solid var(--ra-border)',
                                background: active ? 'rgba(132,204,22,.10)' : 'transparent',
                                borderRadius: 6,
                                cursor: 'pointer',
                                color: 'var(--ra-fg-1)',
                                textAlign: 'left',
                                minWidth: 0,
                            }}
                        >
                            <Icon size={12} style={{ flexShrink: 0, color: active ? 'var(--ra-accent)' : 'var(--ra-fg-3)' }} />
                            <span style={{ fontSize: 12, fontWeight: 600, flexShrink: 0 }}>{label}</span>
                            <span style={{ fontSize: 10, color: 'var(--ra-fg-3)', fontFamily: 'var(--ra-font-mono, monospace)', marginLeft: 6, whiteSpace: 'nowrap' }}>
                                {latency}
                            </span>
                            {isUserPref && (
                                <span style={{ marginLeft: 'auto', fontSize: 9, color: 'var(--ra-fg-3)', textTransform: 'uppercase', letterSpacing: 0.5, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                    <Check size={9} /> pref
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
            <p style={{ fontSize: 10, color: 'var(--ra-fg-3)', margin: '6px 0 0', lineHeight: 1.4 }}>
                {isOverride
                    ? t('tools.answer.depth.override_note', 'Override pour cette requête uniquement. Le défaut user est : ') + userPref
                    : t('tools.answer.depth.user_pref_note', 'Lu depuis vos préférences Settings. Modifiable pour cette requête.')}
            </p>
        </div>
    );
}
