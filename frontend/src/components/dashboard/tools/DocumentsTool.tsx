import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
} from './tool-terminal/ToolTerminal';
import { ResultCard, type ResultFormat } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { DocumentsResultBody } from '../../products/MoreResultBodies';

type DocFormat = 'markdown' | 'text';
type DocPrefs = { format: DocFormat; [k: string]: unknown };
const DEFAULT_PREFS: DocPrefs = { format: 'markdown' };

export function DocumentsTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<DocPrefs, any>
            command="documents"
            endpoint="/v1/documents/parse"
            cwdPath="documents"
            i18nKey="tools.documents"
            storageKey="documents"
            pricing={{ price: '0.002€', p50: 1400, p99: 4800, sla: 99.5 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'documents' && t !== 'doc');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return tokens[i + 1];
                    if (!tokens[i].startsWith('--')) return tokens[i];
                }
                return null;
            }}

            parseFlags={(line) => {
                const out: Partial<DocPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--format' && tokens[i + 1]) {
                        const v = tokens[++i].toLowerCase();
                        if (v === 'markdown' || v === 'text') out.format = v;
                    }
                }
                return out;
            }}

            buildRequestPayload={(url, p) => ({ url, format: p.format })}

            onExecute={async (url, p) => api.documents(url, p.format)}

            derivePills={(p) => [{ label: p.format }]}

            deriveFooter={(data) => {
                if (data?.page_count != null && data?.word_count != null) {
                    return `${data.page_count} pages · ${data.word_count.toLocaleString()} mots`;
                }
                return undefined;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const format: ResultFormat = (data.format as ResultFormat) || 'markdown';
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.002€"
                            extraLabel={[
                                data.doc_type ? data.doc_type.toUpperCase() : null,
                                data.page_count != null ? `${data.page_count} pages` : null,
                                data.word_count != null ? `${data.word_count.toLocaleString('fr-FR')} mots` : null,
                            ].filter(Boolean).join(' · ')}
                        />
                        <ResultCard
                            title={data.title || t('tools.documents.no_title', 'document sans titre')}
                            contextLine={data.url ?? undefined}
                            content={data.content ?? ''}
                            format={format}
                            rawData={data}
                            stats={[
                                ['type', data.doc_type ?? '—'],
                                ['pages', data.page_count ?? '—'],
                                ['mots', data.word_count?.toLocaleString('fr-FR') ?? '—'],
                                ['caractères', (data.content ?? '').length.toLocaleString('fr-FR')],
                                ['latence backend', `${data.latency_ms ?? 0} ms`],
                            ]}
                            downloadFilename={(data.title || data.url || 'document').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}
                            extraFooter={<DocumentsResultBody data={data} />}
                        />
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <FieldSelect<DocFormat>
                    label={t('tools.documents.options.format', 'format de sortie')}
                    value={p.format}
                    onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                    options={[
                        { value: 'markdown', label: 'markdown' },
                        { value: 'text',     label: 'text' },
                    ]}
                />
            )}
        />
    );
}
