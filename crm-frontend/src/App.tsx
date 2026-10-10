import React from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
// Anciennes pages auth Artilink → remplacées par les pages portées depuis devlinkscrm
// import { Signin } from './pages/auth/Signin'; // (drop)
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';
import Verify from './pages/auth/Verify';
import AuthSuccess from './pages/auth/Success';
import { Dashboard } from './pages/Dashboard';
import { Leads } from './pages/Leads';
import { Orders } from './pages/Orders';
import { Team } from './pages/Team';
import { Settings } from './pages/Settings';
import { Profile } from './pages/Profile';
import { Templates } from './pages/Templates';
import { Tasks } from './pages/Tasks';
import { ExecutionConsole } from './pages/ExecutionConsole';
import { DossiersResultats } from './pages/DossiersResultats';
import { DossierDetails } from './pages/DossierDetails';
import { Billing } from './pages/Billing';
import { AppointmentsPage } from './pages/Appointments';
import { VideoMeeting } from './pages/VideoMeeting';
import { InvitationPage } from './pages/Invitation';
import { PartnerPage } from './pages/PartnerPage';
import BlueprintBuilder from './pages/BlueprintBuilder';
import Blueprints from './pages/Blueprints';
import { Communications } from './pages/Communications';
import { SaasBilling } from './pages/SaasBilling';
import { Subcontracting } from './pages/Subcontracting';
import { ProductionWizardPage } from './pages/ProductionWizardPage';
import { Teams } from './pages/Teams';
// Allax Lead
import { Prospection } from './pages/lead/Prospection';
import { History as LeadHistory } from './pages/lead/History';
import { Connectors } from './pages/lead/Connectors';

// Allax shared
import { Usage as AllaxUsage } from './pages/allax/Usage';
import { ApiKeys as AllaxApiKeys } from './pages/allax/ApiKeys';
import { BillingPlans as AllaxBillingPlans } from './pages/allax/BillingPlans';
// Allax Social Media
import { SocialDashboard } from './pages/social/SocialDashboard';
import { SocialCalendar } from './pages/social/SocialCalendar';
import { SocialNewPost } from './pages/social/SocialNewPost';
import { SocialAnalytics } from './pages/social/SocialAnalytics';
import { SocialIntegrations } from './pages/social/SocialIntegrations';
import { SocialPlugs } from './pages/social/SocialPlugs';
import { SocialAgents } from './pages/social/SocialAgents';
import SocialMediaLibrary from './pages/social/SocialMedia';
// LP publique Allax CRM (portée depuis devlinkscrm)
import Landing from './pages/Landing';
// Pages marketing publiques (portées depuis allax_lead — pricing/products/legal)
import Pricing from './pages/Pricing';
import LeadPro from './pages/products/LeadPro';
import LeadMax from './pages/products/LeadMax';
import SocialMedia from './pages/products/SocialMedia';
import ArtisansPage from './pages/products/Artisans';
import AiAgentsPage from './pages/AiAgents';
import Terms from './pages/legal/Terms';
import Privacy from './pages/legal/Privacy';
import Mentions from './pages/legal/Mentions';
import { BuyerCatalogPage } from './pages/buyer/BuyerCatalogPage';
import { ComposeLotPage } from './pages/buyer/ComposeLotPage';
import { MyLotsPage } from './pages/buyer/MyLotsPage';
import { useAuth } from './hooks/useAuth';
import { User } from './types';

import { ThemeProvider } from './hooks/ThemeContext';
import { ToastProvider } from './components/ui/Toast';
import { ProcessProvider } from './contexts/ProcessContext';

