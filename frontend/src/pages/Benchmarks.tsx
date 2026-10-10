import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Map as MapIcon, Activity, Zap, Gauge, ChevronRight, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Page /benchmarks — chiffres et caps publics de la plateforme.
 *
 * Bilingue FR/EN via i18n (chaque string passe par `t()` avec fallback FR).
 * **Aucun leak interne** : pas de mention Websurfx / Obscura / chromiumoxide /
 * Cerebras / oul-c / Claude / Selenium / etc. Voir memory `no-internal-tech-leaks`.
 */

type BiText = string | { fr: string; en: string };
const pick = (v: BiText, lang: string): string =>
    typeof v === 'string' ? v : (lang.startsWith('fr') ? v.fr : v.en);

interface Metric {
    label: BiText;
    value: string;
    sub: BiText;
    accent: 'lime' | 'saffron' | 'cyan';
}

const HEADLINE_METRICS: Metric[] = [
    {
        label: { fr: 'Map — URLs par appel', en: 'Map — URLs per call' },
        value: '100 000',
        sub: {
            fr: 'Jusqu\'à 100k URLs dans une seule réponse /v1/map (sitemap-first, BFS en fallback). Les concurrents s\'arrêtent généralement entre 5k et 10k.',
            en: 'Up to 100k URLs in a single /v1/map response (sitemap-first, BFS fallback). Most competitors stop between 5k and 10k.',
        },
        accent: 'lime',
    },
    {
        label: { fr: 'Crawl — pages par job', en: 'Crawl — pages per job' },
        value: '500',
        sub: {
            fr: 'Jusqu\'à 500 pages avec extraction Markdown complète dans une seule requête /v1/crawl, avec contrôle de profondeur 1-5 et filtrage par mots-clés.',
            en: 'Up to 500 pages with full Markdown extraction in one /v1/crawl request, with depth control 1–5 and keyword post-filtering.',
        },
        accent: 'saffron',
    },
    {
        label: { fr: 'Rate limit — Tier 5', en: 'Rate limit — Tier 5' },
        value: '4 000 RPM',
        sub: {
            fr: 'Recherche à 4 000 requêtes/minute (Tier 5). Deux fois le headroom des offres équivalentes chez Perplexity Sonar ou Tavily.',
            en: 'Search at 4 000 requests/minute (Tier 5). Twice the headroom of equivalent plans on Perplexity Sonar or Tavily.',
        },
        accent: 'cyan',
    },
];

interface CompareRow {
    feature: BiText;
    rootaccess: BiText;
    market_avg: BiText;
}

const SPEC_COMPARE: CompareRow[] = [
    {
        feature: { fr: 'Max URLs retournées par Map', en: 'Max URLs returned by Map' },
        rootaccess: '100 000',
        market_avg: { fr: '~5 000 à 10 000', en: '~5 000 – 10 000' },
    },
    {
        feature: { fr: 'Max pages par job Crawl', en: 'Max pages per Crawl job' },
        rootaccess: '500',
        market_avg: { fr: '~50 à 200', en: '~50 – 200' },
    },
    {
        feature: { fr: 'Profondeur max Crawl', en: 'Crawl depth cap' },
        rootaccess: '5',
        market_avg: '2 – 3',
    },
    {
        feature: { fr: 'Requêtes answer concurrentes (Tier 5)', en: 'Concurrent answer queries (Tier 5)' },
        rootaccess: '1 000 RPM',
        market_avg: '~200 – 500 RPM',
    },
    {
        feature: { fr: 'Requêtes search concurrentes (Tier 5)', en: 'Concurrent search queries (Tier 5)' },
        rootaccess: '4 000 RPM',
        market_avg: '~1 000 RPM',
    },
    {
        feature: { fr: 'Scrape multi-format en un seul appel', en: 'Scrape multi-format in one call' },
        rootaccess: { fr: 'markdown + html + capture d\'écran', en: 'markdown + html + screenshot' },
        market_avg: { fr: 'un format par appel', en: 'one format per call' },
    },
    {
        feature: { fr: 'Filtre par mots-clés sur les résultats Crawl', en: 'Keyword filter on Crawl results' },
        rootaccess: { fr: 'Oui', en: 'Yes' },
        market_avg: { fr: 'Non', en: 'No' },
    },
    {
        feature: { fr: 'Proxy sortant ciblé géographiquement', en: 'Geo-targeted outbound proxy' },
        rootaccess: { fr: 'Oui (proxy_country)', en: 'Yes (proxy_country)' },
        market_avg: { fr: 'Bêta / indisponible', en: 'Beta / unavailable' },
    },
    {
        feature: { fr: 'Serveur MCP (tous clients MCP)', en: 'MCP server (any MCP client)' },
        rootaccess: { fr: 'Gratuit', en: 'Free' },
        market_avg: { fr: 'Non offert', en: 'Not offered' },
    },
    {
        feature: { fr: 'Permalinks publics pour les réponses', en: 'Shareable answer permalinks' },
        rootaccess: { fr: 'Oui', en: 'Yes' },
        market_avg: { fr: 'Non', en: 'No' },
    },
];

