import { Link } from 'react-router-dom';
import { ArrowRight, GitBranch, Plug, Zap, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function AgentStackPage() {
    const { t } = useTranslation();

    return (
        <div className="min-h-screen bg-[#050508] font-mono selection:bg-violet-500/30 selection:text-violet-200 text-white">
            <section className="relative px-4 pt-20 pb-16 border-b border-white/5">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-900/20 via-[#050508] to-[#050508]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 border border-violet-500/30 bg-violet-500/10 text-violet-400 text-xs tracking-wider mb-8 uppercase">
                        <Plug className="w-3 h-3" />
                        {t('use_cases.agent_stack.hero.badge', 'AGENT STACK')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-white uppercase">
                        {t('use_cases.agent_stack.hero.title', 'Plug-and-play pour vos agents IA')}
                    </h1>
                    <p className="max-w-2xl mx-auto text-lg text-gray-400 mb-10 leading-relaxed">
                        {t('use_cases.agent_stack.hero.description', 'Routez les requêtes vers la bonne API en sub-100ms. Connectez vos agents IA via le protocole MCP standard. Réduisez les coûts LLM de 40 à 60% sur les requêtes simples.')}
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                        <Link to="/signup" className="px-8 py-4 bg-violet-600 hover:bg-violet-500 text-white font-black text-lg transition-all flex items-center gap-2 uppercase tracking-wide">
                            [ {t('use_cases.agent_stack.hero.cta_key', 'CLÉ API GRATUITE')} ]
                        </Link>
                        <Link to="/product/mcp" className="px-8 py-4 border border-white/10 hover:border-white/30 text-gray-300 hover:text-white font-bold text-lg uppercase tracking-wide flex items-center gap-2">
                            [ {t('use_cases.agent_stack.hero.cta_docs', 'VOIR MCP SERVER')} ]
                        </Link>
                    </div>
                </div>
            </section>

            <section className="ra-section bg-[#050508]">
                <div className="ra-container">
                    <h2 className="text-3xl font-black mb-16 text-center text-white uppercase">
                        {t('use_cases.agent_stack.pipeline.title', 'Architecture agent production-ready')}
                    </h2>
                    <div className="grid md:grid-cols-3 gap-8">
                        <StepCard
                            num="01"
                            color="violet"
                            title={t('use_cases.agent_stack.pipeline.steps.route.title', 'Router')}
                            desc={t('use_cases.agent_stack.pipeline.steps.route.desc', 'Classifie la requête en sub-100ms et la dirige vers la bonne API/tool. Pas de LLM call coûteux.')}
                            icon={<GitBranch className="text-violet-400" />}
                        />
                        <StepCard
                            num="02"
                            color="violet"
                            title={t('use_cases.agent_stack.pipeline.steps.execute.title', 'Exécuter')}
                            desc={t('use_cases.agent_stack.pipeline.steps.execute.desc', 'Search, scrape, answer, maps... les 10 APIs RootAccess accessibles comme tools standardisés.')}
                            icon={<Zap className="text-violet-400" />}
                        />
                        <StepCard
                            num="03"
                            color="violet"
                            title={t('use_cases.agent_stack.pipeline.steps.mcp.title', 'Brancher')}
                            desc={t('use_cases.agent_stack.pipeline.steps.mcp.desc', 'Serveur MCP gratuit : JSON-RPC 2.0 standard, compatible avec tous les clients MCP. Plug-and-play.')}
                            icon={<Plug className="text-violet-400" />}
                        />
                    </div>
                </div>
            </section>

            <section className="ra-section ra-section-alt border-y border-white/5">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-violet-500 uppercase tracking-widest mb-4">/// APIs UTILISÉES</div>
                        <h2 className="text-3xl font-black text-white uppercase">
                            {t('use_cases.agent_stack.apis.title', '2 APIs au cœur de votre agent stack')}
                        </h2>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                        <ApiCard name="Route" path="/v1/route" price="$0,0001 / call · sub-100ms" link="/product/route" color="violet" />
                        <ApiCard name="MCP Server" path="/v1/mcp" price={t('use_cases.agent_stack.apis.mcp_price', 'Gratuit · sans markup')} link="/product/mcp" color="violet" />
                    </div>
                    <div className="mt-12 max-w-3xl mx-auto p-6 border border-white/10 bg-[#0a0a0f]">
                        <div className="flex items-start gap-4">
                            <Layers className="w-5 h-5 text-violet-400 flex-shrink-0 mt-1" />
                            <p className="text-sm text-gray-400 leading-relaxed">
                                {t('use_cases.agent_stack.apis.note', 'Le MCP Server expose les 10 APIs RootAccess comme tools standards. Compatible avec tous les clients MCP. Facturation directe sans markup sur l\'usage des APIs sous-jacentes.')}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-white/10 bg-[#050508]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-white mb-8 uppercase tracking-tight">
                        {t('use_cases.agent_stack.cta_bottom.title', 'Construisez des agents qui scalent')}
                    </h2>
                    <div className="w-24 h-1 bg-violet-500 mx-auto mb-8"></div>
                    <p className="text-xl text-gray-400 mb-12 max-w-2xl mx-auto">
                        {t('use_cases.agent_stack.cta_bottom.description', 'Routing intelligent + protocole MCP standard. Vos agents accèdent à 10 APIs production-ready. 2€ de crédits offerts.')}
                    </p>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('use_cases.agent_stack.cta_bottom.button', 'COMMENCER')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function StepCard({ num, title, desc, icon, color }: any) {
    return (
        <div className="relative p-8 bg-[#0a0a0f] border border-white/10 hover:border-white/20 transition-colors">
            <div className="text-6xl font-black text-white/5 absolute top-4 right-4 font-mono">{num}</div>
            <div className={`mb-6 p-3 bg-${color}-500/10 inline-block transition-transform hover:scale-110`}>{icon}</div>
            <h3 className="font-black text-xl text-white mb-4 relative z-10 uppercase">{title}</h3>
            <p className="text-gray-400 leading-relaxed relative z-10 text-sm">{desc}</p>
        </div>
    );
}

function ApiCard({ name, path, price, link, color }: any) {
    return (
        <Link to={link} className={`block p-6 bg-[#0a0a0f] border border-white/10 hover:border-${color}-500/40 transition-all group`}>
            <div className="flex items-center justify-between mb-3">
                <span className={`text-${color}-400 font-black uppercase`}>{name}</span>
                <ArrowRight className={`w-4 h-4 text-gray-500 group-hover:text-${color}-400 transition-colors`} />
            </div>
            <div className="text-xs font-mono text-gray-500 mb-2">{path}</div>
            <div className="text-sm text-gray-400">{price}</div>
        </Link>
    );
}
