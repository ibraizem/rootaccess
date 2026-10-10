import React, { useEffect } from 'react';

interface SEOHeadProps {
  title?: string;
  description?: string;
  canonical?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogUrl?: string;
  ogImage?: string;
  ogType?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
  keywords?: string;
  author?: string;
  imageAlt?: string;
}

const SEOHead: React.FC<SEOHeadProps> = ({
  title = 'Allax CRM — Prospection multicanal intelligente',
  description = 'Allax CRM : gérez vos campagnes d\'appels, emails et SMS depuis une interface unique. Enrichissez vos leads avec l\'IA et convertissez plus rapidement.',
  canonical = 'https://allax.ai',
  ogTitle,
  ogDescription,
  ogUrl = 'https://allax.ai',
  ogImage = 'https://allax.ai/logo.png',
  ogType = 'website',
  twitterCard = 'summary_large_image',
  twitterTitle,
  twitterDescription,
  twitterImage = 'https://allax.ai/logo.png',
  keywords = 'CRM, prospection, multicanal, IA, leads, enrichissement, appels, emails, SMS, automatisation, vente, marketing, B2B, SaaS',
  author = 'Allax AI',
  imageAlt = 'Allax CRM - Logo',
}) => {
  useEffect(() => {
    // Update document title
    document.title = title;

    // Helper function to set or create meta tags
    const setMetaTag = (name: string, content: string | undefined, property?: boolean) => {
      if (!content) return;
      
      let existingTag = document.querySelector(`meta[${property ? 'property' : 'name'}="${name}"]`) as HTMLMetaElement | null;
      
      if (!existingTag) {
        existingTag = document.createElement('meta');
        existingTag.setAttribute(property ? 'property' : 'name', name);
        document.head.appendChild(existingTag);
      }
      
      existingTag.setAttribute('content', content);
    };

    // Helper function to set canonical link
    const setCanonical = (url: string) => {
      let existingLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      
      if (!existingLink) {
        existingLink = document.createElement('link');
        existingLink.setAttribute('rel', 'canonical');
        document.head.appendChild(existingLink);
      }
      
      existingLink.setAttribute('href', url);
    };

    // Helper function to set Open Graph tags
    const setOGTag = (property: string, content: string | undefined) => {
      setMetaTag(property, content, true);
    };

    // Helper function to set Twitter tags
    const setTwitterTag = (name: string, content: string | undefined) => {
      setMetaTag(name, content);
    };

    // Update standard meta tags
    setMetaTag('description', description);
    setMetaTag('keywords', keywords);
    setMetaTag('author', author);

    // Update canonical
    setCanonical(canonical);

    // Update Open Graph tags
    setOGTag('og:title', ogTitle || title);
    setOGTag('og:description', ogDescription || description);
    setOGTag('og:url', ogUrl);
    setOGTag('og:image', ogImage);
    setOGTag('og:type', ogType);
    setOGTag('og:image:alt', imageAlt);
    setOGTag('og:image:width', '1200');
    setOGTag('og:image:height', '630');
    setOGTag('og:site_name', 'Allax CRM');
    setOGTag('og:locale', 'fr_FR');

    // Update Twitter tags
    setTwitterTag('twitter:card', twitterCard);
    setTwitterTag('twitter:site', '@AllaxAI');
    setTwitterTag('twitter:creator', '@AllaxAI');
    setTwitterTag('twitter:title', twitterTitle || ogTitle || title);
    setTwitterTag('twitter:description', twitterDescription || ogDescription || description);
    setTwitterTag('twitter:image', twitterImage);
    setTwitterTag('twitter:image:alt', imageAlt);

    // LinkedIn tags
    setMetaTag('linkedin:title', ogTitle || title, true);
    setMetaTag('linkedin:description', ogDescription || description, true);
    setMetaTag('linkedin:image', ogImage, true);

    // Robots
    setMetaTag('robots', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
  }, [title, description, canonical, ogTitle, ogDescription, ogUrl, ogImage, ogType, twitterCard, twitterTitle, twitterDescription, twitterImage, keywords, author, imageAlt]);

  return null;
};

export default SEOHead;