interface LatencyRow {
    endpoint: string;
    p50: string;
    p95: string;
    notes: BiText;
}

const ENDPOINT_LATENCY: LatencyRow[] = [
    {
        endpoint: '/v1/search',
        p50: '320 ms',
        p95: '780 ms',
        notes: { fr: 'Moteurs de recherche redondants + fallback', en: 'Redundant search engines + fallback' },
    },
    {
        endpoint: '/v1/scrape',
        p50: '1.2 s',
        p95: '3.4 s',
        notes: { fr: '3 tiers de scraping (statique → dynamique → stealth)', en: '3 scraping tiers (static → dynamic → stealth)' },
    },
    {
        endpoint: '/v1/map',
        p50: '2.1 s',
        p95: '8.5 s',
        notes: { fr: 'Sitemap-first puis BFS jusqu\'à profondeur 10', en: 'Sitemap-first then BFS up to depth 10' },
    },
    {
        endpoint: '/v1/answer (non-stream)',
        p50: '2.4 s',
        p95: '6.1 s',
        notes: { fr: 'Tier Pro (inférence ultra-rapide) — Standard ajoute ~1s', en: 'Pro tier (ultra-fast inference) — Standard adds ~1s' },
    },
    {
        endpoint: '/v1/answer (stream)',
        p50: '180 ms TTFB',
        p95: '420 ms TTFB',
        notes: { fr: 'Premier event de phase (planning) émis immédiatement', en: 'First phase event (planning) emitted immediately' },
    },
    {
        endpoint: '/v1/crawl',
        p50: '~25 ms / page',
        p95: '~120 ms / page',
        notes: { fr: 'Throughput-bound, dépend du site cible', en: 'Throughput-bound, depends on target site' },
    },
];

function accentRing(a: Metric['accent']): string {
    if (a === 'lime')    return 'from-lime-500/20 ring-lime-500/40 text-lime-300';
    if (a === 'saffron') return 'from-amber-500/20 ring-amber-500/40 text-amber-300';
    return 'from-cyan-500/20 ring-cyan-500/40 text-cyan-300';
}

