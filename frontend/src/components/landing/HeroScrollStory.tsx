/**
 * HeroAnimated — Hero éditorial auto-cyclé (refonte 2026).
 *
 * Animation : 4 phases SSE qui s'illuminent en cascade, réponse JSON qui
 * se tape char-par-char, valeurs latence/coût qui s'incrémentent. Cycle infini.
 *
 * Pas de scroll-sticky : tout joue dans le viewport au mount. Le user voit
 * l'animation immédiatement et reste sur la page tant qu'il scroll pas.
 *
 * Typographie alignée /assets : Outfit (display+sans) + JBMono.
 * Tous textes i18n via t() avec clés `landing_v2.hero.*`.
 *
 * Le nom de fichier (HeroScrollStory) reste pour conserver le path d'import,
 * mais le comportement scroll-sticky a été remplacé par auto-cycle.
 */

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const PHASES = [
    { key: 'planning',  ms:  41, start:    0, end:  600 },
    { key: 'searching', ms: 187, start:  600, end: 2000 },
    { key: 'drafting',  ms: 238, start: 2000, end: 4200 },
    { key: 'done',      ms: 412, start: 4200, end: 4600 },
] as const;

const CYCLE_TOTAL_MS = 6800;
const TICK_MS = 32;

export function HeroScrollStory() {
    const { t } = useTranslation();
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
        const interval = window.setInterval(() => {
            setElapsed((e) => (e + TICK_MS) % CYCLE_TOTAL_MS);
        }, TICK_MS);
        return () => window.clearInterval(interval);
    }, []);

    // Texte de la réponse à révéler progressivement entre phase 'drafting' et 'done'
    const responseText = t('landing_v2.hero.response_answer', '');
    const draftStart = 2000;
    const draftEnd   = 4200;
    const draftProgress = Math.max(0, Math.min(1, (elapsed - draftStart) / (draftEnd - draftStart)));
    const visibleResponse = responseText.slice(0, Math.floor(responseText.length * draftProgress));

    // Latence + coût count-up entre 4000 et 4600ms
    const countStart = 4000;
    const countEnd   = 4600;
    const countProgress = Math.max(0, Math.min(1, (elapsed - countStart) / (countEnd - countStart)));
    const latencyVal = Math.round(412 * countProgress);
    const costVal    = (0.0035 * countProgress);
    const tokensVal  = Math.round(412 * countProgress);

    return (
        <section className="ra-lp ra-lp-hero" aria-label="RootAccess hero">
            <div className="ra-lp-hero-kicker">{t('landing_v2.hero.kicker', 'the web access standard for ai agents')}</div>

            <AnimatedHeroTitle />


            <p className="ra-lp-hero-subtitle">
                {t('landing_v2.hero.subtitle', 'Web Answer, Search, Scrape, Maps, MCP, Smart Router — pay-as-you-go. No subscription, no wrapper tax. €2 free credit, no card.')}
            </p>

            <div className="ra-lp-hero-ctas">
                <Link to="/signup" className="ra-lp-btn ra-lp-btn-primary">
                    {t('landing_v2.hero.cta_primary', '> start --free 2€')}
                </Link>
                <Link to="/docs" className="ra-lp-btn ra-lp-btn-ghost">
                    {t('landing_v2.hero.cta_ghost', '$ man rootaccess')}
                </Link>
            </div>

            {/* ── Demo terminal auto-cyclé ───────────────────────────────── */}
            <div className="ra-lp-hero-demo" role="presentation">
                <div className="ra-lp-hero-demo-head">
                    <span className="ra-lp-hero-demo-dots">
                        <span /><span /><span />
                    </span>
                    POST /v1/answer · text/event-stream
                </div>
                <div className="ra-lp-hero-demo-body">
                    <div>
                        <span className="ra-lp-hero-demo-prompt">$ </span>
                        <span className="ra-lp-hero-demo-query">
                            « {t('landing_v2.hero.example_query', 'who won the F1 2025 championship?')} »
                        </span>
                    </div>

                    {/* Phases */}
                    {PHASES.map((p) => {
                        const isActive = elapsed >= p.start;
                        const local = Math.max(0, Math.min(1, (elapsed - p.start) / Math.max(1, p.end - p.start)));
                        return (
                            <div key={p.key} className="ra-lp-hero-demo-phases">
                                <span className={`ra-lp-hero-demo-dot ${isActive ? 'is-active' : ''}`} />
                                <span className={`ra-lp-hero-demo-phase-name ${isActive ? 'is-active' : ''}`}>
                                    {t(`landing_v2.hero.phase_${p.key}`, p.key)}
                                </span>
                                <span className="ra-lp-hero-demo-bar">
                                    <span
                                        className="ra-lp-hero-demo-bar-fill"
                                        style={{ width: `${Math.round(local * 100)}%` }}
                                    />
                                </span>
                                <span className={`ra-lp-hero-demo-ms ${isActive ? 'is-active' : ''}`}>
                                    {p.ms}ms
                                </span>
                            </div>
                        );
                    })}

                    {/* Réponse */}
                    {elapsed >= 2000 && (
                        <div className="ra-lp-hero-demo-response">
                            {visibleResponse}
                        </div>
                    )}

                    <div className="ra-lp-hero-demo-footer">
                        <span>
                            {t('landing_v2.hero.metric_latency', 'latency')} = <strong>{latencyVal}ms</strong>
                        </span>
                        <span>
                            {t('landing_v2.hero.metric_cost', 'cost')} = <strong className="is-accent">€ {costVal.toFixed(4)}</strong>
                        </span>
                        <span>
                            {t('landing_v2.hero.metric_tokens', 'tokens')} = <strong>{tokensVal}</strong>
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
}

