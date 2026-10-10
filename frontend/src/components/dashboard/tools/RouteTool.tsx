import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldInput,
    FieldTextarea,
} from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { RouteResultBody } from '../../products/MoreResultBodies';

type RoutePrefs = {
    targets: string;
    threshold: string;
    [k: string]: unknown;
};

const DEFAULT_PREFS: RoutePrefs = {
    targets: 'search engine\nproduct catalog\nblog article\ndocumentation',
    threshold: '0.5',
};

export function RouteTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<RoutePrefs, any>
            command="route/classify"
            endpoint="/v1/route/classify"
            cwdPath="route"
            i18nKey="tools.route"
            storageKey="route"
            pricing={{ price: '0.0001€', p50: 92, p99: 280, sla: 99.95, rate: 200 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const m = line.match(/--query\s+"([^"]*)"/);
                if (m) return m[1];
                const cleaned = line.trim().replace(/^route(?:\/classify)?\s+/, '');
                return cleaned || null;
            }}

            parseFlags={(line) => {
                const out: Partial<RoutePrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--threshold' && tokens[i + 1]) out.threshold = tokens[++i];
                }
                return out;
            }}

            buildRequestPayload={(query, p) => ({
                query,
                targets: p.targets.split('\n').map(s => s.trim()).filter(Boolean),
                threshold: parseFloat(p.threshold) || 0.5,
            })}

            onExecute={async (query, p) => {
                const targets = p.targets.split('\n').map(s => s.trim()).filter(Boolean);
                const threshold = parseFloat(p.threshold) || 0.5;
                return api.routeClassify(query, targets, threshold);
            }}

            derivePills={(p) => {
                const n = p.targets.split('\n').filter(s => s.trim()).length;
                return [{ label: `${n} cibles` }];
            }}

            deriveFooter={(data) => {
                if (data?.below_threshold) return 'sous le seuil — peu fiable';
                return undefined;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const scoreStr = (data.score ?? 0).toFixed(4);
                const altRoutes = (data.all_scores ?? data.routes ?? []) as Array<{ target: string; score: number }>;
                const content = [
                    `# Best route`,
                    '',
                    `**${data.best_route ?? '—'}**`,
                    '',
                    `Score: \`${scoreStr}\``,
                    data.below_threshold ? '\n> ⚠ score sous le seuil — match peu fiable.' : '',
                    altRoutes.length > 0 ? '\n## Tous les scores\n\n' + altRoutes.map(r => `- ${r.target} : \`${(r.score ?? 0).toFixed(4)}\``).join('\n') : '',
                ].filter(Boolean).join('\n');

                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0001€"
                            extraLabel={data.below_threshold ? 'sous seuil' : 'match fiable'}
                        />
                        <ResultCard
                            title={data.best_route ?? '—'}
                            contextLine={`score ${scoreStr}${data.below_threshold ? ' · sous seuil' : ''}`}
                            content={content}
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
                        label={t('tools.route.options.targets', 'cibles candidates (une par ligne)')}
                        value={p.targets}
                        onChange={(v) => setP(prev => ({ ...prev, targets: v }))}
                        placeholder={'search engine\nproduct catalog\nblog article'}
                        rows={5}
                    />
                    <FieldInput
                        label={t('tools.route.options.threshold', 'seuil (0–1)')}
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
