/**
 * RealWorldProof — sites bloqués → markdown propre.
 * 3 cas (producthunt / cloudflare_spa / antibot), curl ↔ response side-by-side.
 * Conforme memory `no-internal-tech-leaks` : on parle de "tier-3 stealth handler" génériquement.
 * Classes CSS `.ra-lp-proof-*` + i18n FR/EN via t('landing_v2.proof.*').
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type Site = 'producthunt' | 'cloudflare_spa' | 'antibot';

const CURLS: Record<Site, string> = {
    'producthunt': `curl "https://rootaccess.io/v1/scrape\\
?url=https://www.producthunt.com\\
&format=markdown" \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    'cloudflare_spa': `curl "https://rootaccess.io/v1/scrape\\
?url=https://app.example.com/pricing\\
&format=markdown\\
&stealth=true" \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
    'antibot': `curl "https://rootaccess.io/v1/scrape\\
?url=https://booking.example.com/listings\\
&format=markdown\\
&stealth=true" \\
  -H "Authorization: Bearer YOUR_TOKEN"`,
};

const RESPONSES: Record<Site, string> = {
    'producthunt': `{
  "url": "https://www.producthunt.com/",
  "title": "Product Hunt – The best new products",
  "content": "# Product Hunt\\n\\n## Today's Launches\\n\\n- **Cursor 2.0** ...",
  "metadata": {
    "content_type": "markdown",
    "token_count": 4127,
    "latency_ms": 3840,
    "tier": 3
  }
}`,
    'cloudflare_spa': `{
  "url": "https://app.example.com/pricing",
  "title": "Pricing — Example SaaS",
  "content": "# Pricing\\n\\n## Starter\\n\\n$19/mo · 5K req/day...",
  "metadata": {
    "content_type": "markdown",
    "token_count": 1842,
    "latency_ms": 5240,
    "tier": 3,
    "stealth_pass": true
  }
}`,
    'antibot': `{
  "url": "https://booking.example.com/listings",
  "title": "Listings — Example Booking",
  "content": "# 87 listings found\\n\\n## Hotel Le Bristol\\n\\nRating ⭐ 4.9...",
  "metadata": {
    "content_type": "markdown",
    "token_count": 9213,
    "latency_ms": 7460,
    "tier": 3,
    "stealth_pass": true
  }
}`,
};

const LATENCIES: Record<Site, string> = {
    'producthunt': '3.84s',
    'cloudflare_spa': '5.24s',
    'antibot': '7.46s',
};

export function RealWorldProof() {
    const { t } = useTranslation();
    const [site, setSite] = useState<Site>('producthunt');

    const labelKeyMap: Record<Site, string> = {
        'producthunt':    'landing_v2.proof.case_producthunt_label',
        'cloudflare_spa': 'landing_v2.proof.case_cloudflare_label',
        'antibot':        'landing_v2.proof.case_antibot_label',
    };
    const badgeKeyMap: Record<Site, string> = {
        'producthunt':    'landing_v2.proof.case_producthunt_badge',
        'cloudflare_spa': 'landing_v2.proof.case_cloudflare_badge',
        'antibot':        'landing_v2.proof.case_antibot_badge',
    };
    const notesKeyMap: Record<Site, string> = {
        'producthunt':    'landing_v2.proof.case_producthunt_notes',
        'cloudflare_spa': 'landing_v2.proof.case_cloudflare_notes',
        'antibot':        'landing_v2.proof.case_antibot_notes',
    };

    return (
        <section className="ra-lp ra-lp-section">
            <div className="ra-lp-container">
                <header style={{ marginBottom: 32, maxWidth: 760 }}>
                    <div className="ra-lp-kicker">{t('landing_v2.proof.kicker', '// real-world proof')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.proof.title_a', "Sites others can't scrape —")}{' '}
                        <em>{t('landing_v2.proof.title_b_em', 'we return clean markdown.')}</em>
                    </h2>
                    <p className="ra-lp-lead">
                        {t('landing_v2.proof.description', '')}
                    </p>
                </header>

                <div className="ra-lp-proof-tabs" role="tablist">
                    {(['producthunt', 'cloudflare_spa', 'antibot'] as Site[]).map((s) => (
                        <button
                            key={s}
                            role="tab"
                            aria-selected={s === site}
                            onClick={() => setSite(s)}
                            className={`ra-lp-proof-tab ${s === site ? 'is-active' : ''}`}
                        >
                            <span className="ra-lp-proof-tab-row">
                                <span className="ra-lp-proof-tab-dot" />
                                <span>{t(labelKeyMap[s], s)}</span>
                            </span>
                            <span className="ra-lp-proof-tab-badge">{t(badgeKeyMap[s], '')}</span>
                        </button>
                    ))}
                </div>

                <div className="ra-lp-proof-pair">
                    <article className="ra-lp-proof-pane is-req">
                        <header className="ra-lp-proof-pane-head">
                            <span>{t('landing_v2.proof.label_request', '$ request')}</span>
                            <span className="ra-lp-proof-pane-head-flag">stealth=true</span>
                        </header>
                        <pre>{CURLS[site]}</pre>
                    </article>
                    <article className="ra-lp-proof-pane is-res">
                        <header className="ra-lp-proof-pane-head">
                            <span>{t('landing_v2.proof.label_response_status', '200 OK ·')} {LATENCIES[site]}</span>
                            <span className="ra-lp-proof-pane-head-ok">{t('landing_v2.proof.label_response_meta', '● clean markdown')}</span>
                        </header>
                        <pre>{RESPONSES[site]}</pre>
                    </article>
                </div>

                <p className="ra-lp-proof-notes">
                    {t(notesKeyMap[site], '')}
                </p>
            </div>
        </section>
    );
}

export default RealWorldProof;
