import { Copy, Zap, ArrowRight, Plug, Layers, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';

export function MCPPage() {
    const { t } = useTranslation();

    const cardCls = 'bg-[var(--ra-bg-1)] border-[var(--ra-border)]';
    const rawCurl = `${t('products.mcp.curl.init', '# 1. Handshake (initialize)')}
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'

${t('products.mcp.curl.list', '# 2. List the 17 available tools')}
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

${t('products.mcp.curl.call', '# 3. Invoke a tool')}
curl -X POST "https://api.rootaccess.ai/v1/mcp" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "maps_search",
      "arguments": { "query": "boulangerie paris 11", "limit": 10 }
    }
  }'

${t('products.mcp.curl.billing', '# Billing: same price as direct APIs, debited from your organization wallet')}`;

    return (
        <div className="min-h-screen bg-[var(--ra-bg-0)] font-mono selection:bg-pink-500/30 selection:text-pink-200">

            <section className="relative px-4 pt-20 pb-16 border-b border-[var(--ra-border)] overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-pink-900/20 via-[var(--ra-bg-0)] to-[var(--ra-bg-0)]" />
                <div className="max-w-7xl mx-auto text-center relative z-10">
                    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-pink-500/30 bg-pink-500/10 text-pink-400 text-xs tracking-wider mb-8">
                            <Plug className="w-3 h-3" />
                            {t('products.mcp.hero.badge', 'MODEL CONTEXT PROTOCOL')}
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-8 text-[var(--ra-fg-0)] uppercase">
                            <span className="block">{t('products.mcp.hero.line1', 'BRANCHE ROOTACCESS')}</span>
                            <span className="block">{t('products.mcp.hero.line2', "DANS N'IMPORTE QUEL LLM")}</span>
                        </h1>
                        <p className="max-w-2xl mx-auto text-lg text-[var(--ra-fg-2)] mb-10 leading-relaxed">
                            {t('products.mcp.hero.description',
                                "Expose les 17 APIs RootAccess (search, scrape, crawl, maps, answer, documents, translate, rephrase, brand, diff, batch, embed, route, leads…) à tous les clients MCP-compatibles via JSON-RPC 2.0. Une config JSON, accès complet.")}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-8 mb-12 text-sm font-bold text-[var(--ra-fg-3)] uppercase tracking-widest">
                            <FeatureCheck text={t('products.mcp.hero.features.tools', '17 native tools')} />
                            <FeatureCheck text={t('products.mcp.hero.features.jsonrpc', 'JSON-RPC 2.0')} />
                            <FeatureCheck text={t('products.mcp.hero.features.compat', 'Compat tous clients MCP')} />
                            <FeatureCheck text={t('products.mcp.hero.features.no_sdk', 'Sans install SDK')} />
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
                            <Link to="/signup" className="px-8 py-4 bg-pink-600 hover:bg-pink-500 text-white font-black text-lg transition-all shadow-[0_0_20px_rgba(236,72,153,0.4)] hover:shadow-[0_0_40px_rgba(236,72,153,0.6)] flex items-center gap-2 uppercase tracking-wide">
                                [ {t('products.mcp.cta.start', 'OBTENIR UNE CLÉ API')} ]
                            </Link>
                            <Link to="/docs/mcp" className="px-8 py-4 border border-[var(--ra-border)] hover:border-[var(--ra-border-strong)] text-[var(--ra-fg-1)] hover:text-[var(--ra-fg-0)] font-bold text-lg transition-all uppercase tracking-wide">
                                [ {t('products.mcp.cta.docs', "GUIDE D'INTÉGRATION")} ]
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

            <div className="bg-[var(--ra-bg-1)] border-b border-[var(--ra-border)] py-4">
                <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-center gap-8 text-sm font-mono text-[var(--ra-fg-2)]">
                    <span className="flex items-center gap-2 uppercase tracking-wider"><Plug className="w-4 h-4 text-pink-500" /> {t('products.mcp.tagline.per_call', 'par tool call')}</span>
                    <span className="flex items-center gap-2 text-[var(--ra-fg-0)] uppercase tracking-wider"><Zap className="w-4 h-4 text-yellow-500" /> {t('products.mcp.tagline.same_price', 'même prix que les APIs directes')}</span>
                    <span className="h-4 w-px bg-[var(--ra-border)] hidden sm:block"></span>
                    <span className="text-[var(--ra-fg-3)]">{t('products.mcp.tagline.no_markup', 'sans markup MCP · billing identique aux APIs sous-jacentes')}</span>
                </div>
            </div>

            {/* Config example */}
            <section className="ra-section">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-pink-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.mcp.config.label', 'CONFIG CLIENT MCP')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.mcp.config.title', '2 lignes pour connecter')}</h2>
                    </div>
                    <div className={`max-w-3xl mx-auto border overflow-hidden hover:border-pink-500/30 transition-colors ${cardCls}`}>
                        <div className="flex items-center justify-between px-6 py-3 border-b border-[var(--ra-border)] bg-[var(--ra-bg-0)]">
                            <div className="flex items-center gap-3">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
                                </div>
                                <span className="text-xs text-[var(--ra-fg-3)] ml-3">~/.config/mcp/client.json</span>
                            </div>
                            <button className="flex items-center gap-2 text-xs text-blue-400 hover:text-blue-300 uppercase tracking-wider font-bold">
                                <Copy className="w-3 h-3" /> COPY
                            </button>
                        </div>
                        <pre className="p-6 text-xs text-[var(--ra-fg-1)] overflow-x-auto leading-relaxed">{MCP_CONFIG}</pre>
                    </div>
                </div>
            </section>

            {/* Tools list */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="ra-container">
                    <div className="text-center mb-12">
                        <div className="text-xs font-bold text-pink-500 mb-2 tracking-[0.2em] uppercase">/// {t('products.mcp.tools.label', '17 TOOLS EXPOSÉS')}</div>
                        <h2 className="text-3xl font-black text-[var(--ra-fg-0)] uppercase">{t('products.mcp.tools.title', 'Chaque API comme un tool MCP')}</h2>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 max-w-5xl mx-auto">
                        {MCP_TOOLS.map((toolName) => (
                            <div key={toolName} className="px-4 py-3 bg-[var(--ra-bg-2)] border border-[var(--ra-border)] hover:border-pink-500/30 transition-colors font-mono text-xs text-pink-300 text-center">
                                {toolName}
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Curl raw call */}
            <section className="ra-section">
                <div className="max-w-5xl mx-auto">
                    <h2 className="text-2xl font-black mb-8 flex items-center gap-3 text-[var(--ra-fg-0)] uppercase">
                        <Layers className="text-pink-500" /> {t('products.mcp.protocol.title', 'Protocole JSON-RPC 2.0')}
                    </h2>
                    <p className="text-[var(--ra-fg-2)] mb-6 text-sm leading-relaxed">
                        {t('products.mcp.protocol.intro',
                            "Si tu n'utilises pas un client MCP, tu peux invoquer les tools directement via JSON-RPC 2.0 sur HTTP :")}
                    </p>
                    <div className={`border p-6 font-mono text-xs text-[var(--ra-fg-1)] overflow-x-auto ${cardCls}`}>
                        <pre>{rawCurl}</pre>
                    </div>
                </div>
            </section>

            {/* Compatibility */}
            <section className="ra-section ra-section-alt border-y border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-5xl mx-auto text-center">
                    <h2 className="text-3xl font-black text-[var(--ra-fg-0)] mb-12 uppercase">{t('products.mcp.compat.title', 'Compatible avec tous les clients MCP')}</h2>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                        {[
                            { name: t('products.mcp.compat.assistants', 'Assistants IA desktop'), desc: t('products.mcp.compat.assistants_desc', 'support MCP natif via config JSON') },
                            { name: t('products.mcp.compat.ides', 'IDE augmentés IA'),            desc: t('products.mcp.compat.ides_desc', 'config via .mcp.json projet') },
                            { name: t('products.mcp.compat.extensions', 'Extensions éditeur'),    desc: t('products.mcp.compat.extensions_desc', 'VS Code, JetBrains, Neovim') },
                            { name: t('products.mcp.compat.agents', 'Agents standalone'),         desc: t('products.mcp.compat.agents_desc', 'SDK MCP Python / Node / Rust') },
                        ].map((c) => (
                            <div key={c.name} className={`p-6 border hover:border-pink-500/30 transition-colors ${cardCls}`}>
                                <div className="font-black text-[var(--ra-fg-0)] text-lg mb-1">{c.name}</div>
                                <div className="text-xs text-[var(--ra-fg-2)]">{c.desc}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section className="ra-section border-t border-[var(--ra-border)] bg-[var(--ra-bg-1)]">
                <div className="max-w-3xl mx-auto text-center">
                    <h2 className="text-4xl md:text-5xl font-black text-[var(--ra-fg-0)] mb-8 uppercase tracking-tight">
                        {t('products.mcp.bottom_cta.title', 'Un protocole, tous les tools.')}
                    </h2>
                    <div className="w-24 h-1 bg-pink-500 mx-auto mb-8"></div>
                    <Link to="/signup" className="inline-flex px-12 py-5 bg-white text-black font-black text-xl hover:bg-gray-200 transition-all uppercase tracking-wide items-center gap-3">
                        [ {t('products.mcp.bottom_cta.button', 'COMMENCER GRATUITEMENT')} ] <ArrowRight className="w-6 h-6" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

function FeatureCheck({ text }: { text: string }) {
    return (
        <span className="flex items-center gap-3 group">
            <div className="p-1 rounded-none bg-pink-500/10 text-pink-500 border border-pink-500/20 group-hover:bg-pink-500 group-hover:text-black transition-colors">
                <Check className="w-3 h-3" />
            </div>
            {text}
        </span>
    );
}

const MCP_TOOLS = [
    'search', 'scrape', 'crawl', 'map',
    'answer', 'transcript', 'documents_parse',
    'maps_search', 'maps_reviews',
    'embed', 'route_classify',
    'brand', 'diff', 'batch',
    'translate', 'rephrase',
    'leads_extract',
] as const;

const MCP_CONFIG = `{
  "mcpServers": {
    "rootaccess": {
      "url": "https://api.rootaccess.ai/v1/mcp",
      "transport": "streamable-http",
      "headers": { "Authorization": "Bearer $ROOTACCESS_TOKEN" }
    }
  }
}`;

export default MCPPage;
