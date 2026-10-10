/**
 * Testimonials — 3 quotes éditoriales (placeholders).
 * Classes CSS `.ra-lp-quote*` + i18n FR/EN via t('landing_v2.testimonials.*').
 */

import { useTranslation } from 'react-i18next';

const QUOTES = [1, 2, 3] as const;

const AVATARS: Record<number, string> = { 1: 'AB', 2: 'MT', 3: 'JO' };

export function Testimonials() {
    const { t } = useTranslation();
    return (
        <section className="ra-lp ra-lp-section ra-lp-section-alt">
            <div className="ra-lp-container">
                <header style={{ marginBottom: 40, maxWidth: 720 }}>
                    <div className="ra-lp-kicker">{t('landing_v2.testimonials.kicker', '// what teams are saying')}</div>
                    <h2 className="ra-lp-h2">
                        {t('landing_v2.testimonials.title_a', 'Teams shipping agents')}{' '}
                        <em>{t('landing_v2.testimonials.title_b_em', 'on RootAccess.')}</em>
                    </h2>
                </header>

                <div className="ra-lp-quotes">
                    {QUOTES.map((n) => (
                        <article key={n} className="ra-lp-quote">
                            <div className="ra-lp-quote-mark">“</div>
                            <p className="ra-lp-quote-text">
                                {t(`landing_v2.testimonials.quote_${n}`, '')}
                            </p>
                            <footer className="ra-lp-quote-foot">
                                <span className="ra-lp-quote-avatar">{AVATARS[n]}</span>
                                <div>
                                    <div className="ra-lp-quote-name">
                                        {t(`landing_v2.testimonials.quote_${n}_name`, '')}
                                    </div>
                                    <div className="ra-lp-quote-meta">
                                        {t(`landing_v2.testimonials.quote_${n}_role`, '')} · {t(`landing_v2.testimonials.quote_${n}_company`, '')}
                                    </div>
                                </div>
                            </footer>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}

export default Testimonials;
