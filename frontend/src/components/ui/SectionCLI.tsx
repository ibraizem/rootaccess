/**
 * SectionCLI — wrapper standardisé pour chaque section d'une page publique.
 *
 * Reprend le pattern terminal : index numérique préfixé `//`, titre h1,
 * sous-titre optionnel, container canonique `.ra-container`. Background
 * alterné via prop `alt` (bascule sur `--ra-bg-1`).
 *
 * Usage :
 *   <SectionCLI index="01" title="Overview" subtitle="Comment ça marche">
 *     <FeatureGrid items={...} />
 *   </SectionCLI>
 */
import { motion } from 'framer-motion';

interface SectionCLIProps {
    /** Numéro de section (ex. "01", "02") affiché en préfixe `// 01 / title`. */
    index?: string;
    /** Titre de section, h1 niveau 1 (`.ra-h1`). */
    title: string;
    /** Sous-titre éditorial optionnel sous le titre. */
    subtitle?: string;
    /** Background alterné (sur `--ra-bg-1` au lieu de `--ra-bg-0`). */
    alt?: boolean;
    /** Largeur restreinte pour prose (max 48rem). Sinon largeur canonique (72rem). */
    narrow?: boolean;
    /** Contenu de la section. */
    children: React.ReactNode;
    /** Slot custom à droite du header (CTA, badge…). Optionnel. */
    headerRight?: React.ReactNode;
    /** Centrer header (titre/sous-titre). Par défaut aligné gauche. */
    centered?: boolean;
}

export function SectionCLI({
    index,
    title,
    subtitle,
    alt,
    narrow,
    children,
    headerRight,
    centered,
}: SectionCLIProps) {
    return (
        <section className={`ra-section ${alt ? 'ra-section-alt' : ''}`}>
            <div className={narrow ? 'ra-container-narrow' : 'ra-container'}>
                <motion.header
                    initial={{ opacity: 0, y: 6 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-80px' }}
                    transition={{ duration: 0.35, ease: 'linear' }}
                    className={`mb-10 ${centered ? 'text-center' : ''}`}
                >
                    {/* Index ASCII */}
                    {index && (
                        <div className={`ra-meta mb-3 ${centered ? '' : ''}`}>
                            <span className="ra-accent">//</span> {index} / {title.toLowerCase().replace(/\s+/g, '_')}
                        </div>
                    )}

                    <div className={`flex ${centered ? 'flex-col items-center' : 'items-start justify-between'} gap-6`}>
                        <div className={centered ? 'max-w-3xl mx-auto' : 'max-w-3xl'}>
                            <h2 className="ra-h1">
                                {title}
                            </h2>
                            {subtitle && (
                                <p className="ra-body-l mt-3">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        {headerRight && <div className="flex-shrink-0">{headerRight}</div>}
                    </div>
                </motion.header>

                <div>{children}</div>
            </div>
        </section>
    );
}
