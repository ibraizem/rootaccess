import { useTranslation } from 'react-i18next';

interface MetaSpec {
    price: string;          // ex '0.0005€'
    p50?: number;           // ms
    p99?: number;           // ms
    sla?: number;           // 99.9
    rate?: number;          // req/s
}

interface ToolHeaderProps {
    /** path du verb après /v1/. Ex: 'scrape', 'search', 'crawl', 'route/classify'. */
    command: string;
    /** Clé i18n racine, ex 'tools.scrape'. Le composant ira chercher `kicker`,
     *  `blurb`, `meta.cost|p50|p99|sla|rate` dessous. */
    i18nKey: string;
    meta: MetaSpec;
}

export function ToolHeader({ command, i18nKey, meta }: ToolHeaderProps) {
    const { t } = useTranslation();
    return (
        <header className="st-head">
            <div className="st-kicker">{t(`${i18nKey}.kicker`)}</div>
            <h1 className="st-title">
                <span className="st-slash">/v1/</span>
                <span className="st-verb">{command}</span>
            </h1>
            <p className="st-blurb">{t(`${i18nKey}.blurb`)}</p>
            <div className="st-meta">
                <span className="st-meta-tag">
                    <b>{t(`${i18nKey}.meta.cost`, { price: meta.price })}</b>
                </span>
                {meta.p50 != null && (
                    <span className="st-meta-tag">
                        <b>{t(`${i18nKey}.meta.p50`, { ms: meta.p50 })}</b>
                    </span>
                )}
                {meta.p99 != null && (
                    <span className="st-meta-tag">
                        <b>{t(`${i18nKey}.meta.p99`, { ms: meta.p99 })}</b>
                    </span>
                )}
                {meta.sla != null && (
                    <span className="st-meta-tag">
                        <b>{t(`${i18nKey}.meta.sla`, { pct: meta.sla })}</b>
                    </span>
                )}
                {meta.rate != null && (
                    <span className="st-meta-tag">
                        <b>{t(`${i18nKey}.meta.rate`, { n: meta.rate })}</b>
                    </span>
                )}
            </div>
        </header>
    );
}
