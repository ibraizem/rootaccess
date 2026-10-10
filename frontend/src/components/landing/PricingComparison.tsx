/**
 * PricingComparison — table comparative vs Firecrawl / Tavily / Perplexity.
 * Concurrents nommés conformément à memory `never-name-early-stage-competitors`.
 * Classes CSS `.ra-lp-cmp-*` + i18n FR/EN via t('landing_v2.comparison.*').
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

type Slug = 'firecrawl' | 'tavily' | 'perplexity' | 'googlemaps' | 'deepl';

interface Row { feature: string; ra: string; comp: string; raWins: boolean }

interface CmpData {
    name: string;
    tagline: string;
    rows: Row[];
}

const DATA_FR: Record<Slug, CmpData> = {
    googlemaps: {
        name: 'Google Maps',
        tagline: 'API de données locales pour applications',
        rows: [
            { feature: 'POI Google Maps (par établissement)',     ra: '0,005 €',            comp: '0,017 $ (Places API)',     raWins: true },
            { feature: 'Bulk POI / job (par POI)',                ra: '0,003 €',            comp: '0,017 $ × N',              raWins: true },
            { feature: 'Avis clients',                            ra: '✓ inclus',           comp: '0,013 $ / avis',           raWins: true },
            { feature: 'Photos établissement',                    ra: '✓ inclus',           comp: '0,007 $ / photo',          raWins: true },
            { feature: 'Recherche par mot-clé localisé',          ra: '✓',                  comp: '✓',                        raWins: false },
            { feature: 'Abonnement requis',                       ra: 'Non — à l\'usage',   comp: 'Pay-as-you-go + engagement mensuel', raWins: true },
            { feature: 'Crédits offerts à l\'inscription',        ra: '2 € (sans carte)',   comp: '300 $ offerts',            raWins: false },
            { feature: 'Serveur MCP (gratuit, sans markup)',      ra: '✓',                  comp: '— non disponible',         raWins: true },
        ],
    },
    deepl: {
        name: 'DeepL',
        tagline: 'API de traduction automatique',
        rows: [
            { feature: 'Traduction (par 1k caractères)',          ra: '0,005 €',            comp: '0,025 $',                  raWins: true },
            { feature: 'Formalité (formel / informel)',            ra: '✓ inclus',           comp: 'Inclus (Pro)',             raWins: false },
            { feature: 'Glossaire personnalisé',                  ra: '✓ inclus',           comp: 'Inclus (Pro)',             raWins: false },
            { feature: '30+ langues',                             ra: '✓',                  comp: '✓',                        raWins: false },
            { feature: 'Cache transparent (déduplication)',       ra: '✓ gratuit',          comp: '— non documenté',          raWins: true },
            { feature: 'Abonnement requis',                       ra: 'Non — à l\'usage',   comp: 'Oui (Free/Pro/Ultra)',     raWins: true },
            { feature: 'Serveur MCP (gratuit, sans markup)',      ra: '✓',                  comp: '— non disponible',         raWins: true },
        ],
    },
    firecrawl: {
        name: 'Firecrawl',
        tagline: 'Scraping web pour applications LLM',
        rows: [
            { feature: 'Scrape (par page réussie)',           ra: '0,0005 €',            comp: '0,0008 $ – 0,0063 $',     raWins: true },
            { feature: 'Crawl (par page réussie)',            ra: '0,0005 €',            comp: '0,0008 $ – 0,0063 $',     raWins: true },
            { feature: 'Abonnement requis',                   ra: 'Non — à l\'usage',    comp: 'Plans mensuels + crédits',raWins: true },
            { feature: 'API answer web (LLM + sources)',      ra: '✓ /v1/answer',        comp: 'Limité (Extract)',        raWins: true },
            { feature: 'Fiches Google Maps + bulk + avis',    ra: '✓ /v1/maps',          comp: '— non disponible',        raWins: true },
            { feature: 'Serveur MCP (tous clients MCP)',      ra: '✓ gratuit',           comp: '— non disponible',        raWins: true },
            { feature: 'Smart Router (classificateur)',       ra: '✓ 0,0001 € / appel',  comp: '— non disponible',        raWins: true },
            { feature: 'Permalinks publics partageables',     ra: '✓ /r/:slug',          comp: '— non disponible',        raWins: true },
        ],
    },
    tavily: {
        name: 'Tavily',
        tagline: 'API search & extract pour agents IA',
        rows: [
            { feature: 'Search web (par requête)',            ra: '0,001 €',             comp: '0,008 $ – 0,013 $',       raWins: true },
            { feature: 'Web answer (avec sources)',           ra: '0,0035 €',            comp: '0,025 $ – 0,045 $',       raWins: true },
            { feature: 'Scrape page complète → markdown',     ra: '✓ 0,0005 €',          comp: 'Limité (extract)',        raWins: true },
            { feature: 'Crawl récursif (SSE)',                ra: '✓ 0,0005 € / page',   comp: '— non disponible',        raWins: true },
            { feature: 'Fiches Google Maps',                  ra: '✓ /v1/maps',          comp: '— non disponible',        raWins: true },
            { feature: 'BYOK passerelle',                     ra: '✓ Gratuit',           comp: '— non disponible',        raWins: true },
            { feature: 'Crédits offerts à l\'inscription',    ra: '2 € (sans carte)',    comp: '5 $ (selon tier)',        raWins: false },
            { feature: 'Serveur MCP (gratuit, sans markup)',  ra: '✓',                   comp: '— non disponible',        raWins: true },
        ],
    },
    perplexity: {
        name: 'Perplexity',
        tagline: 'Answer engine IA avec accès web',
        rows: [
            { feature: 'Web answer (avec sources)',           ra: '0,0035 €',            comp: '0,005 $ – 0,020 $',       raWins: true },
            { feature: 'API conversation multi-tours',        ra: '✓ /v1/answer',        comp: '✓',                       raWins: false },
            { feature: 'Scrape n\'importe quelle URL',        ra: '✓ 0,0005 €',          comp: '— non disponible',        raWins: true },
            { feature: 'Crawl domaine entier',                ra: '✓ /v1/crawl',         comp: '— non disponible',        raWins: true },
            { feature: 'Fiches Google Maps + avis',           ra: '✓ /v1/maps',          comp: '— non disponible',        raWins: true },
            { feature: 'Transcripts YouTube',                 ra: '✓ 1,50 € / 1K',       comp: '— non disponible',        raWins: true },
            { feature: 'Serveur MCP (tous clients MCP)',      ra: '✓ gratuit',           comp: '— non disponible',        raWins: true },
            { feature: 'Abonnement requis',                   ra: 'Non — à l\'usage',    comp: 'Pro / Enterprise',        raWins: true },
        ],
    },
};

const DATA_EN: Record<Slug, CmpData> = {
    googlemaps: {
        name: 'Google Maps',
        tagline: 'Local data API for applications',
        rows: [
            { feature: 'Google Maps POI (per place)',            ra: '€0.005',              comp: '$0.017 (Places API)',      raWins: true },
            { feature: 'Bulk POI / job (per POI)',               ra: '€0.003',              comp: '$0.017 × N',               raWins: true },
            { feature: 'Customer reviews',                       ra: '✓ included',          comp: '$0.013 / review',          raWins: true },
            { feature: 'Place photos',                           ra: '✓ included',          comp: '$0.007 / photo',           raWins: true },
            { feature: 'Localized keyword search',               ra: '✓',                   comp: '✓',                        raWins: false },
            { feature: 'Subscription required',                  ra: 'No — pay-as-you-go',  comp: 'Pay-as-you-go + monthly commitment', raWins: true },
            { feature: 'Free credits at signup',                 ra: '€2 (no card)',        comp: '$300 free tier',           raWins: false },
            { feature: 'MCP server (free, no markup)',           ra: '✓',                   comp: '— not available',          raWins: true },
        ],
    },
    deepl: {
        name: 'DeepL',
        tagline: 'Machine translation API',
        rows: [
            { feature: 'Translate (per 1k characters)',          ra: '€0.005',              comp: '$0.025',                   raWins: true },
            { feature: 'Formality (formal / informal)',           ra: '✓ included',          comp: 'Included (Pro)',           raWins: false },
            { feature: 'Custom glossary',                        ra: '✓ included',          comp: 'Included (Pro)',           raWins: false },
            { feature: '30+ languages',                          ra: '✓',                   comp: '✓',                        raWins: false },
            { feature: 'Transparent cache (dedup)',              ra: '✓ free',              comp: '— not documented',         raWins: true },
            { feature: 'Subscription required',                  ra: 'No — pay-as-you-go',  comp: 'Yes (Free/Pro/Ultra)',     raWins: true },
            { feature: 'MCP server (free, no markup)',           ra: '✓',                   comp: '— not available',          raWins: true },
        ],
    },
    firecrawl: {
        name: 'Firecrawl',
        tagline: 'Web scraping & crawling for LLM apps',
        rows: [
            { feature: 'Scrape (per successful page)',        ra: '€0.0005',             comp: '$0.0008 – $0.0063',       raWins: true },
            { feature: 'Crawl (per successful page)',         ra: '€0.0005',             comp: '$0.0008 – $0.0063',       raWins: true },
            { feature: 'Subscription required',               ra: 'No — pay-as-you-go',  comp: 'Monthly plans + credits', raWins: true },
            { feature: 'Web answer API (LLM + sources)',      ra: '✓ /v1/answer',        comp: 'Limited (Extract)',       raWins: true },
            { feature: 'Google Maps POIs + bulk + reviews',   ra: '✓ /v1/maps',          comp: '— not available',         raWins: true },
            { feature: 'MCP server (any MCP client)',         ra: '✓ free',              comp: '— not available',         raWins: true },
            { feature: 'Smart Router (intent classifier)',    ra: '✓ €0.0001 / call',    comp: '— not available',         raWins: true },
            { feature: 'Shareable answer permalinks',         ra: '✓ /r/:slug',          comp: '— not available',         raWins: true },
        ],
    },
    tavily: {
        name: 'Tavily',
        tagline: 'Search & extract API for AI agents',
        rows: [
            { feature: 'Web search (per request)',            ra: '€0.001',              comp: '$0.008 – $0.013',         raWins: true },
            { feature: 'Web answer (with sources)',           ra: '€0.0035',             comp: '$0.025 – $0.045',         raWins: true },
            { feature: 'Scrape full page → markdown',         ra: '✓ €0.0005',           comp: 'Limited (extract)',       raWins: true },
            { feature: 'Recursive crawl (SSE)',               ra: '✓ €0.0005 / page',    comp: '— not available',         raWins: true },
            { feature: 'Google Maps POIs',                    ra: '✓ /v1/maps',          comp: '— not available',         raWins: true },
            { feature: 'BYOK passthrough fee',                ra: '✓ Free',              comp: '— not available',         raWins: true },
            { feature: 'Free credits at signup',              ra: '€2 (no card)',        comp: '$5 (varies by tier)',     raWins: false },
            { feature: 'MCP server (free, no markup)',        ra: '✓',                   comp: '— not available',         raWins: true },
        ],
    },
    perplexity: {
        name: 'Perplexity',
        tagline: 'AI answer engine with web access',
        rows: [
            { feature: 'Web answer (with sources)',           ra: '€0.0035',             comp: '$0.005 – $0.020',         raWins: true },
            { feature: 'Multi-turn conversation API',         ra: '✓ /v1/answer',        comp: '✓',                       raWins: false },
            { feature: 'Scrape any URL → markdown',           ra: '✓ €0.0005',           comp: '— not available',         raWins: true },
            { feature: 'Crawl entire domain',                 ra: '✓ /v1/crawl',         comp: '— not available',         raWins: true },
            { feature: 'Google Maps POIs + reviews',          ra: '✓ /v1/maps',          comp: '— not available',         raWins: true },
            { feature: 'YouTube transcripts',                 ra: '✓ €1.50 / 1K',        comp: '— not available',         raWins: true },
            { feature: 'MCP server (any MCP client)',         ra: '✓ free',              comp: '— not available',         raWins: true },
            { feature: 'Subscription required',               ra: 'No — pay-as-you-go',  comp: 'Pro / Enterprise',        raWins: true },
        ],
    },
};

export function PricingComparison() {
    const { t, i18n } = useTranslation();
    const [active, setActive] = useState<Slug>('firecrawl');
    const data = (i18n.language.startsWith('fr') ? DATA_FR : DATA_EN)[active];

    return (
        <section className="ra-lp ra-lp-section ra-lp-section-alt">
            <div className="ra-lp-container">
                <header style={{ marginBottom: 32, maxWidth: 760 }}>
                    <div className="ra-lp-kicker is-warn">{t('landing_v2.comparison.kicker', '// head-to-head')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.comparison.title_a', 'Same primitives.')}{' '}
                        <em style={{ color: 'var(--ra-lp-electric)' }}>{t('landing_v2.comparison.title_b_em', 'Lower bill.')}</em>
                    </h2>
                    <p className="ra-lp-lead">
                        {t('landing_v2.comparison.description', 'Pricing snapshots from public pricing pages, May 2026. Pick your incumbent:')}
                    </p>
                </header>

                <div className="ra-lp-cmp-tabs">
                    {(['firecrawl', 'tavily', 'perplexity', 'googlemaps', 'deepl'] as Slug[]).map((slug) => (
                        <button
                            key={slug}
                            onClick={() => setActive(slug)}
                            className={`ra-lp-cmp-tab ${active === slug ? 'is-active' : ''}`}
                        >
                            vs {(i18n.language.startsWith('fr') ? DATA_FR : DATA_EN)[slug].name}
                        </button>
                    ))}
                </div>

                <div className="ra-lp-cmp-tagline">
                    {data.name} — « {data.tagline} »
                </div>

                <div className="ra-lp-cmp-table">
                    <div className="ra-lp-cmp-row is-head">
                        <span>{t('landing_v2.comparison.table_feature', 'Feature')}</span>
                        <span className="ra-lp-cmp-head-accent">● RootAccess</span>
                        <span>{data.name}</span>
                    </div>
                    {data.rows.map((row, i) => (
                        <div key={i} className="ra-lp-cmp-row">
                            <span className="ra-lp-cmp-row-feature">{row.feature}</span>
                            <span className={`ra-lp-cmp-row-ra${row.raWins ? ' is-win' : ''}`}>{row.ra}</span>
                            <span className="ra-lp-cmp-row-comp">{row.comp}</span>
                        </div>
                    ))}
                </div>

                <div className="ra-lp-cmp-foot">
                    <p className="ra-lp-cmp-foot-note">
                        {t('landing_v2.comparison.footer_note', '// public pricing snapshots · may 2026')}
                    </p>
                    <Link to={`/vs/${active}`} className="ra-lp-btn ra-lp-btn-ghost">
                        {t('landing_v2.comparison.full_cta', 'full comparison →')}
                    </Link>
                </div>
            </div>
        </section>
    );
}

export default PricingComparison;
