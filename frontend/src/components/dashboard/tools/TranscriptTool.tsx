import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
} from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { TranscriptResultBody } from '../../products/MoreResultBodies';

type TranscriptPrefs = { lang: string; [k: string]: unknown };
const DEFAULT_PREFS: TranscriptPrefs = { lang: '' };

function fmtTime(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function TranscriptTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<TranscriptPrefs, any>
            command="transcript"
            endpoint="/v1/transcript"
            i18nKey="tools.transcript"
            storageKey="transcript"
            pricing={{ price: '0.0015€', p50: 980, p99: 3200, sla: 99.5 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'transcript');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return tokens[i + 1];
                    if (!tokens[i].startsWith('--')) return tokens[i];
                }
                return null;
            }}

            parseFlags={(line) => {
                const out: Partial<TranscriptPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--lang' && tokens[i + 1]) out.lang = tokens[++i].toLowerCase();
                }
                return out;
            }}

            buildRequestPayload={(url, p) => ({ url, ...(p.lang ? { lang: p.lang } : {}) })}

            onExecute={async (url, p) => api.transcript(url, p.lang || undefined)}

            derivePills={(p) => p.lang ? [{ label: p.lang }] : []}

            deriveFooter={(data) => {
                const n = data?.transcript?.length;
                return n ? `${n} segments` : undefined;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const segments = (data.transcript ?? []) as Array<{ start: number; text: string }>;
                // Texte plein avec timestamps en préfixe : copy/download → texte propre.
                const textContent = segments
                    .map((seg) => `[${fmtTime(seg.start)}]  ${seg.text}`)
                    .join('\n');
                // Durée totale (dernier segment.start)
                const lastStart = segments.length > 0 ? segments[segments.length - 1].start : 0;
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0015€"
                            extraLabel={`${segments.length} segments · ${fmtTime(lastStart)}`}
                        />
                        <ResultCard
                            title={data.title || 'vidéo sans titre'}
                            contextLine={`id ${data.video_id ?? '—'}${data.lang ? ` · ${data.lang}` : ''}`}
                            content={textContent}
                            format="text"
                            rawData={data}
                            stats={[
                                ['segments', segments.length],
                                ['durée totale', fmtTime(lastStart)],
                                ['langue', data.lang ?? data.detected_lang ?? '—'],
                                ['mots', (textContent.match(/\b[\p{L}\p{N}]+\b/gu) || []).length.toLocaleString('fr-FR')],
                            ]}
                            downloadFilename={`transcript-${(data.title || data.video_id || 'video').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<TranscriptResultBody data={data} />}
                        />
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <FieldSelect<string>
                    label={t('tools.transcript.options.lang', 'langue sous-titres')}
                    value={p.lang}
                    onChange={(v) => setP(prev => ({ ...prev, lang: v }))}
                    options={[
                        { value: '',   label: 'auto' },
                        { value: 'en', label: 'en · English' },
                        { value: 'fr', label: 'fr · Français' },
                        { value: 'es', label: 'es · Español' },
                        { value: 'de', label: 'de · Deutsch' },
                        { value: 'it', label: 'it · Italiano' },
                        { value: 'pt', label: 'pt · Português' },
                        { value: 'ja', label: 'ja · 日本語' },
                        { value: 'zh', label: 'zh · 中文' },
                    ]}
                />
            )}
        />
    );
}
