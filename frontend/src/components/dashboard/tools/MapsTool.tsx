import { useCallback, useEffect, useRef, useState, lazy, Suspense, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
    MapPin, Star, Phone, Globe, Clock, ExternalLink, Loader2,
    Copy, Check, X, Download, ChevronRight,
} from 'lucide-react';
import { ToolHeader } from './tool-terminal/ToolHeader';
import { ToolConsole } from './tool-terminal/ToolConsole';
import { ToolPrompt } from './tool-terminal/ToolPrompt';
import { ColorizedJson } from './tool-terminal/ToolOutputBlock';
import {
    FieldInput,
    FieldSelect,
    FieldTextarea,
} from './tool-terminal/ToolTerminal';
import './tool-terminal.css';

/* ────────────────────────────────────────────────────────────────────────────
   MapsTool — scraper Google Maps POI (+ reviews + jobs bulk).
   Migré sur le pattern tool-terminal : ToolHeader/Console/Prompt + briques
   manuelles pour le layout 2-panneaux (search/list + Leaflet) car
   <ToolTerminal> ne supporte pas ce layout custom.

   Endpoints :
     POST /v1/maps/search   — POI search
     POST /v1/maps/reviews  — reviews d'un POI (google_url)
     POST /v1/maps/jobs     — bulk job (queries[])
     GET  /v1/maps/jobs/:id — polling job status
   ──────────────────────────────────────────────────────────────────────────── */

// Leaflet lazy-loadé : ≈40 KB gzip + touche window. Chunk séparé.
const MapView = lazy(() => import('../../maps/MapView'));

// ── Types alignés sur backend ───────────────────────────────────────────────

interface Poi {
    title: string;
    category?: string;
    address?: string;
    rating?: number;
    review_count?: number;
    phone?: string;
    website?: string;
    hours_text?: string;
    lat?: number;
    lng?: number;
    google_url: string;
    price_range?: string;
    thumbnail_url?: string;
}

interface MapsSearchApi {
    query: string;
    location?: string;
    count: number;
    pois: Poi[];
    latency_ms: number;
    cost: number;
    cached: boolean;
}

interface Review {
    author?: string;
    rating?: number;
    date_text?: string;
    text: string;
    owner_response?: string;
}

interface MapsReviewsApi {
    google_url: string;
    count: number;
    reviews: Review[];
    latency_ms: number;
    cost: number;
    cached: boolean;
}

interface MapsJobQueryResult {
    query: string;
    count: number;
    pois: Poi[];
    latency_ms: number;
    error?: string;
}

interface MapsJobStatusApi {
    id: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
    total: number;
    completed: number;
    language: string;
    limit_per_query: number;
    queries: string[];
    results: MapsJobQueryResult[];
    total_cost: number;
}

function fmtReviews(n: number | undefined): string {
    if (n == null) return '';
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
    return String(n);
}

function fmtTimestamp(d = new Date()): string {
    return d.toTimeString().slice(0, 8);
}

async function fetchReviews(googleUrl: string, limit = 20): Promise<MapsReviewsApi | null> {
    const token = localStorage.getItem('zl_token');
    if (!token) return null;
    const baseUrl = import.meta.env.VITE_API_URL || '';
    try {
        const resp = await fetch(`${baseUrl}/v1/maps/reviews`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ google_url: googleUrl, limit }),
        });
        if (!resp.ok) return null;
        return await resp.json();
    } catch { return null; }
}

// ── Composant principal ────────────────────────────────────────────────────

