import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
    FieldInput,
    FieldToggle,
} from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { SearchResultBody, searchExportMarkdown } from '../../products/SearchResultBody';

type SearchType = 'general' | 'news' | 'images' | 'videos' | 'shopping' | 'academic';

type SearchPrefs = {
    searchType: SearchType;
    country: string;
    lang: string;
    freshness: string;
    limit: string;
    page: string;
    domains: string;          // CSV "stripe.com,paypal.com"
    denoise: boolean;
    expand: boolean;
    cluster: boolean;
    mode: string;
    [k: string]: unknown;
};

const DEFAULT_PREFS: SearchPrefs = {
    searchType: 'general',
    country: 'us',
    lang: '',
    freshness: 'any',
    limit: '10',
    page: '1',
    domains: '',
    denoise: false,
    expand: false,
    cluster: false,
    mode: '',
};

export function SearchTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<SearchPrefs, any>
            command="search"
            endpoint="/v1/search"
            i18nKey="tools.search"
            storageKey="search"
            pricing={{ price: '0.001€', p50: 312, p99: 850, sla: 99.9, rate: 60 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                // tout ce qui n'est pas un flag = query
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'search');
                const out: string[] = [];
                for (let i = 0; i < tokens.length; i++) {
                    const t = tokens[i];
                    if (t === '--query' && tokens[i + 1]) { return tokens[++i].replace(/^"|"$/g, ''); }
                    if (t.startsWith('--')) { i++; continue; }
                    out.push(t);
                }
                return out.length ? out.join(' ') : null;
            }}

            parseFlags={(line) => {
                const out: Partial<SearchPrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    const t = tokens[i];
                    if (t === '--type' && tokens[i + 1]) {
                        const v = tokens[++i].toLowerCase();
                        if (['general', 'news', 'images', 'videos', 'shopping', 'academic'].includes(v))
                            out.searchType = v as SearchType;
                    } else if (t === '--country' && tokens[i + 1]) out.country = tokens[++i].toLowerCase();
                    else if (t === '--lang' && tokens[i + 1]) out.lang = tokens[++i].toLowerCase();
                    else if (t === '--limit' && tokens[i + 1]) out.limit = tokens[++i];
                    else if (t === '--page' && tokens[i + 1]) out.page = tokens[++i];
                    else if (t === '--freshness' && tokens[i + 1]) out.freshness = tokens[++i].toLowerCase();
                    else if (t === '--domains' && tokens[i + 1]) out.domains = tokens[++i];
                    else if (t === '--denoise') out.denoise = true;
                    else if (t === '--expand') out.expand = true;
                    else if (t === '--cluster') out.cluster = true;
                }
                return out;
            }}

            buildRequestPayload={(query, p) => ({
                query,
                search_type: p.searchType,
                country: p.country,
                limit: p.limit,
                ...(p.lang ? { lang: p.lang } : {}),
                ...(p.freshness && p.freshness !== 'any' ? { freshness: p.freshness } : {}),
                ...(p.domains ? { domains: p.domains } : {}),
                ...(p.denoise ? { denoise: 'true' } : {}),
                ...(p.expand ? { expand: 'true' } : {}),
                ...(p.cluster ? { cluster: 'true' } : {}),
            })}

            onExecute={async (query, p) => {
                // Le backend exige des types stricts : limit/page = u32, booléens = bool.
                const params: Record<string, unknown> = {
                    query,
                    search_type: p.searchType,
                    country: p.country,
                    limit: parseInt(p.limit, 10) || 10,
                    page: parseInt(p.page, 10) || 1,
                };
                if (p.lang) params.lang = p.lang;
                if (p.freshness && p.freshness !== 'any') params.freshness = p.freshness;
                if (p.domains) {
                    // Backend `SearchRequest.domains: Option<String>` — format CSV
                    // brut (cf. crates/neuro-api/src/models.rs:453). On nettoie
                    // les espaces mais on garde la string.
                    //
                    // Defensive : si localStorage contient une ancienne valeur
                    // de type array (avant la fix CSV), normalise avant split.
                    const domainsStr = typeof p.domains === 'string'
                        ? p.domains
                        : Array.isArray(p.domains)
                            ? (p.domains as string[]).join(',')
                            : '';
                    if (domainsStr) {
                        params.domains = domainsStr.split(',').map(s => s.trim()).filter(Boolean).join(',');
                    }
                }
                if (p.denoise) params.denoise = true;
                if (p.expand)  params.expand = true;
                if (p.cluster) params.cluster = true;
                if (p.mode)    params.mode = p.mode;
                return api.search(params);
            }}

            derivePills={(p) => {
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
                if (p.searchType !== 'general') pills.push({ label: p.searchType });
                if (p.mode === 'pro') pills.push({ label: 'pro', tone: 'lime' });
                if (p.denoise) pills.push({ label: 'denoise' });
                if (p.expand)  pills.push({ label: 'expand' });
                if (p.cluster) pills.push({ label: 'cluster' });
                if (p.domains) pills.push({ label: 'domains' });
                return pills;
            }}

            deriveFooter={(data) => {
                const total = data?.metadata?.total_results;
                return total != null ? `${total} ${t('tools.search.stats.results', 'résultats')}` : undefined;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const results = (data.results ?? []) as Array<any>;
                const total = data?.metadata?.total_results ?? results.length;
                const clusters = data?.clusters ?? [];
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.001€"
                            extraLabel={`${total} ${t('tools.search.stats.results', 'résultats')}${clusters.length ? ` · ${clusters.length} clusters` : ''}`}
                        />
                        <ResultCard
                            title={`${total} ${t('tools.search.stats.results', 'résultats')}`}
                            contextLine={`query "${data.metadata?.query ?? ''}"`}
                            content={searchExportMarkdown(data)}
                            format="markdown"
                            rawData={data}
                            stats={[
                                [t('tools.search.stats.results_short', 'résultats'), total],
                                [t('tools.search.stats.type', 'type'), data.metadata?.search_type ?? '—'],
                                [t('tools.search.stats.page', 'page'), `${data.metadata?.page ?? 1} × ${data.metadata?.limit ?? '?'}`],
                                [t('tools.search.stats.lang', 'langue'), data.metadata?.language_used ?? '—'],
                                [t('tools.search.stats.clusters', 'clusters'), clusters.length],
                                [t('tools.search.stats.latency', 'latence'), `${data.metadata?.latency_ms ?? 0} ms`],
                            ]}
                            downloadFilename={`search-${(data.metadata?.query ?? 'results').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<SearchResultBody data={data} />}
                        />
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <>
                    <FieldSelect<SearchType>
                        label={t('tools.search.options.type', 'type')}
                        value={p.searchType}
                        onChange={(v) => setP(prev => ({ ...prev, searchType: v }))}
                        options={[
                            { value: 'general',  label: 'general' },
                            { value: 'news',     label: 'news' },
                            { value: 'images',   label: 'images' },
                            { value: 'videos',   label: 'videos' },
                            { value: 'shopping', label: 'shopping' },
                            { value: 'academic', label: 'academic' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.search.options.country', 'pays')}
                        value={p.country}
                        onChange={(v) => setP(prev => ({ ...prev, country: v }))}
                        options={[
                            { value: 'us', label: 'us · États-Unis' },
                            { value: 'fr', label: 'fr · France' },
                            { value: 'gb', label: 'gb · Royaume-Uni' },
                            { value: 'de', label: 'de · Allemagne' },
                            { value: 'es', label: 'es · Espagne' },
                            { value: 'ca', label: 'ca · Canada' },
                            { value: 'it', label: 'it · Italie' },
                            { value: 'jp', label: 'jp · Japon' },
                            { value: 'br', label: 'br · Brésil' },
                            { value: 'au', label: 'au · Australie' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.search.options.lang', 'langue')}
                        value={p.lang}
                        onChange={(v) => setP(prev => ({ ...prev, lang: v }))}
                        options={[
                            { value: '',   label: 'auto' },
                            { value: 'en', label: 'en · English' },
                            { value: 'fr', label: 'fr · Français' },
                            { value: 'de', label: 'de · Deutsch' },
                            { value: 'es', label: 'es · Español' },
                            { value: 'it', label: 'it · Italiano' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.search.options.freshness', 'fraîcheur')}
                        value={p.freshness}
                        onChange={(v) => setP(prev => ({ ...prev, freshness: v }))}
                        options={[
                            { value: 'any',   label: 'toute période' },
                            { value: 'hour',  label: 'dernière heure' },
                            { value: 'day',   label: 'dernier jour' },
                            { value: 'week',  label: 'dernière semaine' },
                            { value: 'month', label: 'dernier mois' },
                            { value: 'year', label: 'dernière année' },
                        ]}
                    />
                    <FieldSelect<string>
                        label={t('tools.search.options.limit', 'résultats')}
                        value={p.limit}
                        onChange={(v) => setP(prev => ({ ...prev, limit: v }))}
                        options={[
                            { value: '5',  label: '5' },
                            { value: '10', label: '10' },
                            { value: '20', label: '20' },
                            { value: '50', label: '50' },
                        ]}
                    />
                    <FieldInput
                        label={t('tools.search.options.domains', 'domaines (csv)')}
                        value={p.domains}
                        onChange={(v) => setP(prev => ({ ...prev, domains: v }))}
                        placeholder="stripe.com, paypal.com"
                    />
                    <FieldToggle
                        label={t('tools.search.options.denoise', 'denoise')}
                        sub={t('tools.search.options.denoise_sub', 'filtre spam et duplicatas')}
                        on={p.denoise}
                        onToggle={() => setP(prev => ({ ...prev, denoise: !prev.denoise }))}
                    />
                    <FieldToggle
                        label={t('tools.search.options.expand', 'expand queries')}
                        sub={t('tools.search.options.expand_sub', 'génère 3 variantes pour élargir le recall')}
                        on={p.expand}
                        onToggle={() => setP(prev => ({ ...prev, expand: !prev.expand }))}
                    />
                    <FieldToggle
                        label={t('tools.search.options.cluster', 'cluster par domaine')}
                        sub={t('tools.search.options.cluster_sub', 'groupe les résultats par hôte')}
                        on={p.cluster}
                        onToggle={() => setP(prev => ({ ...prev, cluster: !prev.cluster }))}
                    />
                    <FieldToggle
                        label={t('tools.search.options.mode_pro', 'mode pro')}
                        sub={t('tools.search.options.mode_pro_sub', 'active expand + denoise + cluster automatiquement')}
                        on={p.mode === 'pro'}
                        onToggle={() => setP(prev => ({ ...prev, mode: prev.mode === 'pro' ? '' : 'pro' }))}
                    />
                    <FieldSelect<string>
                        label={t('tools.search.options.page', 'page')}
                        value={p.page}
                        onChange={(v) => setP(prev => ({ ...prev, page: v }))}
                        options={[
                            { value: '1', label: '1' },
                            { value: '2', label: '2' },
                            { value: '3', label: '3' },
                            { value: '5', label: '5' },
                        ]}
                    />
                </>
            )}
        />
    );
}
