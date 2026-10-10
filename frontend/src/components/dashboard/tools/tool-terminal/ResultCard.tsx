/**
 * ResultCard — composant partagé pour afficher un résultat d'API tool.
 *
 * Utilisé par :
 *  - Archétype A (StreamCards) : Crawl, Batch, Monitor, Search → N×ResultCard
 *  - Archétype B (SingleResult) : Scrape, Brand, Diff, Translate, Rephrase,
 *    Embed, Route, Transcript, Documents, Map, Answer → 1×ResultCard
 *
 * Structure :
 *  ┌─────────────────────────────────────────────┐
 *  │ #idx • title                  [copy] [dl]   │ ← header
 *  ├─────────────────────────────────────────────┤
 *  │ url ou ligne de contexte                    │ ← contexte (optionnel)
 *  ├─────────────────────────────────────────────┤
 *  │ format | preview · raw · stats · json       │ ← tabs
 *  ├─────────────────────────────────────────────┤
 *  │ contenu rendu selon le tab actif            │ ← body (scroll si long)
 *  └─────────────────────────────────────────────┘
 */

import { useState, useMemo, Fragment, type ReactNode } from 'react';
import { Copy, Download, Check, Eye, FileCode, BarChart2, Braces } from 'lucide-react';
import { ColorizedJson } from './ToolOutputBlock';

export type ResultFormat = 'markdown' | 'text' | 'html' | 'json';
export type ResultViewMode = 'preview' | 'raw' | 'stats' | 'json';

export interface ResultCardProps {
    /** Index optionnel à afficher en tête (1, 2, 3…). Omis pour archétype B. */
    index?: number;
    /** Titre principal du card. */
    title: string;
    /** Ligne de contexte sous le header (URL, source, query, etc.). */
    contextLine?: string;
    /** Contenu principal à afficher dans les tabs preview/raw. */
    content: string;
    /** Format du `content`. Détermine le rendu preview + l'extension du download. */
    format: ResultFormat;
    /** Données structurées pour le tab `json`. Si omis, fallback sur `{ content, format }`. */
    rawData?: unknown;
    /** Stats personnalisées affichées dans le tab `stats`. Si omis, stats calculées
     *  automatiquement (mots, chars, lignes, etc.). */
    stats?: Array<[string, string | number]>;
    /** Filename par défaut pour le download. Auto-généré depuis title si omis. */
    downloadFilename?: string;
    /** Variant de couleur du dot du header (default : lime accent). */
    tone?: 'lime' | 'saffron' | 'error';
    /** Tabs à masquer (par défaut, toutes affichées). */
    hideTabs?: ResultViewMode[];
    /** Mode initial. Défaut : 'preview'. */
    defaultView?: ResultViewMode;
    /** Body supplémentaire rendu sous les tabs (ex: liste de sources, palette,
     *  schéma). Optionnel. */
    extraFooter?: ReactNode;
}

/* ────────────────────────────────────────────────────────────────────────────
   Composant principal
   ──────────────────────────────────────────────────────────────────────────── */

