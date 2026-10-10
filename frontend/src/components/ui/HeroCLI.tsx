/**
 * HeroCLI — pattern hero unifié pour TOUTES les pages publiques.
 *
 * Reprend exactement le design de Landing.tsx :
 *  - Titre centré, mono, accent vert sur le mot-clé
 *  - ASCII divider `────────────────`
 *  - Sous-titre 1-2 paragraphes (ra-fg-1 / ra-fg-2)
 *  - Pillars optionnels en checkboxes `[✓]`
 *
 * Usage :
 *   <HeroCLI
 *     title="Pricing"
 *     accent="transparent"
 *     subtitle="Pay-per-call, sans abonnement."
 *     subtitleSecondary="Crédits illimités, facturation à l'usage réel."
 *     pillars={["sans engagement", "stripe", "facturation usage"]}
 *   />
 */
import { motion } from 'framer-motion';

interface HeroCLIProps {
    /** Premier mot/segment du titre (ra-fg-0). */
    title: string;
    /** Segment accentué (vert phosphor). Optionnel. */
    accent?: string;
    /** Sous-titre principal. */
    subtitle?: string;
    /** Sous-titre secondaire (plus discret). */
    subtitleSecondary?: string;
    /** Pillars en checkboxes. */
    pillars?: string[];
    /** Slot custom à droite du sous-titre (CTA, badge…). Optionnel. */
    children?: React.ReactNode;
}

export function HeroCLI({
    title,
    accent,
    subtitle,
    subtitleSecondary,
    pillars,
    children,
}: HeroCLIProps) {
    return (
        <section
            className="relative px-6 pt-12 pb-12 border-b"
            style={{ borderColor: 'var(--ra-border)' }}
        >
            <div className="relative max-w-5xl mx-auto text-center">
                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: 'linear' }}
                >
                    {/* Titre */}
                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight ra-fg-0 leading-[1.1] mx-auto max-w-4xl">
                        {title}
                        {accent && (
                            <>
                                {' '}
                                <span className="ra-accent">{accent}</span>
                            </>
                        )}
                        <span className="ra-caret" />
                    </h1>

                    {/* ASCII divider */}
                    <div className="mt-8 mb-6 ra-fg-3 text-[11px] tracking-widest">
                        ────────────────────────────────────────────────
                    </div>

                    {/* Sous-titre */}
                    {(subtitle || subtitleSecondary) && (
                        <div className="max-w-3xl mx-auto space-y-3">
                            {subtitle && (
                                <p className="text-base md:text-lg ra-fg-1 leading-relaxed">
                                    {subtitle}
                                </p>
                            )}
                            {subtitleSecondary && (
                                <p className="text-sm md:text-base ra-fg-2 leading-relaxed">
                                    {subtitleSecondary}
                                </p>
                            )}
                        </div>
                    )}

                    {/* Pillars */}
                    {pillars && pillars.length > 0 && (
                        <div className="flex flex-col sm:flex-row justify-center gap-2 sm:gap-6 mt-8">
                            {pillars.map((p, i) => (
                                <span key={i} className="inline-flex items-center gap-2 text-xs ra-fg-1">
                                    <span className="ra-accent font-bold">[✓]</span>
                                    <span className="lowercase tracking-wide">{p}</span>
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Slot custom */}
                    {children && <div className="mt-8">{children}</div>}
                </motion.div>
            </div>
        </section>
    );
}
