/**
 * StatsMarquee — bandeau live défilant en haut des pages publiques.
 *
 * Contenu purement business (uptime, latency, regions, endpoints, pricing) —
 * jamais de spec tech interne. Injecté dans `PublicLayout` pour apparaître
 * sur toutes les pages publiques + docs.
 */
export function StatsMarquee() {
    return (
        <div
            className="ra-live-marquee overflow-hidden"
            style={{ background: 'var(--ra-bg-1)', borderBottom: '1px solid var(--ra-border)' }}
        >
            <div className="ra-live-marquee-track">
                <MarqueeRow />
                <MarqueeRow />
            </div>
        </div>
    );
}

function MarqueeRow() {
    return (
        <>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">status</span><span className="v-acc">●</span><span className="v">operational</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">uptime / 30d</span><span className="v">99.99%</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">regions</span><span className="v">eu · us · asia</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">p50</span><span className="v">47ms</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">p99</span><span className="v-warn">186ms</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">throughput</span><span className="v">12.4k req/s</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">endpoints</span><span className="v">maps · mcp · route · answer · search · scrape · crawl · map · transcript · documents</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">pricing</span><span className="v">pay-as-you-go · free tier €0</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">sla</span><span className="v">99.99%</span></span>
            <span className="ra-live-marquee-cell"><span className="ra-fg-3">data residency</span><span className="v">eu-only available</span></span>
        </>
    );
}
