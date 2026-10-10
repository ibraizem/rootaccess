import { useEffect, useRef, useState, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useToolPrefs } from '../../../hooks/useToolPrefs';
import { ToolHeader } from './tool-terminal/ToolHeader';
import { ToolConsole } from './tool-terminal/ToolConsole';
import { ToolPrompt } from './tool-terminal/ToolPrompt';
import { ToolMiniRail } from './tool-terminal/ToolMiniRail';
import { ColorizedJson } from './tool-terminal/ToolOutputBlock';
import { ResultCard, type ResultFormat } from './tool-terminal/ResultCard';
import {
    FieldInput,
    FieldSelect,
    FieldToggle,
} from './tool-terminal/ToolTerminal';
import { CrawlResultBody } from '../../products/CrawlResultBody';
import './tool-terminal.css';

type Format = 'markdown' | 'text' | 'html';

type CrawlPrefs = {
    depth: string;
    maxPages: string;
    format: Format;
    stealth: boolean;
    respectRobots: boolean;
    allowSubdomains: boolean;
    [k: string]: unknown;
};

const DEFAULT_PREFS: CrawlPrefs = {
    depth: '2',
    maxPages: '50',
    format: 'markdown',
    stealth: false,
    respectRobots: true,
    allowSubdomains: false,
};

interface CrawlPage {
    url: string;
    title: string;
    content: string;
    depth: number;
    links_found: number;
}
interface PageEntry { idx: number; page: CrawlPage }
interface PageErrorEntry { idx: number; url: string; error: string }

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function fmtTimestamp(d = new Date()) {
    return d.toTimeString().slice(0, 8);
}

