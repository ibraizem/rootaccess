import { api } from '../../../services/api';
import { ToolTerminal } from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { EmbedResultBody } from '../../products/MoreResultBodies';

type EmbedPrefs = { [k: string]: unknown };
const DEFAULT_PREFS: EmbedPrefs = {};

export function EmbedTool() {
    return (
        <ToolTerminal<EmbedPrefs, any>
            command="embed"
            endpoint="/v1/embed"
            i18nKey="tools.embed"
            storageKey="embed"
            pricing={{ price: '0.0001€/1k tokens', p50: 78, p99: 240, sla: 99.95, rate: 200 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const cleaned = line.trim().replace(/^embed\s+/, '');
                return cleaned || null;
            }}

            buildRequestPayload={(input) => {
                const lines = input.split(/\n|;/).map(s => s.trim()).filter(Boolean).slice(0, 100);
                return { input: lines.length === 1 ? lines[0] : lines };
            }}

            onExecute={async (input) => {
                const lines = input.split(/\n|;/).map(s => s.trim()).filter(Boolean).slice(0, 100);
                const payload = lines.length === 1 ? lines[0] : lines;
                return api.embed(payload);
            }}

            renderResultInline={(data: any, latencyMs) => {
                const vectors = (data.data ?? []) as Array<{ index: number; embedding: number[] }>;
                const tokens = data?.usage?.total_tokens ?? 0;
                const dim = data?.embedding_dim ?? vectors[0]?.embedding?.length ?? 0;

                // Format texte humain-lisible pour preview/copy/download.
                // Liste compacte des premiers floats par vecteur + dim totale.
                const textContent = vectors.map((d, i) => {
                    const head = (d.embedding ?? []).slice(0, 12).map(n => n.toFixed(4)).join(', ');
                    return `# vector #${d.index ?? i}\n[${head}${(d.embedding?.length ?? 0) > 12 ? `, … +${(d.embedding.length - 12)} dims` : ''}]\n`;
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
                            contextLine={`modèle ${data.model ?? '—'}`}
                            content={textContent}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['vecteurs', vectors.length],
                                ['dimensions', dim],
                                ['prompt tokens', data?.usage?.prompt_tokens ?? '—'],
                                ['total tokens', tokens],
                                ['modèle', data.model ?? '—'],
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
