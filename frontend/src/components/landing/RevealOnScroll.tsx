/**
 * RevealOnScroll — wrapper d'animation fade-up au scroll.
 *
 * Utilisé pour faire apparaître chaque section de la LP en cascade au scroll
 * (fade + slide-up subtle). Respecte prefers-reduced-motion via framer-motion
 * (auto via useReducedMotion interne).
 *
 * Pattern : viewport={{ once: true, amount: 0.12 }} → joue 1 fois quand 12% de
 * la section entre dans le viewport.
 */

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface RevealOnScrollProps {
    children: ReactNode;
    /** Distance en px du slide-up initial (défaut 48px) */
    offset?: number;
    /** Délai en secondes avant le début de l'anim (défaut 0) */
    delay?: number;
    /** Durée en secondes (défaut 0.75s) */
    duration?: number;
}

export function RevealOnScroll({
    children,
    offset = 48,
    delay = 0,
    duration = 0.75,
}: RevealOnScrollProps) {
    return (
        <motion.div
            initial={{ opacity: 0, y: offset }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            transition={{ duration, ease: [0.22, 1, 0.36, 1], delay }}
            style={{ willChange: 'opacity, transform' }}
        >
            {children}
        </motion.div>
    );
}

export default RevealOnScroll;