// Remet le scroll en haut à chaque changement de page (navbar/footer → on voit
// la page depuis le hero, jamais au milieu). Les ancres internes (#...) sont
// gérées séparément (preventDefault + scrollIntoView) et ne changent pas la route.
function ScrollToTop() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const { isAuthenticated, user, loading, signOut } = useAuth();

  // Afficher un loader pendant la vérification de l'auth
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-940 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-slate-500 dark:text-slate-400">Chargement...</p>
        </div>
      </div>
    );
  }

  // Partner Scope Isolation
  if (isAuthenticated && user?.role === 'PARTNER') {
    return (
      <ThemeProvider>
        <ToastProvider>
          <HashRouter>
            <Routes>
              <Route path="/partner" element={<PartnerPage />} />
              <Route path="/signin" element={<Login />} />
              <Route path="*" element={<Navigate to="/partner" />} />
            </Routes>
          </HashRouter>
        </ToastProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <ToastProvider>
        <HashRouter>
          <ScrollToTop />
          <Routes>
            {/* Landing publique Allax CRM — visible par tous, redirige auth vers /dashboard */}
            <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" /> : <Landing />} />

            {/* Public Routes */}
            <Route path="/signin" element={!isAuthenticated ? <Login /> : <Navigate to="/dashboard" />} />
            <Route path="/signup" element={!isAuthenticated ? <Register /> : <Navigate to="/dashboard" />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/auth/success" element={<AuthSuccess />} />
            <Route path="/invitation" element={<InvitationPage />} />

            {/* Pricing + Product pages — utilisent MarketingPageShell en interne */}
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/product/lead-pro" element={<LeadPro />} />
            <Route path="/product/lead-max" element={<LeadMax />} />
            <Route path="/product/research" element={<Navigate to="/product/social-media" replace />} />
            <Route path="/product/social-media" element={<SocialMedia />} />
            <Route path="/product/artisans" element={<ArtisansPage />} />
            <Route path="/ai-agents" element={<AiAgentsPage />} />

            {/* Pages légales — utilisent MarketingPageShell via LegalLayout */}
            <Route path="/legal/terms" element={<Terms />} />
            <Route path="/legal/privacy" element={<Privacy />} />
            <Route path="/legal/mentions" element={<Mentions />} />

            {/* Meeting plein écran — sans Layout ni sidebar */}
            <Route
              path="/meeting/:appointmentId"
              element={isAuthenticated ? <VideoMeeting /> : <Navigate to="/signin" />}
            />

            {/* Protected Routes avec Layout */}
            <Route
              path="*"
              element={
                isAuthenticated ? (
                  <ProcessProvider>
                    <Layout user={user} onLogout={signOut}>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/leads" element={<Leads />} />
                        <Route path="/campaigns" element={<Orders />} />
                        <Route path="/team" element={<Team />} />
                        <Route path="/teams" element={<Teams />} />
                        <Route path="/settings" element={<Settings />} />
                        <Route path="/templates" element={<Templates />} />
                        <Route path="/tasks" element={<Tasks />} />
                        <Route path="/tasks/:id" element={<ExecutionConsole />} />
                        <Route path="/communications" element={<Communications />} />
                        <Route path="/dossiers" element={<DossiersResultats />} />
                        <Route path="/dossiers/:id" element={<DossierDetails />} />
                        <Route path="/dossiers/new" element={<ProductionWizardPage />} />
                        <Route path="/billing" element={user?.role === 'SUPER_ADMIN' ? <Billing /> : <Navigate to="/" />} />
                        <Route path="/appointments" element={<AppointmentsPage />} />
                        <Route path="/profile" element={<Profile user={user} />} />
                        <Route path="/admin/blueprints" element={user?.role === 'SUPER_ADMIN' ? <Blueprints /> : <Navigate to="/" />} />
                        <Route path="/admin/blueprint-builder" element={user?.role === 'SUPER_ADMIN' ? <BlueprintBuilder /> : <Navigate to="/" />} />
                        <Route path="/admin/saas-billing" element={user?.role === 'SUPER_ADMIN' ? <SaasBilling /> : <Navigate to="/" />} />
                        <Route path="/admin/subcontracting" element={user?.role === 'SUPER_ADMIN' ? <Subcontracting /> : <Navigate to="/" />} />

                        {/* Allax Lead — extraction de prospects (backend Rust /v1/leads/*) */}
                        <Route path="/lead/prospection" element={<Prospection />} />
                        {/* Anciennes pages conservées sur disque mais redirigées vers la Prospection unifiée */}
                        <Route path="/lead/discover" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/extract" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/bulk" element={<Navigate to="/lead/prospection" replace />} />
                        <Route path="/lead/history" element={<LeadHistory />} />
                        <Route path="/lead/connectors" element={<Connectors />} />


                        {/* Research retiré du produit — redirigé vers le dashboard */}
                        <Route path="/research/*" element={<Navigate to="/" replace />} />

                        {/* Allax shared (clés API programmatiques + consommation cross-produit) */}
                        <Route path="/allax/usage" element={<AllaxUsage />} />
                        <Route path="/allax/api-keys" element={<AllaxApiKeys />} />
                        <Route path="/allax/billing" element={<AllaxBillingPlans />} />

                        {/* Buyer Portal — catalogue artisans + lots */}
                        <Route path="/buyer/catalog" element={user?.role === 'SUPER_ADMIN' ? <BuyerCatalogPage /> : <Navigate to="/" />} />
                        <Route path="/buyer/compose" element={user?.role === 'SUPER_ADMIN' ? <ComposeLotPage /> : <Navigate to="/" />} />
                        <Route path="/buyer/lots" element={user?.role === 'SUPER_ADMIN' ? <MyLotsPage /> : <Navigate to="/" />} />

                        {/* Allax Social Media — social posting & scheduling */}
                        <Route path="/social" element={<Navigate to="/dashboard?tab=social" replace />} />
                        <Route path="/social/calendar" element={<SocialCalendar />} />
                        <Route path="/social/new" element={<SocialNewPost />} />
                        <Route path="/social/media" element={<SocialMediaLibrary />} />
                        <Route path="/social/analytics" element={<Navigate to="/dashboard?tab=social" replace />} />
                        <Route path="/social/integrations" element={<SocialIntegrations />} />
                        <Route path="/social/plugs" element={<SocialPlugs />} />
                        <Route path="/social/agents" element={<Navigate to="/" replace />} />
                      </Routes>
                    </Layout>
                  </ProcessProvider>
                ) : (
                  <Navigate to="/signin" />
                )
              }
            />
          </Routes>
        </HashRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}