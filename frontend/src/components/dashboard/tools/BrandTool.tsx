import { api } from '../../../services/api';
import { ToolTerminal } from './tool-terminal/ToolTerminal';
import { ResultCard } from './tool-terminal/ResultCard';
import { InlineResponseHeader } from './tool-terminal/InlineResponseHeader';
import {
    BrandResultBody,
    brandExportMarkdown,
    resolveLogoUrl,
    type BrandData,
} from '../../products/BrandResultBody';

type BrandPrefs = { [k: string]: unknown };
const DEFAULT_PREFS: BrandPrefs = {};

function normalizeUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function BrandTool() {
    return (
        <ToolTerminal<BrandPrefs, any>
            command="brand"
            endpoint="/v1/brand"
            i18nKey="tools.brand"
            storageKey="brand"
            pricing={{ price: '0.003€', p50: 720, p99: 2100, sla: 99.5 }}
            defaultPrefs={DEFAULT_PREFS}

            parsePrimaryInput={(line) => {
                const tokens = line.trim().split(/\s+/).filter(t => t && t !== 'brand');
                for (let i = 0; i < tokens.length; i++) {
                    if (tokens[i] === '--url' && tokens[i + 1]) return normalizeUrl(tokens[i + 1]);
                    if (!tokens[i].startsWith('--')) return normalizeUrl(tokens[i]);
                }
                return null;
            }}

            buildRequestPayload={(url) => ({ url })}

            onExecute={async (url) => api.brand(url)}

            deriveFooter={(data) => {
                const n = data?.colors?.length ?? 0;
                const f = data?.fonts?.length ?? 0;
                return `${n} couleurs · ${f} fonts`;
            }}

            renderResultInline={(data: any, latencyMs) => {
                const d = data as BrandData;
                const colors = d.colors ?? [];
                const fonts = d.fonts ?? [];
                const logoVariants = d.logos ?? [];
                const resolvedLogo = resolveLogoUrl(d);
                return (
                    <div>
                        <InlineResponseHeader
                            latencyMs={latencyMs}
                            cost="0.003€"
                            extraLabel={`${colors.length} couleurs · ${fonts.length} fonts`}
                        />
                        <ResultCard
                            title={d.name || d.url || 'Brand'}
                            contextLine={d.url}
                            content={brandExportMarkdown(d)}
                            format="markdown"
                            rawData={d}
                            stats={[
                                ['couleurs détectées', colors.length],
                                ['fonts détectées', fonts.length],
                                ['variants logo', logoVariants.length],
                                ['thème', d.theme_color ?? '—'],
                                ['logo', resolvedLogo ? 'oui' : 'non'],
                            ]}
                            downloadFilename={`brand-${(d.name || d.url || 'result').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`}
                            extraFooter={<BrandResultBody data={d} />}
                        />
                    </div>
                );
            }}
        />
    );
}
