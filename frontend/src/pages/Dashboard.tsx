import { useState, useEffect, lazy, Suspense } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Sidebar } from '../components/dashboard/Sidebar';
import { ApiKeys } from '../components/dashboard/ApiKeys';
import { Byok } from '../components/dashboard/Byok';
import { Connectors } from '../components/dashboard/Connectors';
// Tools
import { SearchTool } from '../components/dashboard/tools/SearchTool';
import { ScrapeTool } from '../components/dashboard/tools/ScrapeTool';
import { CrawlTool } from '../components/dashboard/tools/CrawlTool';
import { MapTool } from '../components/dashboard/tools/MapTool';
import { AnswerTool } from '../components/dashboard/tools/AnswerTool';
import { TranscriptTool } from '../components/dashboard/tools/TranscriptTool';
import { DocumentsTool } from '../components/dashboard/tools/DocumentsTool';
import { TranslateTool } from '../components/dashboard/tools/TranslateTool';
import { RephraseTool } from '../components/dashboard/tools/RephraseTool';
import { EmbedTool } from '../components/dashboard/tools/EmbedTool';
import { BrandTool } from '../components/dashboard/tools/BrandTool';
import { DiffTool } from '../components/dashboard/tools/DiffTool';
import { BatchTool } from '../components/dashboard/tools/BatchTool';
import { RouteTool } from '../components/dashboard/tools/RouteTool';
import { MonitorTool } from '../components/dashboard/tools/MonitorTool';

import { Billing } from '../components/dashboard/Billing';
import { Settings } from '../components/dashboard/Settings';
import { Admin } from '../components/dashboard/Admin';
import { Usage } from '../components/dashboard/Usage';
import { UsageTool } from '../components/dashboard/UsageTool';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';

// MapsTool est lourd (Leaflet, polling jobs) — lazy-loaded pour ne pas alourdir
// le bundle dashboard quand l'utilisateur ne l'ouvre pas.
const MapsTool = lazy(() => import('../components/dashboard/tools/MapsTool').then(m => ({ default: m.MapsTool })));

function PlaygroundFallback() {
    return (
        <div className="flex items-center justify-center h-full text-gray-500">
            <span className="ra-mono text-xs">loading tool...</span>
        </div>
    );
}

const SIDEBAR_KEY = 'ra_sidebar_open';

export function Dashboard() {
    const [activeTab, setActiveTab] = useState('api-keys');
    const [searchParams] = useSearchParams();
    const [model, setModel] = useState<{ loaded: boolean } | null>(null);
    const [clock, setClock] = useState(() => new Date());
    // Sidebar : ouverte par défaut, persistée en localStorage.
    const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
        const stored = localStorage.getItem(SIDEBAR_KEY);
        return stored === null ? true : stored === '1';
    });

    useEffect(() => {
        localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '1' : '0');
    }, [sidebarOpen]);

    useEffect(() => {
        if (searchParams.get('billing')) {
            setActiveTab('billing');
        }
    }, [searchParams]);

    useEffect(() => {
        api.getModelInfo().then(setModel).catch(() => setModel({ loaded: false }));
        const id = setInterval(() => setClock(new Date()), 1000);
        return () => clearInterval(id);
    }, []);

    const hhmm = clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const yyyymmdd = clock.toISOString().slice(0, 10);

    return (
        <div className="ra-terminal flex flex-col h-screen overflow-hidden">
            {/* Status bar (tmux-style) */}
            <header
                className="ra-statusbar flex-shrink-0"
                style={{ background: 'var(--ra-bg-2)' }}
            >
                <div className="ra-statusbar-cell">
                    <button
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                        className="ra-fg-2 hover:ra-fg-0 transition-colors flex items-center"
                        title={sidebarOpen ? 'Fermer le panneau' : 'Ouvrir le panneau'}
                        aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
                    >
                        {sidebarOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
                    </button>
                    <span className="ra-accent">●</span>
                    <span className="font-bold">RootAccess</span>
                    <span className="ra-fg-3">/</span>
                    <span className="ra-fg-1">{activeTab.replace('tool-', '')}</span>
                </div>
                <div className="ra-statusbar-cell">
                    <span className="ra-fg-3">llm:</span>
                    {model === null ? (
                        <span className="ra-fg-2">…</span>
                    ) : model.loaded ? (
                        <span className="ra-accent">online</span>
                    ) : (
                        <span className="ra-warn">offline</span>
                    )}
                </div>
                <div className="flex-1" />
                <div className="ra-statusbar-cell">
                    <span className="ra-fg-3">{yyyymmdd}</span>
                    <span className="ra-fg-0">{hhmm}</span>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar — collapse via PanelLeftClose dans la status bar.
                    Animation width pour ne pas casser le layout. */}
                <div
                    className={`flex-shrink-0 overflow-hidden transition-[width] duration-200 ease-out ${sidebarOpen ? 'w-64' : 'w-0'}`}
                >
                    <Sidebar
                        activeTab={activeTab}
                        setActiveTab={setActiveTab}
                        onClose={() => setSidebarOpen(false)}
                    />
                </div>

                {/* Main — full-width + full-height (display:flex pour que les
                    enfants `h-full` / `flex:1` puissent réellement s'étendre). */}
                <main
                    className="flex-1 overflow-auto"
                    style={{
                        background: 'var(--ra-bg-0)',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    <div
                        style={{
                            padding: '20px 24px',
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            minHeight: 'min-content',
                        }}
                    >
                        {renderContent(activeTab)}
                    </div>
                </main>
            </div>
        </div>
    );
}

function renderContent(tab: string) {
    switch (tab) {
        case 'api-keys': return <ApiKeys />;
        case 'byok': return <Byok />;
        case 'connectors': return <Connectors />;
        case 'tool-search': return <SearchTool />;
        case 'tool-scrape': return <ScrapeTool />;
        case 'tool-crawl': return <CrawlTool />;
        case 'tool-map': return <MapTool />;
        case 'tool-answer': return <AnswerTool />;
        case 'tool-transcript': return <TranscriptTool />;
        case 'tool-documents': return <DocumentsTool />;
        case 'tool-translate': return <TranslateTool />;
        case 'tool-rephrase': return <RephraseTool />;
        case 'tool-embed': return <EmbedTool />;
        case 'tool-brand': return <BrandTool />;
        case 'tool-diff': return <DiffTool />;
        case 'tool-batch': return <BatchTool />;
        case 'tool-route': return <RouteTool />;
        case 'tool-monitor': return <MonitorTool />;
        case 'tool-maps': return (
            <Suspense fallback={<PlaygroundFallback />}>
                <MapsTool />
            </Suspense>
        );
        case 'billing': return <Billing />;
        case 'usage': return <Usage />;
        case 'usage-tools': return <UsageTool />;
        case 'settings': return <Settings />;
        case 'admin': return <Admin />;
        default: return <ApiKeys />;
    }
}
