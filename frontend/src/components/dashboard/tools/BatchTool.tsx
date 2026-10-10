import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
    FieldTextarea,
} from './tool-terminal/ToolTerminal';
import { ResultCard, type ResultFormat } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { BatchResultBody } from '../../products/MoreResultBodies';
import { X } from 'lucide-react';

type Format = 'markdown' | 'text' | 'html';
type BatchPrefs = {
    format: Format;
    bulkUrls: string;
    [k: string]: unknown;
};

const DEFAULT_PREFS: BatchPrefs = {
    format: 'markdown',
    bulkUrls: '',
};

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function collectUrls(promptInput: string, bulkInput: string): string[] {
    // prompt = csv ou une URL ; bulk = textarea options ligne par ligne
    const fromPrompt = promptInput
        .split(/[,\s]+/)
        .map(s => s.trim())
        .filter(Boolean)
        .map(normalizeUrl)
        .filter(Boolean);
    const fromBulk = bulkInput
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean)
        .map(normalizeUrl)
        .filter(Boolean);
    const combined = [...fromPrompt, ...fromBulk];
    // dedup en préservant l'ordre
    const seen = new Set<string>();
    const out: string[] = [];
    for (const u of combined) {
        if (!seen.has(u)) { seen.add(u); out.push(u); }
    }
    return out.slice(0, 50);
}

export function BatchTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<BatchPrefs, any>
            command="batch"
            endpoint="/v1/batch"
            i18nKey="tools.batch"
            storageKey="batch"
            pricing={{ price: '0.002€/url', p50: 2400, p99: 8200, sla: 99.5 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line, p) => {
                const cleaned = line.trim().replace(/^batch\s+/, '');
                const urls = collectUrls(cleaned, p.bulkUrls);
                return urls.length ? urls.join(',') : null;
            }}

            parseFlags={(line) => {
                const out: Partial<BatchPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--format' && tokens[i + 1]) {
                        const v = tokens[++i].toLowerCase();
                        if (v === 'markdown' || v === 'text' || v === 'html') out.format = v;
                    }
                }
                return out;
            }}

            buildRequestPayload={(input, p) => {
                const urls = input.split(',');
                return { urls, format: p.format, count: urls.length };
            }}

            onExecute={async (input, p) => {
                const urls = input.split(',');
                return api.batch(urls, p.format);
            }}

            derivePills={(p) => {
                const n = p.bulkUrls.split('\n').filter(s => s.trim()).length;
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [{ label: p.format }];
                if (n > 0) pills.push({ label: `+${n} bulk` });
                return pills;
            }}

            deriveFooter={(data) => {
                const total = data?.total ?? 0;
                const ok = data?.successful ?? 0;
                const cost = data?.cost != null ? `${data.cost.toFixed(4)}€` : '—';
                return `${ok}/${total} succès · ${cost}`;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const pages = (data.pages ?? []) as Array<{ url: string; ok: boolean; title?: string; content?: string; error?: string; elapsed_ms?: number; status?: number }>;
                const ok = pages.filter(p => p.ok).length;
                const ko = pages.length - ok;
                const cost = data?.cost != null ? `${data.cost.toFixed(4)}€` : '—';
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.002€/url"
                            extraLabel={`${ok}/${pages.length} succès · ${cost}`}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {/* Cards des pages OK avec leur content */}
                            {pages.map((p, i) => p.ok ? (
                                <ResultCard
                                    key={`ok-${i}`}
                                    index={i + 1}
                                    title={p.title || p.url}
                                    contextLine={`${p.url} · ${p.elapsed_ms ?? 0}ms${p.status ? ` · HTTP ${p.status}` : ''}`}
                                    content={p.content ?? ''}
                                    format={'markdown' as ResultFormat}
                                    rawData={p}
                                    stats={[
                                        ['status HTTP', p.status ?? '—'],
                                        ['latence', `${p.elapsed_ms ?? 0} ms`],
                                        ['caractères', (p.content ?? '').length.toLocaleString('fr-FR')],
                                        ['mots', ((p.content ?? '').match(/\b[\p{L}\p{N}]+\b/gu) || []).length.toLocaleString('fr-FR')],
                                    ]}
                                    downloadFilename={`batch-${String(i + 1).padStart(2, '0')}-${(p.title || p.url).slice(0, 40)}`}
                                />
                            ) : (
                                <article key={`ko-${i}`} style={{
                                    background: 'rgba(255, 85, 85, 0.05)',
                                    border: '1px solid rgba(255, 85, 85, 0.3)',
                                    padding: '10px 14px',
                                    display: 'flex',
                                    gap: 10,
                                    alignItems: 'center',
                                    fontSize: 12,
                                }}>
                                    <span style={{ color: 'var(--ra-error)', minWidth: 28, fontSize: 11 }}>#{i + 1}</span>
                                    <X size={12} style={{ color: 'var(--ra-error)' }} />
                                    <span style={{ flex: 1, color: 'var(--ra-fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.url}
                                    </span>
                                    <span style={{ color: 'var(--ra-error)', fontSize: 11 }}>{(p.error ?? '').slice(0, 80)}</span>
                                </article>
                            ))}
                            {ko > 0 && pages.length > 6 && (
                                <div style={{ color: 'var(--ra-fg-3)', fontSize: 11, fontStyle: 'italic', textAlign: 'center', padding: '6px 0' }}>
                                    {ko} URL{ko > 1 ? 's' : ''} en échec · les succès incluent le contenu extrait
                                </div>
                            )}
                        </div>

                        {/* Synthèse globale enrichie (agrégats + cards) */}
                        <div style={{ marginTop: 14, padding: '14px 16px', border: '1px solid var(--ra-border)', background: 'var(--ra-bg-1, rgba(255,255,255,0.02))' }}>
                            <BatchResultBody data={data} />
                        </div>
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <>
                    <FieldSelect<Format>
                        label={t('tools.batch.options.format', 'format')}
                        value={p.format}
                        onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                        options={[
                            { value: 'markdown', label: 'markdown' },
                            { value: 'text',     label: 'text' },
                            { value: 'html',     label: 'html' },
                        ]}
                    />
                    <FieldTextarea
                        label={t('tools.batch.options.bulk', 'URLs en vrac (une par ligne, max 50 au total)')}
                        value={p.bulkUrls}
                        onChange={(v) => setP(prev => ({ ...prev, bulkUrls: v }))}
                        placeholder={'https://stripe.com\nhttps://anthropic.com\nhttps://openai.com'}
                        rows={6}
                    />
                </>
            )}
        />
    );
}
