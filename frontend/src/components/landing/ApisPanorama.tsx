/**
 * ApisPanorama — grid 16 primitives APIs.
 * Card answer = hero card avec aurora lime.
 * Classes CSS `.ra-lp-*` + i18n FR/EN via t('landing_v2.apis.*').
 */

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

interface ApiDef {
    slug: string;
    endpoint: string;
    price: string;
    unit: string;
    hero?: boolean;
    href: string;
    isFree?: boolean;
    labelKey: string;
    taglineKey: string;
}

const APIS: ApiDef[] = [
    { 
        slug: 'answer', 
        endpoint: '/v1/answer', 
        price: 'from €0.0025', 
        unit: '/ query', 
        hero: true, 
        href: '/product/answer',
        labelKey: 'tools.answer.kicker',
        taglineKey: 'tools.answer.blurb'
    },
    { 
        slug: 'search', 
        endpoint: '/v1/search', 
        price: '€0.001', 
        unit: '/ request', 
        href: '/product/web-search',
        labelKey: 'tools.search.kicker',
        taglineKey: 'tools.search.blurb'
    },
    { 
        slug: 'scrape', 
        endpoint: '/v1/scrape', 
        price: '€0.0005', 
        unit: '/ page', 
        href: '/product/scrape',
        labelKey: 'tools.scrape.kicker',
        taglineKey: 'tools.scrape.blurb'
    },
    { 
        slug: 'crawl', 
        endpoint: '/v1/crawl', 
        price: '€0.0005', 
        unit: '/ page', 
        href: '/product/crawl',
        labelKey: 'tools.crawl.kicker',
        taglineKey: 'tools.crawl.blurb'
    },
    { 
        slug: 'map', 
        endpoint: '/v1/map', 
        price: '€0.001', 
        unit: '/ site', 
        href: '/product/map',
        labelKey: 'tools.map.kicker',
        taglineKey: 'tools.map.blurb'
    },
    { 
        slug: 'maps', 
        endpoint: '/v1/maps', 
        price: '€0.005', 
        unit: '/ POI', 
        href: '/product/maps',
        labelKey: 'tools.maps.kicker',
        taglineKey: 'tools.maps.blurb'
    },
    { 
        slug: 'documents', 
        endpoint: '/v1/documents', 
        price: '€0.002', 
        unit: '/ document', 
        href: '/product/documents',
        labelKey: 'tools.documents.kicker',
        taglineKey: 'tools.documents.blurb'
    },
    { 
        slug: 'transcript', 
        endpoint: '/v1/transcript', 
        price: '€0.0015', 
        unit: '/ video', 
        href: '/product/transcript',
        labelKey: 'tools.transcript.kicker',
        taglineKey: 'tools.transcript.blurb'
    },
    { 
        slug: 'translate', 
        endpoint: '/v1/translate', 
        price: '€0.005', 
        unit: '/ 1k chars', 
        href: '/product/translate',
        labelKey: 'tools.translate.kicker',
        taglineKey: 'tools.translate.blurb'
    },
    { 
        slug: 'rephrase', 
        endpoint: '/v1/rephrase', 
        price: '€0.005', 
        unit: '/ 1k chars', 
        href: '/product/rephrase',
        labelKey: 'tools.rephrase.kicker',
        taglineKey: 'tools.rephrase.blurb'
    },
    { 
        slug: 'route', 
        endpoint: '/v1/route/classify', 
        price: '€0.0001', 
        unit: '/ call', 
        href: '/product/route',
        labelKey: 'tools.route.kicker',
        taglineKey: 'tools.route.blurb'
    },
    { 
        slug: 'mcp', 
        endpoint: '/v1/mcp', 
        price: 'free', 
        unit: 'no markup', 
        href: '/product/mcp', 
        isFree: true,
        labelKey: 'landing_v2.mcp.kicker',
        taglineKey: 'landing_v2.mcp.body'
    },
    { 
        slug: 'embed', 
        endpoint: '/v1/embed', 
        price: '€0.0001', 
        unit: '/ 1k tokens', 
        href: '/product/embed',
        labelKey: 'tools.embed.kicker',
        taglineKey: 'tools.embed.blurb'
    },
    { 
        slug: 'brand', 
        endpoint: '/v1/brand', 
        price: '€0.003', 
        unit: '/ call', 
        href: '/product/brand',
        labelKey: 'tools.brand.kicker',
        taglineKey: 'tools.brand.blurb'
    },
    { 
        slug: 'diff', 
        endpoint: '/v1/diff', 
        price: '€0.004', 
        unit: '/ diff', 
        href: '/product/diff',
        labelKey: 'tools.diff.kicker',
        taglineKey: 'tools.diff.blurb'
    },
    { 
        slug: 'batch', 
        endpoint: '/v1/batch', 
        price: '€0.002', 
        unit: '/ success', 
        href: '/product/batch',
        labelKey: 'tools.batch.kicker',
        taglineKey: 'tools.batch.blurb'
    },
    { 
        slug: 'monitor', 
        endpoint: '/v1/monitor', 
        price: '€0.0005', 
        unit: '/ tick', 
        href: '/product/monitor',
        labelKey: 'tools.monitor.kicker',
        taglineKey: 'tools.monitor.blurb'
    },
];

export function ApisPanorama() {
    const { t } = useTranslation();
    return (
        <section className="ra-lp ra-lp-section">
            <div className="ra-lp-container">
                <header style={{ marginBottom: 40, maxWidth: 760 }}>
                    <div className="ra-lp-kicker">{t('landing_v2.apis.kicker', '// 16 primitives')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.apis.title_a', 'Everything your AI agents need to touch the web —')}{' '}
                        <em>{t('landing_v2.apis.title_b_em', 'in one bearer token.')}</em>
                    </h2>
                    <p className="ra-lp-lead">
                        {t('landing_v2.apis.description', '16 paid endpoints + a free MCP server.')}
                    </p>
                </header>

                <div className="ra-lp-apis-grid">
                    {APIS.map((api) => (
                        <Link
                             key={api.slug}
                             to={api.href}
                             className={`ra-lp-api-card${api.hero ? ' is-hero' : ''}`}
                        >
                            <div className="ra-lp-api-card-head">
                                <span className="ra-lp-api-card-endpoint">{api.endpoint}</span>
                                <span className="ra-lp-api-card-live">live</span>
                            </div>
                            <div className="ra-lp-api-card-label">{t(api.labelKey)}</div>
                            <div className="ra-lp-api-card-tagline">{t(api.taglineKey)}</div>
                            <div className="ra-lp-api-card-foot">
                                <span className={`ra-lp-api-card-price${api.isFree ? ' is-free' : ''}`}>
                                    {api.price}
                                </span>
                                <span className="ra-lp-api-card-unit">{api.unit}</span>
                            </div>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default ApisPanorama;
