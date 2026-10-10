import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, CheckCircle, Zap, Globe, Map, Youtube, RefreshCw, ChevronRight, Terminal, MapPin, FileText, GitBranch, Plug, Languages, PenLine, Palette, GitCompare, Layers, Activity, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PricingPage() {
    const { t } = useTranslation();

    const prices = {
        answer: 0.0035,    // Standard tier (ra_rapide) — ra_equilibre à 0,0025 €, ra_profonde à 0,0030 €, ra_max à 0,0050 €, Pro (rootaccess-fast) à 0,0050 €, BYOK gratuit
        search: 0.001,
        crawler: 0.0005,
        map: 0.001,
        scrape: 0.0005,
        youtube: 1.50,     // €0,0015 / video = €1,50 / 1k videos
        maps: 0.005,       // €0,005 / POI
        documents: 0.002,  // €0,002 / document
        route: 0.0001,     // €0,0001 / call
        translate: 0.005,  // €0,005 / 1k chars
        rephrase: 0.005,   // €0,005 / 1k chars
        embed: 0.0001,     // €0,0001 / 1k tokens (1024-dim multilingue)
        brand: 0.003,      // €0,003 / appel (logo + palette + fonts + og:image)
        diff: 0.004,       // €0,004 / diff (2 scrapes + comparaison textuelle)
        batch: 0.002,      // €0,002 / URL succès
        monitor: 0.0005,   // €0,0005 / tick scheduler
        // mcp = no markup, billed at underlying API rates
    };

    const [volumes, setVolumes] = useState({
        answer: 500,
        search: 2000,
        crawler: 500,
        map: 10,
        scrape: 1000,
        youtube: 10,
        maps: 200,          // POIs
        documents: 100,     // pages
        route: 10000,       // calls
        translate: 50,      // kilo-chars (50 = 50 000 chars)
        rephrase: 20,       // kilo-chars
        embed: 100,         // kilo-tokens
        brand: 50,          // appels
        diff: 30,           // diffs
        batch: 500,         // URLs
        monitor: 1000,      // ticks
        modelTokens: 0
    });

    const products = [
        { id: 'maps',      icon: <MapPin    className="w-5 h-5 text-amber-500"   />, price: t('pricing_page.rates.maps_price'),      unit: t('pricing_page.rates.units.poi'),        label: t('pricing_page.rates.maps'),      accent: 'amber'   },
        { id: 'mcp',       icon: <Plug      className="w-5 h-5 text-pink-500"    />, price: t('pricing_page.rates.mcp_price'),       unit: t('pricing_page.rates.units.connection'), label: t('pricing_page.rates.mcp'),       accent: 'pink'    },
        { id: 'route',     icon: <GitBranch className="w-5 h-5 text-violet-400"  />, price: t('pricing_page.rates.route_price'),     unit: t('pricing_page.rates.units.call'),       label: t('pricing_page.rates.route'),     accent: 'violet'  },
        { id: 'answer',    icon: <Terminal  className="w-5 h-5 text-purple-400"  />, price: t('pricing_page.rates.answer_price'),    unit: t('pricing_page.rates.units.query'),      label: t('pricing_page.rates.answer'),    accent: 'purple'  },
        { id: 'search',    icon: <Search    className="w-5 h-5 text-blue-400"    />, price: t('pricing_page.rates.search_price'),    unit: t('pricing_page.rates.units.request'),    label: t('pricing_page.rates.search'),    accent: 'blue'    },
        { id: 'scrape',    icon: <Zap       className="w-5 h-5 text-green-400"   />, price: t('pricing_page.rates.scrape_price'),    unit: t('pricing_page.rates.units.page'),       label: t('pricing_page.rates.scrape'),    accent: 'green'   },
        { id: 'map',       icon: <Map       className="w-5 h-5 text-cyan-400"    />, price: t('pricing_page.rates.map_price'),       unit: t('pricing_page.rates.units.site'),       label: t('pricing_page.rates.map'),       accent: 'cyan'    },
        { id: 'crawler',   icon: <Globe     className="w-5 h-5 text-orange-400"  />, price: t('pricing_page.rates.crawler_price'),   unit: t('pricing_page.rates.units.page'),       label: t('pricing_page.rates.crawler'),   accent: 'orange'  },
        { id: 'youtube',   icon: <Youtube   className="w-5 h-5 text-red-500"     />, price: t('pricing_page.rates.youtube_price'),   unit: t('pricing_page.rates.units.transcript'), label: t('pricing_page.rates.youtube'),   accent: 'red'     },
        { id: 'documents', icon: <FileText  className="w-5 h-5 text-emerald-500" />, price: t('pricing_page.rates.documents_price'), unit: t('pricing_page.rates.units.document'),   label: t('pricing_page.rates.documents'), accent: 'emerald' },
        { id: 'translate', icon: <Languages className="w-5 h-5 text-lime-500"    />, price: t('pricing_page.rates.translate_price'), unit: t('pricing_page.rates.units.kchars'),     label: t('pricing_page.rates.translate'), accent: 'lime'    },
        { id: 'rephrase',  icon: <PenLine   className="w-5 h-5 text-amber-500"   />, price: t('pricing_page.rates.rephrase_price'),  unit: t('pricing_page.rates.units.kchars'),     label: t('pricing_page.rates.rephrase'),  accent: 'amber'   },
        { id: 'embed',     icon: <Sparkles  className="w-5 h-5 text-purple-400"  />, price: t('pricing_page.rates.embed_price',     '€0.0001'), unit: t('pricing_page.rates.units.ktokens',   '/ 1k tokens'), label: t('pricing_page.rates.embed',     'Embeddings API'),  accent: 'purple' },
        { id: 'brand',     icon: <Palette   className="w-5 h-5 text-pink-400"    />, price: t('pricing_page.rates.brand_price',     '€0.003'),  unit: t('pricing_page.rates.units.call',      '/ call'),     label: t('pricing_page.rates.brand',     'Brand Identity'),  accent: 'pink'   },
        { id: 'diff',      icon: <GitCompare className="w-5 h-5 text-orange-400" />, price: t('pricing_page.rates.diff_price',      '€0.004'),  unit: t('pricing_page.rates.units.diff',      '/ diff'),     label: t('pricing_page.rates.diff',      'Diff API'),         accent: 'orange' },
        { id: 'batch',     icon: <Layers    className="w-5 h-5 text-blue-400"    />, price: t('pricing_page.rates.batch_price',     '€0.002'),  unit: t('pricing_page.rates.units.url',       '/ URL'),      label: t('pricing_page.rates.batch',     'Batch API'),        accent: 'blue'   },
        { id: 'monitor',   icon: <Activity  className="w-5 h-5 text-orange-400"  />, price: t('pricing_page.rates.monitor_price',   '€0.0005'), unit: t('pricing_page.rates.units.tick',      '/ tick'),     label: t('pricing_page.rates.monitor',   'Monitor API'),      accent: 'orange' },
    ];

    const calculateTotal = () => {
        let total = 0;
        total += volumes.answer * prices.answer;
        total += volumes.search * prices.search;
        total += volumes.crawler * prices.crawler;
        total += volumes.map * prices.map;
        total += volumes.scrape * prices.scrape;
        total += volumes.youtube * 0.0015; // 1.50 / 1000 = 0.0015
        total += volumes.maps * prices.maps;
        total += volumes.documents * prices.documents;
        total += volumes.route * prices.route;
        total += volumes.translate * prices.translate; // volume = kilo-chars
        total += volumes.rephrase * prices.rephrase;   // volume = kilo-chars
        total += volumes.embed * prices.embed;       // volume = kilo-tokens
        total += volumes.brand * prices.brand;
        total += volumes.diff * prices.diff;
        total += volumes.batch * prices.batch;
        total += volumes.monitor * prices.monitor;
        total += volumes.modelTokens;
        return total.toFixed(2).replace('.', ',');
    };

    const handleVolumeChange = (key: string, value: number) => {
        setVolumes(prev => ({ ...prev, [key]: value }));
    };

    const resetCalculator = () => {
        setVolumes({
            answer: 500,
            search: 2000,
            crawler: 500,
            map: 10,
            scrape: 1000,
            youtube: 100,
            maps: 200,
            documents: 100,
            route: 10000,
            translate: 50,
            rephrase: 20,
            embed: 100,
            brand: 50,
            diff: 30,
            batch: 500,
            monitor: 1000,
            modelTokens: 0
        });
    };

    // Set initial values from user prompt on mount (optional, matching the "reset" state mostly)
    useEffect(() => {
        setVolumes({
            answer: 500,
            search: 2000,
            crawler: 500,
            map: 10,
            scrape: 1000,
            youtube: 100,
            maps: 200,
            documents: 100,
            route: 10000,
            translate: 50,
            rephrase: 20,
            embed: 100,
            brand: 50,
            diff: 30,
            batch: 500,
            monitor: 1000,
            modelTokens: 0
        })
    }, []);


    return (
        <div className="min-h-screen bg-[#050508] text-white pt-24 pb-20 relative overflow-hidden">

            {/* Background Gradients */}

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

                {/* Hero Section */}
                <div className="text-center max-w-4xl mx-auto mb-20">
                    <div className="inline-block mb-4 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-mono font-bold tracking-wider uppercase">
                        {t('pricing_page.hero.badge')}
                    </div>
                    <h1 className="text-4xl md:text-7xl font-black tracking-tight mb-6">
                        {t('pricing_page.hero.title')}
                    </h1>
                    <p className="text-lg text-gray-400 mb-8 max-w-2xl mx-auto leading-relaxed">
                        {t('pricing_page.hero.subtitle')}
                    </p>

                    <div className="flex flex-wrap justify-center gap-6 mb-10 text-sm font-medium text-gray-300">
                        <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            {t('pricing_page.hero.benefits.no_card')}
                        </div>
                        <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            {t('pricing_page.hero.benefits.realtime')}
                        </div>
                        <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            {t('pricing_page.hero.benefits.cancel')}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Link to="/signup" className="px-8 py-3 bg-green-600 text-white font-bold text-sm uppercase tracking-wide hover:bg-green-500 transition-all flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(34,197,94,0.2)] hover:shadow-[0_12px_30px_rgba(34,197,94,0.4)]">
                            {t('pricing_page.hero.cta')}
                            <ChevronRight className="w-4 h-4" />
                        </Link>
                        <button onClick={() => document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' })} className="px-8 py-3 bg-white/5 border border-white/10 text-white font-bold text-sm uppercase tracking-wide hover:bg-white/10 transition-colors">
                            {t('pricing_page.hero.estimate')}
                        </button>
                    </div>
                </div>

                {/* Rates Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-24">
                    {products.map((product) => (
                        <div key={product.id} className="bg-[#0f0f12] border border-white/5 p-6 rounded-xl flex flex-col items-center text-center group hover:border-white/20 hover:bg-white/5 transition-all duration-300 relative overflow-hidden">
                            <div className={`absolute inset-0 opacity-0 group-hover:opacity-10 bg-gradient-to-b from-${product.accent}-500/20 to-transparent transition-opacity`} />

                            <div className={`mb-4 p-3 rounded-lg bg-${product.accent}-500/10 text-${product.accent}-400 group-hover:scale-110 transition-transform relative z-10`}>
                                {product.icon}
                            </div>
                            <div className="font-bold text-white mb-1 relative z-10">{product.label}</div>
                            <div className="text-xl font-mono font-black text-white mb-1 relative z-10">{product.price}</div>
                            <div className="text-xs text-gray-500 relative z-10">{product.unit}</div>
                        </div>
                    ))}
                </div>

                {/* Cost Calculator */}
                <div id="calculator" className="max-w-5xl mx-auto mb-32">
                    <div className="bg-[#0a0a0f] border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative">

                        {/* Header */}
                        <div className="p-8 border-b border-white/10 flex flex-col md:flex-row justify-between items-center gap-4 bg-white/5 relative z-10">
                            <div>
                                <h3 className="text-2xl font-black uppercase text-white mb-2 tracking-tight">{t('pricing_page.calculator.title')}</h3>
                                <p className="text-gray-400 text-sm">{t('pricing_page.calculator.subtitle')}</p>
                            </div>
                            <div className="text-right">
                                <div className="text-5xl font-black text-green-400 font-mono tracking-tighter">{calculateTotal()} €<span className="text-lg text-gray-500 font-normal ml-2">{t('pricing_page.calculator.per_month')}</span></div>
                                <div className="text-xs text-gray-500 mt-2 flex items-center justify-end gap-1.5 uppercase tracking-wider font-medium">
                                    <Globe className="w-3 h-3" />
                                    {t('pricing_page.calculator.disclaimer')}
                                </div>
                            </div>
                        </div>

                        <div className="p-8 grid lg:grid-cols-3 gap-12 relative z-10">
                            {/* Sliders */}
                            <div className="lg:col-span-2 space-y-8">
                                <CalculatorRow
                                    label={t('pricing_page.rates.maps', 'Google Maps fiches')}
                                    api="maps/search()"
                                    icon={<MapPin className="w-5 h-5 text-amber-500" />}
                                    value={volumes.maps}
                                    price={prices.maps}
                                    unit="fiche"
                                    onChange={(v: number) => handleVolumeChange('maps', v)}
                                    max={2000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.route', 'Smart Router')}
                                    api="route/classify()"
                                    icon={<GitBranch className="w-5 h-5 text-violet-400" />}
                                    value={volumes.route}
                                    price={prices.route}
                                    unit="call"
                                    onChange={(v: number) => handleVolumeChange('route', v)}
                                    max={100000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.answer')}
                                    api="answer()"
                                    icon={<Terminal className="w-5 h-5 text-purple-400" />}
                                    value={volumes.answer}
                                    price={prices.answer}
                                    unit={t('pricing_page.rates.units.request')}
                                    onChange={(v: number) => handleVolumeChange('answer', v)}
                                    max={10000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.search')}
                                    api="search_web()"
                                    icon={<Search className="w-5 h-5 text-blue-400" />}
                                    value={volumes.search}
                                    price={prices.search}
                                    unit={t('pricing_page.rates.units.page')}
                                    onChange={(v: number) => handleVolumeChange('search', v)}
                                    max={50000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.scrape')}
                                    api="scrape()"
                                    icon={<Zap className="w-5 h-5 text-green-400" />}
                                    value={volumes.scrape}
                                    price={prices.scrape}
                                    unit={t('pricing_page.rates.units.page')}
                                    onChange={(v: number) => handleVolumeChange('scrape', v)}
                                    max={20000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.crawler')}
                                    api="crawl_stream()"
                                    icon={<Globe className="w-5 h-5 text-orange-400" />}
                                    value={volumes.crawler}
                                    price={prices.crawler}
                                    unit={t('pricing_page.rates.units.page')}
                                    onChange={(v: number) => handleVolumeChange('crawler', v)}
                                    max={10000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.map')}
                                    api="map()"
                                    icon={<Map className="w-5 h-5 text-cyan-400" />}
                                    value={volumes.map}
                                    price={prices.map}
                                    unit={t('pricing_page.rates.units.site')}
                                    onChange={(v: number) => handleVolumeChange('map', v)}
                                    max={500}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.youtube')}
                                    api="youtube()"
                                    icon={<Youtube className="w-5 h-5 text-red-500" />}
                                    value={volumes.youtube}
                                    price={0.0015} // Halved from 0.003
                                    unit={t('pricing_page.rates.units.request')}
                                    onChange={(v: number) => handleVolumeChange('youtube', v)}
                                    max={2000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.documents', 'Documents')}
                                    api="documents/parse()"
                                    icon={<FileText className="w-5 h-5 text-emerald-500" />}
                                    value={volumes.documents}
                                    price={prices.documents}
                                    unit="page"
                                    onChange={(v: number) => handleVolumeChange('documents', v)}
                                    max={5000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.translate', 'Translate')}
                                    api="translate()"
                                    icon={<Languages className="w-5 h-5 text-lime-500" />}
                                    value={volumes.translate}
                                    price={prices.translate}
                                    unit="1k chars"
                                    onChange={(v: number) => handleVolumeChange('translate', v)}
                                    max={5000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.rephrase', 'Write / Rephrase')}
                                    api="rephrase()"
                                    icon={<PenLine className="w-5 h-5 text-amber-500" />}
                                    value={volumes.rephrase}
                                    price={prices.rephrase}
                                    unit="1k chars"
                                    onChange={(v: number) => handleVolumeChange('rephrase', v)}
                                    max={5000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.embed', 'Embeddings')}
                                    api="embed()"
                                    icon={<Layers className="w-5 h-5 text-indigo-400" />}
                                    value={volumes.embed}
                                    price={prices.embed}
                                    unit={t('pricing_page.rates.units.ktokens', '1k tokens')}
                                    onChange={(v: number) => handleVolumeChange('embed', v)}
                                    max={10000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.brand', 'Brand Identity')}
                                    api="brand()"
                                    icon={<Palette className="w-5 h-5 text-pink-400" />}
                                    value={volumes.brand}
                                    price={prices.brand}
                                    unit={t('pricing_page.rates.units.call', 'appel')}
                                    onChange={(v: number) => handleVolumeChange('brand', v)}
                                    max={1000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.diff', 'Diff')}
                                    api="diff()"
                                    icon={<GitCompare className="w-5 h-5 text-rose-500" />}
                                    value={volumes.diff}
                                    price={prices.diff}
                                    unit={t('pricing_page.rates.units.diff', 'diff')}
                                    onChange={(v: number) => handleVolumeChange('diff', v)}
                                    max={500}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.batch', 'Batch')}
                                    api="batch()"
                                    icon={<Sparkles className="w-5 h-5 text-yellow-500" />}
                                    value={volumes.batch}
                                    price={prices.batch}
                                    unit={t('pricing_page.rates.units.url', 'URL')}
                                    onChange={(v: number) => handleVolumeChange('batch', v)}
                                    max={10000}
                                />
                                <CalculatorRow
                                    label={t('pricing_page.rates.monitor', 'Monitor')}
                                    api="monitor()"
                                    icon={<Activity className="w-5 h-5 text-sky-400" />}
                                    value={volumes.monitor}
                                    price={prices.monitor}
                                    unit={t('pricing_page.rates.units.tick', 'tick')}
                                    onChange={(v: number) => handleVolumeChange('monitor', v)}
                                    max={10000}
                                />
                            </div>

                            {/* Sidebar / Options */}
                            <div className="lg:border-l border-white/10 lg:pl-12 flex flex-col justify-center">
                                <div className="flex flex-col gap-4">
                                    <button
                                        onClick={resetCalculator}
                                        className="flex items-center justify-center gap-2 text-xs font-mono text-gray-500 hover:text-white transition-colors uppercase tracking-wider mb-2"
                                    >
                                        <RefreshCw className="w-3 h-3" />
                                        {t('pricing_page.calculator.reset')}
                                    </button>
                                    <Link to="/signup" className="w-full py-4 bg-green-500 hover:bg-green-400 text-black font-black text-center uppercase tracking-wide rounded-lg transition-all shadow-[0_0_20px_rgba(34,197,94,0.3)] hover:shadow-[0_0_30px_rgba(34,197,94,0.5)] transform hover:-translate-y-1">
                                        {t('pricing_page.calculator.start_cta')}
                                    </Link>
                                    <div className="text-center text-[10px] text-gray-600 font-mono mt-2">
                                        {t('pricing_page.hero.benefits.no_card')}
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

            </div>

            {/* Endpoint Pricing Table */}
            <div className="max-w-6xl mx-auto mb-32 relative">

                <div className="text-center mb-16 relative z-10">
                    <h2 className="text-3xl md:text-4xl font-black uppercase text-white mb-4 tracking-tight">{t('pricing_endpoints.title')}</h2>
                    <p className="text-gray-400 max-w-2xl mx-auto text-lg">{t('pricing_endpoints.description')}</p>
                </div>

                <div className="bg-[#0a0a0f]/80 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative z-10">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/10 bg-white/5">
                                <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('pricing_endpoints.columns.endpoint')}</th>
                                <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('pricing_endpoints.columns.unit')}</th>
                                <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('pricing_endpoints.columns.price')}</th>
                                <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('pricing_endpoints.columns.latency')}</th>
                                <th className="p-6 text-xs font-bold text-gray-400 uppercase tracking-wider">{t('pricing_endpoints.columns.included')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {[
                                { key: 'maps', api: 'maps/search()', icon: <MapPin className="w-4 h-4 text-amber-500" /> },
                                { key: 'mcp', api: 'mcp', icon: <Plug className="w-4 h-4 text-pink-500" /> },
                                { key: 'route', api: 'route/classify()', icon: <GitBranch className="w-4 h-4 text-violet-400" /> },
                                { key: 'answer', api: 'answer()', icon: <Terminal className="w-4 h-4 text-purple-400" /> },
                                { key: 'search', api: 'search_web()', icon: <Search className="w-4 h-4 text-blue-400" /> },
                                { key: 'scrape', api: 'scrape()', icon: <Zap className="w-4 h-4 text-green-400" /> },
                                { key: 'crawler', api: 'crawl_stream()', icon: <Globe className="w-4 h-4 text-orange-400" /> },
                                { key: 'map', api: 'map()', icon: <Map className="w-4 h-4 text-cyan-400" /> },
                                { key: 'youtube', api: 'youtube()', icon: <Youtube className="w-4 h-4 text-red-500" /> },
                                { key: 'documents', api: 'documents/parse()', icon: <FileText className="w-4 h-4 text-emerald-500" /> },
                                { key: 'translate', api: 'translate()', icon: <Languages className="w-4 h-4 text-lime-500" /> },
                                { key: 'rephrase', api: 'rephrase()', icon: <PenLine className="w-4 h-4 text-amber-500" /> },
                                { key: 'embed', api: 'embed()', icon: <Layers className="w-4 h-4 text-indigo-400" /> },
                                { key: 'brand', api: 'brand()', icon: <Palette className="w-4 h-4 text-pink-400" /> },
                                { key: 'diff', api: 'diff()', icon: <GitCompare className="w-4 h-4 text-rose-500" /> },
                                { key: 'batch', api: 'batch()', icon: <Sparkles className="w-4 h-4 text-yellow-500" /> },
                                { key: 'monitor', api: 'monitor/*', icon: <Activity className="w-4 h-4 text-sky-400" /> },
                            ].map((row) => (
                                <tr key={row.key} className="hover:bg-white/[0.02] transition-colors group">
                                    <td className="p-6 flex items-center gap-4">
                                        <div className="p-2.5 rounded-lg bg-white/5 group-hover:bg-white/10 transition-colors">{row.icon}</div>
                                        <div>
                                            <div className="font-bold text-white text-base">{t(`pricing_endpoints.rows.${row.key}.name`)}</div>
                                            <div className="text-xs font-mono text-gray-500">{row.api}</div>
                                        </div>
                                    </td>
                                    <td className="p-6 text-sm text-gray-400">{t(`pricing_endpoints.rows.${row.key}.unit`)}</td>
                                    <td className="p-6 font-mono text-green-400 font-bold">{t(`pricing_endpoints.rows.${row.key}.price`)}</td>
                                    <td className="p-6 text-sm text-gray-400 font-mono text-xs">{t(`pricing_endpoints.rows.${row.key}.latency`)}</td>
                                    <td className="p-6 text-sm text-gray-400">{t(`pricing_endpoints.rows.${row.key}.included`)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="mt-6 text-center text-xs text-gray-500 max-w-2xl mx-auto leading-relaxed border border-white/5 bg-white/[0.02] p-4 rounded-lg">
                    {t('pricing_endpoints.note')}
                </p>
            </div>

            {/* FAQ Section */}
            <div className="max-w-4xl mx-auto mb-32">
                <div className="text-center mb-16">
                    <h2 className="text-3xl font-black uppercase text-white mb-4 tracking-tight">{t('pricing_faq.title')}</h2>
                    <p className="text-gray-400 text-lg">{t('pricing_faq.subtitle')}</p>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                    {['request_count', 'free_tier', 'tokens', 'billing'].map((key) => (
                        <div key={key} className="bg-[#0f0f12] border border-white/5 p-8 rounded-2xl hover:border-white/10 transition-colors hover:shadow-xl hover:shadow-black/50">
                            <h3 className="font-bold text-white mb-3 text-lg">{t(`pricing_faq.items.${key}.q`)}</h3>
                            <p className="text-sm text-gray-400 leading-relaxed">{t(`pricing_faq.items.${key}.a`)}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* Bottom CTA */}
            <div className="relative max-w-5xl mx-auto mb-10 overflow-hidden rounded-3xl bg-gradient-to-r from-gray-900 to-black border border-white/10 p-12 text-center">

                <div className="relative z-10">
                    <h2 className="text-4xl md:text-5xl font-black uppercase text-white mb-6 tracking-tight">{t('pricing_cta_bottom.title')}</h2>
                    <div className="w-16 h-1 bg-green-500 mx-auto mb-6 rounded-full" />
                    <p className="text-xl text-gray-300 mb-2 font-medium">{t('pricing_cta_bottom.subtitle')}</p>
                    <p className="text-sm text-green-400 font-mono mb-10 tracking-wide uppercase">{t('pricing_cta_bottom.desc')}</p>

                    <div className="flex flex-col sm:flex-row justify-center gap-4">
                        <Link to="/signup" className="px-10 py-4 bg-green-600 text-white font-black text-sm uppercase tracking-wider hover:bg-green-500 transition-all flex items-center justify-center gap-2 rounded-lg transform hover:-translate-y-1 shadow-lg shadow-green-900/20">
                            {t('pricing_cta_bottom.cta_key')}
                            <ChevronRight className="w-4 h-4" />
                        </Link>
                        <Link to="/docs" className="px-10 py-4 bg-transparent border border-white/20 text-white font-bold text-sm uppercase tracking-wider hover:bg-white/10 transition-colors rounded-lg">
                            {t('pricing_cta_bottom.cta_docs')}
                        </Link>
                    </div>
                </div>
            </div>

        </div>
    );
}

function CalculatorRow({ label, api, icon, value, price, unit, onChange, max }: any) {
    const cost = (value * price).toFixed(4);

    return (
        <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="w-full sm:w-48 flex items-center gap-3">
                <div className="p-2 bg-white/5 rounded-lg text-gray-300">{icon}</div>
                <div>
                    <div className="font-bold text-white text-sm">{label}</div>
                    <div className="text-[10px] font-mono text-gray-500">{api}</div>
                </div>
            </div>

            <div className="flex-1 w-full flex flex-col gap-2">
                <input
                    type="range"
                    min="0"
                    max={max}
                    step={max / 100}
                    value={value}
                    onChange={(e) => onChange(parseInt(e.target.value))}
                    className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-green-500"
                />
                <div className="flex justify-between text-xs font-mono text-gray-500">
                    <span>{value} {unit}</span>
                </div>
            </div>

            <div className="w-full sm:w-24 text-right">
                <div className="font-mono text-white text-sm">{cost.replace('.', ',')} €</div>
            </div>
        </div>
    )
}
