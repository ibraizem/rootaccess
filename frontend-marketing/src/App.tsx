import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { CapabilitiesGrid } from './components/CapabilitiesGrid';
import { PricingCalculator } from './components/PricingCalculator';
import { PricingTable } from './components/PricingTable';
import { FaqAccordion } from './components/FaqAccordion';
import { Footer } from './components/Footer';
import { AuthGuard } from './components/AuthGuard';
import { SignupPage } from './pages/Signup';
import { SigninPage } from './pages/Signin';
import { PlaygroundPage } from './pages/Playground';
import { DashboardPage } from './pages/Dashboard';
import { AdminPage } from './pages/Admin';

function LandingPage() {
  return (
    <main>
      <Hero />
      <div className="max-w-7xl mx-auto px-4 sm:px-6"><div className="border-t border-[#27272a]" /></div>
      <CapabilitiesGrid />
      <div className="max-w-7xl mx-auto px-4 sm:px-6"><div className="border-t border-[#27272a]" /></div>
      <PricingCalculator />
      <div className="max-w-7xl mx-auto px-4 sm:px-6"><div className="border-t border-[#27272a]" /></div>
      <PricingTable />
      <div className="max-w-7xl mx-auto px-4 sm:px-6"><div className="border-t border-[#27272a]" /></div>
      <FaqAccordion />
      <section className="py-20 px-4 sm:px-6 text-center">
        <div className="max-w-2xl mx-auto">
          <span className="font-mono text-xs text-[#22c55e] mb-4 block">// start --free</span>
          <h2 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#fafafa] mb-4">
            Ship your first agent<br /><span className="text-[#22c55e]">in 60 seconds.</span>
          </h2>
          <p className="text-[#a1a1aa] mb-8">€2 free credit. No card required. 18 paid + 2 free APIs.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <a href="/signup" className="px-6 py-3 font-mono text-sm font-semibold bg-[#22c55e] text-[#000] rounded-full hover:bg-[#16a34a] transition-colors no-underline">
              &gt; start --free 2€
            </a>
            <a href="https://docs.rootaccess.dev" className="px-6 py-3 font-mono text-sm font-medium bg-[#18181b] border border-[#27272a] text-[#a1a1aa] rounded-full hover:text-[#fafafa] hover:border-[#3f3f46] transition-colors no-underline">
              $ man rootaccess
            </a>
          </div>
          <div className="mt-6 font-mono text-xs text-[#71717a]">// no card · cancel anytime · pay-as-you-go</div>
        </div>
      </section>
    </main>
  );
}

function AppLayout() {
  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] font-sans antialiased">
      <Header />

      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/signin" element={<SigninPage />} />
        <Route path="/playground" element={<PlaygroundPage />} />
        <Route path="/dashboard" element={
          <AuthGuard type="dashboard">
            <DashboardPage />
          </AuthGuard>
        } />
        <Route path="/admin" element={
          <AuthGuard type="admin">
            <AdminPage />
          </AuthGuard>
        } />
      </Routes>

      <Footer />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}

export default App;
