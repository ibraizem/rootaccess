import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
    FieldInput,
    FieldTextarea,
} from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { DiffResultBody } from '../../products/MoreResultBodies';

type Mode = 'url' | 'content';
type DiffPrefs = {
    mode: Mode;
    previousUrl: string;
    previousContent: string;
    [k: string]: unknown;
};

const DEFAULT_PREFS: DiffPrefs = {
    mode: 'url',
    previousUrl: '',
    previousContent: '',
};

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function DiffTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<DiffPrefs, any>
            command="diff"
            endpoint="/v1/diff"
            i18nKey="tools.diff"
            storageKey="diff"
            pricing={{ price: '0.004€', p50: 540, p99: 1800, sla: 99.5 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'diff');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return normalizeUrl(tokens[i + 1]);
                    if (!tokens[i].startsWith('--')) return normalizeUrl(tokens[i]);
                }
                return null;
            }}

            parseFlags={(line) => {
                const out: Partial<DiffPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--prev' && tokens[i + 1]) out.previousUrl = normalizeUrl(tokens[++i]);
                }
                return out;
            }}

            buildRequestPayload={(url, p) => ({
                url,
                mode: p.mode,
                ...(p.mode === 'url' && p.previousUrl ? { previous_url: p.previousUrl } : {}),
                ...(p.mode === 'content' && p.previousContent ? { previous_content_truncated: p.previousContent.slice(0, 100) + '…' } : {}),
            })}

            onExecute={async (url, p) => api.diff(
                url,
                p.mode === 'url' ? (p.previousUrl || undefined) : undefined,
                p.mode === 'content' ? (p.previousContent || undefined) : undefined,
            )}

            derivePills={(p) => {
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
                pills.push({ label: p.mode === 'url' ? 'vs url' : 'vs texte' });
                return pills;
            }}

            deriveFooter={(data) => {
                const add = data?.links_added?.length ?? 0;
                const rem = data?.links_removed?.length ?? 0;
                const dw = data?.word_count_delta ?? 0;
                return `+${add} liens · -${rem} liens · Δ ${dw} mots`;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const added = data?.links_added?.length ?? 0;
                const removed = data?.links_removed?.length ?? 0;
                const dWords = data?.word_count_delta ?? 0;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.004€"
                            extraLabel={`+${added} liens · -${removed} · Δ ${dWords} mots`}
                        />
                        <ResultCard
                            title={data?.status ?? 'diff'}
                            contextLine={data?.url ?? undefined}
                            content={data?.text_diff || '(aucun changement textuel détecté)'}
                            format="text"
                            rawData={data}
                            stats={[
                                ['status', data?.status ?? '—'],
                                ['liens ajoutés', added],
                                ['liens supprimés', removed],
                                ['Δ mots', dWords],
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
                <>
                    <FieldSelect<Mode>
                        label={t('tools.diff.options.mode', 'mode')}
                        value={p.mode}
                        onChange={(v) => setP(prev => ({ ...prev, mode: v }))}
                        options={[
                            { value: 'url',     label: 'vs URL (snapshot précédent)' },
                            { value: 'content', label: 'vs texte (markdown précédent)' },
                        ]}
                    />
                    {p.mode === 'url' ? (
                        <FieldInput
                            label={t('tools.diff.options.prev_url', 'URL précédente')}
                            value={p.previousUrl}
                            onChange={(v) => setP(prev => ({ ...prev, previousUrl: v }))}
                            placeholder="https://example.com/v1"
                            type="url"
                        />
                    ) : (
                        <FieldTextarea
                            label={t('tools.diff.options.prev_content', 'contenu précédent (markdown)')}
                            value={p.previousContent}
                            onChange={(v) => setP(prev => ({ ...prev, previousContent: v }))}
                            placeholder="# Titre\n\nContenu markdown précédent…"
                            rows={5}
                        />
                    )}
                </>
            )}
        />
    );
}
