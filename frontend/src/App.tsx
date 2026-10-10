
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { Toaster } from 'react-hot-toast';
import ScrollToTop from './components/utils/ScrollToTop';
import { PublicLayout } from './components/layout/PublicLayout';
import { LandingPage } from './pages/Landing';
import { Login } from './pages/Login';
import { Signup } from './pages/Signup';
import { useAuth } from './hooks/useAuth';
import { UserPreferencesProvider } from './contexts/UserPreferencesContext';

// Code-splitting : chaque route lourde devient un chunk séparé. Le bundle
// initial garde uniquement le Landing + Auth pour un TTI minimal. Les autres
// pages sont fetchées à la demande lors de la navigation.
const Dashboard         = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const WebSearchPage     = lazy(() => import('./pages/products/WebSearch').then(m => ({ default: m.WebSearchPage })));
const ScraperPage       = lazy(() => import('./pages/products/Scraper').then(m => ({ default: m.ScraperPage })));
const AnswerPage        = lazy(() => import('./pages/products/Answer').then(m => ({ default: m.AnswerPage })));
const CrawlerPage       = lazy(() => import('./pages/products/Crawler').then(m => ({ default: m.CrawlerPage })));
const MapPage           = lazy(() => import('./pages/products/Map').then(m => ({ default: m.MapPage })));
const WriteRephrasePage = lazy(() => import('./pages/products/WriteRephrase').then(m => ({ default: m.WriteRephrasePage })));
const MapsPage          = lazy(() => import('./pages/products/Maps').then(m => ({ default: m.MapsPage })));
const DocumentsPage     = lazy(() => import('./pages/products/Documents').then(m => ({ default: m.DocumentsPage })));
const RoutePage         = lazy(() => import('./pages/products/Route').then(m => ({ default: m.RoutePage })));
const MCPPage           = lazy(() => import('./pages/products/MCP').then(m => ({ default: m.MCPPage })));
const TranslatePage     = lazy(() => import('./pages/products/Translate').then(m => ({ default: m.TranslatePage })));
const EmbedPage         = lazy(() => import('./pages/products/Embed').then(m => ({ default: m.EmbedPage })));
const BrandPage         = lazy(() => import('./pages/products/Brand').then(m => ({ default: m.BrandPage })));
const DiffPage          = lazy(() => import('./pages/products/Diff').then(m => ({ default: m.DiffPage })));
const BatchPage         = lazy(() => import('./pages/products/Batch').then(m => ({ default: m.BatchPage })));
const MonitorPage       = lazy(() => import('./pages/products/Monitor').then(m => ({ default: m.MonitorPage })));
const TranscriptPage    = lazy(() => import('./pages/products/Transcript').then(m => ({ default: m.TranscriptPage })));
const ConnectorsPage   = lazy(() => import('./pages/products/Connectors').then(m => ({ default: m.ConnectorsPage })));
const CorpusPage       = lazy(() => import('./pages/products/Corpus').then(m => ({ default: m.CorpusPage })));
const SEOTeamsPage      = lazy(() => import('./pages/use-cases/SEOTeams').then(m => ({ default: m.SEOTeamsPage })));
const CompetitorIntelligencePage = lazy(() => import('./pages/use-cases/CompetitorIntelligence').then(m => ({ default: m.CompetitorIntelligencePage })));
const NewsDigestPage    = lazy(() => import('./pages/use-cases/NewsDigest').then(m => ({ default: m.NewsDigestPage })));
const SalesResearchPage = lazy(() => import('./pages/use-cases/SalesResearch').then(m => ({ default: m.SalesResearchPage })));
const MarketMonitoringPage = lazy(() => import('./pages/use-cases/MarketMonitoring').then(m => ({ default: m.MarketMonitoringPage })));
const WebDataRAGPage    = lazy(() => import('./pages/use-cases/WebDataRAG').then(m => ({ default: m.WebDataRAGPage })));
const LocalIntelligencePage = lazy(() => import('./pages/use-cases/LocalIntelligence').then(m => ({ default: m.LocalIntelligencePage })));
const VideoIntelligencePage = lazy(() => import('./pages/use-cases/VideoIntelligence').then(m => ({ default: m.VideoIntelligencePage })));
const DocumentAIPage    = lazy(() => import('./pages/use-cases/DocumentAI').then(m => ({ default: m.DocumentAIPage })));
const AgentStackPage    = lazy(() => import('./pages/use-cases/AgentStack').then(m => ({ default: m.AgentStackPage })));
const GlobalLocalizationPage = lazy(() => import('./pages/use-cases/GlobalLocalization').then(m => ({ default: m.GlobalLocalizationPage })));
const RephraseAssistantPage = lazy(() => import('./pages/use-cases/RephraseAssistant').then(m => ({ default: m.RephraseAssistantPage })));
const PricingPage       = lazy(() => import('./pages/Pricing').then(m => ({ default: m.PricingPage })));
const CompanyPage       = lazy(() => import('./pages/Company').then(m => ({ default: m.CompanyPage })));
const DocsPage          = lazy(() => import('./pages/Docs').then(m => ({ default: m.DocsPage })));
const VsPage            = lazy(() => import('./pages/vs/VsPage'));
const BenchmarksPage    = lazy(() => import('./pages/Benchmarks'));
const StatusPage        = lazy(() => import('./pages/resources/Status').then(m => ({ default: m.StatusPage })));
const BrandAssetsPage   = lazy(() => import('./pages/resources/BrandAssets').then(m => ({ default: m.BrandAssetsPage })));
const PrivacyPage       = lazy(() => import('./pages/legal/Privacy').then(m => ({ default: m.PrivacyPage })));
const SLAPage           = lazy(() => import('./pages/legal/SLA').then(m => ({ default: m.SLAPage })));
const TermsPage         = lazy(() => import('./pages/legal/Terms').then(m => ({ default: m.TermsPage })));

