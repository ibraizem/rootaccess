/**
 * Playgrounds pré-configurés pour les pages /product/*.
 *
 * Chaque composant wrappe `<ProductPlayground>` avec sa config spécifique
 * (endpoint /public/<api>, prefs, parseInput, buildPayload, renderResult).
 * Permet à chaque page product de juste importer + insérer sans dupliquer
 * la logique d'API.
 *
 * Tous appellent un endpoint `/public/<api>` (auth-less, rate-limit IP, body
 * 64KB), cf. crates/neuro-api/src/router.rs.
 *
 * Exception : RephrasePlayground utilise api.rephraseStream (/v1/rephrase/stream)
 * pour le streaming live. Les visiteurs non-authentifiés obtiendront un 401
 * géré proprement via onError — même comportement qu'un appel direct à /v1/*.
 */

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { ToolHeader } from '../dashboard/tools/tool-terminal/ToolHeader';
import { ToolConsole } from '../dashboard/tools/tool-terminal/ToolConsole';
import { ToolPrompt } from '../dashboard/tools/tool-terminal/ToolPrompt';
import {
    ToolRequestBlock,
    ToolErrorBlock,
    ToolReadyBlock,
} from '../dashboard/tools/tool-terminal/ToolOutputBlock';
import { ProductPlayground } from './ProductPlayground';
import { FieldInput, FieldSelect, FieldTextarea, FieldToggle } from '../dashboard/tools/tool-terminal/ToolTerminal';
import { ResultCard, type ResultFormat } from '../dashboard/tools/tool-terminal/ResultCard';
import { InlineResponseHeader } from '../dashboard/tools/tool-terminal/InlineResponseHeader';
import { BrandResultBody, brandExportMarkdown, resolveLogoUrl, type BrandData } from './BrandResultBody';
import { ScrapeResultBody, type ScrapeData } from './ScrapeResultBody';
import { CrawlResultBody, crawlExportMarkdown, type CrawlData } from './CrawlResultBody';
import { MapResultBody, mapExportMarkdown, type MapData } from './MapResultBody';
import { SearchResultBody, searchExportMarkdown, type SearchData } from './SearchResultBody';
import {
    EmbedResultBody,
    RouteResultBody,
    DiffResultBody,
    BatchResultBody,
    DocumentsResultBody,
    TranscriptResultBody,
    MapsResultBody,
} from './MoreResultBodies';
import { AnswerResultBody, type AnswerData } from './AnswerResultBody';

const PUBLIC_LIMITS = 'démo · 10 req/min/IP · body 64KB';

/* ─── ScrapePlayground ─────────────────────────────────────────────────── */

type ScrapePrefs = {
    format: 'markdown' | 'html' | 'json';
    stealth: boolean;
    [k: string]: unknown;
};

export function ScrapePlayground() {
    return (
        <ProductPlayground<ScrapePrefs, any>
            command="scrape"
            endpoint="/public/scrape"
            cwdPath="scrape"
            i18nKey="products.scraper.playground"
            pricing={{ price: '0.0005€/page', p50: 320, p99: 1800, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{ format: 'markdown', stealth: false }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^scrape\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url, p) => ({
                url,
                format: p.format,
                ...(p.stealth ? { stealth: true } : {}),
            })}
            derivePills={(p) => {
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [{ label: p.format }];
                if (p.stealth) pills.push({ label: 'stealth', tone: 'saffron' });
                return pills;
            }}
            deriveFooter={(d) => d?.tier_used ? `tier ${d.tier_used}` : undefined}
            renderResultInline={(data: any, latencyMs) => {
                const d = data as ScrapeData;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0005€/page"
                            extraLabel={[
                                d.tier_used ? `tier ${d.tier_used}` : null,
                                (d.content ?? '').length ? `${(d.content ?? '').length.toLocaleString('fr-FR')} chars` : null,
                            ].filter(Boolean).join(' · ')}
                        />
                        <ResultCard
                            title={d.title || d.url || 'sans titre'}
                            contextLine={d.url}
                            content={d.content ?? ''}
                            format={(d.metadata?.content_type as ResultFormat) || (d.format as ResultFormat) || 'markdown'}
                            rawData={d}
                            stats={[
                                ['URL finale', d.url ?? '—'],
                                ['titre', d.title ?? '—'],
                                ['chars', (d.content ?? '').length.toLocaleString('fr-FR')],
                                ['tokens', d.metadata?.token_count ?? '—'],
                                ['tier', d.tier_used ?? '—'],
                                ['JSON-LD', d.structured?.json_ld?.length ?? 0],
                                ['Open Graph', Object.keys(d.structured?.open_graph ?? {}).length],
                                ['Twitter Card', Object.keys(d.structured?.twitter ?? {}).length],
                                ['meta tags', Object.keys(d.structured?.meta ?? {}).length],
                                ['latence backend', `${d.metadata?.latency_ms ?? d.elapsed_ms ?? 0} ms`],
                            ]}
                            downloadFilename={(d.title || d.url || 'scrape').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}
                            extraFooter={<ScrapeResultBody data={d} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <>
                    <FieldSelect<'markdown' | 'html' | 'json'>
                        label="format"
                        value={p.format}
                        onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                        options={[
                            { value: 'markdown', label: 'markdown' },
                            { value: 'html', label: 'html (brut)' },
                            { value: 'json', label: 'json structuré' },
                        ]}
                    />
                    <FieldToggle
                        label="stealth (V8 fallback)"
                        sub="force le tier 2 navigation JS si tier 1 HTTP rate trop court"
                        on={p.stealth}
                        onToggle={() => setP(prev => ({ ...prev, stealth: !prev.stealth }))}
                    />
                </>
            )}
        />
    );
}

/* ─── CrawlPlayground ──────────────────────────────────────────────────── */

type CrawlPrefs = {
    maxPages: string;
    sameDomain: boolean;
    [k: string]: unknown;
};

export function CrawlPlayground() {
    return (
        <ProductPlayground<CrawlPrefs, any>
            command="crawl"
            endpoint="/public/crawl"
            cwdPath="crawl"
            i18nKey="products.crawler.playground"
            pricing={{ price: '0.0005€/page', p50: 1100, p99: 6500, sla: 99.5 }}
            publicLimitsLabel={`${PUBLIC_LIMITS} · max_pages plafonné à 10`}
            defaultPrefs={{ maxPages: '5', sameDomain: true }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^crawl\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url, p) => ({
                url,
                max_pages: Math.min(parseInt(p.maxPages, 10) || 5, 10),
                same_domain: p.sameDomain,
            })}
            derivePills={(p) => [
                { label: `${p.maxPages} pages` },
                ...(p.sameDomain ? [{ label: 'same-domain' as const }] : []),
            ]}
            deriveFooter={(d) => {
                const n = d?.pages?.length ?? 0;
                return n ? `${n} pages crawled` : undefined;
            }}
            renderResultInline={(data: any, latencyMs) => {
                const d = data as CrawlData;
                const pages = d.pages ?? [];
                const total = pages.length;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost={`0.0005€ × ${total}`}
                            extraLabel={`${total} page${total > 1 ? 's' : ''}`}
                        />
                        <ResultCard
                            title={`Crawl results · ${total} pages`}
                            contextLine={d.root_url ?? pages[0]?.url}
                            content={crawlExportMarkdown(d)}
                            format="markdown"
                            rawData={d}
                            stats={[
                                ['pages', total],
                                ['total chars', pages.reduce((s, p) => s + ((p.content ?? p.markdown ?? '').length), 0).toLocaleString('fr-FR')],
                                ['total liens', pages.reduce((s, p) => s + (p.links_found ?? 0), 0).toLocaleString('fr-FR')],
                                ['erreurs', (d.errors ?? []).length],
                                ['latence', d.done?.latency_ms != null ? `${(d.done.latency_ms / 1000).toFixed(2)} s` : '—'],
                            ]}
                            downloadFilename={`crawl-${(d.root_url ?? 'result').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<CrawlResultBody data={d} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <>
                    <FieldInput
                        label="max_pages (≤ 10 en démo)"
                        value={p.maxPages}
                        onChange={(v) => setP(prev => ({ ...prev, maxPages: v }))}
                        type="number"
                        placeholder="5"
                    />
                    <FieldToggle
                        label="same_domain only"
                        sub="restreint le crawl au domaine de l'URL racine"
                        on={p.sameDomain}
                        onToggle={() => setP(prev => ({ ...prev, sameDomain: !prev.sameDomain }))}
                    />
                </>
            )}
        />
    );
}

/* ─── MapPlayground (sitemap) ──────────────────────────────────────────── */

type MapPrefs = { [k: string]: unknown };

export function MapPlayground() {
    return (
        <ProductPlayground<MapPrefs, any>
            command="map"
            endpoint="/public/map"
            cwdPath="map"
            i18nKey="products.map.playground"
            pricing={{ price: '0.001€/site', p50: 480, p99: 3200, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{}}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^map\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url) => ({ domain_url: url })}
            deriveFooter={(d) => {
                const n = d?.urls?.length ?? d?.links?.length ?? 0;
                return n ? `${n} URLs découvertes` : undefined;
            }}
            renderResultInline={(data: any, latencyMs) => {
                const d = data as MapData;
                const urls = d.urls ?? (d.links as any) ?? [];
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.001€/site"
                            extraLabel={`${urls.length} URLs · source ${d.source ?? '—'}`}
                        />
                        <ResultCard
                            title={`${urls.length} URLs trouvées`}
                            contextLine={d.domain_url}
                            content={mapExportMarkdown(d)}
                            format="markdown"
                            rawData={d}
                            stats={[
                                ['domaine', d.domain_url ?? '—'],
                                ['URLs', urls.length],
                                ['source', d.source ?? '—'],
                            ]}
                            downloadFilename={`sitemap-${(d.domain_url ?? 'site').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<MapResultBody data={d} />}
                        />
                    </div>
                );
            }}
        />
    );
}

