/**
 * Landing — page d'accueil RootAccess V2 (refonte 2026).
 *
 * Architecture éditoriale (le StatsMarquee global du PublicLayout
 * gère déjà le ticker de métriques live — on ne le duplique pas ici) :
 *   1. Hero auto-animé (4 phases SSE + réponse JSON live, dans le viewport)
 *   2. 19 primitives panorama
 *   3. Pricing comparison vs Firecrawl / Tavily / Perplexity
 *   4. BYOK passerelle (gratuite, €0.00 — l'utilisateur paie son provider)
 *   5. Real-world proof (sites bloqués → markdown clean)
 *   6. Stack & latence (oscilloscope SVG + spec cards)
 *   7. MCP for agents
 *   8. Testimonials
 *   9. CTA final
 *
 * Typographie : Outfit + JetBrains Mono.
 * Fonts injectées au mount.
 * Tous les textes via i18n (useTranslation, clés `landing_v2.*` FR + EN).
 */

import { useEffect } from 'react';

import { HeroConnectedCore } from '../components/landing/HeroConnectedCore';

import { ApisPanorama }      from '../components/landing/ApisPanorama';
import { PricingComparison } from '../components/landing/PricingComparison';
import { ByokPasserelle }    from '../components/landing/ByokPasserelle';
import { RealWorldProof }    from '../components/landing/RealWorldProof';
import { StackLatency }      from '../components/landing/StackLatency';
import { McpForAgents }      from '../components/landing/McpForAgents';
import { Testimonials }      from '../components/landing/Testimonials';
import { CtaFinal }          from '../components/landing/CtaFinal';
import { RevealOnScroll }    from '../components/landing/RevealOnScroll';
import FloatingParticles     from '../components/landing/FloatingParticles';

import '../components/landing/landing.css';

// Typo officielle RootAccess (cf. page /assets — BrandAssets.tsx) :
// Outfit (display + sans) + JetBrains Mono (mono/code).
const FONTS_HREF =
    'https://fonts.googleapis.com/css2?' +
    'family=Outfit:wght@300;400;500;600;700;800&' +
    'family=JetBrains+Mono:wght@400;500;600;700&display=swap';

function LandingPage() {
    useEffect(() => {
        const id = 'ra-landing-fonts';
        if (document.getElementById(id)) return;
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = FONTS_HREF;
        document.head.appendChild(link);
    }, []);

    return (
        <div className="ra-lp-page">
            <FloatingParticles />
            <HeroConnectedCore />
            <RevealOnScroll><ApisPanorama /></RevealOnScroll>
            <RevealOnScroll><PricingComparison /></RevealOnScroll>
            <RevealOnScroll><ByokPasserelle /></RevealOnScroll>
            <RevealOnScroll><RealWorldProof /></RevealOnScroll>
            <RevealOnScroll><StackLatency /></RevealOnScroll>
            <RevealOnScroll><McpForAgents /></RevealOnScroll>
            <RevealOnScroll><Testimonials /></RevealOnScroll>
            <RevealOnScroll><CtaFinal /></RevealOnScroll>
        </div>
    );
}

export { LandingPage };
export default LandingPage;
