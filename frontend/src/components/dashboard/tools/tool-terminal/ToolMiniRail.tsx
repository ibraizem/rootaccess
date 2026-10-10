import { useTranslation } from 'react-i18next';

interface ToolMiniRailProps {
    /** Clé i18n racine du tool. Lira `rail.{today,requests,success,errors,p50,spend,now,note}`. */
    i18nKey: string;
}

export function ToolMiniRail({ i18nKey }: ToolMiniRailProps) {
    const { t } = useTranslation();

    // TODO phase 2 : brancher /v1/me/usage + /v1/me/credits, par tool.
    const stats = {
        requests: '2 847',
        success: '99.6%',
        errors: '11',
        p50: '423 ms',
        spend: '1.42€',
    };
    const spark = '▂▃▄▆▇█▇▅▄▃▄▆▇█▇▆▅▃▂▂▃▅▇▆▄';

    return (
        <aside className="st-rail">
            <section className="st-card">
                <div className="st-card-head">
                    <span>{t(`${i18nKey}.rail.today`, 'aujourd\'hui')}</span>
                </div>
                <div className="st-card-body">
                    <div className="st-kv">
                        <span className="k">{t(`${i18nKey}.rail.requests`, 'requêtes')}</span>
                        <span className="v">{stats.requests}</span>
                        <span className="k">{t(`${i18nKey}.rail.success`, 'succès')}</span>
                        <span className="v lime">{stats.success}</span>
                        <span className="k">{t(`${i18nKey}.rail.errors`, 'erreurs')}</span>
                        <span className="v">{stats.errors}</span>
                        <span className="k">{t(`${i18nKey}.rail.p50`, 'latence p50')}</span>
                        <span className="v">{stats.p50}</span>
                        <span className="k">{t(`${i18nKey}.rail.spend`, 'dépense')}</span>
                        <span className="v saf">{stats.spend}</span>
                    </div>
                    <div className="st-spark" aria-hidden="true">{spark}</div>
                    <div className="st-spark-axis">
                        <span>-24h</span>
                        <span>{t(`${i18nKey}.rail.now`, 'maintenant')}</span>
                    </div>
                </div>
            </section>

            <div className="st-note">
                <span className="lab">// note</span>
                {t(`${i18nKey}.rail.note`, '')}
            </div>
        </aside>
    );
}