function PrivateRoute({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <RouteFallback />;
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    return <>{children}</>;
}

/// Loader minimaliste pendant le fetch d'un chunk lazy.
function RouteFallback() {
    return (
        <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
        </div>
    );
}

function App() {
  return (
    <Router>
      <ScrollToTop />
      <Toaster position="top-right" toastOptions={{
        style: {
          background: '#1a1b23',
          color: '#fff',
          border: '1px solid rgba(255,255,255,0.1)'
        }
      }} />
      <div className="min-h-screen bg-[#0a0a0f] text-white font-sans antialiased flex flex-col">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Layout Public (Navbar + Footer) */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />

              {/* Public Product Pages */}
              <Route path="/product/web-search" element={<WebSearchPage />} />
              <Route path="/product/scrape" element={<ScraperPage />} />
              <Route path="/product/answer" element={<AnswerPage />} />
              <Route path="/product/crawl" element={<CrawlerPage />} />
              <Route path="/product/map" element={<MapPage />} />
              <Route path="/product/youtube" element={<Navigate to="/product/transcript" replace />} />
              <Route path="/product/maps" element={<MapsPage />} />
              <Route path="/product/documents" element={<DocumentsPage />} />
              <Route path="/product/route" element={<RoutePage />} />
              <Route path="/product/mcp" element={<MCPPage />} />
              <Route path="/product/translate" element={<TranslatePage />} />
              <Route path="/product/write" element={<WriteRephrasePage />} />
              <Route path="/product/embed" element={<EmbedPage />} />
              <Route path="/product/brand" element={<BrandPage />} />
              <Route path="/product/diff" element={<DiffPage />} />
              <Route path="/product/batch" element={<BatchPage />} />
              <Route path="/product/monitor" element={<MonitorPage />} />
              <Route path="/product/transcript" element={<TranscriptPage />} />
              <Route path="/product/connectors" element={<ConnectorsPage />} />
              <Route path="/product/corpus" element={<CorpusPage />} />

              <Route path="/use-cases/seo-teams" element={<SEOTeamsPage />} />
              <Route path="/use-cases/competitor-intelligence" element={<CompetitorIntelligencePage />} />
              <Route path="/use-cases/news-digest" element={<NewsDigestPage />} />
              <Route path="/use-cases/sales-research" element={<SalesResearchPage />} />
              <Route path="/use-cases/market-monitoring" element={<MarketMonitoringPage />} />
              <Route path="/use-cases/web-data-rag" element={<WebDataRAGPage />} />
              <Route path="/use-cases/local-intelligence" element={<LocalIntelligencePage />} />
              <Route path="/use-cases/video-intelligence" element={<VideoIntelligencePage />} />
              <Route path="/use-cases/document-ai" element={<DocumentAIPage />} />
              <Route path="/use-cases/agent-stack" element={<AgentStackPage />} />
              <Route path="/use-cases/global-localization" element={<GlobalLocalizationPage />} />
              <Route path="/use-cases/rephrase-assistant" element={<RephraseAssistantPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/company" element={<CompanyPage />} />
              <Route path="/docs/*" element={<DocsPage />} />

              {/* Comparison pages */}
              <Route path="/vs/:slug" element={<VsPage />} />

              {/* Benchmarks */}
              <Route path="/benchmarks" element={<BenchmarksPage />} />

              {/* Resources & Legal */}
              <Route path="/status" element={<StatusPage />} />
              <Route path="/assets" element={<BrandAssetsPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/sla" element={<SLAPage />} />
            </Route>

            {/* Protected Dashboard Route (Sans Navbar/Footer Publics) */}
            <Route path="/dashboard" element={
              <PrivateRoute>
                <UserPreferencesProvider>
                  <Dashboard />
                </UserPreferencesProvider>
              </PrivateRoute>
            } />

          </Routes>
        </Suspense>
      </div>
    </Router>
  );
}

export default App;
