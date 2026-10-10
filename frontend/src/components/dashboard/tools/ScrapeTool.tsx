import { useTranslation } from 'react-i18next';
import { api } from '../../../services/api';
import {
    ToolTerminal,
    FieldSelect,
    FieldToggle,
} from './tool-terminal/ToolTerminal';
import { ResultCard, type ResultFormat } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import { ScrapeResultBody } from '../../products/ScrapeResultBody';

type Format = 'markdown' | 'html' | 'text';

type ScrapePrefs = {
    format: Format;
    mainContentOnly: boolean;
    includeImages: boolean;
    includeLinks: boolean;
    advancedProxy: boolean;
    stealth: boolean;
    [k: string]: unknown;
};

const DEFAULT_PREFS: ScrapePrefs = {
    format: 'markdown',
    mainContentOnly: true,
    includeImages: false,
    includeLinks: false,
    advancedProxy: false,
    stealth: false,
};

interface ScrapeResponse {
    url: string;
    title: string;
    content: string;
    metadata: {
        content_type: string;
        token_count: number;
        latency_ms: number;
    };
    structured?: unknown;
}

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function ScrapeTool() {
    const { t } = useTranslation();

    return (
        <ToolTerminal<ScrapePrefs, ScrapeResponse>
            command="scrape"
            endpoint="/v1/scrape"
            i18nKey="tools.scrape"
            storageKey="scrape"
            pricing={{ price: '0.0005€', p50: 423, p99: 1200, sla: 99.9, rate: 60 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'scrape');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return normalizeUrl(tokens[i + 1]);
                    if (!tokens[i].startsWith('--')) return normalizeUrl(tokens[i]);
                }
                return null;
            }}

            parseFlags={(line) => {
                const out: Partial<ScrapePrefs> = {};
                const tokens = line.trim().split(/\s+/);
                for (let i = 0; i < tokens.length; i++) {
                    const t = tokens[i];
                    if (t === '--format' && tokens[i + 1]) {
                        const v = tokens[++i].toLowerCase();
                        if (v === 'markdown' || v === 'html' || v === 'text') out.format = v;
                    } else if (t === '--mode' && tokens[i + 1]) {
                        const v = tokens[++i].toLowerCase();
                        if (v === 'clean' || v === 'main') out.mainContentOnly = true;
                        else if (v === 'raw' || v === 'full') out.mainContentOnly = false;
                    } else if (t === '--images') out.includeImages = true;
                    else if (t === '--links')    out.includeLinks = true;
                    else if (t === '--proxy')    out.advancedProxy = true;
                    else if (t === '--stealth')  out.stealth = true;
                }
                return out;
            }}

            buildRequestPayload={(url, p) => ({
                url,
                format: p.format,
                mode: p.mainContentOnly ? 'clean' : 'raw',
            })}

            onExecute={async (url, p) =>
                api.scrape({
                    url,
                    format: p.format,
                    main_content_only: p.mainContentOnly,
                    include_images: p.includeImages,
                    include_links: p.includeLinks,
                    advanced_proxy: p.advancedProxy,
                    stealth: p.stealth,
                })
            }

            derivePills={(p) => {
                const pills: Array<{ label: string; tone?: 'lime' | 'saffron' }> = [];
                if (p.mainContentOnly) pills.push({ label: 'clean' });
                if (p.includeImages)   pills.push({ label: 'img' });
                if (p.includeLinks)    pills.push({ label: 'links' });
                if (p.advancedProxy)   pills.push({ label: 'proxy' });
                if (p.stealth)         pills.push({ label: 'stealth', tone: 'saffron' });
                return pills;
            }}

            // ARCHÉTYPE B — rendu inline avec <ResultCard> (tabs preview/raw/stats/json
            // + copy + download). Remplace ENTIÈREMENT le bloc ASCII `┌─ réponse ─┐`
            // de ToolResponseBlock pour éviter le double-cadre.
            renderResultInline={(data, latencyMs) => {
                // Le content_type backend est 'markdown' | 'text'. On le mappe sur
                // notre ResultFormat ('markdown' | 'text' | 'html' | 'json').
                // L'utilisateur a peut-être demandé 'html' côté front — on respecte
                // ce choix d'affichage (backend renvoie le HTML brut dans content).
                const format: ResultFormat = (data.metadata?.content_type as ResultFormat) || 'markdown';
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.0005€"
                            extraLabel={`${data.metadata?.token_count ?? 0} tokens`}
                        />
                        <ResultCard
                            title={data.title || 'page sans titre'}
                            contextLine={data.url}
                            content={data.content}
                            format={format}
                            rawData={data}
                            stats={[
                                ['format', format],
                                ['tokens', data.metadata?.token_count ?? 0],
                                ['latence backend', `${data.metadata?.latency_ms ?? 0} ms`],
                                ['caractères', data.content.length.toLocaleString('fr-FR')],
                                ['mots', (data.content.match(/\b[\p{L}\p{N}]+\b/gu) || []).length.toLocaleString('fr-FR')],
                                ['JSON-LD', (data as any).structured?.json_ld?.length ?? 0],
                                ['Open Graph', Object.keys((data as any).structured?.open_graph ?? {}).length],
                                ['Twitter Card', Object.keys((data as any).structured?.twitter ?? {}).length],
                                ['meta tags', Object.keys((data as any).structured?.meta ?? {}).length],
                            ]}
                            downloadFilename={(data.title || data.url).slice(0, 60) || 'scrape'}
                            extraFooter={<ScrapeResultBody data={data as any} />}
                        />
                    </div>
                );
            }}

            renderOptions={(p, setP) => (
                <>
                    <FieldSelect<Format>
                        label={t('tools.scrape.options.format', 'format')}
                        value={p.format}
                        onChange={(v) => setP(prev => ({ ...prev, format: v }))}
                        options={[
                            { value: 'markdown', label: 'markdown' },
                            { value: 'html',     label: 'html' },
                            { value: 'text',     label: 'text' },
                        ]}
                    />
                    <FieldToggle
                        label={t('tools.scrape.options.main', 'contenu principal seulement')}
                        sub={t('tools.scrape.options.main_sub', '')}
                        on={p.mainContentOnly}
                        onToggle={() => setP(prev => ({ ...prev, mainContentOnly: !prev.mainContentOnly }))}
                    />
                    <FieldToggle
                        label={t('tools.scrape.options.images', 'inclure les images')}
                        sub={t('tools.scrape.options.images_sub', '')}
                        on={p.includeImages}
                        onToggle={() => setP(prev => ({ ...prev, includeImages: !prev.includeImages }))}
                    />
                    <FieldToggle
                        label={t('tools.scrape.options.links', 'inclure les liens')}
                        sub={t('tools.scrape.options.links_sub', '')}
                        on={p.includeLinks}
                        onToggle={() => setP(prev => ({ ...prev, includeLinks: !prev.includeLinks }))}
                    />
                    <FieldToggle
                        label={t('tools.scrape.options.proxy', 'proxy avancé')}
                        sub={t('tools.scrape.options.proxy_sub', '')}
                        on={p.advancedProxy}
                        onToggle={() => setP(prev => ({ ...prev, advancedProxy: !prev.advancedProxy }))}
                    />
                    <FieldToggle
                        label={t('tools.scrape.options.stealth', 'mode furtif')}
                        sub={t('tools.scrape.options.stealth_sub', '')}
                        on={p.stealth}
                        onToggle={() => setP(prev => ({ ...prev, stealth: !p.stealth }))}
                    />
                </>
            )}
        />
    );
}
