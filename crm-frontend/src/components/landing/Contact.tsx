import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/lp/button';
import { Input } from '@/components/ui/lp/input';
import { Textarea } from '@/components/ui/lp/textarea';
import { Mail, Phone, MapPin, Send, CheckCircle, ArrowRight, Zap, MailCheck, Twitter, Linkedin, Github, MessageCircle } from 'lucide-react';
import { useState } from 'react';

const Contact = () => {
    const { t } = useTranslation();

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        subject: '',
        message: '',
        service: '',
        volume: '',
        budget: '',
    });
    const [newsletterEmail, setNewsletterEmail] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [isNewsletterSubscribed, setIsNewsletterSubscribed] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleSubmit = async (e: React.Event) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });
            if (!res.ok) throw new Error('Erreur lors de l\'envoi');
            setIsSubmitted(true);
            setFormData({ name: '', email: '', subject: '', message: '', service: '', volume: '', budget: '' });
        } catch {
            alert('Une erreur est survenue. Veuillez réessayer ou envoyer un email à contact@allax.io.');
        } finally {
            setIsSubmitting(false);
        }

        setTimeout(() => setIsSubmitted(false), 5000);
    };

    const handleNewsletter = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/newsletter/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: newsletterEmail }),
            });
            if (!res.ok) throw new Error('Erreur');
            setIsNewsletterSubscribed(true);
            setNewsletterEmail('');
        } catch {
            alert('Erreur lors de l\'inscription. Veuillez réessayer.');
        }

        setTimeout(() => setIsNewsletterSubscribed(false), 5000);
    };

    const contactMethods = [
        {
            icon: <Mail className="h-5 w-5 text-blue-600" />,
            title: 'Email',
            value: t('landingPages.contact.contactEmail'),
            href: 'mailto:contact@allax.io',
        },
        {
            icon: <Phone className="h-5 w-5 text-blue-600" />,
            title: 'Téléphone',
            value: t('landingPages.contact.contactPhone'),
            href: 'tel:+33123456789',
        },
        {
            icon: <MapPin className="h-5 w-5 text-blue-600" />,
            title: 'Bureau',
            value: t('landingPages.contact.contactOffice'),
            href: '#',
        },
    ];

    const socialLinks = [
        { name: 'Twitter', icon: Twitter },
        { name: 'LinkedIn', icon: Linkedin },
        { name: 'GitHub', icon: Github },
        { name: 'Discord', icon: MessageCircle },
    ];

    return (
        <section id="contact" className="relative py-16 md:py-20 overflow-hidden">
            <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    viewport={{ once: true }}
                    className="text-center mb-12"
                >
                    <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200 mb-4">
                        <Zap className="w-4 h-4 mr-2 text-blue-600" />
                        <span className="text-xs font-semibold text-blue-600">{t('landingPages.contact.eyebrow')}</span>
                    </span>
                    <h2 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-linear-to-r from-blue-600 to-blue-900 mb-4">
                        {t('landingPages.contact.title')}
                    </h2>
                    <p className="text-lg text-gray-600 max-w-2xl mx-auto">
                        {t('landingPages.contact.sub')}
                    </p>
                </motion.div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    {/* Formulaire de contact */}
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                        viewport={{ once: true }}
                        className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg"
                    >
                        <div className="flex items-center mb-6">
                            <div className="p-3 rounded-xl bg-blue-100">
                                <Send className="h-5 w-5 text-blue-600" />
                            </div>
                            <h3 className="ml-3 text-xl font-bold text-gray-900">{t('landingPages.contact.formTitle')}</h3>
                        </div>

                        <div className="space-y-6">
                            {isSubmitted ? (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="text-center py-8"
                                >
                                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 mb-4">
                                        <CheckCircle className="h-8 w-8 text-green-600" />
                                    </div>
                                    <h4 className="text-xl font-semibold text-gray-900 mb-2">{t('landingPages.contact.successTitle')}</h4>
                                    <p className="text-gray-600">{t('landingPages.contact.successText')}</p>
                                </motion.div>
                            ) : (
                                <form onSubmit={handleSubmit} className="space-y-5">
                                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                                                {t('landingPages.contact.nameLabel')} <span className="text-red-500">*</span>
                                            </label>
                                            <Input
                                                id="name"
                                                name="name"
                                                type="text"
                                                required
                                                value={formData.name}
                                                onChange={handleChange}
                                                className="w-full bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                placeholder={t('landingPages.contact.namePlaceholder')}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                                                {t('landingPages.contact.emailLabel')} <span className="text-red-500">*</span>
                                            </label>
                                            <Input
                                                id="email"
                                                name="email"
                                                type="email"
                                                required
                                                value={formData.email}
                                                onChange={handleChange}
                                                className="w-full bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                placeholder={t('landingPages.contact.emailPlaceholder')}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="service" className="block text-sm font-medium text-gray-700">
                                            {t('landingPages.contact.serviceLabel')} <span className="text-red-500">*</span>
                                        </label>
                                        <select
                                            id="service"
                                            name="service"
                                            required
                                            value={formData.service}
                                            onChange={handleChange}
                                            className="w-full bg-gray-50 border-gray-200 text-gray-900 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        >
                                            <option value="">{t('landingPages.contact.servicePlaceholder')}</option>
                                            <option value="data-collecte">Data Collecte — Génération de leads exclusifs</option>
                                            <option value="activation">Activation Commerciale — Qualification & RDV</option>
                                            <option value="monetisation">Data Monétisation — Exploitation de vos bases</option>
                                            <option value="regie">Régie — Gestion dédiée de votre base de données</option>
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <label htmlFor="volume" className="block text-sm font-medium text-gray-700">
                                                {t('landingPages.contact.volumeLabel')}
                                            </label>
                                            <select
                                                id="volume"
                                                name="volume"
                                                value={formData.volume}
                                                onChange={handleChange}
                                                className="w-full bg-gray-50 border-gray-200 text-gray-900 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                            >
                                                <option value="">{t('landingPages.contact.volumePlaceholder')}</option>
                                                <option value="1k">&lt; 1 000 leads</option>
                                                <option value="10k">1 000 – 10 000 leads</option>
                                                <option value="50k">10 000 – 50 000 leads</option>
                                                <option value="50k+">50 000+ leads</option>
                                            </select>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label htmlFor="budget" className="block text-sm font-medium text-gray-700">
                                                {t('landingPages.contact.budgetLabel')}
                                            </label>
                                            <select
                                                id="budget"
                                                name="budget"
                                                value={formData.budget}
                                                onChange={handleChange}
                                                className="w-full bg-gray-50 border-gray-200 text-gray-900 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                            >
                                                <option value="">{t('landingPages.contact.budgetPlaceholder')}</option>
                                                <option value="500">&lt; 500 €/mois</option>
                                                <option value="2000">500 – 2 000 €/mois</option>
                                                <option value="10k">2 000 – 10 000 €/mois</option>
                                                <option value="10k+">10 000 €+/mois</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="subject" className="block text-sm font-medium text-gray-700">
                                            {t('landingPages.contact.subjectLabel')} <span className="text-red-500">*</span>
                                        </label>
                                        <Input
                                            id="subject"
                                            name="subject"
                                            type="text"
                                            required
                                            value={formData.subject}
                                            onChange={handleChange}
                                            className="w-full bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                            placeholder={t('landingPages.contact.subjectPlaceholder')}
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="message" className="block text-sm font-medium text-gray-700">
                                            {t('landingPages.contact.messageLabel')} <span className="text-red-500">*</span>
                                        </label>
                                        <Textarea
                                            id="message"
                                            name="message"
                                            rows={5}
                                            required
                                            value={formData.message}
                                            onChange={handleChange}
                                            className="w-full bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                            placeholder={t('landingPages.contact.messagePlaceholder')}
                                        />
                                    </div>

                                    <div className="pt-1">
                                        <Button
                                            type="submit"
                                            className="w-full group bg-linear-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium py-3 px-6 rounded-lg transition-all duration-300 shadow-sm hover:shadow-md"
                                            disabled={isSubmitting}
                                        >
                                            {isSubmitting ? (
                                                <span className="flex items-center justify-center">
                                                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                                    </svg>
                                                    {t('landingPages.contact.submittingText')}
                                                </span>
                                            ) : (
                                                <span className="flex items-center justify-center">
                                                    <Send className="w-4 h-4 mr-2" />
                                                    {t('landingPages.contact.submitText')}
                                                    <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                                                </span>
                                            )}
                                        </Button>
                                    </div>
                                </form>
                            )}

                            {/* Newsletter */}
                            <div className="bg-blue-50 rounded-xl border border-blue-100 p-5">
                                <div className="flex items-start">
                                    <div className="p-2 rounded-lg bg-blue-100 text-blue-600">
                                        <MailCheck className="h-5 w-5" />
                                    </div>
                                    <div className="ml-3">
                                        <h3 className="text-base font-bold text-gray-900">{t('landingPages.contact.newsletterTitle')}</h3>
                                        <p className="text-sm text-gray-600 mt-0.5">
                                            {t('landingPages.contact.newsletterSub')}
                                        </p>
                                    </div>
                                </div>

                                {isNewsletterSubscribed ? (
                                    <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-lg">
                                        <p className="text-sm text-green-700 text-center">
                                            {t('landingPages.contact.newsletterSuccess')}
                                        </p>
                                    </div>
                                ) : (
                                    <form onSubmit={handleNewsletter} className="mt-3">
                                        <div className="flex">
                                            <Input
                                                type="email"
                                                value={newsletterEmail}
                                                onChange={(e) => setNewsletterEmail(e.target.value)}
                                                required
                                                placeholder={t('landingPages.contact.newsletterPlaceholder')}
                                                className="flex-1 bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent rounded-r-none h-10 text-sm"
                                            />
                                            <Button
                                                type="submit"
                                                className="bg-blue-600 hover:bg-blue-700 text-white font-medium h-10 px-4 text-sm rounded-l-none border-l border-blue-700/50 transition-all duration-300"
                                            >
                                                {t('landingPages.contact.newsletterCta')}
                                            </Button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                    </motion.div>

                    {/* Colonne de droite — infos */}
                    <div className="space-y-6">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5, delay: 0.3 }}
                            viewport={{ once: true }}
                            className="bg-white rounded-2xl border border-gray-200 p-6 shadow-lg"
                        >
                            <h3 className="text-xl font-bold text-gray-900 mb-2">{t('landingPages.contact.formTitle')}</h3>
                            <p className="text-gray-600 mb-6">
                                {t('landingPages.contact.contactInfo')}
                            </p>

                            <div className="space-y-5">
                                {contactMethods.map((method, index) => (
                                    <motion.a
                                        key={index}
                                        href={method.href}
                                        target={method.href.startsWith('http') ? '_blank' : undefined}
                                        rel={method.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                                        className="flex items-start gap-4 group"
                                        whileHover={{ x: 4 }}
                                        transition={{ type: 'spring', stiffness: 300 }}
                                    >
                                        <div className="shrink-0 p-2.5 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-100 transition-colors">
                                            {method.icon}
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-medium text-gray-700">{method.title}</h4>
                                            <p className="text-gray-600 group-hover:text-blue-600 transition-colors">
                                                {method.value}
                                            </p>
                                        </div>
                                    </motion.a>
                                ))}
                            </div>

                            {/* Réseaux sociaux */}
                            <div className="mt-6 pt-5 border-t border-gray-100">
                                <h4 className="text-sm font-semibold text-gray-700 mb-3">{t('landingPages.contact.followUs')}</h4>
                                <div className="flex gap-2">
                                    {socialLinks.map((social, index) => {
                                        const Icon = social.icon;
                                        return (
                                            <motion.a
                                                key={index}
                                                href="#"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-all duration-200"
                                                whileHover={{ y: -2 }}
                                                whileTap={{ scale: 0.95 }}
                                            >
                                                <span className="sr-only">{social.name}</span>
                                                <Icon className="w-4 h-4" />
                                            </motion.a>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Prêt à démarrer */}
                            <div className="mt-6 pt-5 border-t border-gray-100">
                                <h3 className="text-lg font-bold text-gray-900 mb-2">{t('landingPages.contact.readyTitle')}</h3>
                                <p className="text-gray-600 text-sm mb-4">
                                    {t('landingPages.contact.readySub')}
                                </p>
                                <div className="flex flex-col gap-2.5">
                                    <Button
                                        asChild
                                        className="w-full bg-linear-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium transition-all duration-300 shadow-sm"
                                        size="sm"
                                    >
                                        <Link to="/signin" className="flex items-center justify-center">
                                            {t('landingPages.contact.readyCta')}
                                            <ArrowRight className="ml-2 h-4 w-4" />
                                        </Link>
                                    </Button>
                                    <Button
                                        asChild
                                        variant="outline"
                                        className="w-full border-gray-200 text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all duration-300"
                                        size="sm"
                                    >
                                        <a href="#contact" className="flex items-center justify-center">{t('landingPages.contact.readyCta2')}</a>
                                    </Button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Contact;