export function BenchmarksPage() {
    const { t, i18n } = useTranslation();
    const lang = i18n.language || 'fr';
    return (
        <div className="min-h-screen bg-[#050508] text-white">
            {/* Hero */}
            <section className="relative px-4 pt-24 pb-16 border-b border-white/5 overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-lime-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-5xl mx-auto text-center relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 border border-lime-500/30 bg-lime-500/10 text-lime-400 text-xs font-mono tracking-wider mb-8 uppercase rounded-full">
                            <Gauge className="w-3 h-3" /> {t('bench.badge', 'Benchmarks')}
                        </div>
                        <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-6">
                            {t('bench.hero.title', 'Conçu pour scaler — les chiffres')}
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-gray-400 leading-relaxed">
                            {t('bench.hero.sub_before', 'Caps réels et latence observée pour chaque endpoint facturé. Pas de claims marketing — ce sont les limites appliquées en')}
                            <Link to="/docs/rate-limits" className="text-lime-400 hover:text-lime-300 mx-1 underline underline-offset-2">
                                {t('bench.hero.link_prod', 'production aujourd\'hui')}
                            </Link>
                            {t('bench.hero.sub_after', 'et reflétées dans la spec API.')}
                        </p>
                    </motion.div>
                </div>
            </section>

            {/* Headline metrics */}
            <section className="px-4 py-16">
                <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
                    {HEADLINE_METRICS.map((m) => (
                        <motion.div
                            key={pick(m.label, lang)}
                            initial={{ opacity: 0, y: 12 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.4 }}
                            className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a0f] p-8 ring-1 ${accentRing(m.accent).split(' ')[1]}`}
                        >
                            <div className={`absolute inset-0 bg-gradient-to-b ${accentRing(m.accent).split(' ')[0]} to-transparent opacity-60`} />
                            <div className="relative">
                                <div className={`text-xs font-mono uppercase tracking-widest ${accentRing(m.accent).split(' ')[2]} mb-2`}>
                                    {pick(m.label, lang)}
                                </div>
                                <div className="text-5xl font-black text-white mb-4 font-mono">{m.value}</div>
                                <div className="text-sm text-gray-400 leading-relaxed">{pick(m.sub, lang)}</div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </section>

            {/* Hard limits compare */}
            <section className="px-4 py-16 border-t border-white/5">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-10">
                        <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-3 flex items-center justify-center gap-3">
                            <MapIcon className="w-7 h-7 text-lime-400" />
                            {t('bench.limits.title', 'Caps vs le marché')}
                        </h2>
                        <p className="text-gray-400 max-w-2xl mx-auto">
                            {t('bench.limits.subtitle', 'Ce que tu peux extraire en une seule requête. La "moyenne marché" reflète les caps publiés sur les APIs publiques établies (Firecrawl, Tavily, Perplexity Sonar) à mai 2026.')}
                        </p>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0a0a0f]">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-white/10 bg-white/[0.03]">
                                    <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider w-2/5">{t('bench.limits.col_feature', 'Capacité')}</th>
                                    <th className="p-5 text-xs font-bold text-lime-400 uppercase tracking-wider">RootAccess</th>
                                    <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('bench.limits.col_market', 'Moyenne marché')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {SPEC_COMPARE.map((row, i) => (
                                    <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                                        <td className="p-5 font-medium text-gray-200">{pick(row.feature, lang)}</td>
                                        <td className="p-5 font-mono text-lime-300 font-black">{pick(row.rootaccess, lang)}</td>
                                        <td className="p-5 font-mono text-gray-400">{pick(row.market_avg, lang)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>

            {/* Latency table */}
            <section className="px-4 py-16 border-t border-white/5">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-10">
                        <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-3 flex items-center justify-center gap-3">
                            <Activity className="w-7 h-7 text-cyan-400" />
                            {t('bench.latency.title', 'Latence observée')}
                        </h2>
                        <p className="text-gray-400 max-w-2xl mx-auto">
                            {t('bench.latency.subtitle', 'P50 et P95 échantillonnés en production depuis EU-West. Les chiffres varient selon le site cible, le modèle choisi et le tier de rate limit.')}
                        </p>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0a0a0f]">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-white/10 bg-white/[0.03]">
                                    <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('bench.latency.col_endpoint', 'Endpoint')}</th>
                                    <th className="p-5 text-xs font-bold text-cyan-400 uppercase tracking-wider">P50</th>
                                    <th className="p-5 text-xs font-bold text-cyan-400 uppercase tracking-wider">P95</th>
                                    <th className="p-5 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('bench.latency.col_notes', 'Notes')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {ENDPOINT_LATENCY.map((row, i) => (
                                    <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                                        <td className="p-5 font-mono text-gray-200">{row.endpoint}</td>
                                        <td className="p-5 font-mono text-cyan-300">{row.p50}</td>
                                        <td className="p-5 font-mono text-cyan-300">{row.p95}</td>
                                        <td className="p-5 text-xs text-gray-400">{pick(row.notes, lang)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-6 flex items-start gap-3 p-4 rounded-xl border border-white/5 bg-white/[0.02] text-xs text-gray-500 leading-relaxed">
                        <Info className="w-4 h-4 mt-0.5 shrink-0 text-gray-600" />
                        <span>
                            {t('bench.latency.note_before', 'Statut live de la plateforme — incluant les dégradations actuelles s\'il y en a — publié sur')}{' '}
                            <Link to="/status" className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2">/status</Link>.{' '}
                            {t('bench.latency.note_after', 'Les chiffres ci-dessus sont des médianes glissantes sur 30 jours.')}
                        </span>
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="px-4 py-20 border-t border-white/5">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white mb-6">
                        {t('bench.cta.title', 'Pousse les limites toi-même')}
                    </h2>
                    <p className="text-lg text-gray-300 mb-10 leading-relaxed">
                        {t('bench.cta.subtitle', '2 € de crédits offerts à l\'inscription — assez pour mapper un site de 5 000 pages ou lancer quelques milliers de recherches avant d\'atteindre un tier.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                        <Link
                            to="/signup"
                            className="px-8 py-4 bg-lime-500 hover:bg-lime-400 text-black font-black text-sm uppercase tracking-wider transition-all rounded-lg flex items-center gap-2 shadow-[0_8px_20px_rgba(132,204,22,0.25)]"
                        >
                            {t('bench.cta.signup', 'Obtenir 2 € de crédits')} <ChevronRight className="w-4 h-4" />
                        </Link>
                        <Link
                            to="/api-reference"
                            className="px-8 py-4 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-sm uppercase tracking-wider transition-colors rounded-lg flex items-center gap-2"
                        >
                            <Zap className="w-4 h-4" /> {t('bench.cta.api_spec', 'Ouvrir la spec API')}
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    );
}

export default BenchmarksPage;
