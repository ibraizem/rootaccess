import { useEffect, useRef, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import CookieConsent from '@/components/landing/CookieConsent';
import SEOHead from '@/components/seo/SEOHead';

const Hero = lazy(() => import('@/components/landing/Hero'));
const FeaturesDetailed = lazy(() => import('@/components/landing/FeaturesDetailed'));
const Contact = lazy(() => import('@/components/landing/Contact'));
const FaqSection = lazy(() => import('@/components/landing/FaqSection'));

export default function Landing() {
    const { t } = useTranslation();
    const wrapperRef = useRef<HTMLDivElement>(null);

    const title = `Allax CRM — ${t('hero.headline_pre')} ${t('hero.headline_emph')}`;
    const description = t('hero.sub');
    const ogUrl = 'https://allax.ai/';
    const ogImage = 'https://allax.ai/logo.png';

    useEffect(() => {
        const prevTitle = document.title;
        document.title = title;

        return () => {
            document.title = prevTitle;
        };
    }, [title]);

    // HashRouter interprète `#features` comme une route. On intercepte les
    // ancres internes (a[href^="#"]) pour les scroller au lieu de naviguer.
    useEffect(() => {
        const wrapper = wrapperRef.current;
        if (!wrapper) return;
        const handler = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            const anchor = target.closest('a[href^="#"]') as HTMLAnchorElement | null;
            if (!anchor) return;
            const href = anchor.getAttribute('href');
            if (!href || !href.startsWith('#') || href === '#') return;
            const id = href.slice(1);
            if (id.includes('/')) return; // HashRouter link (#/route) → laisser naviguer
            const el = document.getElementById(id);
            if (!el) return;
            e.preventDefault();
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        wrapper.addEventListener('click', handler);
        return () => wrapper.removeEventListener('click', handler);
    }, []);

    return (
        <div
            ref={wrapperRef}
            className="min-h-screen bg-slate-50 dark:bg-[#020617] relative overflow-hidden"
            style={{ fontFamily: 'var(--font-geist-sans)' }}
        >
            <SEOHead
                title={title}
                description={description}
                canonical={ogUrl}
                ogTitle={title}
                ogDescription={description}
                ogUrl={ogUrl}
                ogImage={ogImage}
                ogType="website"
                twitterTitle={title}
                twitterDescription={description}
                twitterImage={ogImage}
            />
            
            {/* Dynamic Background — comme le Layout de l'app */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-blue-100/20 dark:from-blue-900/10 to-transparent opacity-50" />
            </div>

            <Navbar />

            <main className="relative z-10">
                <Suspense fallback={<div className="min-h-screen animate-pulse bg-gray-100/50" />}>
                    <Hero />
                </Suspense>
                <Suspense fallback={<div className="h-96 animate-pulse bg-gray-100/50" />}>
                    <FeaturesDetailed />
                </Suspense>
                <Suspense fallback={<div className="h-[500px] animate-pulse bg-gray-100/50" />}>
                    <FaqSection />
                </Suspense>
                <Suspense fallback={<div className="h-[600px] animate-pulse bg-gray-100/50" />}>
                    <Contact />
                </Suspense>
            </main>

            <Footer />
            <CookieConsent />
        </div>
    );
}
