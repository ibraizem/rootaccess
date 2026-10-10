import { ReactNode } from 'react';
import AnimatedBackground from '@/components/landing/AnimatedBackground';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import SEOHead from '@/components/seo/SEOHead';

interface Props {
  children: ReactNode;
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
}

export default function MarketingPageShell({ children, title, description, canonical, ogImage }: Props) {
  return (
    <div
      className="min-h-screen bg-linear-to-br from-blue-50 via-indigo-50 to-purple-100 relative overflow-hidden"
      style={{ fontFamily: 'var(--font-geist-sans)' }}
    >
      <SEOHead
        title={title}
        description={description}
        canonical={canonical || 'https://allax.ai'}
        ogUrl={canonical || 'https://allax.ai'}
        ogImage={ogImage || 'https://allax.ai/logo.png'}
        ogTitle={title}
        ogDescription={description}
      />
      <AnimatedBackground />
      <Navbar />
      <main className="relative z-10 pt-20">
        {children}
      </main>
      <Footer />
    </div>
  );
}
