import { Link } from 'react-router-dom';
import { ArrowRight, PenLine, Wand2, Zap, Database, GitBranch } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Use-case « Rephrase Assistant ».
 *
 * Démontre comment construire un Grammarly-like / writing companion par-dessus
 * `POST /v1/rephrase` (+ optionnellement `/v1/translate` pour la localisation).
 */
export function RephraseAssistantPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-orange-500/30 selection:text-orange-200 text-white">
            {/* Hero */}
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-orange-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-orange-500/30 bg-orange-500/10 text-orange-400 text-xs tracking-wider mb-8 uppercase">
                        <PenLine className="w-3 h-3" />
                        {t('use_cases.rephrase_assistant.hero.badge', 'REPHRASE ASSISTANT')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.rephrase_assistant.hero.title', 'Construis un Grammarly. Pour 4× moins cher.')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.ai_writing_assistant.hero.description',
                            'API REST pour réécrire, corriger, restyler. 6 styles, 5 tons, batch jusqu\'à 50. À $0.005 / 1k chars, tu paies le quart du tarif DeepL Write — et tu factures tes utilisateurs ce que tu veux.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-amber-500 hover:bg-amber-400 text-black font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.ai_writing_assistant.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/product/write" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.ai_writing_assistant.hero.cta_docs', 'VOIR L\'API WRITE')} ]
                        </Link>
                    </div>
                </div>
            </section>

            {/* Pipeline */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.ai_writing_assistant.pipeline.title', 'Pipeline draft → version finale')}
                    </h2>
                    <div className="grid md:grid-cols-4 gap-6">
                        <StepCard num="01" title="Capture" desc="Texte utilisateur (extension Chrome, app web, email client). Pas de pré-traitement requis." icon={<Database className="text-amber-400 w-5 h-5" />} />
                        <StepCard num="02" title="Détecte" desc="Style/tone choisis par l'utilisateur OU déduits du contexte. Permet preset par feature." icon={<GitBranch className="text-amber-400 w-5 h-5" />} />
                        <StepCard num="03" title="Réécrit" desc="POST /v1/rephrase avec style + tone. Sub-seconde côté `fast`, qualité premium côté `quality`." icon={<Wand2 className="text-amber-400 w-5 h-5" />} />
                        <StepCard num="04" title="Cache" desc="Mêmes drafts répétés (templates emails, microcopy) = 0 facturé après le 1er appel." icon={<Zap className="text-amber-400 w-5 h-5" />} />
                    </div>
                </div>
            </section>

            {/* Scénarios */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 uppercase tracking-widest mb-4">/// SCÉNARIOS CONCRETS</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.ai_writing_assistant.scenarios.title', 'Ce que tu peux livrer')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        <ScenarioCard
                            title="Correction grammaticale"
                            preset="style: default, tone: default"
                            cost="$0,005 / 1k chars"
                            desc="Correcteur orthographique drop-in pour formulaires utilisateur."
                        />
                        <ScenarioCard
                            title="Polissage d'email"
                            preset="style: business, tone: diplomatic"
                            cost="$0,005 / 1k chars"
                            desc="Avant envoi : bouton 'Améliorer' dans la boîte mail."
                        />
                        <ScenarioCard
                            title="Copy commercial"
                            preset="style: business, tone: confident"
                            cost="$0,005 / 1k chars"
                            desc="Génère N variantes A/B d'un même pitch produit."
                        />
                        <ScenarioCard
                            title="UX des notifications"
                            preset="style: simple, tone: friendly"
                            cost="$0,005 / 1k chars"
                            desc="Réécrit les toasts/alerts en langage accessible (B1-B2)."
                        />
                        <ScenarioCard
                            title="Éditeur conformité"
                            preset="style: academic, tone: default"
                            cost="$0,005 / 1k chars"
                            desc="Termes mesurés, claims nuancés sur documents réglementés."
                        />
                        <ScenarioCard
                            title="Localisation + ton adapté"
                            preset="target_lang=PT-BR, style: casual"
                            cost="$0,005 / 1k chars"
                            desc="Traduit ET adapte au registre brésilien en une passe."
                        />
                    </div>
                </div>
            </section>

            {/* APIs */}
            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.ai_writing_assistant.apis.title', '2 APIs pour un Grammarly complet')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                        <ApiCard name="Write / Rephrase" path="/v1/rephrase" price="$0,005 / 1k chars" link="/product/write" highlight />
                        <ApiCard name="Translate" path="/v1/translate" price="$0,005 / 1k chars" link="/product/translate" />
                    </div>
                </div>
            </section>

            {/* Snippet */}
            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="max-w-4xl mx-auto">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-amber-500 uppercase tracking-widest mb-4">/// IMPLÉMENTATION</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.ai_writing_assistant.code.title', '"Améliorer" en 12 lignes')}
                        </h2>
                    </div>
                    <div className="bg-[#0c0c10] border border-white/10">
                        <div className="px-6 py-3 border-b border-white/10 bg-[#050508] flex items-center gap-3">
                            <div className="flex gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                            </div>
                            <span className="text-xs text-gray-500">polish.ts</span>
                        </div>
                        <pre className="p-6 text-xs text-gray-300 overflow-x-auto leading-relaxed">{CODE_SNIPPET}</pre>
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="ra-section border-t border-white/10 bg-[#0a0a0c]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.ai_writing_assistant.cta_bottom.title', 'Un bouton "Améliorer" dans ton app, ce soir')}
                    </h2>
                    <div className="w-24 h-1 bg-amber-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.ai_writing_assistant.cta_bottom.description',
                            'API REST simple, batch, cache. Branchée dans une fonction. Facture-toi à l\'usage strict. 2€ de crédits offerts.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.ai_writing_assistant.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function StepCard({ num, title, desc, icon }: { num: string; title: string; desc: string; icon: React.ReactNode }) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-amber-500/30 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className="mb-6 p-3 bg-amber-500/10 inline-block transition-transform hover:scale-110">{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}

function ScenarioCard({ title, preset, cost, desc }: { title: string; preset: string; cost: string; desc: string }) {
    return (
        <div className="p-6 bg-[#0a0a0f] border border-white/10 hover:border-amber-500/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
                <span className="font-black text-white uppercase tracking-wide text-sm">{title}</span>
                <span className="text-amber-400 font-mono font-bold text-xs">{cost}</span>
            </div>
            <div className="text-xs font-mono text-gray-500 mb-3">{preset}</div>
            <p className="text-xs text-gray-400 leading-relaxed">{desc}</p>
        </div>
    );
}

function ApiCard({ name, path, price, link, highlight }: { name: string; path: string; price: string; link: string; highlight?: boolean }) {
    return (
        <Link to={link} className={`block p-6 bg-[#0a0a0f] border ${highlight ? 'border-amber-500/40' : 'border-white/10'} hover:border-amber-500/60 transition-all group`}>
            <div className="flex items-center justify-between mb-3">
                <span className="text-amber-400 font-black uppercase">{name}</span>
                <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-amber-400 transition-colors" />
            </div>
            <div className="text-xs font-mono text-gray-500 mb-2">{path}</div>
            <div className="text-sm text-gray-400">{price}</div>
        </Link>
    );
}

const CODE_SNIPPET = `// "Améliorer" : bouton qui réécrit le draft dans le style de l'utilisateur.
async function polishDraft(text: string, preset: 'email' | 'sales' | 'simple') {
  const presets = {
    email:  { style: 'business', tone: 'diplomatic' },
    sales:  { style: 'business', tone: 'confident' },
    simple: { style: 'simple',   tone: 'friendly' },
  };

  const res = await fetch('https://api.rootaccess.io/v1/rephrase', {
    method: 'POST',
    headers: {
      'Authorization': \`Bearer \${process.env.ROOTACCESS_KEY}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text, ...presets[preset] }),
  }).then(r => r.json());

  return res.rephrases[0].text;
}`;