export function CrawlTool() {
    const { t } = useTranslation();
    const [prefs, setPrefs] = useToolPrefs<CrawlPrefs>('crawl', DEFAULT_PREFS);

    const [commandLine, setCommandLine] = useState('');
    const [pages, setPages] = useState<PageEntry[]>([]);
    const [pageErrors, setPageErrors] = useState<PageErrorEntry[]>([]);
    const [done, setDone] = useState<{ total: number; latency_ms: number; cost: number } | null>(null);
    const [streaming, setStreaming] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [latency, setLatency] = useState<number | null>(null);
    const [optsOpen, setOptsOpen] = useState(false);
    const [request, setRequest] = useState<{ payload: unknown; ts: string; url: string } | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => () => { abortRef.current?.abort(); }, []);

    const handleExecute = async () => {
        if (streaming) { abortRef.current?.abort(); return; }
        const tokens = commandLine.trim().split(/\s+/).filter(t => t && t !== 'crawl');
        let url = '';
        const overrides: Partial<CrawlPrefs> = {};
        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (tok === '--url' && tokens[i + 1]) url = normalizeUrl(tokens[++i]);
            else if (tok === '--depth' && tokens[i + 1]) overrides.depth = tokens[++i];
            else if (tok === '--max' && tokens[i + 1]) overrides.maxPages = tokens[++i];
            else if (tok === '--format' && tokens[i + 1]) {
                const v = tokens[++i].toLowerCase();
                if (v === 'markdown' || v === 'text' || v === 'html') overrides.format = v;
            } else if (tok === '--stealth') overrides.stealth = true;
            else if (tok === '--no-robots') overrides.respectRobots = false;
            else if (tok === '--subdomains') overrides.allowSubdomains = true;
            else if (!tok.startsWith('--') && !url) url = normalizeUrl(tok);
        }
        if (!url) return;

        const merged: CrawlPrefs = { ...prefs, ...overrides };
        setPages([]); setPageErrors([]); setDone(null); setError(null); setLatency(null);
        const payload = {
            url,
            max_depth: parseInt(merged.depth, 10),
            max_pages: parseInt(merged.maxPages, 10),
            format: merged.format,
            ...(merged.stealth ? { stealth: true } : {}),
            // Câblage backend : `respect_robots` défaut true côté serveur, on n'envoie
            // que si l'user a coché "ignorer robots.txt". Idem subdomains.
            ...(merged.respectRobots ? {} : { respect_robots: false }),
            ...(merged.allowSubdomains ? { allow_subdomains: true } : {}),
        };
        setRequest({ payload, ts: fmtTimestamp(), url });
        setStreaming(true);

        const start = performance.now();
        const ac = new AbortController();
        abortRef.current = ac;
        const token = localStorage.getItem('zl_token') || '';
        if (!token) {
            setStreaming(false);
            setError(t('tools.crawl.error_session', 'Session expirée. Reconnecte-toi.'));
            return;
        }
        const baseUrl = import.meta.env.VITE_API_URL || '';

        try {
            const resp = await fetch(`${baseUrl}/v1/crawl/stream`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'Accept': 'text/event-stream',
                },
                body: JSON.stringify(payload),
                signal: ac.signal,
            });
            if (!resp.ok || !resp.body) {
                const txt = await resp.text().catch(() => '');
                throw new Error(`HTTP ${resp.status}${txt ? ` — ${txt.slice(0, 200)}` : ''}`);
            }
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            for (;;) {
                const { done: streamDone, value } = await reader.read();
                if (streamDone) break;
                buffer += decoder.decode(value, { stream: true });
                let idx;
                while ((idx = buffer.indexOf('\n\n')) !== -1) {
                    const raw = buffer.slice(0, idx);
                    buffer = buffer.slice(idx + 2);
                    const dataLine = raw.split('\n').find((l) => l.startsWith('data:'));
                    if (!dataLine) continue;
                    const data = dataLine.slice(5).trim();
                    if (!data) continue;
                    try {
                        const evt = JSON.parse(data);
                        switch (evt.event) {
                            case 'page':
                                setPages(prev => [...prev, { idx: evt.index, page: evt.page as CrawlPage }]);
                                break;
                            case 'page_error':
                                setPageErrors(prev => [...prev, { idx: evt.index, url: evt.url, error: evt.error }]);
                                break;
                            case 'done':
                                setDone({ total: evt.total_pages, latency_ms: evt.latency_ms, cost: evt.cost });
                                break;
                            case 'error':
                                setError(evt.message || 'crawl failed');
                                break;
                        }
                    } catch { /* malformed event, ignore */ }
                }
            }
            setLatency(Math.round(performance.now() - start));
        } catch (err: unknown) {
            const e = err as { name?: string; message?: string };
            if (e.name !== 'AbortError') {
                setError(e.message || t('tools.crawl.error_failed', 'crawl failed'));
            }
            setLatency(Math.round(performance.now() - start));
        } finally {
            setStreaming(false);
            abortRef.current = null;
        }
    };

    const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
    pills.push({ label: `d≤${prefs.depth}` });
    pills.push({ label: `≤${prefs.maxPages}p` });
    if (prefs.format !== 'markdown') pills.push({ label: prefs.format });
    if (prefs.stealth) pills.push({ label: 'stealth', tone: 'saffron' });
    if (!prefs.respectRobots) pills.push({ label: 'no-robots', tone: 'saffron' });
    if (prefs.allowSubdomains) pills.push({ label: 'subdomains' });

    return (
        <div className="tool-terminal">
            <ToolHeader
                command="crawl"
                i18nKey="tools.crawl"
                meta={{ price: '0.0005€/page', p50: 1200, p99: 6800, sla: 99.5, rate: 30 }}
            />

            <div className="st-grid">
                <ToolConsole
                    command="crawl"
                    latency={latency}
                    loading={streaming}
                    footer={
                        <ToolPrompt
                            i18nKey="tools.crawl"
                            cwdPath="crawl"
                            value={commandLine}
                            onChange={setCommandLine}
                            onSubmit={handleExecute}
                            loading={false}
                            pills={pills}
                        />
                    }
                >
                    {!request && !error && pages.length === 0 && (
                        <div className="st-console-empty">
                            <pre className="st-ascii">{`
   ╭──────────────────────────────╮
   │   /v1/crawl  ▸  prêt         │
   │   les pages stream en live   │
   ╰──────────────────────────────╯
`}</pre>
                            <div className="st-ready">{t('tools.crawl.output.ready', 'tape une URL puis Entrée')}</div>
                        </div>
                    )}

                    {request && (
                        <pre className="st-block st-block-req">
                            <span className="st-com">// requête</span>{'\n'}
                            <span className="st-box">{'┌─ POST /v1/crawl/stream ──────────────── '}</span>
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

                    {/* Stream stats bar */}
                    {(pages.length > 0 || pageErrors.length > 0 || streaming) && (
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
                                <span>{request?.url}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <span>{pages.length + pageErrors.length} pages</span>
                                <span style={{ color: 'var(--ra-accent)' }}>{pages.length} ok</span>
                                {pageErrors.length > 0 && (
                                    <span style={{ color: 'var(--ra-error)' }}>{pageErrors.length} ko</span>
                                )}
                                {done && (
                                    <>
                                        <span>{(done.latency_ms / 1000).toFixed(1)}s</span>
                                        <span style={{ color: 'var(--ra-warn)' }}>{done.cost.toFixed(4)}€</span>
                                    </>
                                )}
                                {streaming && (
                                    <button
                                        onClick={() => abortRef.current?.abort()}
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
                                        <X size={11} /> stop
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Page cards — utilise ResultCard partagé (archétype A) */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {pages.map(({ idx, page }) => (
                            <ResultCard
                                key={`p-${idx}`}
                                index={idx}
                                title={page.title || 'page sans titre'}
                                contextLine={page.url}
                                content={page.content}
                                format={prefs.format as ResultFormat}
                                rawData={page}
                                stats={[
                                    ['format', prefs.format],
                                    ['profondeur', page.depth],
                                    ['liens sortants', page.links_found],
                                    ['chars', page.content.length.toLocaleString('fr-FR')],
                                    ['mots', (page.content.match(/\b[\p{L}\p{N}]+\b/gu) || []).length.toLocaleString('fr-FR')],
                                ]}
                                downloadFilename={`${String(idx).padStart(2, '0')}-${(page.title || page.url).slice(0, 60)}`}
                            />
                        ))}
                        {pageErrors.map((e) => (
                            <ErrorCard key={`e-${e.idx}`} entry={e} />
                        ))}
                    </div>

                    {/* Synthèse globale : agrégats + distribution depth + erreurs.
                        Apparaît seulement quand le crawl est terminé (done != null)
                        ou s'il y a des pages crawlées. Réutilise le composant
                        partagé `<CrawlResultBody>` qui sert aussi dans /product/crawl. */}
                    {(done || pages.length > 0) && (
                        <div style={{ marginTop: 12, padding: '14px 16px', border: '1px solid var(--ra-border)', background: 'var(--ra-bg-1, rgba(255,255,255,0.02))' }}>
                            <CrawlResultBody
                                data={{
                                    pages: pages.map(p => p.page),
                                    errors: pageErrors.map(e => ({ url: e.url, error: e.error })),
                                    done: done ?? undefined,
                                }}
                            />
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

                <ToolMiniRail i18nKey="tools.crawl" />
            </div>

            <div className="st-opts" data-open={optsOpen}>
                <div className="st-opts-head" onClick={() => setOptsOpen(v => !v)} role="button" tabIndex={0}>
                    <span className="st-opts-caret">▸</span>
                    <span>{t('tools.crawl.options.title', 'options souris')}</span>
                </div>
                <div className="st-opts-body">
                    <FieldInput
                        label={t('tools.crawl.options.depth', 'profondeur max (1-5)')}
                        value={prefs.depth}
                        onChange={(v) => setPrefs(p => ({ ...p, depth: v }))}
                        type="number"
                    />
                    <FieldInput
                        label={t('tools.crawl.options.max_pages', 'pages max (1-500)')}
                        value={prefs.maxPages}
                        onChange={(v) => setPrefs(p => ({ ...p, maxPages: v }))}
                        type="number"
                    />
                    <FieldSelect<Format>
                        label={t('tools.crawl.options.format', 'format')}
                        value={prefs.format}
                        onChange={(v) => setPrefs(p => ({ ...p, format: v }))}
                        options={[
                            { value: 'markdown', label: 'markdown' },
                            { value: 'text',     label: 'text' },
                            { value: 'html',     label: 'html' },
                        ]}
                    />
                    <FieldToggle
                        label={t('tools.crawl.options.stealth', 'mode furtif')}
                        sub={t('tools.crawl.options.stealth_sub', 'rendu navigateur sur chaque page, plus lent')}
                        on={prefs.stealth}
                        onToggle={() => setPrefs(p => ({ ...p, stealth: !p.stealth }))}
                    />
                    <FieldToggle
                        label={t('tools.crawl.options.no_robots', 'ignorer robots.txt')}
                        sub={t('tools.crawl.options.no_robots_sub', 'utile si le site bloque tout sauf la racine')}
                        on={!prefs.respectRobots}
                        onToggle={() => setPrefs(p => ({ ...p, respectRobots: !p.respectRobots }))}
                    />
                    <FieldToggle
                        label={t('tools.crawl.options.subdomains', 'autoriser les sous-domaines')}
                        sub={t('tools.crawl.options.subdomains_sub', 'inclut blog.x.com depuis x.com — souvent nécessaire avec www')}
                        on={prefs.allowSubdomains}
                        onToggle={() => setPrefs(p => ({ ...p, allowSubdomains: !p.allowSubdomains }))}
                    />
                </div>
            </div>
        </div>
    );
}

function ErrorCard({ entry }: { entry: PageErrorEntry }) {
    return (
        <article style={{
            background: 'rgba(255, 85, 85, 0.05)',
            border: '1px solid rgba(255, 85, 85, 0.3)',
            padding: '10px 14px',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            fontSize: 12,
        }}>
            <span style={{ color: 'var(--ra-error)', minWidth: 28, fontSize: 11 }}>#{entry.idx}</span>
            <X size={12} style={{ color: 'var(--ra-error)' }} />
            <span style={{ flex: 1, color: 'var(--ra-fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {entry.url}
            </span>
            <span style={{ color: 'var(--ra-error)', fontSize: 11 }}>{entry.error.slice(0, 80)}</span>
        </article>
    );
}
