/**
 * FeatureGrid — grille responsive de cellules feature en pattern CLI.
 *
 * Utilise `.ra-feature-cell` du design system (border 1px, fond `--ra-bg-1`,
 * hover border accent). Responsive : 1 col mobile, 2 tablet, configurable
 * jusqu'à 4 col desktop.
 *
 * Usage :
 *   <FeatureGrid cols={3} items={[
 *     { title: "search", desc: "..." , icon: <Search/>, index: "01" },
 *     ...
 *   ]} />
 */
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';

export interface FeatureItem {
    /** Titre de la feature (mono, lowercase recommandé). */
    title: string;
    /** Description courte (1-2 lignes). */
    desc: string;
    /** Index optionnel préfixé en `[01]` / `01` en haut de la cellule. */
    index?: string;
    /** Icône optionnelle (lucide-react). */
    icon?: React.ReactNode;
    /** Lien optionnel — la cellule devient cliquable. */
    to?: string;
    /** Tag ou status optionnel (ex. "live", "soon"). */
    tag?: string;
}

interface FeatureGridProps {
    items: FeatureItem[];
    /** Colonnes max sur desktop (default 3). */
    cols?: 1 | 2 | 3 | 4;
}

const colMap: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
};

export function FeatureGrid({ items, cols = 3 }: FeatureGridProps) {
    return (
        <div className={`grid ${colMap[cols]} gap-4`}>
            {items.map((item, i) => (
                <Cell key={i} item={item} index={i} />
            ))}
        </div>
    );
}

function Cell({ item, index }: { item: FeatureItem; index: number }) {
    const inner = (
        <motion.div
            initial={{ opacity: 0, y: 6 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.3, ease: 'linear', delay: index * 0.04 }}
            className="ra-feature-cell h-full flex flex-col"
        >
            {/* Header — index + icon + tag */}
            <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                    {item.index && (
                        <span className="ra-meta" style={{ marginBottom: 0 }}>
                            [{item.index}]
                        </span>
                    )}
                    {item.icon && (
                        <span className="ra-accent flex items-center" style={{ fontSize: '14px' }}>
                            {item.icon}
                        </span>
                    )}
                </div>
                {item.tag && (
                    <span className="ra-pill ra-pill-active" style={{ fontSize: '9px' }}>
                        {item.tag}
                    </span>
                )}
            </div>

            {/* Title + desc */}
            <h3 className="ra-h2 mb-2 lowercase tracking-tight">
                {item.title}
            </h3>
            <p className="ra-body flex-1">
                {item.desc}
            </p>

            {/* Arrow indicator si linkable */}
            {item.to && (
                <div className="mt-4 flex items-center gap-1 ra-meta">
                    <span className="ra-accent">▸</span>
                    <span>open</span>
                </div>
            )}
        </motion.div>
    );

    return item.to ? (
        <Link to={item.to} className="block group">
            {inner}
        </Link>
    ) : (
        inner
    );
}
