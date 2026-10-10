import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/lp/button';
import { cn } from '@/lib/utils';
import { useClickOutside } from '@/hooks/useClickOutside';
import {
    Rocket,
    ChevronDown,
    Zap,
    Sparkles,
    Target,
    Search,
    ShieldCheck,
    Bot,
    Megaphone,
    Video,
    CalendarCheck,
    Wrench,
} from 'lucide-react';

function Navbar() {
    const { t, i18n } = useTranslation();
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useClickOutside(menuRef, () => setMobileMenuOpen(false), mobileMenuOpen);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 10);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const [featuresOpen, setFeaturesOpen] = useState(false);
    const featuresRef = useRef<HTMLDivElement>(null);
    useClickOutside(featuresRef, () => setFeaturesOpen(false), featuresOpen);

    const [productsOpen, setProductsOpen] = useState(false);
    const productsRef = useRef<HTMLDivElement>(null);
    useClickOutside(productsRef, () => setProductsOpen(false), productsOpen);

    const products = [
        {
            href: '/product/lead-max',
            label: t('nav.productLeadMax'),
            description: t('nav.productLeadMaxDesc'),
            icon: <Sparkles className="w-4 h-4" />,
        },
        {
            href: '/product/lead-pro',
            label: t('nav.productLeadPro'),
            description: t('nav.productLeadProDesc'),
            icon: <Target className="w-4 h-4" />,
        },
        {
            href: '/product/social-media',
            label: t('nav.productSocial'),
            description: t('nav.productSocialDesc'),
            icon: <Search className="w-4 h-4" />,
        },
        {
            href: '/product/artisans',
            label: t('nav.productArtisans'),
            description: t('nav.productArtisansDesc'),
            icon: <ShieldCheck className="w-4 h-4" />,
        },
        {
            href: '/ai-agents',
            label: t('nav.productAiAgents'),
            description: t('nav.productAiAgentsDesc'),
            icon: <Bot className="w-4 h-4" />,
        },
    ];

    const f = t('landingPages.features', { returnObjects: true }) as { title: string; id: string }[];
    const iconMap = [Target, Megaphone, Wrench, Video, CalendarCheck, ShieldCheck, Bot];
    const features = f.map((feat, i) => ({
        href: '#' + feat.id,
        label: feat.title,
        icon: iconMap[i],
    }));

    return (
        <motion.header
            initial={{ y: -100 }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className={cn(
                'fixed top-0 w-full z-50 transition-all duration-500',
                scrolled
                    ? 'bg-white/90 backdrop-blur-md border-b border-slate-200/60 shadow-lg shadow-black/5'
                    : 'bg-transparent',
            )}
        >
            <div className="w-full max-w-7xl mx-auto h-16 flex items-center justify-between px-4 md:px-6 lg:px-8">
                {/* Logo */}
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Link to="/" className="flex items-center">
                        <motion.img
                            src="/logo.png"
                            alt="Allax"
                            className="h-5 w-auto"
                            whileHover={{ scale: 1.05 }}
                        />
                    </Link>
                </motion.div>

                {/* Desktop nav — centered */}
                <div className="hidden md:flex items-center justify-center flex-1">
                    <nav className="flex items-center space-x-1 lg:space-x-5">
                        {/* Fonctionnalités dropdown */}
                        <div className="relative" ref={featuresRef}>
                            <button
                                onClick={() => setFeaturesOpen(!featuresOpen)}
                                className="group relative flex items-center px-3 py-2 text-sm font-medium text-foreground/80 hover:text-foreground transition-colors duration-200 cursor-pointer"
                                aria-haspopup="true"
                                aria-expanded={featuresOpen}
                            >
                                <Zap size={14} className="mr-1.5 text-blue-500 group-hover:text-blue-600 transition-colors" />
                                <span className="relative">
                                    {t('nav.features')}
                                    <span className="absolute -bottom-px left-0 w-0 h-0.5 bg-blue-600 group-hover:w-full transition-all duration-300" />
                                </span>
                                <ChevronDown
                                    size={12}
                                    className={cn(
                                        'ml-1 transition-transform duration-200',
                                        featuresOpen ? 'rotate-180 text-blue-500' : 'text-foreground/40',
                                    )}
                                />
                            </button>

                            <AnimatePresence>
                                {featuresOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 8, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 8, scale: 0.97 }}
                                        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                                        className="absolute left-0 mt-2 w-[400px] rounded-xl bg-white dark:bg-slate-900 shadow-xl shadow-blue-500/5 border border-slate-200/60 dark:border-slate-700/60 overflow-hidden z-50"
                                    >
                                        <div className="p-2">
                                            {features.map((feature) => (
                                                <a
                                                    key={feature.href}
                                                    href={feature.href}
                                                    className="group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground/80 hover:text-foreground hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all duration-200"
                                                    onClick={() => setFeaturesOpen(false)}
                                                >
                                                    <feature.icon size={16} className="shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors" />
                                                    <span className="font-medium">{feature.label}</span>
                                                </a>
                                            ))}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Produits dropdown */}
                        <div className="relative" ref={productsRef}>
                            <button
                                onClick={() => setProductsOpen(!productsOpen)}
                                className="group relative flex items-center px-3 py-2 text-sm font-medium text-foreground/80 hover:text-foreground transition-colors duration-200 cursor-pointer"
                                aria-haspopup="true"
                                aria-expanded={productsOpen}
                            >
                                <Sparkles size={14} className="mr-1.5 text-purple-500 group-hover:text-purple-600 transition-colors" />
                                <span className="relative">
                                    {t('nav.products')}
                                    <span className="absolute -bottom-px left-0 w-0 h-0.5 bg-purple-600 group-hover:w-full transition-all duration-300" />
                                </span>
                                <ChevronDown
                                    size={12}
                                    className={cn(
                                        'ml-1 transition-transform duration-200',
                                        productsOpen ? 'rotate-180 text-purple-500' : 'text-foreground/40',
                                    )}
                                />
                            </button>

                            <AnimatePresence>
                                {productsOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 8, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 8, scale: 0.97 }}
                                        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                                        className="absolute left-0 mt-2 w-[380px] rounded-xl bg-white dark:bg-slate-900 shadow-xl shadow-purple-500/5 border border-slate-200/60 dark:border-slate-700/60 overflow-hidden z-50"
                                    >
                                        <div className="p-2">
                                            {products.map((product) => (
                                                <Link
                                                    key={product.href}
                                                    to={product.href}
                                                    className="group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground/80 hover:text-foreground hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all duration-200"
                                                    onClick={() => setProductsOpen(false)}
                                                >
                                                    <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 group-hover:text-purple-500 group-hover:bg-purple-50 dark:group-hover:bg-purple-900/20 shrink-0 transition-colors">
                                                        {product.icon}
                                                    </span>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="font-medium">{product.label}</div>
                                                        <div className="text-xs text-foreground/50 mt-0.5">{product.description}</div>
                                                    </div>
                                                </Link>
                                            ))}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Contact */}
                        <a
                            href="#contact"
                            className="group relative px-3 py-2 text-sm font-medium text-foreground/80 hover:text-foreground transition-colors duration-200"
                        >
                            <span className="relative">
                                {t('nav.contact')}
                                <span className="absolute -bottom-px left-0 w-0 h-0.5 bg-blue-600 group-hover:w-full transition-all duration-300" />
                            </span>
                        </a>

                        {/* Tarifs */}
                        <Link
                            to="/pricing"
                            className="group relative px-3 py-2 text-sm font-medium text-foreground/80 hover:text-foreground transition-colors duration-200"
                        >
                            <span className="relative">
                                {t('nav.pricing')}
                                <span className="absolute -bottom-px left-0 w-0 h-0.5 bg-blue-600 group-hover:w-full transition-all duration-300" />
                            </span>
                        </Link>
                    </nav>
                </div>

                {/* Desktop — right actions */}
                <div className="hidden md:flex items-center gap-3">
                    <Button
                        variant="ghost"
                        asChild
                        className="text-sm font-medium text-foreground/70 hover:text-foreground hover:bg-transparent px-3 py-2"
                    >
                        <Link to="/signin">{t('nav.signIn')}</Link>
                    </Button>
                    <Link
                        to="/signin"
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors duration-200 shadow-sm"
                    >
                        <Rocket size={14} />
                        {t('nav.tryFree')}
                    </Link>
                    <button
                        onClick={() => i18n.changeLanguage(i18n.language === 'fr' ? 'en' : 'fr')}
                                    className="px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg border border-border/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title={i18n.language === 'fr' ? 'Switch to English' : 'Passer en français'}
                    >
                        {i18n.language === 'fr' ? 'EN' : 'FR'}
                    </button>
                </div>

                {/* Mobile hamburger */}
                <button
                    className="md:hidden relative z-50 w-10 h-10 flex items-center justify-center rounded-lg bg-background/50 backdrop-blur-sm border border-border/30"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    aria-label="Toggle menu"
                    aria-expanded={mobileMenuOpen}
                    aria-controls="mobile-menu"
                >
                    <div className="w-5 h-5 relative">
                        <span className={cn('absolute top-0.5 left-0 w-full h-[2px] bg-foreground rounded-full transition-all duration-300', mobileMenuOpen && 'rotate-45 top-2')} />
                        <span className={cn('absolute top-2 left-0 w-full h-[2px] bg-foreground rounded-full transition-all duration-300', mobileMenuOpen && 'opacity-0')} />
                        <span className={cn('absolute bottom-0.5 left-0 w-full h-[2px] bg-foreground rounded-full transition-all duration-300', mobileMenuOpen && '-rotate-45 bottom-2')} />
                    </div>
                </button>
            </div>

            {/* Mobile menu — overlay */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div
                        ref={menuRef}
                        id="mobile-menu"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="md:hidden fixed inset-0 top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl overflow-y-auto"
                    >
                        <div className="pt-20 pb-8 px-6 max-w-sm mx-auto space-y-6">
                            <nav className="space-y-1">
                                <a
                                    href="#features"
                                    className="block px-4 py-3 text-base font-medium text-foreground/80 hover:text-foreground rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.features')}
                                </a>
                                <Link
                                    to="/pricing"
                                    className="block px-4 py-3 text-base font-medium text-foreground/80 hover:text-foreground rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.products')}
                                </Link>
                                <a
                                    href="#contact"
                                    className="block px-4 py-3 text-base font-medium text-foreground/80 hover:text-foreground rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.contact')}
                                </a>
                                <Link
                                    to="/pricing"
                                    className="block px-4 py-3 text-base font-medium text-foreground/80 hover:text-foreground rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.pricing')}
                                </Link>
                            </nav>

                            <div className="space-y-3 pt-4 border-t border-border/40">
                                <Link
                                    to="/signin"
                                    className="block w-full text-center px-5 py-3 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.tryFree')}
                                </Link>
                                <Link
                                    to="/signin"
                                    className="block w-full text-center px-5 py-3 text-sm font-medium text-foreground/60 hover:text-foreground rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    {t('nav.signIn')}
                                </Link>
                            </div>

                            <div className="pt-4 flex justify-center">
                                <button
                                    onClick={() => i18n.changeLanguage(i18n.language === 'fr' ? 'en' : 'fr')}
                                    className="px-4 py-2 text-sm font-bold uppercase tracking-wider rounded-lg border border-border/40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                    {i18n.language === 'fr' ? 'EN' : 'FR'}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.header>
    );
}

export default Navbar;