/* ─── TranscriptPlayground (YouTube) ───────────────────────────────────── */

type TranscriptPrefs = { lang: string; [k: string]: unknown };

export function TranscriptPlayground() {
    return (
        <ProductPlayground<TranscriptPrefs, any>
            command="transcript"
            endpoint="/public/transcript"
            cwdPath="transcript"
            i18nKey="products.youtube.playground"
            pricing={{ price: '0.0015€/vidéo', p50: 980, p99: 3200, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{ lang: '' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^transcript\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url, p) => ({ video_url: url, ...(p.lang ? { lang: p.lang } : {}) })}
            derivePills={(p) => p.lang ? [{ label: p.lang }] : []}
            deriveFooter={(d) => {
                const n = d?.transcript?.length;
                return n ? `${n} segments` : undefined;
            }}
            renderResultInline={(data: any, latencyMs) => {
                const segments = (data.transcript ?? []) as Array<{ start: number; text: string }>;
                const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(Math.floor(s % 60)).toString().padStart(2, '0')}`;
                const content = segments.map(s => `[${fmtTime(s.start)}] ${s.text}`).join('\n');
                const lastStart = segments.length > 0 ? segments[segments.length - 1].start : 0;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0015€/vidéo"
                            extraLabel={`${segments.length} segments · ${fmtTime(lastStart)}`}
                        />
                        <ResultCard
                            title={data.title || 'vidéo sans titre'}
                            contextLine={`id ${data.video_id ?? '—'}${data.lang ? ` · ${data.lang}` : ''}`}
                            content={content}
                            format="text"
                            rawData={data}
                            stats={[
                                ['segments', segments.length],
                                ['durée totale', fmtTime(lastStart)],
                                ['langue', data.lang ?? data.detected_lang ?? '—'],
                            ]}
                            downloadFilename={`transcript-${(data.title || data.video_id || 'video').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<TranscriptResultBody data={data} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <FieldSelect<string>
                    label="langue sous-titres"
                    value={p.lang}
                    onChange={(v) => setP(prev => ({ ...prev, lang: v }))}
                    options={[
                        { value: '', label: 'auto' },
                        { value: 'en', label: 'en · English' },
                        { value: 'fr', label: 'fr · Français' },
                        { value: 'es', label: 'es · Español' },
                        { value: 'de', label: 'de · Deutsch' },
                        { value: 'ja', label: 'ja · 日本語' },
                    ]}
                />
            )}
        />
    );
}

/* ─── TranslatePlayground (page /product/translate) ────────────────────── */
/*
 * Composant standalone — n'utilise pas <ProductPlayground> car il a besoin
 * du streaming SSE via api.translateStream (POST /v1/translate/stream).
 * Calqué sur TranslateTool.tsx (dashboard) mais adapté au contexte public :
 * pas de useToolPrefs, footer CTA signup, options prefs locales (state React).
 *
 * Auth : api.translateStream ajoute le token Bearer si présent (getHeaders()).
 * Visiteurs non-authentifiés reçoivent HTTP 401, géré via onError → ToolErrorBlock.
 */

type TranslatePlaygroundFormality = 'default' | 'more' | 'less';
type TranslatePlaygroundModel = 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';

type TranslatePlaygroundPrefs = {
    targetLang: string;
    sourceLang: string;
    formality: TranslatePlaygroundFormality;
    model: TranslatePlaygroundModel;
};

const TRANSLATE_PG_DEFAULT_PREFS: TranslatePlaygroundPrefs = {
    targetLang: 'EN-US',
    sourceLang: 'auto',
    formality: 'default',
    model: 'ra_rapide',
};

const TRANSLATE_PG_LANGS: { code: string; label: string }[] = [
    { code: 'EN-US',   label: 'English (US)' },
    { code: 'EN-GB',   label: 'English (UK)' },
    { code: 'FR',      label: 'Français' },
    { code: 'DE',      label: 'Deutsch' },
    { code: 'ES',      label: 'Español' },
    { code: 'IT',      label: 'Italiano' },
    { code: 'PT-BR',   label: 'Português (BR)' },
    { code: 'NL',      label: 'Nederlands' },
    { code: 'PL',      label: 'Polski' },
    { code: 'JA',      label: '日本語' },
    { code: 'ZH-HANS', label: '中文 (简)' },
    { code: 'AR',      label: 'العربية' },
    { code: 'RU',      label: 'Русский' },
];

type TranslateItemLiveState = {
    sourceChars: number;
    liveText: string;
    finalText: string | null;
    error: string | null;
};

function fmtTsTrans(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

export function TranslatePlayground() {
    const { t } = useTranslation();

    const [prefs, setPrefs] = useState<TranslatePlaygroundPrefs>(TRANSLATE_PG_DEFAULT_PREFS);
    const [commandLine, setCommandLine] = useState('');
    const [items, setItems] = useState<Map<number, TranslateItemLiveState>>(new Map());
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
            setStreaming(false);
            return;
        }

        const raw = commandLine.trim().replace(/^translate\s+/, '');
        if (!raw) return;

        const payload: Record<string, unknown> = {
            text: raw,
            target_lang: prefs.targetLang,
            source_lang: prefs.sourceLang || 'auto',
            formality: prefs.formality,
            model: prefs.model,
        };

        setItems(new Map());
        setDone(null);
        setError(null);
        setLatency(null);
        setRequest({ payload, ts: fmtTsTrans() });
        setStreaming(true);

        const start = performance.now();
        const ac = new AbortController();
        abortRef.current = ac;

        try {
            await api.translateStream(
                {
                    text: raw,
                    target_lang: prefs.targetLang,
                    source_lang: prefs.sourceLang || 'auto',
                    formality: prefs.formality,
                    model: prefs.model,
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
                setError(e.message || t('tools.translate.error_failed', 'traduction échouée'));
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
    pills.push({ label: `→ ${prefs.targetLang}` });
    if (prefs.formality !== 'default') pills.push({ label: prefs.formality });
    if (prefs.model !== 'ra_rapide')  pills.push({ label: prefs.model });

    const hasResults = items.size > 0;

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="translate"
                i18nKey="products.translate.playground"
                meta={{ price: '0.005€/1k chars', p50: 280, p99: 950, sla: 99.5 }}
            />

            <div className="st-grid" style={{ gridTemplateColumns: '1fr' }}>
                <ToolConsole
                    command="translate"
                    latency={latency}
                    loading={streaming}
                    footer={
                        <ToolPrompt
                            i18nKey="products.translate.playground"
                            cwdPath="translate"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={false}
                            user="visitor"
                            pills={pills}
                        />
                    }
                >
                    {!request && !error && !hasResults && (
                        <ToolReadyBlock command="translate" />
                    )}

                    {request && (
                        <ToolRequestBlock
                            endpoint="/v1/translate/stream"
                            timestamp={request.ts}
                            payload={request.payload}
                        />
                    )}

                    {/* Streaming progress bar */}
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
                                <span>{t('tools.translate.streaming', 'traduction en cours…')}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <span>{items.size} item{items.size > 1 ? 's' : ''}</span>
                                {done && (
                                    <>
                                        <span>{done.totalChars.toLocaleString('fr-FR')} chars</span>
                                        <span style={{ color: 'var(--ra-warn)' }}>{done.cost.toFixed(5)}€</span>
                                        {done.cached && (
                                            <span style={{ color: 'var(--ra-accent)', fontWeight: 600 }}>
                                                {t('tools.translate.cached_instant', 'cached')}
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
                                        <X size={11} /> {t('tools.translate.stop', 'stop')}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Result cards */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {Array.from(items.entries())
                            .sort(([a], [b]) => a - b)
                            .map(([index, st]) => {
                                const isLive = st.finalText === null && !st.error;
                                const displayContent = st.error
                                    ? `[erreur] ${st.error}`
                                    : (st.finalText ?? st.liveText);
                                return (
                                    <ResultCard
                                        key={index}
                                        index={items.size > 1 ? index + 1 : undefined}
                                        title={`→ ${prefs.targetLang}`}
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
                                                    ['cible', prefs.targetLang],
                                                    ['modèle', prefs.model],
                                                    ['formalité', prefs.formality],
                                                    ['chars source', st.sourceChars],
                                                    ['chars traduits', st.finalText.length],
                                                ]
                                                : undefined
                                        }
                                        downloadFilename={`translate-${prefs.targetLang}-${index}`}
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
                            timestamp={fmtTsTrans()}
                        />
                    )}
                </ToolConsole>
            </div>

            {/* Options panel */}
            <div className="st-opts" data-open={optsOpen}>
                <div
                    className="st-opts-head"
                    onClick={() => setOptsOpen(v => !v)}
                    role="button"
                    tabIndex={0}
                >
                    <span className="st-opts-caret">▸</span>
                    <span>{t('products.translate.playground.options.title', 'options démo')}</span>
                    {pills.length > 0 && (
                        <span className="st-opts-summary">
                            <span>· {pills.length} flag{pills.length > 1 ? 's' : ''}</span>
                        </span>
                    )}
                </div>
                <div className="st-opts-body">
                    <FieldSelect<string>
                        label="source_lang"
                        value={prefs.sourceLang}
                        onChange={(v) => setPrefs(p => ({ ...p, sourceLang: v }))}
                        options={[
                            { value: 'auto', label: 'auto (détection)' },
                            ...TRANSLATE_PG_LANGS.map(l => ({ value: l.code, label: `${l.code} · ${l.label}` })),
                        ]}
                    />
                    <FieldSelect<string>
                        label="target_lang"
                        value={prefs.targetLang}
                        onChange={(v) => setPrefs(p => ({ ...p, targetLang: v }))}
                        options={TRANSLATE_PG_LANGS.map(l => ({ value: l.code, label: `${l.code} · ${l.label}` }))}
                    />
                    <FieldSelect<TranslatePlaygroundFormality>
                        label="formality"
                        value={prefs.formality}
                        onChange={(v) => setPrefs(p => ({ ...p, formality: v }))}
                        options={[
                            { value: 'default', label: 'default' },
                            { value: 'more',    label: 'more (vous, Sie)' },
                            { value: 'less',    label: 'less (tu, du)' },
                        ]}
                    />
                    <FieldSelect<TranslatePlaygroundModel>
                        label="model"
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
                </div>
            </div>

            {/* Footer CTA — visiteur anonyme */}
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
                    {PUBLIC_LIMITS}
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

/* ─── RephrasePlayground (sert aussi pour /product/write) ──────────────── */
/*
 * Composant standalone — n'utilise pas <ProductPlayground> car il a besoin
 * du streaming SSE via api.rephraseStream (POST /v1/rephrase/stream).
 * Structure calquée sur RephraseTool.tsx (dashboard) mais adaptée au contexte
 * public : pas de useToolPrefs, footer CTA signup, options prefs locales.
 *
 * Auth : api.rephraseStream ajoute le token Bearer si présent (getHeaders()).
 * Les visiteurs non-authentifiés reçoivent HTTP 401, géré via onError →
 * ToolErrorBlock. Comportement identique à tout appel /v1/* sans session.
 */

type RephrasePlaygroundStyle = 'default' | 'academic' | 'business' | 'casual' | 'simple' | 'concise';
type RephrasePlaygroundTone = 'default' | 'enthusiastic' | 'friendly' | 'confident' | 'diplomatic';
type RephrasePlaygroundModel = 'ra_rapide' | 'ra_equilibre' | 'ra_profonde' | 'ra_max' | 'rootaccess-fast';

type RephrasePlaygroundPrefs = {
    style: RephrasePlaygroundStyle;
    tone: RephrasePlaygroundTone;
    targetLang: string;
    model: RephrasePlaygroundModel;
};

const REPHRASE_PG_DEFAULT_PREFS: RephrasePlaygroundPrefs = {
    style: 'concise',
    tone: 'default',
    targetLang: 'auto',
    model: 'ra_rapide',
};

type RephraseItemLiveState = {
    sourceChars: number;
    liveText: string;
    finalText: string | null;
    error: string | null;
};

function fmtTs(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

export function RephrasePlayground() {
    const { t } = useTranslation();

    const [prefs, setPrefs] = useState<RephrasePlaygroundPrefs>(REPHRASE_PG_DEFAULT_PREFS);
    const [commandLine, setCommandLine] = useState('');
    const [items, setItems] = useState<Map<number, RephraseItemLiveState>>(new Map());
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
            setStreaming(false);
            return;
        }

        const raw = commandLine.trim().replace(/^rephrase\s+|^write\s+/, '');
        if (!raw) return;

        const payload: Record<string, unknown> = {
            text: raw,
            style: prefs.style,
            tone: prefs.tone,
            model: prefs.model,
            ...(prefs.targetLang !== 'auto' ? { target_lang: prefs.targetLang } : {}),
        };

        setItems(new Map());
        setDone(null);
        setError(null);
        setLatency(null);
        setRequest({ payload, ts: fmtTs() });
        setStreaming(true);

        const start = performance.now();
        const ac = new AbortController();
        abortRef.current = ac;

        try {
            await api.rephraseStream(
                {
                    text: raw,
                    style: prefs.style,
                    tone: prefs.tone,
                    model: prefs.model,
                    target_lang: prefs.targetLang !== 'auto' ? prefs.targetLang : undefined,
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
                i18nKey="products.rephrase.playground"
                meta={{ price: '0.005€/1k chars', p50: 280, p99: 950, sla: 99.5 }}
            />

            <div className="st-grid" style={{ gridTemplateColumns: '1fr' }}>
                <ToolConsole
                    command="rephrase"
                    latency={latency}
                    loading={streaming}
                    footer={
                        <ToolPrompt
                            i18nKey="products.rephrase.playground"
                            cwdPath="rephrase"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={false}
                            user="visitor"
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

                    {/* Streaming progress bar */}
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
                                <span>{t('tools.rephrase.streaming', 'Rewriting…')}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <span>{items.size} item{items.size > 1 ? 's' : ''}</span>
                                {done && (
                                    <>
                                        <span>{done.totalChars.toLocaleString('fr-FR')} chars</span>
                                        <span style={{ color: 'var(--ra-warn)' }}>{done.cost.toFixed(5)}€</span>
                                        {done.cached && (
                                            <span style={{ color: 'var(--ra-accent)', fontWeight: 600 }}>
                                                {t('tools.rephrase.cached_instant', 'Instant (cached)')}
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

                    {/* Result cards */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {Array.from(items.entries())
                            .sort(([a], [b]) => a - b)
                            .map(([index, st]) => {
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
                            timestamp={fmtTs()}
                        />
                    )}
                </ToolConsole>
            </div>

            {/* Options panel */}
            <div className="st-opts" data-open={optsOpen}>
                <div
                    className="st-opts-head"
                    onClick={() => setOptsOpen(v => !v)}
                    role="button"
                    tabIndex={0}
                >
                    <span className="st-opts-caret">▸</span>
                    <span>{t('products.rephrase.playground.options.title', 'options démo')}</span>
                    {pills.length > 0 && (
                        <span className="st-opts-summary">
                            <span>· {pills.length} flag{pills.length > 1 ? 's' : ''}</span>
                        </span>
                    )}
                </div>
                <div className="st-opts-body">
                    <FieldSelect<RephrasePlaygroundStyle>
                        label="style"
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
                    <FieldSelect<RephrasePlaygroundTone>
                        label="tone"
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
                    <FieldInput
                        label="target_lang"
                        value={prefs.targetLang === 'auto' ? '' : prefs.targetLang}
                        onChange={(v) => setPrefs(p => ({ ...p, targetLang: v ? v.toUpperCase() : 'auto' }))}
                        placeholder="ex: EN-US, FR, ES (vide = auto)"
                    />
                    <FieldSelect<RephrasePlaygroundModel>
                        label="model"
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
                </div>
            </div>

            {/* Footer CTA — visiteur anonyme */}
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
                    {PUBLIC_LIMITS}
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

/* ─── SearchPlayground ─────────────────────────────────────────────────── */

type SearchPrefs = {
    country: string;
    freshness: 'any' | 'hour' | 'day' | 'week' | 'month' | 'year';
    [k: string]: unknown;
};

export function SearchPlayground() {
    return (
        <ProductPlayground<SearchPrefs, any>
            command="search"
            endpoint="/public/search"
            cwdPath="search"
            i18nKey="products.web_search.playground"
            pricing={{ price: '0.001€/query', p50: 312, p99: 850, sla: 99.9 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{ country: 'us', freshness: 'any' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^search\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(query, p) => ({
                query,
                country: p.country,
                freshness: p.freshness,
            })}
            derivePills={(p) => [
                { label: p.country.toUpperCase() },
                ...(p.freshness !== 'any' ? [{ label: p.freshness }] : []),
            ]}
            deriveFooter={(d) => {
                const n = d?.results?.length ?? 0;
                return n ? `${n} résultats` : undefined;
            }}
            renderResultInline={(data: any, latencyMs) => {
                const d = data as SearchData;
                const results = d.results ?? [];
                const clusters = d.clusters ?? [];
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.001€/query"
                            extraLabel={`${results.length} résultats${clusters.length ? ` · ${clusters.length} clusters` : ''}${d.cached ? ' · cached' : ''}`}
                        />
                        <ResultCard
                            title={`${results.length} résultats`}
                            contextLine={d.query ?? d.metadata?.query}
                            content={searchExportMarkdown(d)}
                            format="markdown"
                            rawData={d}
                            stats={[
                                ['query', d.metadata?.query ?? d.query ?? '—'],
                                ['résultats', results.length],
                                ['type', d.metadata?.search_type ?? '—'],
                                ['page', `${d.metadata?.page ?? 1} × ${d.metadata?.limit ?? '?'}`],
                                ['clusters', clusters.length],
                                ['latence', d.metadata?.latency_ms != null ? `${d.metadata.latency_ms} ms` : '—'],
                            ]}
                            downloadFilename={`search-${(d.metadata?.query ?? d.query ?? 'q').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<SearchResultBody data={d} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <>
                    <FieldSelect<string>
                        label="country"
                        value={p.country}
                        onChange={(v) => setP(prev => ({ ...prev, country: v }))}
                        options={[
                            { value: 'us', label: 'us · États-Unis' },
                            { value: 'fr', label: 'fr · France' },
                            { value: 'gb', label: 'gb · UK' },
                            { value: 'de', label: 'de · Allemagne' },
                            { value: 'es', label: 'es · Espagne' },
                            { value: 'jp', label: 'jp · Japon' },
                        ]}
                    />
                    <FieldSelect<'any' | 'hour' | 'day' | 'week' | 'month' | 'year'>
                        label="freshness"
                        value={p.freshness}
                        onChange={(v) => setP(prev => ({ ...prev, freshness: v }))}
                        options={[
                            { value: 'any', label: 'any (all dates)' },
                            { value: 'hour', label: 'hour (1h)' },
                            { value: 'day', label: 'day (24h)' },
                            { value: 'week', label: 'week (7d)' },
                            { value: 'month', label: 'month (30d)' },
                            { value: 'year', label: 'year (12mo)' },
                        ]}
                    />
                </>
            )}
        />
    );
}

/* ─── BrandPlayground ──────────────────────────────────────────────────── */

export function BrandPlayground() {
    return (
        <ProductPlayground<Record<string, unknown>, any>
            command="brand"
            endpoint="/public/brand"
            cwdPath="brand"
            i18nKey="products.brand.playground"
            pricing={{ price: '0.003€/call', p50: 850, p99: 3200, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{}}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^brand\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url) => ({ url })}
            renderResultInline={(data: any, latencyMs) => {
                const d = data as BrandData;
                const colors = d.colors ?? [];
                const fonts = d.fonts ?? [];
                const logoVariants = d.logos ?? [];
                const resolvedLogo = resolveLogoUrl(d);
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.003€/call"
                            extraLabel={`${colors.length} couleurs · ${fonts.length} fonts`}
                        />
                        <ResultCard
                            title={d.name || d.brand_name || d.url || 'Brand'}
                            contextLine={d.url}
                            content={brandExportMarkdown(d)}
                            format="markdown"
                            rawData={d}
                            stats={[
                                ['couleurs détectées', colors.length],
                                ['fonts détectées', fonts.length],
                                ['variants logo', logoVariants.length],
                                ['thème', d.theme_color ?? '—'],
                                ['logo', resolvedLogo ? 'oui' : 'non'],
                            ]}
                            downloadFilename={`brand-${(d.name || d.brand_name || d.url || 'site').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<BrandResultBody data={d} />}
                        />
                    </div>
                );
            }}
        />
    );
}

/* ─── DiffPlayground ───────────────────────────────────────────────────── */

type DiffPrefs = { previousUrl: string; [k: string]: unknown };

export function DiffPlayground() {
    return (
        <ProductPlayground<DiffPrefs, any>
            command="diff"
            endpoint="/public/diff"
            cwdPath="diff"
            i18nKey="products.diff.playground"
            pricing={{ price: '0.004€/diff', p50: 1500, p99: 6000, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{ previousUrl: '' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^diff\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url, p) => ({
                url,
                ...(p.previousUrl ? { previous_url: p.previousUrl } : {}),
            })}
            renderResultInline={(data: any, latencyMs) => {
                const added = data?.links_added?.length ?? 0;
                const removed = data?.links_removed?.length ?? 0;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.004€/diff"
                            extraLabel={`status ${data?.status ?? '—'} · +${added}/-${removed} liens`}
                        />
                        <ResultCard
                            title={data?.status ?? 'diff'}
                            contextLine={data?.url}
                            content={data?.text_diff || '(aucun changement textuel)'}
                            format="text"
                            rawData={data}
                            stats={[
                                ['URL', data?.url ?? '—'],
                                ['status', data?.status ?? '—'],
                                ['liens ajoutés', added],
                                ['liens supprimés', removed],
                                ['Δ mots', data?.word_count_delta ?? 0],
                                ['meta changes', Object.keys(data?.metadata_changes ?? {}).length],
                                ['latence', data?.latency_ms != null ? `${data.latency_ms} ms` : '—'],
                            ]}
                            downloadFilename={`diff-${(data?.url ?? 'result').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<DiffResultBody data={data} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <FieldInput
                    label="previous_url (snapshot précédent, optionnel)"
                    value={p.previousUrl}
                    onChange={(v) => setP(prev => ({ ...prev, previousUrl: v }))}
                    type="url"
                    placeholder="https://web.archive.org/web/2024/..."
                />
            )}
        />
    );
}

/* ─── BatchPlayground ──────────────────────────────────────────────────── */

type BatchPrefs = { format: 'markdown' | 'json'; [k: string]: unknown };

export function BatchPlayground() {
    return (
        <ProductPlayground<BatchPrefs, any>
            command="batch"
            endpoint="/public/batch"
            cwdPath="batch"
            i18nKey="products.batch.playground"
            pricing={{ price: '0.002€/URL', p50: 2200, p99: 8000, sla: 99.5 }}
            publicLimitsLabel={`${PUBLIC_LIMITS} · max 5 URLs en démo`}
            defaultPrefs={{ format: 'markdown' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^batch\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(input, p) => {
                const urls = input.split(/[\s,;\n]+/).filter(s => s.trim()).slice(0, 5);
                return { urls, format: p.format };
            }}
            derivePills={(p) => [{ label: p.format }]}
            renderResultInline={(data: any, latencyMs) => {
                // Backend: `{ total, successful, pages: [{url, ok, title, content, status, elapsed_ms, error}], total_latency_ms, cost }`
                const pages = (data.pages ?? data.results ?? []) as Array<any>;
                const ok = pages.filter((p) => p.ok !== false && p.success !== false).length;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost={`0.002€ × ${ok}`}
                            extraLabel={`${ok}/${pages.length} succès${data?.cost != null ? ` · ${data.cost.toFixed(4)} €` : ''}`}
                        />
                        <ResultCard
                            title={`Batch · ${ok}/${pages.length} pages réussies`}
                            contextLine={`${data?.total_latency_ms != null ? `${(data.total_latency_ms / 1000).toFixed(2)} s total` : '—'}`}
                            content={pages.map((p, i) => p.ok !== false
                                ? `## ${i + 1}. ${p.title || p.url}\n${p.url}\n\n${(p.content ?? '').slice(0, 800)}`
                                : `## ${i + 1}. ✗ ${p.url}\n_Erreur: ${p.error}_`
                            ).join('\n\n---\n\n')}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['total', pages.length],
                                ['réussis', ok],
                                ['échoués', pages.length - ok],
                                ['coût', data?.cost != null ? `${data.cost.toFixed(4)} €` : '—'],
                                ['latence totale', data?.total_latency_ms != null ? `${data.total_latency_ms} ms` : '—'],
                            ]}
                            downloadFilename={`batch-${pages.length}pages`}
                            extraFooter={<BatchResultBody data={data} />}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <FieldSelect<'markdown' | 'json'>
                    label="format"
                    value={p.format}
                    onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                    options={[
                        { value: 'markdown', label: 'markdown' },
                        { value: 'json', label: 'json' },
                    ]}
                />
            )}
        />
    );
}

/* ─── RoutePlayground ──────────────────────────────────────────────────── */

type RoutePrefs = { targets: string; threshold: string; [k: string]: unknown };

export function RoutePlayground() {
    return (
        <ProductPlayground<RoutePrefs, any>
            command="route/classify"
            endpoint="/public/route/classify"
            cwdPath="route"
            i18nKey="products.route.playground"
            pricing={{ price: '0.0001€/call', p50: 92, p99: 280, sla: 99.95, rate: 200 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{
                targets: 'search engine\nproduct catalog\nblog article\ndocumentation',
                threshold: '0.5',
            }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^route(?:\/classify)?\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(query, p) => ({
                query,
                targets: p.targets.split('\n').map(s => s.trim()).filter(Boolean),
                threshold: parseFloat(p.threshold) || 0.5,
            })}
            derivePills={(p) => {
                const n = p.targets.split('\n').filter(s => s.trim()).length;
                return [{ label: `${n} cibles` }];
            }}
            renderResultInline={(data: any, latencyMs) => {
                const scoreStr = (data.score ?? 0).toFixed(4);
                const altRoutes = (data.all_scores ?? data.routes ?? []) as Array<{ target: string; score: number }>;
                const md = [
                    `# Best route`,
                    '',
                    `**${data.best_route ?? '—'}**`,
                    '',
                    `Score: \`${scoreStr}\``,
                    altRoutes.length > 0 ? `\n## Tous les scores\n\n${altRoutes.map(r => `- ${r.target} : \`${(r.score ?? 0).toFixed(4)}\``).join('\n')}` : '',
                ].filter(Boolean).join('\n');
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0001€/call"
                            extraLabel={data.below_threshold ? 'sous seuil' : 'match fiable'}
                        />
                        <ResultCard
                            title={data.best_route ?? '—'}
                            contextLine={`score ${scoreStr}${data.below_threshold ? ' · sous seuil' : ''}`}
                            content={md}
                            format="markdown"
                            rawData={data}
                            tone={data.below_threshold ? 'error' : 'lime'}
                            stats={[
                                ['best_route', data.best_route ?? '—'],
                                ['score', scoreStr],
                                ['below_threshold', data.below_threshold ? 'oui' : 'non'],
                                ['cibles testées', altRoutes.length],
                            ]}
                            downloadFilename={`route-${(data.best_route ?? 'result').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={
                                <RouteResultBody data={{
                                    ...data,
                                    all_scores: altRoutes.map((r: any) => ({ name: r.target ?? r.name, score: r.score })),
                                }} />
                            }
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <>
                    <FieldTextarea
                        label="cibles candidates (une par ligne)"
                        value={p.targets}
                        onChange={(v) => setP(prev => ({ ...prev, targets: v }))}
                        rows={5}
                    />
                    <FieldInput
                        label="seuil (0–1)"
                        value={p.threshold}
                        onChange={(v) => setP(prev => ({ ...prev, threshold: v }))}
                        type="number"
                        placeholder="0.5"
                    />
                </>
            )}
        />
    );
}

/* ─── EmbedPlayground ──────────────────────────────────────────────────── */

export function EmbedPlayground() {
    return (
        <ProductPlayground<Record<string, unknown>, any>
            command="embed"
            endpoint="/public/embed"
            cwdPath="embed"
            i18nKey="products.embed.playground"
            pricing={{ price: '0.0001€/1k tokens', p50: 78, p99: 240, sla: 99.95, rate: 200 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{}}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^embed\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(input) => {
                const lines = input.split(/\n|;/).map(s => s.trim()).filter(Boolean).slice(0, 20);
                return { input: lines.length === 1 ? lines[0] : lines };
            }}
            renderResultInline={(data: any, latencyMs) => {
                const vectors = (data.data ?? []) as Array<{ index: number; embedding: number[] }>;
                const tokens = data?.usage?.total_tokens ?? 0;
                const dim = data?.embedding_dim ?? vectors[0]?.embedding?.length ?? 0;
                const text = vectors.map((d, i) => {
                    const head = (d.embedding ?? []).slice(0, 8).map(n => n.toFixed(4)).join(', ');
                    return `# vector #${d.index ?? i}\n[${head}, … +${(d.embedding?.length ?? 0) - 8} dims]\n`;
                }).join('\n');
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0001€/1k tokens"
                            extraLabel={`${vectors.length} vecteur${vectors.length > 1 ? 's' : ''} · ${dim}-dim · ${tokens} tokens`}
                        />
                        <ResultCard
                            title={`${vectors.length} vecteur${vectors.length > 1 ? 's' : ''} · ${dim}-dim`}
                            contextLine={`modèle ${data.model ?? 'bge-m3'}`}
                            content={text}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['vecteurs', vectors.length],
                                ['dimensions', dim],
                                ['prompt tokens', data?.usage?.prompt_tokens ?? '—'],
                                ['total tokens', tokens],
                                ['modèle', data.model ?? 'bge-m3'],
                            ]}
                            downloadFilename={`embeddings-${vectors.length}vec-${dim}d`}
                            defaultView="json"
                            extraFooter={<EmbedResultBody data={data} />}
                        />
                    </div>
                );
            }}
        />
    );
}

/* ─── DocumentsPlayground ──────────────────────────────────────────────── */

type DocumentsPrefs = { format: 'markdown' | 'text'; [k: string]: unknown };

export function DocumentsPlayground() {
    return (
        <ProductPlayground<DocumentsPrefs, any>
            command="documents"
            endpoint="/public/documents/parse"
            cwdPath="documents"
            i18nKey="products.documents.playground"
            pricing={{ price: '0.002€/doc', p50: 1400, p99: 4800, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{ format: 'markdown' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^documents?\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url, p) => ({ url, format: p.format })}
            derivePills={(p) => [{ label: p.format }]}
            renderResultInline={(data: any, latencyMs) => (
                <div>
                    <InlineResponseHeader
                        latencyMs={latencyMs}
                        cost="0.002€/doc"
                        extraLabel={[
                            data.doc_type ? data.doc_type.toUpperCase() : null,
                            data.page_count != null ? `${data.page_count} pages` : null,
                            data.word_count != null ? `${data.word_count.toLocaleString('fr-FR')} mots` : null,
                        ].filter(Boolean).join(' · ')}
                    />
                    <ResultCard
                        title={data.title || 'document sans titre'}
                        contextLine={data.url}
                        content={data.content ?? ''}
                        format={(data.format as ResultFormat) || 'markdown'}
                        rawData={data}
                        stats={[
                            ['type', data.doc_type ?? '—'],
                            ['pages', data.page_count ?? '—'],
                            ['mots', data.word_count?.toLocaleString('fr-FR') ?? '—'],
                            ['chars', (data.content ?? '').length.toLocaleString('fr-FR')],
                            ['latence', data.latency_ms != null ? `${data.latency_ms} ms` : '—'],
                        ]}
                        downloadFilename={(data.title || data.url || 'document').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}
                        extraFooter={<DocumentsResultBody data={data} />}
                    />
                </div>
            )}
            renderOptions={(p, setP) => (
                <FieldSelect<'markdown' | 'text'>
                    label="format"
                    value={p.format}
                    onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                    options={[
                        { value: 'markdown', label: 'markdown' },
                        { value: 'text', label: 'text' },
                    ]}
                />
            )}
        />
    );
}

/* ─── CorpusPlayground (document ingestion demo) ─────────────────────────── */

type CorpusPrefs = { [k: string]: unknown };

export function CorpusPlayground() {
    return (
        <ProductPlayground<CorpusPrefs, any>
            command="corpus"
            endpoint="/public/documents/parse"
            cwdPath="corpus"
            i18nKey="products.corpus.playground"
            pricing={{ price: '0.002€/doc', p50: 1400, p99: 4800, sla: 99.5 }}
            publicLimitsLabel={PUBLIC_LIMITS}
            defaultPrefs={{}}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^corpus\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(url) => ({ url, format: 'markdown' })}
            renderResultInline={(data: any, latencyMs) => (
                <div>
                    <InlineResponseHeader
                        latencyMs={latencyMs}
                        cost="0.002€/doc"
                        extraLabel={[
                            data.doc_type ? data.doc_type.toUpperCase() : null,
                            data.page_count != null ? `${data.page_count} pages` : null,
                            (data.content ?? '').length ? `${(data.content ?? '').length.toLocaleString('fr-FR')} chars` : null,
                        ].filter(Boolean).join(' · ')}
                    />
                    <ResultCard
                        title={data.title || 'document'}
                        contextLine={data.url}
                        content={data.content ?? ''}
                        format={(data.format as ResultFormat) || 'markdown'}
                        rawData={data}
                        stats={[
                            ['type', data.doc_type ?? '—'],
                            ['pages', data.page_count ?? '—'],
                            ['chars', (data.content ?? '').length.toLocaleString('fr-FR')],
                            ['chunks', Math.ceil(((data.content ?? '').length || 1) / 512)],
                            ['latency', data.latency_ms != null ? `${data.latency_ms} ms` : '—'],
                        ]}
                        downloadFilename={(data.title || data.url || 'corpus-doc').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}
                    />
                </div>
            )}
        />
    );
}

/* ─── AnswerPlayground (SSE phasé /public/neuro-web/stream) ────────────── */

type AnswerPrefs = Record<string, unknown>;
interface AnswerStreamResult {
    answer: string;
    sources: Array<{ title?: string; url?: string; link?: string; snippet?: string; source?: string; published_date?: string | null }>;
    phase?: string;
    latency_ms?: number;
    total_tokens?: number;
    latency_breakdown?: { planning_ms?: number; search_ms?: number; template_ms?: number; generate_ms?: number; total_ms?: number };
}

async function executeAnswerStream(query: string): Promise<AnswerStreamResult> {
    const baseUrl = import.meta.env.VITE_API_URL || '';
    const collected: AnswerStreamResult = { answer: '', sources: [] };
    const resp = await fetch(`${baseUrl}/public/neuro-web/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
    });
    if (!resp.ok || !resp.body) {
        const txt = await resp.text().catch(() => '');
        let msg = `HTTP ${resp.status}`;
        try {
            const j = JSON.parse(txt);
            if (j?.error) msg += ` — ${j.error}`;
            else if (j?.detail) msg += ` — ${j.detail}`;
        } catch {
            if (txt && txt.length < 200) msg += ` — ${txt}`;
        }
        throw new Error(msg);
    }
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const raw = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const dataLine = raw.split('\n').find((l) => l.startsWith('data:'));
            if (!dataLine) continue;
            const payload = dataLine.slice(5).trim();
            if (!payload) continue;
            try {
                const evt = JSON.parse(payload);
                if (evt.event === 'Phase' && evt.name) {
                    collected.phase = evt.name;
                } else if (evt.event === 'Sources' && Array.isArray(evt.sources)) {
                    // Backend SearchResultItem : { title, link, snippet, source, published_date }
                    collected.sources = evt.sources.map((s: any) => ({
                        title: s.title,
                        url: s.link ?? s.url,
                        link: s.link ?? s.url,
                        snippet: s.snippet,
                        source: s.source,
                        published_date: s.published_date,
                    }));
                } else if (evt.event === 'AnswerChunk' && typeof evt.chunk === 'string') {
                    collected.answer += evt.chunk;
                } else if (evt.event === 'AnswerStart') {
                    // `/public/neuro-web/stream` (handler `neuro_web.rs`) émet
                    // ce variant exactement UNE fois, juste avant le premier
                    // `AnswerChunk` nettoyé par `ScratchpadStripper`. Reset du
                    // buffer côté UI pour effacer tout préambule CoT qui aurait
                    // pu passer en avance (défense en profondeur).
                    collected.answer = '';
                } else if (evt.event === 'Done') {
                    collected.latency_ms = evt.latency_ms ?? collected.latency_ms;
                    collected.total_tokens = evt.total_tokens ?? collected.total_tokens;
                    if (evt.latency_breakdown) collected.latency_breakdown = evt.latency_breakdown;
                }
            } catch { /* ignore malformed line */ }
        }
    }
    return collected;
}

export function AnswerPlayground() {
    return (
        <ProductPlayground<AnswerPrefs, AnswerStreamResult>
            command="answer"
            endpoint="/public/neuro-web/stream"
            cwdPath="answer"
            i18nKey="products.answer.playground"
            pricing={{ price: '0.0025€/query', p50: 2400, p99: 12000, sla: 99.5 }}
            publicLimitsLabel={`${PUBLIC_LIMITS} · pipeline RAG complet (search + fetch + LLM)`}
            defaultPrefs={{}}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^answer\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(query) => ({ query })}
            onExecute={(query) => executeAnswerStream(query)}
            deriveFooter={(d) => {
                const tokens = d?.total_tokens;
                return tokens ? `${tokens} tokens · ${d?.sources?.length ?? 0} sources` : undefined;
            }}
            renderResultInline={(data, latencyMs) => {
                const md = [
                    data.answer || '_(aucun token reçu)_',
                    data.sources?.length ? `\n\n## Sources (${data.sources.length})\n${data.sources.map((s, i) => `${i + 1}. [${s.title ?? s.url}](${s.url})`).join('\n')}` : '',
                ].filter(Boolean).join('\n');
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0025€/query"
                            extraLabel={`${data.sources?.length ?? 0} sources${data.total_tokens ? ` · ${data.total_tokens} tokens` : ''}`}
                        />
                        <ResultCard
                            title="answer"
                            contextLine={data.phase ? `dernière phase : ${data.phase}` : undefined}
                            content={md}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['caractères', data.answer.length],
                                ['sources', data.sources?.length ?? 0],
                                ['tokens', data.total_tokens ?? '—'],
                                ['phase finale', data.phase ?? '—'],
                                ['latence', data.latency_ms != null ? `${data.latency_ms} ms` : '—'],
                            ]}
                            downloadFilename="answer-result"
                            extraFooter={
                                <AnswerResultBody data={{
                                    sources: data.sources as AnswerData['sources'],
                                    latency_breakdown: data.latency_breakdown,
                                    latency_ms: data.latency_ms ?? latencyMs,
                                }} />
                            }
                        />
                    </div>
                );
            }}
        />
    );
}

/* ─── MapsPlayground (Google Maps POI search) ──────────────────────────── */

type MapsPrefs = { location: string; maxResults: string; [k: string]: unknown };

export function MapsSearchPlayground() {
    return (
        <ProductPlayground<MapsPrefs, any>
            command="maps/search"
            endpoint="/public/maps/search"
            cwdPath="maps"
            i18nKey="products.maps.playground"
            pricing={{ price: '0.005€/POI', p50: 1800, p99: 6500, sla: 99.5 }}
            publicLimitsLabel={`${PUBLIC_LIMITS} · max 10 POIs`}
            defaultPrefs={{ location: '', maxResults: '10' }}
            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^maps?\s+/, '');
                return cleaned || null;
            }}
            buildRequestPayload={(query, p) => ({
                query,
                ...(p.location ? { location: p.location } : {}),
                max_results: Math.min(parseInt(p.maxResults, 10) || 10, 10),
            })}
            derivePills={(p) => [
                ...(p.location ? [{ label: p.location }] : []),
                { label: `${p.maxResults} POIs` },
            ]}
            renderResultInline={(data: any, latencyMs) => {
                // Backend retourne `pois` (PoiDTO[]) ; on supporte `results` en alias defensive.
                const pois = (data.pois ?? data.results ?? []) as Array<any>;
                const md = pois.map((p, i) =>
                    `${i + 1}. **${p.title ?? p.name}**${p.rating != null ? ` ★ ${p.rating}` : ''}${p.review_count != null ? ` (${p.review_count} reviews)` : ''}${p.category ? ` — ${p.category}` : ''}\n   ${p.address ?? ''}${p.phone ? `\n   ☎ ${p.phone}` : ''}${p.website ? `\n   🌐 ${p.website}` : ''}`,
                ).join('\n\n');
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost={`0.005€ × ${pois.length}`}
                            extraLabel={`${pois.length} POIs${data.cached ? ' · cached' : ''}`}
                        />
                        <ResultCard
                            title={`${pois.length} POIs trouvés`}
                            contextLine={data.query}
                            content={md}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['query', data.query ?? '—'],
                                ['POIs', pois.length],
                                ['location', data.location ?? '—'],
                                ['total reviews', pois.reduce((s: number, p: any) => s + (p.review_count ?? 0), 0).toLocaleString('fr-FR')],
                                ['avec téléphone', pois.filter((p: any) => p.phone).length],
                                ['avec website', pois.filter((p: any) => p.website).length],
                                ['cached', data.cached ? 'oui' : 'non'],
                                ['coût', data.cost != null ? `${data.cost.toFixed(4)} $` : '—'],
                                ['latence', data.latency_ms != null ? `${(data.latency_ms / 1000).toFixed(2)} s` : '—'],
                            ]}
                            extraFooter={<MapsResultBody data={data} />}
                            downloadFilename={`maps-${(data.query ?? 'q').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                        />
                    </div>
                );
            }}
            renderOptions={(p, setP) => (
                <>
                    <FieldInput
                        label="location (lat,lng ou ville)"
                        value={p.location}
                        onChange={(v) => setP(prev => ({ ...prev, location: v }))}
                        placeholder="48.8566,2.3522 ou Paris"
                    />
                    <FieldInput
                        label="max_results (≤ 10 en démo)"
                        value={p.maxResults}
                        onChange={(v) => setP(prev => ({ ...prev, maxResults: v }))}
                        type="number"
                        placeholder="10"
                    />
                </>
            )}
        />
    );
}
