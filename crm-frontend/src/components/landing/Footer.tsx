import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/lp/button';
import { Mail, Phone, MapPin, Twitter, Linkedin, ArrowRight, Github } from 'lucide-react';

function Footer() {
    const { t, i18n } = useTranslation();
    const currentYear = new Date().getFullYear();

    const links = [
        {
            title: t('footer.navigation'),
            items: [
                { name: t('footer.home'), href: '/', external: false },
                { name: t('footer.features'), anchor: true, href: '#dashboard', external: false },
                { name: t('footer.pricing'), href: '/pricing', external: false },
                { name: t('footer.contact'), anchor: true, href: '#contact', external: false },
            ],
        },
        {
            title: t('footer.products'),
            items: [
                { name: t('footer.productLeadMax'), href: '/product/lead-max', external: false },
                { name: t('footer.productLeadPro'), href: '/product/lead-pro', external: false },
                { name: t('footer.productSocial'), href: '/product/social-media', external: false },
                { name: t('footer.productArtisans'), href: '/product/artisans', external: false },
                { name: t('footer.productAiAgents'), href: '/ai-agents', external: false },
            ],
        },
        {
            title: t('footer.legal'),
            items: [
                { name: t('footer.legalMentions'), href: '/legal/mentions', external: false },
                { name: t('footer.legalPrivacy'), href: '/legal/privacy', external: false },
                { name: t('footer.legalTerms'), href: '/legal/terms', external: false },
            ],
        },
    ];

    const contactInfo = [
        { icon: Mail, text: 'contact@allax.io', href: 'mailto:contact@allax.io' },
        { icon: Phone, text: '+33 1 23 45 67 89', href: 'tel:+33123456789' },
        { icon: MapPin, text: 'Paris, France', href: '#' },
    ];

    const socialLinks = [
        { name: 'Twitter', icon: Twitter, href: 'https://twitter.com/allaxai' },
        { name: 'LinkedIn', icon: Linkedin, href: 'https://linkedin.com/company/allax' },
        { name: 'GitHub', icon: Github, href: 'https://github.com/allax-ai' },
    ];

    return (
        <footer className="relative bg-gray-50 border-t border-gray-200">
            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-14">
                    {/* Colonne Logo */}
                    <div className="space-y-5">
                        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                            <Link to="/" className="flex items-center">
                                <motion.img
                                    src="/logo.png"
                                    alt="Allax"
                                    className="h-7 w-auto"
                                    whileHover={{ scale: 1.05 }}
                                />
                            </Link>
                        </motion.div>
                        <p className="text-gray-600 text-sm leading-relaxed">
                            {t('footer.description')}
                        </p>

                        <Button
                            asChild
                            className="group mt-2 bg-linear-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium py-2 px-5 rounded-lg transition-all duration-300 text-sm"
                        >
                            <a href="#contact" className="flex items-center">
                                {t('footer.contactUs')}
                                <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                            </a>
                        </Button>
                    </div>

                    {/* Liens */}
                    {links.map((section, index) => (
                        <div key={index} className="space-y-4">
                            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                                {section.title}
                            </h3>
                            <ul className="space-y-2.5">
                                {section.items.map((item, itemIndex) => (
                                    <li key={itemIndex}>
                                        {'anchor' in item && item.anchor ? (
                                            <a
                                                href={item.href}
                                                className="text-gray-600 hover:text-blue-600 transition-colors text-sm"
                                            >
                                                {item.name}
                                            </a>
                                        ) : (
                                            <Link
                                                to={item.href}
                                                className="text-gray-600 hover:text-blue-600 transition-colors text-sm"
                                            >
                                                {item.name}
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}

                    {/* Contact */}
                    <div className="space-y-4">
                        <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">{t('footer.contactLabel')}</h3>
                        <ul className="space-y-2.5">
                            {contactInfo.map((info, index) => {
                                const Icon = info.icon;
                                return (
                                    <li key={index} className="flex items-start">
                                        <Icon className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                                        <a
                                            href={info.href}
                                            target={info.href.startsWith('http') ? '_blank' : undefined}
                                            rel={info.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                                            className="ml-2.5 text-sm text-gray-600 hover:text-blue-600 transition-colors"
                                        >
                                            {info.text}
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>

                        {/* Réseaux sociaux */}
                        <div className="pt-3">
                            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider mb-2.5">{t('footer.followUs')}</h4>
                            <div className="flex gap-2">
                                {socialLinks.map((social, index) => {
                                    const Icon = social.icon;
                                    return (
                                        <motion.a
                                            key={index}
                                            href={social.href}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center justify-center w-8 h-8 rounded-lg bg-gray-200 text-gray-500 hover:bg-blue-100 hover:text-blue-600 transition-all duration-200"
                                            whileHover={{ y: -2 }}
                                            whileTap={{ scale: 0.95 }}
                                        >
                                            <span className="sr-only">{social.name}</span>
                                            <Icon className="h-4 w-4" />
                                        </motion.a>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bas de page */}
                <div className="border-t border-gray-200 pt-6 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="flex items-center gap-4">
                        <p className="text-gray-500 text-xs text-center md:text-left">
                            &copy; {currentYear} DevLink. {t('footer.rights')}
                        </p>
                        <button
                            onClick={() => i18n.changeLanguage(i18n.language === 'fr' ? 'en' : 'fr')}
                            className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded border border-gray-300 text-gray-500 hover:bg-gray-100 transition-colors"
                        >
                            {i18n.language === 'fr' ? 'EN' : 'FR'}
                        </button>
                    </div>
                    <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
                        <Link to="/legal/mentions" className="text-gray-500 hover:text-gray-900 text-xs transition-colors">
                            Mentions légales
                        </Link>
                        <Link to="/legal/privacy" className="text-gray-500 hover:text-gray-900 text-xs transition-colors">
                            Politique de confidentialité
                        </Link>
                        <Link to="/legal/terms" className="text-gray-500 hover:text-gray-900 text-xs transition-colors">
                            Conditions générales
                        </Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}

export default Footer;
