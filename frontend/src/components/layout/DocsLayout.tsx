import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    Book, Zap, Lock, BarChart3, Terminal, Search, Code, Globe,
    Map, Youtube, FileText, Bot, Database, Menu, X, Cpu,
    MapPin, GitBranch, Plug, Languages, PenLine, KeyRound, Boxes, Package,
    Mic, Sparkles, Palette, GitCompare, Layers, Bell,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface DocsLayoutProps {
    children: React.ReactNode;
}

type TocItem = { id: string; text: string; level: number };
export const TocContext = React.createContext<{
    items: TocItem[];
    setItems: (items: TocItem[]) => void;
    activeId: string;
}>({ items: [], setItems: () => { }, activeId: '' });

export const DocsLayout: React.FC<DocsLayoutProps> = ({ children }) => {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [tocItems, setTocItems] = useState<TocItem[]>([]);
    const [activeId, setActiveId] = useState<string>('');
    const location = useLocation();
    const { t } = useTranslation();

    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        setActiveId(entry.target.id);
                    }
                });
            },
            { rootMargin: '0px 0px -80% 0px' }
        );
        const headings = document.querySelectorAll('h2, h3');
        headings.forEach((h) => observer.observe(h));
        return () => headings.forEach((h) => observer.unobserve(h));
    }, [tocItems, location.pathname]);

    const menuItems = [
        {
            category: t('docs.sidebar.get_started', 'Get Started'),
            items: [
                { label: t('docs.sidebar.introduction', 'Introduction'), path: '/docs', icon: <Book className="w-4 h-4" /> },
                { label: t('docs.sidebar.quick_start', 'Quick Start'), path: '/docs/quick-start', icon: <Zap className="w-4 h-4" /> },
                { label: t('docs.sidebar.authentication', 'Authentication'), path: '/docs/authentication', icon: <Lock className="w-4 h-4" /> },
                { label: t('docs.sidebar.rate_limits', 'Rate Limits'), path: '/docs/rate-limits', icon: <BarChart3 className="w-4 h-4" /> },
            ],
        },
        {
            category: t('docs.sidebar.core_apis', 'Core APIs'),
            items: [
                { label: t('docs.sidebar.answer_api', 'Answer API'), path: '/docs/answer', icon: <Terminal className="w-4 h-4" /> },
                { label: t('docs.sidebar.web_search', 'Web Search'), path: '/docs/search', icon: <Search className="w-4 h-4" /> },
                { label: t('docs.sidebar.scraper', 'Scraper API'), path: '/docs/scrape', icon: <Code className="w-4 h-4" /> },
                { label: t('docs.sidebar.crawl', 'Crawl API'), path: '/docs/crawl', icon: <Globe className="w-4 h-4" /> },
                { label: t('docs.sidebar.map', 'Map API'), path: '/docs/map', icon: <Map className="w-4 h-4" /> },
                { label: t('docs.sidebar.batch', 'Batch'), path: '/docs/batch', icon: <Layers className="w-4 h-4" /> },
                { label: t('docs.sidebar.youtube', 'YouTube API'), path: '/docs/youtube', icon: <Youtube className="w-4 h-4" /> },
                { label: t('docs.sidebar.transcript', 'Transcript'), path: '/docs/transcript', icon: <Mic className="w-4 h-4" /> },
                { label: t('docs.sidebar.documents', 'PDF & Docs'), path: '/docs/documents', icon: <FileText className="w-4 h-4" /> },
                { label: t('docs.sidebar.maps', 'Google Maps'), path: '/docs/maps', icon: <MapPin className="w-4 h-4" /> },
                { label: t('docs.sidebar.translate', 'Translate'), path: '/docs/translate', icon: <Languages className="w-4 h-4" /> },
                { label: t('docs.sidebar.rephrase', 'Write (Rephrase)'), path: '/docs/rephrase', icon: <PenLine className="w-4 h-4" /> },
                { label: t('docs.sidebar.embed', 'Embeddings'), path: '/docs/embed', icon: <Sparkles className="w-4 h-4" /> },
                { label: t('docs.sidebar.route', 'Smart Router'), path: '/docs/route', icon: <GitBranch className="w-4 h-4" /> },
                { label: t('docs.sidebar.brand', 'Brand'), path: '/docs/brand', icon: <Palette className="w-4 h-4" /> },
                { label: t('docs.sidebar.diff', 'Diff'), path: '/docs/diff', icon: <GitCompare className="w-4 h-4" /> },
                { label: t('docs.sidebar.monitor', 'Monitor'), path: '/docs/monitor', icon: <Bell className="w-4 h-4" /> },
                { label: t('docs.sidebar.mcp', 'MCP Server'), path: '/docs/mcp', icon: <Plug className="w-4 h-4" /> },
            ],
        },
        {
            category: t('docs.sidebar.platform', 'Platform'),
            items: [
                { label: t('docs.sidebar.models', 'Models'), path: '/docs/models', icon: <Boxes className="w-4 h-4" /> },
                { label: t('docs.sidebar.byok', 'BYOK'), path: '/docs/byok', icon: <KeyRound className="w-4 h-4" /> },
            ],
        },
        {
            category: t('docs.sidebar.sdks', 'Official SDKs'),
            items: [
                { label: t('docs.sidebar.sdks_overview', 'Overview'), path: '/docs/sdks', icon: <Package className="w-4 h-4" /> },
                { label: 'TypeScript', path: '/docs/sdks/typescript', icon: <Code className="w-4 h-4" /> },
                { label: 'Python', path: '/docs/sdks/python', icon: <Code className="w-4 h-4" /> },
                { label: 'Rust', path: '/docs/sdks/rust', icon: <Code className="w-4 h-4" /> },
                { label: 'Go', path: '/docs/sdks/go', icon: <Code className="w-4 h-4" /> },
                { label: 'Java', path: '/docs/sdks/java', icon: <Code className="w-4 h-4" /> },
                { label: '.NET / C#', path: '/docs/sdks/dotnet', icon: <Code className="w-4 h-4" /> },
                { label: 'PHP', path: '/docs/sdks/php', icon: <Code className="w-4 h-4" /> },
                { label: 'Ruby', path: '/docs/sdks/ruby', icon: <Code className="w-4 h-4" /> },
                { label: 'Elixir', path: '/docs/sdks/elixir', icon: <Code className="w-4 h-4" /> },
            ],
        },
        {
            category: t('docs.sidebar.guides', 'Guides'),
            items: [
                { label: t('docs.sidebar.building_agents', 'Building Agents'), path: '/docs/guides/agents', icon: <Bot className="w-4 h-4" /> },
                { label: t('docs.sidebar.web_rag', 'Web RAG'), path: '/docs/guides/rag', icon: <Database className="w-4 h-4" /> },
                { label: t('docs.sidebar.seo_crawl', 'SEO Crawl'), path: '/docs/guides/seo', icon: <Search className="w-4 h-4" /> },
                { label: t('docs.sidebar.youtube_rag', 'Video Intelligence'), path: '/docs/guides/youtube', icon: <Youtube className="w-4 h-4" /> },
                { label: t('docs.sidebar.zero_mind', 'Zero-Mind Pipeline'), path: '/docs/guides/zero-mind', icon: <Cpu className="w-4 h-4" /> },
            ],
        },
    ];

    const isActive = (path: string) =>
        location.pathname === path || (path === '/docs' && location.pathname === '/docs/');

    return (
        <TocContext.Provider value={{ items: tocItems, setItems: setTocItems, activeId }}>
            <div
                className="ra-mono flex flex-col"
                style={{ background: 'var(--ra-bg-0)', color: 'var(--ra-fg-0)', minHeight: 'calc(100vh - 3.5rem)' }}
            >
                <div
                    className="lg:hidden flex items-center justify-between px-4 py-3 sticky z-30"
                    style={{
                        top: '3.5rem',
                        background: 'var(--ra-bg-1)',
                        borderBottom: '1px solid var(--ra-border)',
                    }}
                >
                    <span className="ra-meta ra-fg-2">// documentation</span>
                    <button
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                        className="p-2 ra-fg-2 hover:ra-fg-0 transition-colors"
                        aria-label="Toggle sidebar"
                    >
                        {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                    </button>
                </div>

                <div className="flex flex-1 ra-container w-full" style={{ maxWidth: '90rem' }}>
                    <aside
                        className={`
                            fixed inset-y-0 left-0 z-40 w-64 px-4 pb-12 transform transition-transform duration-200 ease-in-out
                            lg:translate-x-0 lg:sticky lg:overflow-y-auto custom-scrollbar
                            ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
                        `}
                        style={{
                            top: '3.5rem',
                            height: 'calc(100vh - 3.5rem)',
                            paddingTop: '1.5rem',
                            background: 'var(--ra-bg-1)',
                            borderRight: '1px solid var(--ra-border)',
                        }}
                    >
                        <div className="space-y-7">
                            {menuItems.map((section, idx) => (
                                <div key={idx}>
                                    <h3 className="ra-meta ra-fg-3 mb-3 px-2">
                                        // {section.category.toLowerCase()}
                                    </h3>
                                    <div className="space-y-0.5">
                                        {section.items.map((item) => {
                                            const active = isActive(item.path);
                                            return (
                                                <Link
                                                    key={item.path}
                                                    to={item.path}
                                                    onClick={() => setIsSidebarOpen(false)}
                                                    className={`flex items-center gap-2.5 px-2 py-1.5 ra-body transition-colors ${active ? 'ra-fg-0' : 'ra-fg-2 hover:ra-fg-0'}`}
                                                    style={
                                                        active
                                                            ? {
                                                                background: 'var(--ra-bg-2)',
                                                                borderLeft: '2px solid var(--ra-accent)',
                                                                paddingLeft: '0.375rem',
                                                            }
                                                            : { borderLeft: '2px solid transparent', paddingLeft: '0.375rem' }
                                                    }
                                                >
                                                    <span className={active ? 'ra-acc' : 'ra-fg-3'}>{item.icon}</span>
                                                    <span className="truncate">{item.label}</span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </aside>

                    <main className="flex-1 w-full min-w-0 px-4 sm:px-8 py-10 lg:py-14 overflow-x-hidden" style={{ maxWidth: '52rem' }}>
                        <div className="ra-meta ra-fg-3 mb-6">
                            <span className="ra-acc">$</span> man rootaccess({location.pathname.replace('/docs/', '').replace('/docs', '8') || '8'})
                        </div>
                        <div className="ra-docs-prose">
                            {children}
                        </div>
                        <div
                            className="mt-16 pt-6 flex justify-between items-center ra-meta ra-fg-3"
                            style={{ borderTop: '1px solid var(--ra-border)' }}
                        >
                            <span>// last_updated · just_now</span>
                            <a href="#" className="ra-fg-2 hover:ra-fg-0 transition-colors">
                                edit_on_github →
                            </a>
                        </div>
                    </main>

                    <aside
                        className="hidden xl:block w-60 sticky overflow-y-auto pl-8 pr-4"
                        style={{
                            top: '3.5rem',
                            height: 'calc(100vh - 3.5rem)',
                            paddingTop: '3.5rem',
                            paddingBottom: '2rem',
                        }}
                    >
                        <h4 className="ra-meta ra-fg-3 mb-3">
                            // {t('docs.toc.on_this_page', 'On this page').toLowerCase()}
                        </h4>
                        <div className="space-y-0.5" style={{ borderLeft: '1px solid var(--ra-border)' }}>
                            {tocItems.length === 0 && (
                                <span className="pl-3 ra-tiny ra-fg-3 italic">— no headings —</span>
                            )}
                            {tocItems.map((item: TocItem) => {
                                const active = activeId === item.id;
                                return (
                                    <a
                                        key={item.id}
                                        href={`#${item.id}`}
                                        className={`block ra-body py-1 transition-colors ${active ? 'ra-fg-0' : 'ra-fg-3 hover:ra-fg-1'} ${item.level === 3 ? 'pl-8' : 'pl-3'}`}
                                        style={
                                            active
                                                ? { borderLeft: '2px solid var(--ra-accent)', marginLeft: '-1px' }
                                                : { borderLeft: '2px solid transparent', marginLeft: '-1px' }
                                        }
                                        onClick={(e: React.MouseEvent) => {
                                            e.preventDefault();
                                            document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' });
                                        }}
                                    >
                                        {item.text}
                                    </a>
                                );
                            })}
                        </div>
                    </aside>
                </div>

                {isSidebarOpen && (
                    <div
                        className="fixed inset-0 z-30 lg:hidden"
                        style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}
                        onClick={() => setIsSidebarOpen(false)}
                    />
                )}
            </div>
        </TocContext.Provider>
    );
};
