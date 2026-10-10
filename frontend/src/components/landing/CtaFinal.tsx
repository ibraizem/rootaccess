/**
 * CtaFinal — fermeture éditoriale de la page.
 * Classes CSS `.ra-lp-cta-final-*` + i18n FR/EN via t('landing_v2.cta_final.*').
 */

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function CtaFinal() {
    const { t } = useTranslation();
    return (
        <section className="ra-lp ra-lp-cta-final">
            <div className="ra-lp-cta-final-inner">
                <div className="ra-lp-kicker" style={{ textAlign: 'center' }}>
                    {t('landing_v2.cta_final.kicker', '// start --free')}
                </div>

                <h2 className="ra-lp-cta-final-title">
                    {t('landing_v2.cta_final.title_a', 'Ship your first agent')}<br />
                    <em>{t('landing_v2.cta_final.title_b_em', 'in 60 seconds.')}</em>
                </h2>

                <p className="ra-lp-cta-final-sub">
                    {t('landing_v2.cta_final.subtitle', '€2 free credit. No card required. 18 paid + 1 free APIs.')}
                </p>

                <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <Link to="/signup" className="ra-lp-btn ra-lp-btn-primary">
                        {t('landing_v2.cta_final.cta_primary', '> start --free 2€')}
                    </Link>
                    <Link to="/docs" className="ra-lp-btn ra-lp-btn-ghost">
                        {t('landing_v2.cta_final.cta_ghost', '$ man rootaccess')}
                    </Link>
                </div>

                <div className="ra-lp-cta-final-promise">
                    {t('landing_v2.cta_final.promise', '// no card · cancel anytime')}
                </div>
            </div>
        </section>
    );
}

export default CtaFinal;
