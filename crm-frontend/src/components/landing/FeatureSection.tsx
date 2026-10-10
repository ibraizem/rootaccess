import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

interface FeatureSectionProps {
    id: string;
    title: string;
    subtitle: string;
    description: string;
    features: string[];
    icon: LucideIcon;
    gradient: string;
    iconColor: string;
    bgColor: string;
    reverse?: boolean;
    children?: ReactNode;
    badge?: {
        text: string;
        stat: string;
    };
    pricing?: ReactNode;
}

export default function FeatureSection({
    id,
    title,
    subtitle,
    description,
    features,
    icon: Icon,
    iconColor,
    bgColor,
    reverse = false,
    children,
    badge,
    pricing,
}: FeatureSectionProps) {
    const [ref, inView] = useInView({
        triggerOnce: true,
        threshold: 0.1,
    });

    return (
        <section id={id} className="relative py-8 md:py-12 overflow-hidden">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10">
                <div
                    ref={ref}
                    className={cn(
                        'grid md:grid-cols-2 gap-12 lg:gap-16 items-center',
                        reverse && 'md:grid-flow-dense',
                    )}
                >
                    {/* Content Side */}
                    <motion.div
                        className={cn('space-y-6', reverse && 'md:col-start-2')}
                        initial={{ opacity: 0, x: reverse ? 50 : -50 }}
                        animate={inView ? { opacity: 1, x: 0 } : {}}
                        transition={{ duration: 0.6, delay: 0.2 }}
                    >
                        {badge && (
                            <motion.div
                                className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200 mb-4"
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={inView ? { scale: 1, opacity: 1 } : {}}
                                transition={{ delay: 0.2, duration: 0.5 }}
                            >
                                <Icon className={cn('w-4 h-4 mr-2', iconColor)} />
                                <span className="text-xs font-semibold text-blue-600">{badge.text}</span>
                                <span className="mx-2 text-blue-300">•</span>
                                <span className="text-xs font-bold text-blue-700">{badge.stat}</span>
                            </motion.div>
                        )}

                        <div>
                            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight mb-3 bg-clip-text text-transparent bg-linear-to-r from-blue-500 via-blue-950 to-blue-500">
                                {title}
                            </h2>
                            <p className="text-lg md:text-xl font-medium text-blue-600 mb-4">{subtitle}</p>
                        </div>

                        <p className="text-base text-gray-600 leading-relaxed mb-6">{description}</p>

                        <ul className="space-y-3 mb-6">
                            {features.map((feature, index) => (
                                <motion.li
                                    key={index}
                                    className="flex items-start gap-3"
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={inView ? { opacity: 1, x: 0 } : {}}
                                    transition={{ delay: 0.4 + index * 0.1, duration: 0.5 }}
                                >
                                    <div
                                        className={cn(
                                            'w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                                            bgColor,
                                        )}
                                    >
                                        <svg
                                            className={cn('w-4 h-4', iconColor)}
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth={2}
                                                d="M5 13l4 4L19 7"
                                            />
                                        </svg>
                                    </div>
                                    <span className="text-gray-700 leading-relaxed">{feature}</span>
                                </motion.li>
                            ))}
                        </ul>

                        {pricing && (
                            <motion.div
                                className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-100 dark:border-blue-800/30"
                                initial={{ opacity: 0, y: 10 }}
                                animate={inView ? { opacity: 1, y: 0 } : {}}
                                transition={{ delay: 0.7, duration: 0.5 }}
                            >
                                {pricing}
                            </motion.div>
                        )}
                    </motion.div>

                    {/* Visual Side */}
                    <motion.div
                        className={cn('relative', reverse && 'md:col-start-1')}
                        initial={{ opacity: 0, x: reverse ? -50 : 50 }}
                        animate={inView ? { opacity: 1, x: 0 } : {}}
                        transition={{ duration: 0.6, delay: 0.3 }}
                    >
                        {children}
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
