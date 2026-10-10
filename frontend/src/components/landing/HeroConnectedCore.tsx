/**
 * HeroConnectedCore — hero "Le Noyau Connecté" (refonte overlay 2026-05-17).
 *
 * Layout : overlay immersif
 *   - Scène 3D R3F en background absolute (toute la surface du hero)
 *   - Bloc texte (kicker + titre + subtitle + CTAs + tagline) en overlay relative
 *     ancré à gauche, par-dessus une vignette dégradée sombre pour la lisibilité
 *   - Hero height = calc(100svh - header) → tout est visible sans scroll
 *
 * Interactions :
 *   1. État initial — cube pulse (battement cardiaque), sphères en orbite éteinte
 *   2. Hover cube  — cube bleu électrique, flux + data packets vers les sphères,
 *                    sphères s'allument avec leur couleur tech + label HTML
 *
 * Code-splitté : ConnectedCoreScene lazy-imported (HDR + R3F + drei).
 */

import { Fragment, lazy, memo, Suspense, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

const ConnectedCoreScene = lazy(() =>
    import('./ConnectedCoreScene').then((m) => ({ default: m.ConnectedCoreScene })),
);

function detectWebGL(): boolean {
    if (typeof document === 'undefined') return false;
    try {
        const canvas = document.createElement('canvas');
        return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    } catch {
        return false;
    }
}

export function HeroConnectedCore() {
    const { t } = useTranslation();
    const [webglOk] = useState(detectWebGL);
    const [activated, setActivated] = useState(false);

    const useStaticFallback = !webglOk;

    return (
        <section className="ra-lp ra-lp-hero ra-lp-hero-core" aria-label="RootAccess hero">
            {/* ─── Scène 3D en background : déborde de 250px en bas (overflow visible
                du hero) → sphères en bas d'orbite restent visibles dans le padding-top
                de la section suivante. Le scene-bg lui-même est pointer-events: none ;
                le hover du cube est capturé par .ra-lp-hero-core-hit-area dédié */}
            <div
                className={`ra-lp-hero-core-scene-bg ${activated ? 'is-activated' : ''}`}
            >
                {useStaticFallback ? (
                    <StaticOrbitFallback />
                ) : (
                    <Suspense fallback={null}>
                        <ConnectedCoreScene
                            activated={activated}
                            onPointerEnter={() => setActivated(true)}
                            onPointerLeave={() => setActivated(false)}
                        />
                    </Suspense>
                )}
            </div>

            {/* Hit-area dédié au hover du cube, limité au hero (ne déborde pas →
                ne bloque pas les pointer events de la section suivante) */}
            {!useStaticFallback && (
                <div
                    className="ra-lp-hero-core-hit-area"
                    aria-hidden="true"
                    onPointerEnter={() => setActivated(true)}
                    onPointerLeave={() => setActivated(false)}
                />
            )}

            {/* ─── Vignette dégradée sombre derrière le texte (lisibilité) ── */}
            <div className="ra-lp-hero-core-vignette" aria-hidden="true" />

            {/* ─── Bloc texte overlay (à gauche, ne bloque pas le hover scène) */}
            <div className="ra-lp-hero-core-text-overlay">
                <div className="ra-lp-hero-kicker">
                    {t('landing_v2.hero.kicker', 'the web access standard for ai agents')}
                </div>

                <AnimatedHeroTitle />

                <p className="ra-lp-hero-subtitle ra-lp-hero-subtitle-left">
                    {t(
                        'landing_v2.hero.subtitle',
                        'Web Answer, Search, Scrape, Maps, MCP, Smart Router — pay-as-you-go. No subscription, no wrapper tax. €2 free credit, no card.',
                    )}
                </p>

                <div className="ra-lp-hero-ctas ra-lp-hero-ctas-left">
                    <Link to="/signup" className="ra-lp-btn ra-lp-btn-primary">
                        {t('landing_v2.hero.cta_primary', '> start --free 2€')}
                    </Link>
                    <Link to="/docs" className="ra-lp-btn ra-lp-btn-ghost">
                        {t('landing_v2.hero.cta_ghost', '$ man rootaccess')}
                    </Link>
                </div>

                <div className="ra-lp-hero-core-tagline">
                    <span className="ra-lp-hero-core-tagline-dot" />
                    <span className="ra-lp-hero-core-tagline-text">
                        {t(
                            'landing_v2.hero.core_tagline',
                            'One free MCP server. 18 supercharged APIs. Zero friction.',
                        )}
                    </span>
                </div>
            </div>
        </section>
    );
}

/* ─── Titre animé : split par mots → lettres + cascade fluide ─────────── */
/**
 * Refonte 2026-05-17 :
 *   - Split en mots (préserve les espaces avec un <span> dédié, fini le "tout collé")
 *   - Anim simplifiée (opacity + translateY uniquement, plus de blur ni rotateX)
 *     → plus de flicker GPU + animation lisible
 *   - React.memo pour éviter le re-mount à chaque hover (cause du "clignote")
 */
const AnimatedHeroTitle = memo(function AnimatedHeroTitle() {
    const { t } = useTranslation();

    const lines = [
        { text: t('landing_v2.hero.title_a', 'Web access'),     accent: false },
        { text: t('landing_v2.hero.title_b', 'for AI agents.'), accent: false },
        { text: t('landing_v2.hero.title_c_em', 'The widest.'), accent: true  },
        { text: t('landing_v2.hero.title_d', 'The cheapest.'),  accent: false },
    ];

    let letterCursor = 0;
    const letterDelay = 0.022;
    const baseDelay   = 0.08;

    function renderWord(word: string, lineIdx: number, wIdx: number) {
        return (
            <span
                key={`w-${lineIdx}-${wIdx}`}
                className="ra-lp-hero-title-word"
            >
                {Array.from(word).map((ch, cIdx) => {
                    const delay = baseDelay + (letterCursor++) * letterDelay;
                    return (
                        <motion.span
                            key={`c-${lineIdx}-${wIdx}-${cIdx}`}
                            className="ra-lp-hero-title-letter"
                            initial={{ opacity: 0, y: '0.5em' }}
                            animate={{ opacity: 1, y: '0em' }}
                            transition={{ delay, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                        >
                            {ch}
                        </motion.span>
                    );
                })}
            </span>
        );
    }

    return (
        <h1 className="ra-lp-hero-title ra-lp-hero-title-left">
            {lines.map((line, lineIdx) => {
                const words = line.text.split(' ');
                return (
                    <span
                        key={`line-${lineIdx}`}
                        className="ra-lp-hero-title-line"
                    >
                        {line.accent ? (
                            <span className="ra-lp-hero-title-accent-wrap">
                                <span className="ra-lp-hero-title-accent">
                                    {words.map((word, wIdx) => (
                                        <Fragment key={`af-${lineIdx}-${wIdx}`}>
                                            {renderWord(word, lineIdx, wIdx)}
                                            {wIdx < words.length - 1 && (
                                                <span className="ra-lp-hero-title-space">{' '}</span>
                                            )}
                                        </Fragment>
                                    ))}
                                </span>
                                <motion.span
                                    className="ra-lp-hero-title-accent-underline"
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: 1 }}
                                    transition={{ delay: baseDelay + 0.65, duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
                                />
                            </span>
                        ) : (
                            words.map((word, wIdx) => (
                                <Fragment key={`wf-${lineIdx}-${wIdx}`}>
                                    {renderWord(word, lineIdx, wIdx)}
                                    {wIdx < words.length - 1 && (
                                        <span className="ra-lp-hero-title-space">{' '}</span>
                                    )}
                                </Fragment>
                            ))
                        )}
                    </span>
                );
            })}
        </h1>
    );
});

/* ─── Fallback statique (no WebGL) ─────────────────────────────────────── */
function StaticOrbitFallback({ shimmer = false }: { shimmer?: boolean }) {
    const inner = Array.from({ length: 9 }, (_, i) => ((i / 9) * 360));
    const outer = Array.from({ length: 9 }, (_, i) => ((i / 9) * 360 + 20));

    const colors = [
        '#84cc16', '#06b6d4', '#a855f7', '#d946ef', '#3b82f6', '#10b981',
        '#f59e0b', '#ef4444', '#14b8a6', '#fb923c', '#0ea5e9', '#f43f5e',
        '#6366f1', '#ec4899', '#f43f5e', '#eab308', '#0ea5e9', '#14b8a6',
    ];

    return (
        <div className={`ra-lp-hero-core-static ${shimmer ? 'is-shimmer' : ''}`} aria-hidden="true">
            <div className="ra-lp-hero-core-static-cube">
                <div className="ra-lp-hero-core-static-cube-face" />
            </div>
            <div className="ra-lp-hero-core-static-orbit ra-lp-hero-core-static-orbit-inner">
                {inner.map((angle, i) => (
                    <span
                        key={`i-${i}`}
                        className="ra-lp-hero-core-static-sphere"
                        style={{
                            transform: `rotate(${angle}deg) translateX(120px) rotate(-${angle}deg)`,
                            background: colors[i],
                            boxShadow: `0 0 8px ${colors[i]}80`,
                        }}
                    />
                ))}
            </div>
            <div className="ra-lp-hero-core-static-orbit ra-lp-hero-core-static-orbit-outer">
                {outer.map((angle, i) => (
                    <span
                        key={`o-${i}`}
                        className="ra-lp-hero-core-static-sphere"
                        style={{
                            transform: `rotate(${angle}deg) translateX(180px) rotate(-${angle}deg)`,
                            background: colors[9 + i],
                            boxShadow: `0 0 8px ${colors[9 + i]}80`,
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

export default HeroConnectedCore;
