import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Plug, Database, Cloud, Table, Webhook, Code2, Check, Server, FileText } from 'lucide-react';

export function ConnectorsPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-cyan-500/30 selection:text-cyan-200">
            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-xs tracking-wider mb-8">
                            <Plug className="w-3 h-3" />
                            {t('products.connectors.hero.badge', 'EXPORT AUTOMATIQUE')}
                        </div>
                        
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.connectors.hero.line1', 'PUSHEZ VOS DONNÉES')}</span>
                            <span className="block">{t('products.connectors.hero.line2', 'PARTOUT OÙ VOUS VOULEZ')}</span>
                        </h1>
                        
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.connectors.hero.description',
                                "Connectez vos jobs de scraping, mapping, et crawl à vos destinations préférées. S3, Google Cloud Storage, Google Sheets, Supabase, ou webhooks custom. Chiffrement AES-256-GCM des credentials.")}
                        </p>
                        
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.connectors.hero.features.s3', 'Amazon S3')} />
                            <FeatureCheck text={t('products.connectors.hero.features.gcs', 'Google Cloud Storage')} />
                            <FeatureCheck text={t('products.connectors.hero.features.sheets', 'Google Sheets')} />
                            <FeatureCheck text={t('products.connectors.hero.features.supabase', 'Supabase')} />
                            <FeatureCheck text={t('products.connectors.hero.features.webhook', 'Webhooks custom')} />
                            <FeatureCheck text={t('products.connectors.hero.features.encrypted', 'Credentials chiffrés')} />
                        </div>
                        
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_40px_rgba(6,182,212,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.connectors.cta.start', 'CRÉER UN CONNECTEUR')} ]
                            </Link>
                            <Link to="/docs/connectors" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.connectors.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* Supported Destinations */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.connectors.destinations.kicker', '/// DESTINATIONS SUPPORTÉES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.connectors.destinations.title', 'EXPORTEZ VERS')}</h2>
                    </div>
                    
                    <div className="max-w-6xl mx-auto grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {[
                            { icon: <Cloud className="w-6 h-6" />, key: 's3' },
                            { icon: <Cloud className="w-6 h-6" />, key: 'gcs' },
                            { icon: <Table className="w-6 h-6" />, key: 'sheets' },
                            { icon: <Database className="w-6 h-6" />, key: 'supabase' },
                            { icon: <Server className="w-6 h-6" />, key: 'webhook' },
                        ].map((item, i) => {
                            const p = `products.connectors.destinations_items.${item.key}`;
                            return (
                                <div key={i} className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-6 flex flex-col">
                                    <div className="w-12 h-12 bg-cyan-500/10 rounded-lg flex items-center justify-center mb-4">
                                        <span className="text-cyan-500">{item.icon}</span>
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] text-xl mb-2">{t(`${p}.title`)}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-sm mb-4">{t(`${p}.desc`)}</p>
                                    <div className="mt-auto pt-4 border-t border-[var(--ra-border)]">
                                        <code className="text-cyan-400 text-xs">{t(`${p}.endpoint`)}</code>
                                        <p className="text-[var(--ra-fg-3)] text-xs mt-1">{t('products.connectors.destinations.used_by', 'Utilisé par')}: {t(`${p}.useCase`)}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* How it works */}
            <section className="ra-section bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.connectors.how.kicker', '/// COMMENT ÇA MARCHE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.connectors.how.title', 'CONFIGURATION SIMPLE')}</h2>
                    </div>
                    
                    <div className="max-w-4xl mx-auto space-y-4">
                        {[
                            {
                                step: '01',
                                title: t('products.connectors.how.step1.title', 'Créer un Connecteur'),
                                desc: t('products.connectors.how.step1.desc', 'Choisissez le type, donnez un nom, configurez les paramètres.'),
                                code: 'POST /v1/connectors'
                            },
                            {
                                step: '02',
                                title: t('products.connectors.how.step2.title', 'Configurer un Job'),
                                desc: t('products.connectors.how.step2.desc', 'Lors de la création d\'un job, sélectionnez le connector de destination.'),
                                code: 'POST /v1/leads/jobs (avec connector_id)'
                            },
                            {
                                step: '03',
                                title: t('products.connectors.how.step3.title', 'Lancer le Job'),
                                desc: t('products.connectors.how.step3.desc', 'Les résultats sont automatiquement poussés vers votre destination.'),
                                code: '→ Export automatique'
                            }
                        ].map((item, i) => (
                            <div key={i} className="flex items-start gap-4 p-6 bg-[var(--ra-bg-0)] border border-[var(--ra-border)]">
                                <span className="text-cyan-500 font-bold text-sm tabular-nums">{item.step}</span>
                                <div className="flex-1">
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-1">{item.title}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-sm mb-2">{item.desc}</p>
                                    <code className="text-cyan-400 text-xs">{item.code}</code>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Security Section */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.connectors.security.kicker', '/// SÉCURITÉ')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.connectors.security.title', 'VOS CRÉDENTIALS SONT PROTÉGÉS')}</h2>
                    </div>
                    
                    <div className="max-w-4xl mx-auto">
                        <div className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-8">
                            <div className="grid md:grid-cols-3 gap-6 text-center">
                                <div>
                                    <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Code2 className="w-8 h-8 text-cyan-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.connectors.security.encryption.title', 'Chiffrement')}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-sm">
                                        {t('products.connectors.security.encryption.desc', 'AES-256-GCM avec clé maître BYOK. Vos credentials ne sont jamais stockés en clair.')}
                                    </p>
                                </div>
                                <div>
                                    <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Server className="w-8 h-8 text-cyan-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.connectors.security.isolation.title', 'Isolation')}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-sm">
                                        {t('products.connectors.security.isolation.desc', 'Chaque organisation a ses propres connectors. Pas de partage entre clients.')}
                                    </p>
                                </div>
                                <div>
                                    <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Plug className="w-8 h-8 text-cyan-500" />
                                    </div>
                                    <h3 className="font-bold text-[var(--ra-fg-0)] mb-2">{t('products.connectors.security.validation.title', 'Validation')}</h3>
                                    <p className="text-[var(--ra-fg-2)] text-sm">
                                        {t('products.connectors.security.validation.desc', 'Test de connexion avant sauvegarde. Validation des permissions d\'écriture.')}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Use Cases */}
            <section className="ra-section bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-cyan-500 mb-2 tracking-[0.2em] uppercase">{t('products.connectors.usecases.kicker', '/// CAS D\'USAGE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.connectors.usecases.title', 'POUR QUEL TYPE DE DONNÉES ?')}</h2>
                    </div>
                    
                    <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-4">
                        {[
                            { icon: <FileText className="w-5 h-5" />, key: 'leads' },
                            { icon: <Database className="w-5 h-5" />, key: 'maps' },
                            { icon: <Code2 className="w-5 h-5" />, key: 'crawl' },
                            { icon: <Webhook className="w-5 h-5" />, key: 'realtime' },
                            { icon: <Cloud className="w-5 h-5" />, key: 'archive' },
                            { icon: <Table className="w-5 h-5" />, key: 'collab' },
                        ].map((item, i) => {
                            const p = `products.connectors.usecases.items.${item.key}`;
                            return (
                                <div key={i} className="bg-[var(--ra-bg-1)] border border-[var(--ra-border)] p-4 flex items-start gap-3">
                                    <span className="text-cyan-500 mt-0.5">{item.icon}</span>
                                    <div>
                                        <h3 className="font-bold text-[var(--ra-fg-0)] text-sm">{t(`${p}.title`)}</h3>
                                        <p className="text-[var(--ra-fg-2)] text-xs mt-1">{t(`${p}.desc`)}</p>
                                        <code className="text-cyan-400 text-[10px] mt-2 block">{t(`${p}.endpoint`)}</code>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-500" />
            <span>{text}</span>
        </div>
    );
}

export default ConnectorsPage;
