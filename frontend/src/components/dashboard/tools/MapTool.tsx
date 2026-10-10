import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldInput,
    FieldToggle,
} from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { MapResultBody, mapExportMarkdown } from '../../products/MapResultBody';

type MapPrefs = {
    url_limit: number;
    timeout: number;
    search_filter: string;
    ignore_sitemap: boolean;
    include_subdomains: boolean;
    [k: string]: unknown;
};

const DEFAULT_PREFS: MapPrefs = {
    url_limit: 5000,
    timeout: 15000,
    search_filter: '',
    ignore_sitemap: false,
    include_subdomains: false,
};

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function MapTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<MapPrefs, any>
            command="map"
            endpoint="/v1/map"
            i18nKey="tools.map"
            storageKey="map"
            pricing={{ price: '0.001€', p50: 1800, p99: 6500, sla: 99.5, rate: 30 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'map');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return normalizeUrl(tokens[i + 1]);
                    if (!tokens[i].startsWith('--')) return normalizeUrl(tokens[i]);
                }
                return null;
            }}

            parseFlags={(line) => {
                const out: Partial<MapPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    const t = tokens[i];
                    if (t === '--limit' && tokens[i + 1]) out.url_limit = Number(tokens[++i]) || 5000;
                    else if (t === '--timeout' && tokens[i + 1]) out.timeout = Number(tokens[++i]) || 15000;
                    else if (t === '--filter' && tokens[i + 1]) out.search_filter = tokens[++i];
                    else if (t === '--no-sitemap') out.ignore_sitemap = true;
                    else if (t === '--subdomains') out.include_subdomains = true;
                }
                return out;
            }}

            buildRequestPayload={(url, p) => ({
                url,
                url_limit: p.url_limit,
                timeout: p.timeout,
                ...(p.search_filter ? { search_filter: p.search_filter } : {}),
                ...(p.ignore_sitemap ? { ignore_sitemap: true } : {}),
                ...(p.include_subdomains ? { include_subdomains: true } : {}),
            })}

            onExecute={async (url, p) => api.map(url, p)}

            derivePills={(p) => {
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
                if (p.include_subdomains) pills.push({ label: 'subdomains' });
                if (p.search_filter)      pills.push({ label: 'filter', tone: 'saffron' });
                if (p.ignore_sitemap)     pills.push({ label: 'no-sitemap' });
                return pills;
            }}

            deriveFooter={(data) => {
                const n = data?.total ?? data?.urls?.length ?? 0;
                return `${n} URLs`;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const urls = (data.urls ?? []) as string[];
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.001€"
                            extraLabel={`${urls.length} URLs · source ${data.source ?? '—'}`}
                        />
                        <ResultCard
                            title={`${urls.length} URLs cartographiées`}
                            contextLine={`source ${data.source ?? '—'}${data.cached ? ' · cached' : ''}`}
                            content={mapExportMarkdown(data)}
                            format="markdown"
                            rawData={data}
                            stats={[
                                ['URLs trouvées', urls.length],
                                ['source', data.source ?? '—'],
                                ['cached', data.cached ? 'oui' : 'non'],
                                ['latence backend', `${data.latency_ms ?? 0} ms`],
                            ]}
                            downloadFilename={`map-${(data.url ?? data.domain_url ?? 'site').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<MapResultBody data={data} />}
                        />
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <>
                    <FieldInput
                        label={t('tools.map.options.limit', 'limite URLs (1-100000)')}
                        value={String(p.url_limit)}
                        onChange={(v) => setP(prev => ({ ...prev, url_limit: Math.min(100000, Math.max(1, Number(v) || 1)) }))}
                        type="number"
                    />
                    <FieldInput
                        label={t('tools.map.options.timeout', 'timeout (ms)')}
                        value={String(p.timeout)}
                        onChange={(v) => setP(prev => ({ ...prev, timeout: Math.min(60000, Math.max(1000, Number(v) || 1000)) }))}
                        type="number"
                    />
                    <FieldInput
                        label={t('tools.map.options.filter', 'filtre regex')}
                        value={p.search_filter}
                        onChange={(v) => setP(prev => ({ ...prev, search_filter: v }))}
                        placeholder="^https://.*/blog/"
                    />
                    <FieldToggle
                        label={t('tools.map.options.no_sitemap', 'ignorer sitemap')}
                        sub={t('tools.map.options.no_sitemap_sub', 'force le crawl sans sitemap.xml')}
                        on={p.ignore_sitemap}
                        onToggle={() => setP(prev => ({ ...prev, ignore_sitemap: !prev.ignore_sitemap }))}
                    />
                    <FieldToggle
                        label={t('tools.map.options.subdomains', 'inclure sous-domaines')}
                        sub={t('tools.map.options.subdomains_sub', 'élargit la cartographie aux sous-domaines')}
                        on={p.include_subdomains}
                        onToggle={() => setP(prev => ({ ...prev, include_subdomains: !prev.include_subdomains }))}
                    />
                </>
            )}
        />
    );
}