export function MapsTool() {
    const { t } = useTranslation();
    const [commandLine, setCommandLine] = useState('');
    const [location, setLocation] = useState<string>(() => {
        try { return localStorage.getItem('ra:prefs:maps-location') ?? ''; } catch { return ''; }
    });
    const [limit, setLimit] = useState<number>(() => {
        try {
            const v = localStorage.getItem('ra:prefs:maps-limit');
            const n = v != null ? parseInt(v, 10) : 20;
            return [10, 20, 30, 50].includes(n) ? n : 20;
        } catch { return 20; }
    });
    useEffect(() => { try { localStorage.setItem('ra:prefs:maps-location', location); } catch {} }, [location]);
    useEffect(() => { try { localStorage.setItem('ra:prefs:maps-limit', String(limit)); } catch {} }, [limit]);

    const [pois, setPois] = useState<Poi[]>([]);
    const [searching, setSearching] = useState(false);
    const [meta, setMeta] = useState<{ latency_ms: number; cost: number; cached: boolean } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [request, setRequest] = useState<{ payload: unknown; ts: string } | null>(null);
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [viewerIdx, setViewerIdx] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);
    const abortRef = useRef<AbortController | null>(null);

    // Bulk mode
    const [bulkText, setBulkText] = useState('');
    const [bulkLanguage, setBulkLanguage] = useState<string>(() => {
        try { return localStorage.getItem('ra:prefs:maps-bulk-lang') ?? 'fr'; } catch { return 'fr'; }
    });
    useEffect(() => { try { localStorage.setItem('ra:prefs:maps-bulk-lang', bulkLanguage); } catch {} }, [bulkLanguage]);
    const [activeJob, setActiveJob] = useState<MapsJobStatusApi | null>(null);
    const [enqueueing, setEnqueueing] = useState(false);
    const jobPollRef = useRef<number | null>(null);
    const pollErrorsRef = useRef<number>(0);

    const stopPolling = useCallback(() => {
        if (jobPollRef.current != null) {
            window.clearInterval(jobPollRef.current);
            jobPollRef.current = null;
        }
    }, []);
    useEffect(() => () => stopPolling(), [stopPolling]);

    const submit = useCallback(async () => {
        const q = commandLine.trim().replace(/^maps?\s+/, '');
        if (!q || searching) return;
        setError(null);
        setSearching(true);
        setPois([]);
        setMeta(null);
        setViewerIdx(null);

        const payload = {
            query: q,
            ...(location.trim() ? { location: location.trim() } : {}),
            limit,
        };
        setRequest({ payload, ts: fmtTimestamp() });
        const start = performance.now();
        const ac = new AbortController();
        abortRef.current = ac;
        const token = localStorage.getItem('zl_token') || '';
        const baseUrl = import.meta.env.VITE_API_URL || '';

        try {
            const resp = await fetch(`${baseUrl}/v1/maps/search`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: ac.signal,
            });
            if (!resp.ok) {
                const txt = await resp.text().catch(() => '');
                throw new Error(`HTTP ${resp.status} — ${txt.slice(0, 220)}`);
            }
            const data: MapsSearchApi = await resp.json();
            setPois(data.pois);
            setMeta({ latency_ms: data.latency_ms, cost: data.cost, cached: data.cached });
            setLatency(Math.round(performance.now() - start));
        } catch (e: unknown) {
            if ((e as { name?: string })?.name !== 'AbortError') {
                setError((e as Error).message || t('tools.maps.error_failed', 'search failed'));
            }
            setLatency(Math.round(performance.now() - start));
        } finally {
            setSearching(false);
            abortRef.current = null;
        }
    }, [commandLine, location, limit, searching, t]);

    const cancelSearch = useCallback(() => {
        if (abortRef.current) abortRef.current.abort();
        abortRef.current = null;
        setSearching(false);
    }, []);

    const enqueueBulk = useCallback(async () => {
        const lines = bulkText.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 100);
        if (lines.length === 0 || enqueueing) return;
        setEnqueueing(true);
        setError(null);
        stopPolling();
        const token = localStorage.getItem('zl_token') || '';
        const baseUrl = import.meta.env.VITE_API_URL || '';
        try {
            const resp = await fetch(`${baseUrl}/v1/maps/jobs`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ queries: lines, language: bulkLanguage, limit_per_query: limit }),
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status} — ${(await resp.text()).slice(0, 220)}`);
            const created = await resp.json() as { id: string; total: number; status: string };
            setActiveJob({
                id: created.id,
                status: created.status as MapsJobStatusApi['status'],
                total: created.total,
                completed: 0,
                language: bulkLanguage,
                limit_per_query: limit,
                queries: lines,
                results: [],
                total_cost: 0,
            });
            pollErrorsRef.current = 0;
            jobPollRef.current = window.setInterval(async () => {
                try {
                    const r = await fetch(`${baseUrl}/v1/maps/jobs/${encodeURIComponent(created.id)}`, {
                        headers: { Authorization: `Bearer ${token}` },
                    });
                    if (!r.ok) {
                        pollErrorsRef.current += 1;
                        if (pollErrorsRef.current >= 5) {
                            stopPolling();
                            setError(t('tools.maps.polling_failed', `Polling abandonné après 5 erreurs HTTP (${r.status})`));
                        }
                        return;
                    }
                    pollErrorsRef.current = 0;
                    const status: MapsJobStatusApi = await r.json();
                    setActiveJob(status);
                    if (status.status === 'completed' || status.status === 'failed' || status.status === 'cancelled') {
                        stopPolling();
                        const allPois: Poi[] = status.results.flatMap(r => r.pois);
                        setPois(allPois);
                        setMeta({
                            latency_ms: status.results.reduce((s, r) => s + r.latency_ms, 0),
                            cost: status.total_cost,
                            cached: false,
                        });
                    }
                } catch {
                    pollErrorsRef.current += 1;
                    if (pollErrorsRef.current >= 5) {
                        stopPolling();
                        setError(t('tools.maps.polling_failed_net', 'Polling abandonné après 5 erreurs réseau'));
                    }
                }
            }, 1500);
        } catch (e: unknown) {
            setError((e as Error).message || 'enqueue failed');
        } finally {
            setEnqueueing(false);
        }
    }, [bulkText, bulkLanguage, enqueueing, limit, stopPolling, t]);

    const exportPois = useCallback((format: 'csv' | 'json') => {
        if (pois.length === 0) return;
        const q = commandLine.trim().replace(/^maps?\s+/, '') || 'pois';
        const slug = q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || 'pois';
        const filename = `${slug}-${pois.length}.${format}`;
        let content: string;
        let mime: string;
        if (format === 'json') {
            content = JSON.stringify({ query: q, location, count: pois.length, pois }, null, 2);
            mime = 'application/json;charset=utf-8';
        } else {
            const cols = ['title', 'category', 'address', 'rating', 'review_count', 'phone', 'website', 'hours_text', 'lat', 'lng', 'price_range', 'google_url'];
            const esc = (v: unknown) => {
                if (v == null) return '';
                const s = String(v).replace(/"/g, '""').replace(/\r?\n/g, ' ');
                return /[,"\n]/.test(s) ? `"${s}"` : s;
            };
            const rows = pois.map(p => cols.map(c => esc((p as unknown as Record<string, unknown>)[c])).join(','));
            content = [cols.join(','), ...rows].join('\n');
            mime = 'text/csv;charset=utf-8';
        }
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, [pois, commandLine, location]);

    const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [
        ...(location ? [{ label: location.slice(0, 16) }] : []),
        { label: `≤${limit} POIs` },
    ];

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="maps"
                i18nKey="tools.maps"
                meta={{ price: '0.005€/POI', p50: 4200, p99: 18000, sla: 99.5, rate: 6 }}
            />

            {/* Layout : console + 2-panneaux. Pas de MiniRail à droite car la map prend la place. */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, gap: 12 }}>
                <ToolConsole
                    command="maps"
                    latency={latency}
                    loading={searching || enqueueing}
                    footer={
                        <ToolPrompt
                            i18nKey="tools.maps"
                            cwdPath="maps"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={searching ? cancelSearch : submit}
                            loading={false}
                            pills={pills}
                        />
                    }
                >
                    {!request && pois.length === 0 && !error && !activeJob && (
                        <div className="st-console-empty">
                            <pre className="st-ascii">{`
   ╭──────────────────────────────╮
   │   /v1/maps  ▸  prêt          │
   │   ex: "boulangerie Paris 11" │
   ╰──────────────────────────────╯
