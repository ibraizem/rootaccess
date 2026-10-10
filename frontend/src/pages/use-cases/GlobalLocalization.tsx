import { Link } from 'react-router-dom';
import { ArrowRight, Languages, Zap, Database, GitBranch } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Use-case « Global Localization » — démontre comment combiner les APIs
 * RootAccess pour localiser un SaaS, des emails transactionnels et du
 * contenu utilisateur en 30+ langues, à $0.005/1k chars.
 *
 * APIs mises en avant :
 *   - /v1/translate  ($0.005 / 1k chars)  — cœur du use-case
 *   - /v1/answer     (0,0035 € / query)   — réponse multilingue avec citations
 *   - /v1/scrape     (0,0005 € / page)    — extraction des pages source à traduire
 *   - /v1/route      ($0.0001 / call)     — détection auto langue + dispatch
 */
export function GlobalLocalizationPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-lime-500/30 selection:text-lime-200 text-white">
            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-lime-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-lime-500/30 bg-lime-500/10 text-lime-400 text-xs tracking-wider mb-8 uppercase">
                        <Languages className="w-3 h-3" />
                        {t('use_cases.global_localization.hero.badge', 'LOCALISATION GLOBALE')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.global_localization.hero.title', 'Localisez votre SaaS dans 30 langues, à 4× moins cher')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.global_localization.hero.description',
                            'Localisation UI, emails transactionnels, contenu utilisateur, support multilingue. Un seul endpoint, formality + glossary + context, batch parallèle, cache 24h. À $0.005 / 1k chars, vous payez le quart de DeepL Pro.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-lime-500 hover:bg-lime-400 text-black font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.global_localization.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/product/translate" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.global_localization.hero.cta_docs', 'VOIR L\'API TRANSLATE')} ]
                        </Link>
                    </div>
                </div>
            </section>

            {/* Pipeline */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.global_localization.pipeline.title', 'Pipeline source → traduction → livraison')}
                    </h2>
                    <div className="grid md:grid-cols-4 gap-6">
                        <StepCard
                            num="01"
                            title={t('use_cases.global_localization.pipeline.steps.collect.title', 'Collecter')}
                            desc={t('use_cases.global_localization.pipeline.steps.collect.desc', 'Strings UI, mails, articles, reviews — depuis JSON, base de données, ou scrape de pages source.')}
                            icon={<Database className="text-lime-400 w-5 h-5" />}
                        />
                        <StepCard
                            num="02"
                            title={t('use_cases.global_localization.pipeline.steps.detect.title', 'Détecter')}
                            desc={t('use_cases.global_localization.pipeline.steps.detect.desc', 'source_lang: auto ou via Smart Router (sub-100ms, $0.0001/call). Aucun pré-tagging requis.')}
                            icon={<GitBranch className="text-lime-400 w-5 h-5" />}
                        />
                        <StepCard
                            num="03"
                            title={t('use_cases.global_localization.pipeline.steps.translate.title', 'Traduire')}
                            desc={t('use_cases.global_localization.pipeline.steps.translate.desc', 'Batch jusqu\'à 50 textes en parallèle. Glossary pour brand terms, context pour le ton, formality tu/vous.')}
                            icon={<Languages className="text-lime-400 w-5 h-5" />}
                        />
                        <StepCard
                            num="04"
                            title={t('use_cases.global_localization.pipeline.steps.deliver.title', 'Livrer')}
                            desc={t('use_cases.global_localization.pipeline.steps.deliver.desc', 'Cache 24h auto sur les répétitions — vos pages produit statiques coûtent une fois, sont servies n fois.')}
                            icon={<Zap className="text-lime-400 w-5 h-5" />}
                        />
                    </div>
                </div>
            </section>

            {/* Scénarios */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 uppercase tracking-widest mb-4">/// SCÉNARIOS CONCRETS</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.global_localization.scenarios.title', 'Ce que vous traduisez réellement')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ScenarioCard
                            title="UI SaaS"
                            volume="10 000 strings × 80 chars × 5 langues"
                            cost="$20,00"
                            desc="Localisation complète d'une app, formality=more pour B2B."
                        />
                        <ScenarioCard
                            title="Emails transactionnels"
                            volume="50 templates × 300 chars × 8 langues"
                            cost="$0,60"
                            desc="Glossary pour brand name + product SKUs. Cache 24h sur templates statiques."
                        />
                        <ScenarioCard
                            title="Articles de blog"
                            volume="100 articles × 5 000 chars × 3 langues"
                            cost="$7,50"
                            desc="model: quality pour copywriting marketing. Context = tone-of-voice doc."
                        />
                        <ScenarioCard
                            title="Reviews / UGC"
                            volume="1 M reviews × 200 chars × 4 langues"
                            cost="$4 000"
                            desc="model: fast pour le volume, batch 50 par requête. Vs DeepL : $16 000 économisés/an."
                        />
                        <ScenarioCard
                            title="Support tickets live"
                            volume="100k tickets × 500 chars × 2 langues"
                            cost="$500"
                            desc="formality=less pour client B2C. source_lang=auto pour détection live."
                        />
                        <ScenarioCard
                            title="Docs API publique"
                            volume="200 pages × 8 000 chars × 4 langues"
                            cost="$32,00"
                            desc="preserve_formatting=true conserve les code fences markdown. Cache permanent post-publication."
                        />
                    </div>
                </div>
            </section>

            {/* APIs */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.global_localization.apis.title', '4 APIs pour une stack de localisation complète')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <ApiCard name="Translate" path="/v1/translate" price="$0,005 / 1k chars" link="/product/translate" highlight />
                        <ApiCard name="Smart Router" path="/v1/route" price="$0,0001 / call" link="/product/route" />
                        <ApiCard name="Scrape" path="/v1/scrape" price="0,0005 € / page" link="/product/scrape" />
                        <ApiCard name="Answer" path="/v1/answer" price="0,0035 € / query" link="/product/answer" />
                    </div>
                </div>
            </section>

            {/* Comparaison coût */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-4xl mx-auto">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 uppercase tracking-widest mb-4">/// IMPACT BUDGET</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.global_localization.budget.title', 'Combien vous économisez vraiment')}
                        </h2>
                    </div>
                    <div className="bg-[#0a0a0f] border border-white/10 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-[#0c0c10] border-b border-white/10">
                                <tr>
                                    <th className="text-left p-4 text-xs uppercase tracking-widest text-gray-400">Provider</th>
                                    <th className="text-left p-4 text-xs uppercase tracking-widest text-gray-400">Tarif</th>
                                    <th className="text-left p-4 text-xs uppercase tracking-widest text-gray-400">1 M chars</th>
                                    <th className="text-left p-4 text-xs uppercase tracking-widest text-gray-400">10 M chars</th>
                                    <th className="text-left p-4 text-xs uppercase tracking-widest text-gray-400">Vs RootAccess</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                <tr className="bg-lime-500/5">
                                    <td className="p-4 font-black text-lime-400">RootAccess Translate</td>
                                    <td className="p-4 text-gray-300">$0.005 / 1k</td>
                                    <td className="p-4 text-white font-bold">$5</td>
                                    <td className="p-4 text-white font-bold">$50</td>
                                    <td className="p-4 text-lime-400">—</td>
                                </tr>
                                <tr>
                                    <td className="p-4 text-gray-400">DeepL Pro</td>
                                    <td className="p-4 text-gray-400">$0.020 / 1k + $4.99/mois</td>
                                    <td className="p-4 text-gray-400">$25</td>
                                    <td className="p-4 text-gray-400">$205</td>
                                    <td className="p-4 text-red-400">+ $155 / 10M</td>
                                </tr>
                                <tr>
                                    <td className="p-4 text-gray-400">Google Cloud Translate</td>
                                    <td className="p-4 text-gray-400">$0.020 / 1k</td>
                                    <td className="p-4 text-gray-400">$20</td>
                                    <td className="p-4 text-gray-400">$200</td>
                                    <td className="p-4 text-red-400">+ $150 / 10M</td>
                                </tr>
                                <tr>
                                    <td className="p-4 text-gray-400">Azure Translator (S1)</td>
                                    <td className="p-4 text-gray-400">$0.010 / 1k</td>
                                    <td className="p-4 text-gray-400">$10</td>
                                    <td className="p-4 text-gray-400">$100</td>
                                    <td className="p-4 text-red-400">+ $50 / 10M</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <p className="mt-6 text-center text-xs text-gray-500 max-w-2xl mx-auto">
                        {t('use_cases.global_localization.budget.note', 'Tarifs publics au 2026-05-17. RootAccess Translate ne facture pas les hits cache, ni les abonnements minimum, ni de palier annuel piégeux.')}
                    </p>
                </div>
            </section>

            {/* Implementation snippet */}
            <section className="ra-section bg-[#050508]">
                <div className="max-w-4xl mx-auto">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-lime-500 uppercase tracking-widest mb-4">/// IMPLÉMENTATION</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.global_localization.code.title', 'Une fonction. Cinq langues. 10 lignes.')}
                        </h2>
                    </div>
                    <div className="bg-[#0c0c10] border border-white/10">
                        <div className="px-6 py-3 border-b border-white/10 bg-[#050508] flex items-center gap-3">
                            <div className="flex gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                            </div>
                            <span className="text-xs text-gray-500">localize.ts</span>
                        </div>
                        <pre className="p-6 text-xs text-gray-300 overflow-x-auto leading-relaxed">{CODE_SNIPPET}</pre>
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="ra-section border-t border-white/10 bg-[#0a0a0c]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.global_localization.cta_bottom.title', 'Multipliez votre marché par 30, divisez vos coûts par 4')}
                    </h2>
                    <div className="w-24 h-1 bg-lime-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.global_localization.cta_bottom.description',
                            'Mêmes APIs que pour search, scrape et answer. Une seule clé, un seul dashboard, une seule facture. 2€ de crédits offerts.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.global_localization.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

// ── Sub-components ──────────────────────────────────────────────────

function StepCard({ num, title, desc, icon }: { num: string; title: string; desc: string; icon: React.ReactNode }) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-lime-500/30 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className="mb-6 p-3 bg-lime-500/10 inline-block transition-transform hover:scale-110">{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}

function ScenarioCard({ title, volume, cost, desc }: { title: string; volume: string; cost: string; desc: string }) {
    return (
        <div className="p-6 bg-[#0a0a0f] border border-white/10 hover:border-lime-500/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
                <span className="font-black text-white uppercase tracking-wide text-sm">{title}</span>
                <span className="text-lime-400 font-mono font-bold">{cost}</span>
            </div>
            <div className="text-xs font-mono text-gray-500 mb-3">{volume}</div>
            <p className="text-xs text-gray-400 leading-relaxed">{desc}</p>
        </div>
    );
}

function ApiCard({ name, path, price, link, highlight }: { name: string; path: string; price: string; link: string; highlight?: boolean }) {
    return (
        <Link to={link} className={`block p-6 bg-[#0a0a0f] border ${highlight ? 'border-lime-500/40' : 'border-white/10'} hover:border-lime-500/60 transition-all group`}>
            <div className="flex items-center justify-between mb-3">
                <span className="text-lime-400 font-black uppercase">{name}</span>
                <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-lime-400 transition-colors" />
            </div>
            <div className="text-xs font-mono text-gray-500 mb-2">{path}</div>
            <div className="text-sm text-gray-400">{price}</div>
        </Link>
    );
}

const CODE_SNIPPET = `// Localisation d'une page produit en 5 langues, en parallèle.
async function localizeProductPage(text: string) {
  const targets = ['EN-US', 'DE', 'ES', 'IT', 'JA'];

  const responses = await Promise.all(targets.map(target =>
    fetch('https://api.rootaccess.io/v1/translate', {
      method: 'POST',
      headers: {
        'Authorization': \`Bearer \${process.env.ROOTACCESS_KEY}\`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        target_lang: target,
        formality: 'more',
        glossary: { 'Helix': 'Helix' },     // garde le nom de la marque
        context: 'B2B SaaS marketing copy.', // guide le ton
      }),
    }).then(r => r.json())
  ));

  return Object.fromEntries(
    targets.map((t, i) => [t, responses[i].translations[0].text])
  );
}`;

export default GlobalLocalizationPage;
