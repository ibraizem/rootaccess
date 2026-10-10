import { Copy, Zap, ArrowRight, Bell, Webhook, Clock, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';

/**
 * Page produit /product/monitor — URL Monitoring + Webhook.
 * Endpoints : POST/GET /v1/monitor + /v1/monitor/:id (CRUD).
 * Scheduler tick = 60s par défaut, webhook avec retry 5× backoff.
 * Esthétique : amber/yellow (alerting / surveillance).
 */

const USECASE_CARD_CLS = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';

export function MonitorPage() {
    const { t } = useTranslation();

    const curlExample = `curl -X POST "https://api.rootaccess.ai/v1/monitor" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "scrape",
    "query": "https://competitor.com/pricing",
    "webhook_url": "https://hooks.slack.com/services/T00/B00/XXX",
    "webhook_secret": "shared-hmac-secret",
    "frequency_seconds": 3600
  }'

# ${t('products.monitor.curl.response', 'Response:')} { "id": "01J...", "status": "active", "next_check_at": "..." }
# Webhook payload :
# { "monitor_id": "01J...", "kind": "scrape", "diff": {...},
#   "previous_hash": "abc...", "current_hash": "xyz...", "fired_at": "..." }`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-amber-500/30 selection:text-amber-200">
            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs tracking-wider mb-8">
                            <Bell className="w-3 h-3" />
                            {t('products.monitor.hero.badge', 'URL MONITORING + WEBHOOK')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.monitor.hero.line1', 'SURVEILLE LE WEB')}</span>
                            <span className="block">{t('products.monitor.hero.line2', 'WEBHOOK SI CHANGEMENT')}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.monitor.hero.description',
                                "Crée un monitor sur n'importe quelle URL/query/domain map. Le scheduler poll en background, diff vs snapshot précédent, fire ton webhook avec le payload de changement. Retry 5× backoff 1/2/4/8/16 min si webhook fail.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.monitor.hero.features.kinds', 'Scrape · Search · Map')} />
                            <FeatureCheck text={t('products.monitor.hero.features.diff', 'Diff structurel canonique')} />
                            <FeatureCheck text={t('products.monitor.hero.features.webhook', 'Webhook retry 5×')} />
                            <FeatureCheck text={t('products.monitor.hero.features.freq', 'Fréquence configurable')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-amber-600 hover:bg-amber-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(245,158,11,0.4)] hover:shadow-[0_0_40px_rgba(245,158,11,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.monitor.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-fg-3)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.monitor.cta.docs', 'LIRE LA DOC')} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Bell className="w-4 h-4 text-amber-500" /> {t('products.monitor.tagline.per', 'scheduler 60s tick')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.monitor.tagline.price', '$0.0005 / tick')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.monitor.tagline.meta', 'canonical hash · signals diff · webhook hmac signature')}</span>
                </div>
            </div>

            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 mb-2 tracking-[0.2em] uppercase">{t('products.monitor.demo.kicker', '/// EXAMPLE')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.monitor.demo.title', 'POST /v1/monitor')}</h2>
                    </div>
                    <div className="max-w-4xl mx-auto bg-[var(--ra-bg-1)] border border-[var(--ra-border)] overflow-hidden hover:border-amber-500/30 transition-colors">
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">monitor.sh</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <div className="px-6 pt-3 pb-1">
                            <span className="text-xs text-[var(--ra-fg-3)] uppercase tracking-wider">{t('products.monitor.curl.request', 'Request:')}</span>
                        </div>
                        <pre className="p-6 pt-2 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{curlExample}</pre>
                        <div className="px-6 pb-3 pt-1 border-t border-[var(--ra-border)]">
                            <span className="text-xs text-[var(--ra-fg-3)] uppercase tracking-wider">{t('products.monitor.curl.response', 'Response:')}</span>
                        </div>
                    </div>
                </div>
            </section>

            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 mb-2 tracking-[0.2em] uppercase">{t('products.monitor.usecases.kicker', '/// USE CASES')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.monitor.usecases.title', '3 patterns')}</h2>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                        <UseCaseCard icon={<Clock className="text-amber-400 w-6 h-6" />} title={t('products.monitor.usecases.pricing.title', 'Veille pricing')} desc={t('products.monitor.usecases.pricing.desc', "Track la page pricing d'un concurrent. Tick toutes les heures. Slack notif dès qu'un tarif change.")} />
                        <UseCaseCard icon={<Webhook className="text-amber-400 w-6 h-6" />} title={t('products.monitor.usecases.serp.title', 'Veille SERP')} desc={t('products.monitor.usecases.serp.desc', "Monitor une query Google. Alerte si nouveau site entre top 10 sur tes mots-clés. Idéal SEO ops.")} />
                        <UseCaseCard icon={<Bell className="text-amber-400 w-6 h-6" />} title={t('products.monitor.usecases.feed.title', "Feed d'actu auto")} desc={t('products.monitor.usecases.feed.desc', "Map sur un site éditeur. Webhook fire quand un nouvel article apparaît → push direct en feed Slack/Discord/RSS.")} />
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.monitor.bottom_cta.title', 'Surveille le web. Reçois les changements.')}
                    </h2>
                    <div className="w-24 h-1 bg-amber-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.monitor.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 bg-amber-500/10 text-amber-500 border border-amber-500/20 group-hover:bg-amber-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

function UseCaseCard({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
    return (
        <div className={`p-8 border hover:border-amber-500/30 transition-colors ${USECASE_CARD_CLS}`}>
            <div className="mb-4">{icon}</div>
            <h3 className="font-black text-lg mb-2 text-[var(--ra-fg-0)] uppercase">{title}</h3>
            <p className="text-sm text-[var(--ra-fg-2)] leading-relaxed">{desc}</p>
        </div>
    );
}

export default MonitorPage;