`}</pre>
                            <div className="st-ready">
                                {t('tools.maps.output.ready', 'tape une requête POI puis Entrée')}
                            </div>
                        </div>
                    )}

                    {request && (
                        <pre className="st-block st-block-req">
                            <span className="st-com">// requête</span>{'\n'}
                            <span className="st-box">{'┌─ POST /v1/maps/search ─────────────── '}</span>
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

                    {/* Stream stats */}
                    {(pois.length > 0 || searching) && !error && (
                        <div style={{
                            display: 'flex',
                            gap: 16,
                            padding: '8px 0',
                            borderBottom: '1px dashed var(--ra-border)',
                            marginBottom: 12,
                            fontSize: 11,
                            color: 'var(--ra-fg-2)',
                            flexWrap: 'wrap',
                        }}>
                            <span style={{ color: 'var(--ra-accent)' }}>{pois.length} POIs</span>
                            {meta && (
                                <>
                                    <span>{(meta.latency_ms / 1000).toFixed(2)}s</span>
                                    <span style={{ color: 'var(--ra-warn)' }}>${meta.cost.toFixed(3)}</span>
                                    {meta.cached && <span style={{ color: 'var(--ra-warn)' }}>cached</span>}
                                </>
                            )}
                            {pois.length > 0 && (
                                <>
                                    <span style={{ marginLeft: 'auto' }} />
                                    <button onClick={() => exportPois('json')} style={exportBtnStyle}>
                                        <Download size={10} /> json
                                    </button>
                                    <button onClick={() => exportPois('csv')} style={exportBtnStyle}>
                                        <Download size={10} /> csv
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                    {/* Bulk job status */}
                    {activeJob && (
                        <pre className="st-block st-block-meta" style={{ marginBottom: 12 }}>
                            <span className="st-com">// bulk job</span>{'\n'}
                            <span className="st-box">{'┌─ '}</span>
                            <span className="st-warn">{activeJob.status}</span>
                            <span className="st-box">{` — ${activeJob.completed}/${activeJob.total} requêtes`}</span>
                            <span className="st-box">{' ' + '─'.repeat(Math.max(0, 60 - activeJob.status.length)) + '┐'}</span>{'\n'}
                            {activeJob.results.slice(0, 8).map((r, i) => (
                                <Fragment key={i}>
                                    <span className="st-box">│ </span>
                                    <span className={r.error ? 'st-err' : 'st-ok'}>{r.error ? '✗' : '✓'}</span>
                                    <span className="st-com">{` ${(r.query || '').slice(0, 40).padEnd(40)} `}</span>
                                    <span className="st-num">{r.count} POIs</span>
                                    {r.error && <><span className="st-sep">{' — '}</span><span className="st-err">{r.error.slice(0, 30)}</span></>}
                                    {'\n'}
                                </Fragment>
                            ))}
                            {activeJob.results.length > 8 && (
                                <>
                                    <span className="st-box">│ </span>
                                    <span className="st-com">…+{activeJob.results.length - 8} autres requêtes</span>
                                    {'\n'}
                                </>
                            )}
                            <span className="st-box">{`└─ total ${activeJob.total_cost.toFixed(4)}€ ${'─'.repeat(50)}┘`}</span>
                        </pre>
                    )}

                    {/* Layout 2-panneaux : list + map */}
                    {pois.length > 0 && (
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: 12,
                            minHeight: 460,
                            maxHeight: 600,
                        }}>
                            {/* PANEL LIST */}
                            <div style={{
                                border: '1px solid var(--ra-border)',
                                background: 'var(--ra-bg-1)',
                                overflowY: 'auto',
                                maxHeight: 600,
                            }}>
                                {pois.map((p, i) => (
                                    <PoiRow
                                        key={i}
                                        poi={p}
                                        idx={i}
                                        active={hoveredIdx === i || viewerIdx === i}
                                        onHover={() => setHoveredIdx(i)}
                                        onLeave={() => setHoveredIdx(null)}
                                        onOpen={() => setViewerIdx(i)}
                                    />
                                ))}
                            </div>

                            {/* PANEL MAP */}
                            <div style={{
                                border: '1px solid var(--ra-border)',
                                background: 'var(--ra-bg-0)',
                                position: 'relative',
                                overflow: 'hidden',
                            }}>
                                <Suspense fallback={
                                    <div style={{
                                        height: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--ra-fg-2)',
                                        fontSize: 11,
                                    }}>
                                        <Loader2 size={14} className="animate-spin" />
                                        <span style={{ marginLeft: 8 }}>chargement de la carte…</span>
                                    </div>
                                }>
                                    <MapView
                                        pois={pois}
                                        hoveredIdx={hoveredIdx}
                                        onMarkerClick={(i: number) => setViewerIdx(i)}
                                    />
                                </Suspense>
                            </div>
                        </div>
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
            </div>

            {/* Options + bulk */}
            <div className="st-opts" data-open={optsOpen}>
                <div className="st-opts-head" onClick={() => setOptsOpen(v => !v)} role="button" tabIndex={0}>
                    <span className="st-opts-caret">▸</span>
                    <span>{t('tools.maps.options.title', 'options souris + bulk')}</span>
                </div>
                <div className="st-opts-body">
                    <FieldInput
                        label={t('tools.maps.options.location', 'localisation (filtre)')}
                        value={location}
                        onChange={setLocation}
                        placeholder="Paris 11, Lyon, NY"
                    />
                    <FieldSelect<string>
                        label={t('tools.maps.options.limit', 'POIs max par requête')}
                        value={String(limit)}
                        onChange={(v) => setLimit(parseInt(v, 10) || 20)}
                        options={[
                            { value: '10', label: '10' },
                            { value: '20', label: '20' },
                            { value: '30', label: '30' },
                            { value: '50', label: '50' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.maps.options.lang', 'langue (bulk)')}
                        value={bulkLanguage}
                        onChange={setBulkLanguage}
                        options={[
                            { value: 'fr', label: 'fr · Français' },
                            { value: 'en', label: 'en · English' },
                            { value: 'es', label: 'es · Español' },
                            { value: 'de', label: 'de · Deutsch' },
                            { value: 'it', label: 'it · Italiano' },
                            { value: 'pt', label: 'pt · Português' },
                        ]}
                    />
                    <FieldTextarea
                        label={t('tools.maps.options.bulk', 'bulk : 1 requête par ligne (max 100)')}
                        value={bulkText}
                        onChange={setBulkText}
                        placeholder={'restaurants Paris 11\nboulangeries Lyon\nvétérinaires Bordeaux'}
                        rows={5}
                    />
                    <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                            onClick={enqueueBulk}
                            disabled={enqueueing || bulkText.trim().length === 0}
                            className="st-run"
                        >
                            {enqueueing ? '…enqueue' : 'lancer bulk'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Drawer détail POI */}
            {viewerIdx !== null && pois[viewerIdx] && (
                <PoiDrawer
                    poi={pois[viewerIdx]}
                    onClose={() => setViewerIdx(null)}
                />
            )}
        </div>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Sous-composants
   ──────────────────────────────────────────────────────────────────────────── */

const exportBtnStyle: React.CSSProperties = {
    background: 'transparent',
    border: '1px solid var(--ra-border)',
    color: 'var(--ra-fg-1)',
    fontFamily: 'inherit',
    fontSize: 10,
    padding: '3px 8px',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    textTransform: 'uppercase',
    letterSpacing: '0.1em',
};

function PoiRow({
    poi, idx, active, onHover, onLeave, onOpen,
}: {
    poi: Poi;
    idx: number;
    active: boolean;
    onHover: () => void;
    onLeave: () => void;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            onMouseEnter={onHover}
            onMouseLeave={onLeave}
            onClick={onOpen}
            style={{
                display: 'flex',
                width: '100%',
                gap: 10,
                padding: '10px 12px',
                background: active ? 'var(--ra-bg-2)' : 'transparent',
                borderBottom: '1px solid var(--ra-border)',
                borderLeft: active ? '2px solid var(--ra-accent)' : '2px solid transparent',
                cursor: 'pointer',
                textAlign: 'left',
                fontFamily: 'inherit',
                color: 'inherit',
                transition: 'background 80ms linear',
            }}
        >
            <span style={{
                color: 'var(--ra-fg-3)',
                fontSize: 10,
                minWidth: 24,
                textAlign: 'right',
                paddingTop: 2,
                fontVariantNumeric: 'tabular-nums',
            }}>
                {String(idx + 1).padStart(2, '0')}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                    color: active ? 'var(--ra-accent)' : 'var(--ra-fg-0)',
                    fontSize: 13,
                    fontWeight: 500,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                }}>
                    {poi.title}
                </div>
                {poi.category && (
                    <div style={{ color: 'var(--ra-fg-3)', fontSize: 10, marginTop: 2 }}>
                        {poi.category}
                    </div>
                )}
                <div style={{ display: 'flex', gap: 10, marginTop: 4, fontSize: 10, color: 'var(--ra-fg-2)' }}>
                    {poi.rating != null && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Star size={9} style={{ color: 'var(--ra-warn)' }} />
                            <span>{poi.rating.toFixed(1)}</span>
                            {poi.review_count != null && <span style={{ color: 'var(--ra-fg-3)' }}>({fmtReviews(poi.review_count)})</span>}
                        </span>
                    )}
                    {poi.price_range && <span>{poi.price_range}</span>}
                    {poi.address && (
                        <span style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1,
                        }}>
                            {poi.address}
                        </span>
                    )}
                </div>
            </div>
            <ChevronRight size={11} style={{ color: 'var(--ra-fg-3)', marginTop: 4 }} />
        </button>
    );
}

function PoiDrawer({ poi, onClose }: { poi: Poi; onClose: () => void }) {
    const [reviews, setReviews] = useState<Review[] | null>(null);
    const [loadingReviews, setLoadingReviews] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleLoadReviews = async () => {
        setLoadingReviews(true);
        const data = await fetchReviews(poi.google_url, 20);
        setReviews(data?.reviews ?? []);
        setLoadingReviews(false);
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(JSON.stringify(poi, null, 2)).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.55)',
                zIndex: 999,
                display: 'flex',
                justifyContent: 'flex-end',
            }}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: 480,
                    maxWidth: '92%',
                    height: '100%',
                    background: 'var(--ra-bg-1)',
                    borderLeft: '1px solid var(--ra-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    fontSize: 12.5,
                    color: 'var(--ra-fg-1)',
                    overflowY: 'auto',
                }}
            >
                <header style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--ra-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    position: 'sticky',
                    top: 0,
                    background: 'var(--ra-bg-2)',
                    zIndex: 1,
                }}>
                    <MapPin size={14} style={{ color: 'var(--ra-accent)' }} />
                    <span style={{
                        flex: 1,
                        color: 'var(--ra-fg-0)',
                        fontWeight: 600,
                        fontSize: 14,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                        {poi.title}
                    </span>
                    <button onClick={handleCopy} style={exportBtnStyle}>
                        {copied ? <Check size={10} /> : <Copy size={10} />} json
                    </button>
                    <button onClick={onClose} style={exportBtnStyle}>
                        <X size={10} />
                    </button>
                </header>

                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {poi.thumbnail_url && (
                        <img
                            src={poi.thumbnail_url}
                            alt={poi.title}
                            loading="lazy"
                            style={{
                                width: '100%',
                                maxHeight: 200,
                                objectFit: 'cover',
                                border: '1px solid var(--ra-border)',
                            }}
                        />
                    )}

                    <DrawerKV k="catégorie" v={poi.category} />
                    <DrawerKV k="adresse" v={poi.address} />
                    <DrawerKV
                        k="note"
                        v={poi.rating != null
                            ? `${poi.rating.toFixed(1)} ★  (${fmtReviews(poi.review_count)} avis)`
                            : undefined}
                    />
                    <DrawerKV k="téléphone" v={poi.phone} icon={<Phone size={10} />} />
                    {poi.website && (
                        <DrawerLink
                            label="site web"
                            href={poi.website}
                            icon={<Globe size={10} />}
                        />
                    )}
                    <DrawerKV k="horaires" v={poi.hours_text} icon={<Clock size={10} />} />
                    <DrawerLink
                        label="ouvrir sur google maps"
                        href={poi.google_url}
                        icon={<ExternalLink size={10} />}
                    />

                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px dashed var(--ra-border)' }}>
                        {!reviews && !loadingReviews && (
                            <button
                                onClick={handleLoadReviews}
                                className="st-run"
                                style={{ width: '100%' }}
                            >
                                charger les avis
                            </button>
                        )}
                        {loadingReviews && (
                            <div style={{ color: 'var(--ra-fg-2)', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <Loader2 size={12} className="animate-spin" /> chargement des avis…
                            </div>
                        )}
                        {reviews && reviews.length === 0 && (
                            <div style={{ color: 'var(--ra-fg-3)', fontSize: 11 }}>aucun avis disponible</div>
                        )}
                        {reviews && reviews.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{
                                    color: 'var(--ra-fg-3)',
                                    fontSize: 10,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.18em',
                                }}>
                                    {reviews.length} avis
                                </div>
                                {reviews.map((r, i) => (
                                    <div key={i} style={{
                                        border: '1px solid var(--ra-border)',
                                        background: 'var(--ra-bg-0)',
                                        padding: 10,
                                        fontSize: 12,
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                                            <span style={{ color: 'var(--ra-fg-0)', fontWeight: 500 }}>
                                                {r.author || 'anonyme'}
                                            </span>
                                            <span style={{ color: 'var(--ra-warn)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                                <Star size={9} /> {r.rating ?? '—'}
                                            </span>
                                        </div>
                                        {r.date_text && (
                                            <div style={{ color: 'var(--ra-fg-3)', fontSize: 10, marginBottom: 4 }}>
                                                {r.date_text}
                                            </div>
                                        )}
                                        <div style={{ color: 'var(--ra-fg-1)', lineHeight: 1.5 }}>{r.text}</div>
                                        {r.owner_response && (
                                            <div style={{
                                                marginTop: 8,
                                                padding: '6px 8px',
                                                background: 'var(--ra-bg-1)',
                                                borderLeft: '2px solid var(--ra-accent)',
                                                color: 'var(--ra-fg-2)',
                                                fontStyle: 'italic',
                                                fontSize: 11,
                                            }}>
                                                réponse · {r.owner_response}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

function DrawerKV({ k, v, icon }: { k: string; v?: string; icon?: React.ReactNode }) {
    if (!v) return null;
    return (
        <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8, fontSize: 12 }}>
            <span style={{
                color: 'var(--ra-fg-3)',
                fontSize: 10,
                textTransform: 'uppercase',
                letterSpacing: '0.18em',
                paddingTop: 2,
            }}>
                {k}
            </span>
            <span style={{ color: 'var(--ra-fg-1)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {icon}
                <span>{v}</span>
            </span>
        </div>
    );
}

function DrawerLink({ label, href, icon }: { label: string; href: string; icon?: React.ReactNode }) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--ra-accent)',
                fontSize: 12,
                textDecoration: 'none',
                padding: '4px 0',
            }}
        >
            {icon}
            <span style={{ textDecoration: 'underline' }}>{label}</span>
        </a>
    );
}