export function ResultCard({
    index,
    title,
    contextLine,
    content,
    format,
    rawData,
    stats,
    downloadFilename,
    tone = 'lime',
    hideTabs,
    defaultView = 'preview',
    extraFooter,
}: ResultCardProps) {
    const [view, setView] = useState<ResultViewMode>(defaultView);
    const [copied, setCopied] = useState(false);

    const toneColor = tone === 'error' ? 'var(--ra-error)'
        : tone === 'saffron' ? 'var(--ra-warn)'
        : 'var(--ra-accent)';

    const handleCopy = () => {
        navigator.clipboard.writeText(content).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    const handleDownload = () => {
        const ext = format === 'markdown' ? 'md'
            : format === 'html' ? 'html'
            : format === 'json' ? 'json'
            : 'txt';
        const mime = format === 'markdown' ? 'text/markdown'
            : format === 'html' ? 'text/html'
            : format === 'json' ? 'application/json'
            : 'text/plain';
        const slug = (downloadFilename || title)
            .replace(/[^a-zA-Z0-9-_]/g, '-').replace(/-+/g, '-').slice(0, 60) || 'result';
        const blob = new Blob([content], { type: `${mime};charset=utf-8` });
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u;
        a.download = `${slug}.${ext}`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
    };

    const allTabs: ResultViewMode[] = ['preview', 'raw', 'stats', 'json'];
    const visibleTabs = allTabs.filter(t => !hideTabs?.includes(t));

    const computedStats = useMemo(() => stats ?? computeDefaultStats(content), [stats, content]);
    const jsonBlob = useMemo(
        () => JSON.stringify(rawData ?? { content, format }, null, 2),
        [rawData, content, format],
    );

    return (
        <article style={CARD_STYLE}>
            {/* Header : index + dot + title + actions */}
            <header style={HEADER_STYLE}>
                {index != null && (
                    <span style={{ color: 'var(--ra-fg-3)', fontSize: 11, minWidth: 28 }}>
                        #{index}
                    </span>
                )}
                <span style={{
                    width: 7, height: 7, borderRadius: '50%',
                    background: toneColor,
                    boxShadow: `0 0 6px ${toneColor}`,
                    flexShrink: 0,
                }} />
                <span style={TITLE_STYLE}>
                    {title || 'sans titre'}
                </span>
                <IconBtn onClick={handleCopy} title="copier">
                    {copied ? <Check size={11} /> : <Copy size={11} />}
                </IconBtn>
                <IconBtn onClick={handleDownload} title="télécharger">
                    <Download size={11} />
                </IconBtn>
            </header>

            {/* Context line (URL, source, etc.) */}
            {contextLine && (
                <div style={CONTEXT_STYLE}>
                    {contextLine}
                </div>
            )}

            {/* Tabs */}
            {visibleTabs.length > 1 && (
                <div style={TABS_STYLE}>
                    <span style={{
                        color: 'var(--ra-accent)',
                        borderBottom: '2px solid var(--ra-accent)',
                        paddingBottom: 4,
                        flexShrink: 0,
                    }}>
                        {format}
                    </span>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        {visibleTabs.map((m) => (
                            <button
                                key={m}
                                onClick={() => setView(m)}
                                style={tabBtnStyle(view === m)}
                                aria-pressed={view === m}
                            >
                                {m === 'preview' && <Eye size={10} />}
                                {m === 'raw' && <FileCode size={10} />}
                                {m === 'stats' && <BarChart2 size={10} />}
                                {m === 'json' && <Braces size={10} />}
                                {m}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Body : selon le tab actif */}
            <div style={BODY_STYLE}>
                {view === 'preview' && <PreviewView content={content} format={format} />}
                {view === 'raw' && <RawView content={content} />}
                {view === 'stats' && <StatsView rows={computedStats} />}
                {view === 'json' && <JsonView json={jsonBlob} />}
            </div>

            {extraFooter && (
                <div style={{
                    padding: '12px 16px',
                    borderTop: '1px solid var(--ra-border)',
                    background: 'var(--ra-bg-0)',
                }}>
                    {extraFooter}
                </div>
            )}
        </article>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Tab views
   ──────────────────────────────────────────────────────────────────────────── */

function PreviewView({ content, format }: { content: string; format: ResultFormat }) {
    if (!content) {
        return (
            <div style={{ color: 'var(--ra-fg-3)', fontStyle: 'italic', fontSize: 12 }}>
                contenu vide
            </div>
        );
    }
    if (format === 'html') {
        return (
            <div
                style={PREVIEW_TEXT_STYLE}
                dangerouslySetInnerHTML={{ __html: content }}
            />
        );
    }
    if (format === 'text' || format === 'json') {
        return (
            <pre style={{ ...PREVIEW_TEXT_STYLE, margin: 0, whiteSpace: 'pre-wrap' }}>
                {content}
            </pre>
        );
    }
    // markdown
    return (
        <div
            style={PREVIEW_TEXT_STYLE}
            dangerouslySetInnerHTML={{ __html: renderMarkdownLite(content) }}
        />
    );
}

function RawView({ content }: { content: string }) {
    return (
        <pre style={{
            margin: 0,
            color: 'var(--ra-fg-1)',
            fontSize: 12,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontFamily: 'inherit',
        }}>
            {content || <span style={{ color: 'var(--ra-fg-3)', fontStyle: 'italic' }}>contenu vide</span>}
        </pre>
    );
}

function StatsView({ rows }: { rows: Array<[string, string | number]> }) {
    return (
        <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 1,
            background: 'var(--ra-border)',
            border: '1px solid var(--ra-border)',
            fontSize: 12,
        }}>
            {rows.map(([k, v]) => (
                <div key={k} style={{
                    background: 'var(--ra-bg-1)',
                    padding: '10px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                }}>
                    <span style={{ color: 'var(--ra-fg-3)', letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: 10 }}>
                        {k}
                    </span>
                    <span style={{ color: 'var(--ra-fg-0)', fontWeight: 600 }}>{v}</span>
                </div>
            ))}
        </div>
    );
}

function JsonView({ json }: { json: string }) {
    return (
        <pre style={{
            margin: 0,
            fontSize: 11,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontFamily: 'inherit',
        }}>
            {json.split('\n').map((line, i) => (
                <Fragment key={i}>
                    <ColorizedJson value={line} />
                    {'\n'}
                </Fragment>
            ))}
        </pre>
    );
}

/* ────────────────────────────────────────────────────────────────────────────
   Helpers internes
   ──────────────────────────────────────────────────────────────────────────── */

function IconBtn({ children, onClick, title }: { children: ReactNode; onClick: () => void; title?: string }) {
    return (
        <button
            onClick={onClick}
            title={title}
            style={{
                background: 'transparent',
                border: '1px solid var(--ra-border)',
                color: 'var(--ra-fg-1)',
                padding: '4px 8px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                fontFamily: 'inherit',
            }}
        >
            {children}
        </button>
    );
}

function computeDefaultStats(content: string): Array<[string, string | number]> {
    const lines = content.split('\n').length;
    const chars = content.length;
    const words = (content.match(/\b[\p{L}\p{N}]+\b/gu) || []).length;
    const headings = (content.match(/^#{1,6}\s+/gm) || []).length;
    const links = (content.match(/\[[^\]]+\]\([^)]+\)/g) || []).length;
    const images = (content.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length;
    const readingMinutes = Math.max(1, Math.round(words / 220));
    return [
        ['mots', words.toLocaleString('fr-FR')],
        ['caractères', chars.toLocaleString('fr-FR')],
        ['lignes', lines.toLocaleString('fr-FR')],
        ['titres', headings],
        ['liens', links],
        ['images', images],
        ['lecture', `~${readingMinutes} min`],
    ];
}

/**
 * Mini renderer markdown. Headings, paragraphs, lists, links, images, code,
 * blockquotes, inline code. Escape HTML pour XSS. Pas de dépendance.
 */
export function renderMarkdownLite(md: string): string {
    const esc = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    let html = md.replace(/```([a-z]*)\n([\s\S]*?)```/g, (_m, lang, code) =>
        `<pre style="background:var(--ra-bg-0);border:1px solid var(--ra-border);padding:10px;overflow:auto;font-size:11px;"><code data-lang="${esc(lang)}">${esc(code)}</code></pre>`);

    html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, src) =>
        `<img src="${esc(src)}" alt="${esc(alt)}" style="max-width:100%;height:auto;margin:8px 0;border:1px solid var(--ra-border);" loading="lazy" />`);

    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, text, href) =>
        `<a href="${esc(href)}" target="_blank" rel="noreferrer" style="color:var(--ra-accent);text-decoration:underline;">${esc(text)}</a>`);

    html = html.replace(/^######\s+(.+)$/gm, '<h6 style="font-size:11px;margin:10px 0 4px;color:var(--ra-fg-0);">$1</h6>');
    html = html.replace(/^#####\s+(.+)$/gm, '<h5 style="font-size:12px;margin:10px 0 4px;color:var(--ra-fg-0);">$1</h5>');
    html = html.replace(/^####\s+(.+)$/gm, '<h4 style="font-size:13px;margin:12px 0 4px;color:var(--ra-fg-0);">$1</h4>');
    html = html.replace(/^###\s+(.+)$/gm, '<h3 style="font-size:14px;margin:14px 0 6px;color:var(--ra-fg-0);">$1</h3>');
    html = html.replace(/^##\s+(.+)$/gm, '<h2 style="font-size:16px;margin:16px 0 6px;color:var(--ra-fg-0);">$1</h2>');
    html = html.replace(/^#\s+(.+)$/gm, '<h1 style="font-size:18px;margin:18px 0 8px;color:var(--ra-fg-0);">$1</h1>');

    html = html.replace(/^>\s+(.+)$/gm, '<blockquote style="border-left:2px solid var(--ra-accent);padding-left:10px;color:var(--ra-fg-2);margin:6px 0;">$1</blockquote>');

    html = html.replace(/`([^`]+)`/g, (_m, code) =>
        `<code style="background:var(--ra-bg-0);padding:1px 4px;font-size:11px;">${esc(code)}</code>`);

    html = html.replace(/(^[ \t]*[-*]\s+.+(?:\n|$))+/gm, (m) => {
        const items = m.split('\n').filter((l) => /^[ \t]*[-*]\s+/.test(l))
            .map((l) => `<li>${l.replace(/^[ \t]*[-*]\s+/, '')}</li>`).join('');
        return `<ul style="padding-left:18px;margin:8px 0;color:var(--ra-fg-1);">${items}</ul>`;
    });

    html = html.replace(/(^[ \t]*\d+\.\s+.+(?:\n|$))+/gm, (m) => {
        const items = m.split('\n').filter((l) => /^[ \t]*\d+\.\s+/.test(l))
            .map((l) => `<li>${l.replace(/^[ \t]*\d+\.\s+/, '')}</li>`).join('');
        return `<ol style="padding-left:18px;margin:8px 0;color:var(--ra-fg-1);">${items}</ol>`;
    });

    html = html.replace(/(^(?!<[a-z]|<\/|$).+(?:\n(?!<[a-z]|<\/|$).+)*)/gm, '<p style="margin:6px 0;">$1</p>');

    return html;
}

/* ────────────────────────────────────────────────────────────────────────────
   Styles inline (gardés ici pour que ResultCard soit autoportant)
   ──────────────────────────────────────────────────────────────────────────── */

const CARD_STYLE: React.CSSProperties = {
    background: 'var(--ra-bg-1)',
    border: '1px solid var(--ra-border)',
    overflow: 'hidden',
};

const HEADER_STYLE: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 14px',
    borderBottom: '1px solid var(--ra-border)',
    background: 'var(--ra-bg-2)',
};

const TITLE_STYLE: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    color: 'var(--ra-fg-0)',
    fontSize: 13,
    fontWeight: 600,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
};

const CONTEXT_STYLE: React.CSSProperties = {
    padding: '6px 14px',
    background: 'var(--ra-bg-0)',
    borderBottom: '1px solid var(--ra-border)',
    fontSize: 11,
    color: 'var(--ra-accent)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
};

const TABS_STYLE: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '6px 14px',
    borderBottom: '1px solid var(--ra-border)',
    background: 'var(--ra-bg-2)',
    fontSize: 10,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    gap: 8,
    flexWrap: 'wrap',
};

const BODY_STYLE: React.CSSProperties = {
    padding: '14px 16px',
    maxHeight: 520,
    overflow: 'auto',
};

const PREVIEW_TEXT_STYLE: React.CSSProperties = {
    color: 'var(--ra-fg-1)',
    fontSize: 13,
    lineHeight: 1.6,
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
};

function tabBtnStyle(active: boolean): React.CSSProperties {
    return {
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        color: active ? 'var(--ra-accent)' : 'var(--ra-fg-2)',
        borderBottom: active ? '2px solid var(--ra-accent)' : '2px solid transparent',
        paddingBottom: 4,
        fontFamily: 'inherit',
        fontSize: 'inherit',
        letterSpacing: 'inherit',
        textTransform: 'inherit',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
    };
}