// ─── Titre animé : cascade letter-by-letter + shimmer continu sur le mot accent
// ──────────────────────────────────────────────────────────────────────────────
function AnimatedHeroTitle() {
    const { t } = useTranslation();
    const prefersReduced = useReducedMotion();

    // 4 lignes du titre — l'index 2 est le mot accent (CHEAPEST / MOINS CHÈRES)
    const lines = [
        { text: t('landing_v2.hero.title_a', '19 APIs.'),       accent: false },
        { text: t('landing_v2.hero.title_b', 'One key.'),       accent: false },
        { text: t('landing_v2.hero.title_c_em', 'Cheapest'),    accent: true  },
        { text: t('landing_v2.hero.title_d', 'on earth.'),      accent: false },
    ];

    // Stagger global : chaque lettre apparaît 28ms après la précédente.
    let letterCursor = 0;
    const letterDelay = 0.028;
    const baseDelay = 0.12;

    if (prefersReduced) {
        return (
            <h1 className="ra-lp-hero-title">
                {lines.map((line, i) => (
                    <span key={i} className="ra-lp-hero-title-line">
                        {line.accent ? (
                            <span className="ra-lp-hero-title-accent">{line.text}</span>
                        ) : (
                            line.text
                        )}
                    </span>
                ))}
            </h1>
        );
    }

    return (
        <h1 className="ra-lp-hero-title">
            {lines.map((line, lineIdx) => (
                <span key={lineIdx} className="ra-lp-hero-title-line" style={{ position: 'relative' }}>
                    {line.accent ? (
                        <>
                            {/* Cascade letter-by-letter avec gradient shine en parallèle */}
                            <span className="ra-lp-hero-title-accent">
                                {Array.from(line.text).map((ch, i) => {
                                    const delay = baseDelay + (letterCursor++) * letterDelay;
                                    return (
                                        <motion.span
                                            key={`${lineIdx}-${i}`}
                                            className="ra-lp-hero-title-letter"
                                            initial={{ opacity: 0, y: '0.6em', filter: 'blur(10px)', rotateX: -90 }}
                                            animate={{ opacity: 1, y: '0em', filter: 'blur(0px)', rotateX: 0 }}
                                            transition={{ delay, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                        >
                                            {ch === ' ' ? ' ' : ch}
                                        </motion.span>
                                    );
                                })}
                            </span>
                            {/* Underline qui draw après l'apparition des lettres */}
                            <motion.span
                                className="ra-lp-hero-title-accent-underline"
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{ delay: baseDelay + 0.55, duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
                            />
                        </>
                    ) : (
                        Array.from(line.text).map((ch, i) => {
                            const delay = baseDelay + (letterCursor++) * letterDelay;
                            return (
                                <motion.span
                                    key={`${lineIdx}-${i}`}
                                    className="ra-lp-hero-title-letter"
                                    initial={{ opacity: 0, y: '0.6em', filter: 'blur(10px)', rotateX: -90 }}
                                    animate={{ opacity: 1, y: '0em', filter: 'blur(0px)', rotateX: 0 }}
                                    transition={{ delay, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    {ch === ' ' ? ' ' : ch}
                                </motion.span>
                            );
                        })
                    )}
                </span>
            ))}
        </h1>
    );
}

export default HeroScrollStory;
