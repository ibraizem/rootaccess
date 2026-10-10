import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, Star, ChevronDown, ArrowRight, Search, Database, Sparkles, Zap, Building2, ShieldCheck, Coins, HelpCircle, Megaphone, MessageCircle, Brain, TrendingUp, Share2 } from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';
import AnimatedParticles from '@/components/landing/AnimatedParticles';

interface FaqItem {
  q: string;
  a: string;
}

export default function PricingPage() {
  const { t, i18n } = useTranslation();
  const isFr = i18n.language === 'fr';

  const title = `${t('pricing.metaTitle')} | Allax CRM`;
  const description = t('pricing.metaDescription') || 'Tarifs Allax CRM - Solution de prospection multicanal avec IA à partir de 4,90€/mois';
  const canonical = 'https://allax.ai/pricing';

  // State for Billing Interval: monthly or yearly
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');
  const isYearly = billingInterval === 'yearly';

  // Simulator State
  const [simAddons, setSimAddons] = useState({
    AI_AGENTS: true,
    ARTISAN_RENO: false,
    SOCIAL_AGENT: false,
  });
  const [simStandardLeads, setSimStandardLeads] = useState(1000);
  const [simMaxLeads, setSimMaxLeads] = useState(100);

  // Pricing constants HT
  const prices = {
    CRM_BASE: { monthly: 4.90, yearly: 49.00 },
    AI_AGENTS: { monthly: 49.90, yearly: 499.00 },
    ARTISAN_RENO: { monthly: 29.90, yearly: 299.00 },
    SOCIAL_AGENT: { monthly: 9.90, yearly: 99.00 },
    EXTRA_STANDARD: 0.02,
    EXTRA_MAX: 0.25,
  };

  // Calculations for Simulator
  const calculations = useMemo(() => {
    const basePrice = isYearly ? prices.CRM_BASE.yearly / 12 : prices.CRM_BASE.monthly;
    
    let addonsPrice = 0;
    if (simAddons.AI_AGENTS) addonsPrice += isYearly ? prices.AI_AGENTS.yearly / 12 : prices.AI_AGENTS.monthly;
    if (simAddons.ARTISAN_RENO) addonsPrice += isYearly ? prices.ARTISAN_RENO.yearly / 12 : prices.ARTISAN_RENO.monthly;
    if (simAddons.SOCIAL_AGENT) addonsPrice += isYearly ? prices.SOCIAL_AGENT.yearly / 12 : prices.SOCIAL_AGENT.monthly;

    const extraStandardCount = Math.max(0, simStandardLeads - 500);
    const standardCost = extraStandardCount * prices.EXTRA_STANDARD;
    const maxCost = simMaxLeads * prices.EXTRA_MAX;

    const monthlyTotal = basePrice + addonsPrice + standardCost + maxCost;
    const annualEquivalent = monthlyTotal * 12;

    return {
      basePrice,
      addonsPrice,
      extraStandardCount,
      standardCost,
      maxCost,
      monthlyTotal,
      annualEquivalent,
    };
  }, [billingInterval, simAddons, simStandardLeads, simMaxLeads]);

  // Translate helper or fallbacks
  const getTxt = (key: string, fb: string) => {
    return t(key, fb);
  };

  // Localized FAQ items
  const faqItems: FaqItem[] = isFr ? [
    {
      q: "Comment fonctionne l'abonnement modulaire ?",
      a: "Vous commencez avec le plan de base CRM Base (4,90 € HT/mois). Vous pouvez ensuite activer ou désactiver les add-ons à tout moment (Agents IA, Artisan Réno). Tout est calculé au prorata sur Stripe."
    },
    {
      q: "Quel est l'avantage de la facturation annuelle ?",
      a: "En payant annuellement, vous bénéficiez de 2 mois offerts sur la base ainsi que sur tous les add-ons activés (ex: 49,00 €/an pour la base au lieu de 58,80 €)."
    },
    {
      q: "Comment sont facturés les contacts extraits ?",
      a: "Votre abonnement CRM Base inclut des contacts Standard par mois. Au-delà, ou pour les contacts Max, l'usage est facturé à l'unité (0,02 € HT par lead Standard supplémentaire, 0,25 € HT par lead Max) ou débité de vos packs de crédits prépayés."
    },
    {
      q: "Mes crédits data expirent-ils ?",
      a: "Non. Les packs de crédits data achetés de manière ponctuelle (one-shot) n'expirent jamais. Ils restent disponibles sur votre espace tant que vous ne les consommez pas."
    },
    {
      q: "Les tarifs indiqués sont-ils HT ou TTC ?",
      a: "Tous nos tarifs sont affichés Hors Taxes (HT). La TVA standard de 20% s'applique lors du paiement Stripe pour les entreprises basées en France."
    }
  ] : [
    {
      q: "How does the modular subscription work?",
      a: "You start with the core CRM Base subscription (€4.90 HT/month). You can then enable or disable modular add-ons at any time (AI Agents, Artisan Réno). Everything is prorated automatically on Stripe."
    },
    {
      q: "What is the benefit of annual billing?",
      a: "By paying annually, you get 2 months free on both the CRM Base and any activated add-ons (e.g. €49.00/year for CRM Base instead of €58.80)."
    },
    {
      q: "How are extracted contacts billed?",
      a: "Your CRM Base subscription includes Standard contacts per month. Beyond that, or for Max contacts, usage is billed per unit (€0.02 HT per extra Standard lead, €0.25 HT per Max lead) or deducted from your prepaid credit packs."
    },
    {
      q: "Do data credits expire?",
      a: "No. Prepaid data credit packs purchased in one-shot have no expiration date. They remain available in your wallet until consumed."
    },
    {
      q: "Are the listed prices ex-tax or inc-tax?",
      a: "All our prices are presented Hors Taxes (HT - ex-tax). Standard VAT applies during Stripe checkout for businesses subject to it."
    }
  ];

  return (
    <MarketingPageShell
      title={title}
      description={description}
      canonical={canonical}
    >
      {/* Hero Section */}
      <section className="relative px-4 pt-12 pb-12 md:pt-16 overflow-hidden text-center bg-gradient-to-br from-blue-50 via-white to-indigo-50">
        <AnimatedParticles />
        <div aria-hidden className="absolute top-[-160px] left-1/2 -translate-x-1/2 w-[720px] h-[400px] bg-blue-400/15 rounded-full blur-[100px]" />
        <div className="max-w-4xl mx-auto relative z-10">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-tight mt-6">
            {isFr ? 'Payez à la carte, ' : 'Pay for results, '}
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              {isFr ? 'sans pack imposé.' : 'not for seats.'}
            </span>
          </h1>
          <p className="text-lg text-slate-500 mt-5 max-w-2xl mx-auto">
            {isFr 
              ? 'Abonnement CRM de base + add-ons optionnels activables en un clic. 2 mois offerts en paiement annuel.'
              : 'Base CRM subscription + modular add-ons enabled in one click. 2 months free with annual billing.'}
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-10 inline-flex items-center p-1.5 bg-white/80 backdrop-blur-sm rounded-2xl border border-slate-200 shadow-inner">
            <button
              onClick={() => setBillingInterval('monthly')}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                !isYearly 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {isFr ? 'Mensuel' : 'Monthly'}
            </button>
            <button
              onClick={() => setBillingInterval('yearly')}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                isYearly 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {isFr ? 'Annuel' : 'Yearly'}
              <span className="text-[10px] font-bold bg-white text-blue-600 px-2 py-0.5 rounded-md">
                -17% ({isFr ? '2 mois offerts' : '2 months free'})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Pricing Cards Grid */}
      <section className="relative px-4 py-16 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-12 gap-8 items-stretch">
            
            {/* Core Plan: CRM Base (Left, 5 cols) */}
            <div className="lg:col-span-5 flex">
              <div className="w-full bg-white dark:bg-slate-900 border border-blue-500/30 rounded-3xl p-8 shadow-xl shadow-blue-500/5 flex flex-col relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider py-1.5 px-4 rounded-bl-2xl">
                  {isFr ? 'Fondation' : 'Core Plan'}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">CRM Base</h3>
                  <p className="text-sm text-slate-500 mt-2">
                    {isFr 
                      ? 'L\'outil indispensable pour piloter votre prospection B2B.' 
                      : 'The essential tool to run your B2B sales development.'}
                  </p>
                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-5xl font-black text-slate-900 dark:text-white">
                      €{isYearly ? prices.CRM_BASE.yearly : prices.CRM_BASE.monthly}
                    </span>
                    <span className="text-sm text-slate-500">
                      HT / {isYearly ? (isFr ? 'an' : 'year') : (isFr ? 'mois' : 'month')}
                    </span>
                  </div>
                  {isYearly && (
                    <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold mt-1">
                      {isFr ? 'Équivaut à 4,08 € HT / mois' : 'Equivalent to €4.08 HT / month'}
                    </p>
                  )}
                </div>

                <hr className="my-6 border-slate-100 dark:border-slate-800" />

                <ul className="space-y-4 flex-1">
                  {[
                    isFr ? '1 Espace de travail collaboratif' : '1 Collaborative workspace',
                    isFr ? 'Pipeline Kanban & statuts personnalisés' : 'Kanban Pipeline & custom statuses',
                    isFr ? 'Séquences d\'emails & tâches LinkedIn' : 'Email sequences & LinkedIn tasks',
                    isFr ? 'Tableau de bord & statistiques d\'activité' : 'Dashboard & activity statistics',
                    isFr ? 'Enrichissement à l\'usage au-delà de l\'inclus' : 'Pay-as-you-go enrichment beyond included',
                  ].map((feat, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
                      <div className="p-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 shrink-0 mt-0.5">
                        <Check size={14} />
                      </div>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  to="/signin"
                  className="mt-8 block w-full text-center bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-6 rounded-2xl shadow-lg shadow-blue-500/25 transition-all"
                >
                  {isFr ? 'Essayer gratuitement' : 'Try for free'}
                </Link>
              </div>
            </div>

            {/* Modular Add-ons (Right, 7 cols) */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="bg-slate-100/50 dark:bg-slate-900/30 rounded-3xl p-8 border border-slate-200/50 dark:border-slate-850 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {isFr ? 'Add-ons à la carte' : 'Modular Add-ons'}
                  </h3>
                  <p className="text-sm text-slate-500 mt-2">
                    {isFr 
                      ? 'Activez uniquement ce qui accélère votre croissance.' 
                      : 'Enable only the features that drive your growth.'}
                  </p>
                </div>

                <div className="grid md:grid-cols-1 gap-4 mt-6">
                  {/* Addon 1: AI Agents */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-violet-50 dark:bg-violet-950/40 text-violet-600 rounded-xl mt-0.5">
                        <Zap size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 dark:text-white">AI Agents</h4>
                          <span className="text-[10px] font-semibold bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300 px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Popular
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? '4 agents IA spécialisés en tâche de fond (Thomas, Axel, John, Emma) pour automatiser stratégie, sourcing, social media et accueil omnicanal.'
                            : '4 specialized background AI agents (Thomas, Axel, John, Emma) for strategy, sourcing, social media and omnichannel reception.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€{isYearly ? prices.AI_AGENTS.yearly : prices.AI_AGENTS.monthly}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isYearly ? (isFr ? 'an' : 'year') : (isFr ? 'mois' : 'month')}</span>
                    </div>
                  </div>

                  {/* Individual agents */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-purple-50 dark:bg-purple-950/40 text-purple-600 rounded-xl mt-0.5">
                        <MessageCircle size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Emma (Standardiste)</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Agent d\'accueil omnicanal autonome : WhatsApp, email, agenda 24/7.'
                            : 'Autonomous omnichannel reception agent: WhatsApp, email, calendar 24/7.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€19.90
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isFr ? 'mois' : 'month'}</span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-violet-50 dark:bg-violet-950/40 text-violet-600 rounded-xl mt-0.5">
                        <Brain size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Thomas (Stratégie)</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Orchestre campagnes, SEO audit & conformité KBIS/URSSAF.'
                            : 'Campaign orchestration, SEO audit & KBIS/URSSAF compliance.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€9.90
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isFr ? 'mois' : 'month'}</span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-xl mt-0.5">
                        <TrendingUp size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Axel (Commercial + Sourcing)</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Google Maps, recherche avancée LinkedIn, messages personnalisés & planification RDV.'
                            : 'Google Maps, advanced LinkedIn search, personalized messages & meeting scheduling.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€9.90
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isFr ? 'mois' : 'month'}</span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-xl mt-0.5">
                        <Share2 size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">John (Social Media)</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Contenu LinkedIn, Twitter, Instagram avec visuels.'
                            : 'LinkedIn, Twitter, Instagram content with visuals.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€9.90
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isFr ? 'mois' : 'month'}</span>
                    </div>
                  </div>

                  {/* Addon 3: Artisan Reno */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-600 rounded-xl mt-0.5">
                        <ShieldCheck size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Artisan Réno</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Accès exclusif à l\'annuaire des artisans du bâtiment qualifiés et vérifiés. Vérification automatique de conformité et des assurances.'
                            : 'Exclusive directory access for qualified building tradespeople. Automated legal document verification.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€{isYearly ? prices.ARTISAN_RENO.yearly : prices.ARTISAN_RENO.monthly}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isYearly ? (isFr ? 'an' : 'year') : (isFr ? 'mois' : 'month')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Simulator Section */}
      <section className="relative px-4 py-16 bg-white dark:bg-slate-900 border-y border-slate-200/60 dark:border-slate-800/80">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-10">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 dark:bg-blue-900/30 border border-blue-200/30">
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {isFr ? 'CALCULATEUR INTERACTIF' : 'INTERACTIVE SIMULATOR'}
              </span>
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-4">
              {isFr ? 'Estimez vos coûts en temps réel' : 'Simulate your costs in real-time'}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-3 max-w-xl mx-auto">
              {isFr 
                ? 'Sélectionnez vos add-ons et ajustez vos volumes pour calculer votre montant mensuel.' 
                : 'Select your add-ons and adjust your lead volumes to compute your monthly total.'}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 bg-slate-50 dark:bg-slate-950 p-8 rounded-3xl border border-slate-200/60 dark:border-slate-800">
            
            {/* Controls */}
            <div className="space-y-6">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {isFr ? '1. Période de facturation' : '1. Billing Interval'}
                </label>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => setBillingInterval('monthly')}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                      !isYearly 
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900' 
                        : 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-800'
                    }`}
                  >
                    {isFr ? 'Mensuel' : 'Monthly'}
                  </button>
                  <button
                    onClick={() => setBillingInterval('yearly')}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-1.5 ${
                      isYearly 
                        ? 'bg-blue-600 text-white border-blue-600' 
                        : 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-800'
                    }`}
                  >
                    {isFr ? 'Annuel' : 'Yearly'}
                    <span className="text-[9px] font-bold bg-white text-blue-600 px-1 py-0.5 rounded">-17%</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {isFr ? '2. Add-ons activés' : '2. Enabled Add-ons'}
                </label>
                <div className="space-y-2.5 mt-2.5">
                  {[
                    { key: 'AI_AGENTS', label: 'AI Agents', price: isYearly ? prices.AI_AGENTS.yearly : prices.AI_AGENTS.monthly },
                    { key: 'ARTISAN_RENO', label: 'Artisan Réno', price: isYearly ? prices.ARTISAN_RENO.yearly : prices.ARTISAN_RENO.monthly },
                    { key: 'SOCIAL_AGENT', label: 'Social Media Agent', price: isYearly ? prices.SOCIAL_AGENT.yearly : prices.SOCIAL_AGENT.monthly },
                  ].map((addon) => (
                    <label
                      key={addon.key}
                      className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-xl cursor-pointer hover:border-blue-400 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={simAddons[addon.key as keyof typeof simAddons]}
                          onChange={(e) => setSimAddons({ ...simAddons, [addon.key]: e.target.checked })}
                          className="rounded border-slate-350 text-blue-600 focus:ring-blue-500 h-4.5 w-4.5"
                        />
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{addon.label}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        +€{addon.price}/{isYearly ? (isFr ? 'an' : 'year') : (isFr ? 'mois' : 'month')}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {isFr ? '3. Volume Leads Standard / mois' : '3. Standard Leads Volume / mo'}
                  </label>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{simStandardLeads}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10000"
                  step="100"
                  value={simStandardLeads}
                  onChange={(e) => setSimStandardLeads(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer mt-3"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-1.5">
                  <span>0</span>
                  <span>500 ({isFr ? 'inclus' : 'included'})</span>
                  <span>5K</span>
                  <span>10K</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {isFr ? '4. Volume Leads Max / mois' : '4. Max Leads Volume / mo'}
                  </label>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{simMaxLeads}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2000"
                  step="50"
                  value={simMaxLeads}
                  onChange={(e) => setSimMaxLeads(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer mt-3"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-1.5">
                  <span>0</span>
                  <span>500</span>
                  <span>1K</span>
                  <span>2K</span>
                </div>
              </div>
            </div>

            {/* Results */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <h4 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                  {isFr ? 'Détail de la simulation (mensuel)' : 'Simulation breakdown (monthly)'}
                </h4>
                <div className="mt-4 space-y-3.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">CRM Base</span>
                    <span className="font-semibold text-slate-950 dark:text-white">€{calculations.basePrice.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">Add-ons optionnels</span>
                    <span className="font-semibold text-slate-950 dark:text-white">€{calculations.addonsPrice.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">
                      {isFr 
                        ? `Leads Standard extraits (${calculations.extraStandardCount} facturés)` 
                        : `Extra Standard Leads (${calculations.extraStandardCount} billed)`}
                    </span>
                    <span className="font-semibold text-slate-950 dark:text-white">€{calculations.standardCost.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">
                      {isFr ? `Leads Max extraits (${simMaxLeads} facturés)` : `Max Leads extracted (${simMaxLeads} billed)`}
                    </span>
                    <span className="font-semibold text-slate-950 dark:text-white">€{calculations.maxCost.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Total estimé</span>
                  <div className="text-right">
                    <span className="text-3xl font-black text-blue-600">
                      €{calculations.monthlyTotal.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-500 font-semibold ml-1">HT / {isFr ? 'mois' : 'month'}</span>
                  </div>
                </div>
                {isYearly && (
                  <p className="text-right text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-1.5">
                    {isFr 
                      ? `Équivaut à €${calculations.annualEquivalent.toFixed(2)} HT facturés annuellement`
                      : `Equivalent to €${calculations.annualEquivalent.toFixed(2)} HT billed annually`}
                  </p>
                )}
                <Link
                  to="/signin"
                  className="mt-6 block w-full text-center bg-slate-900 hover:bg-slate-950 dark:bg-white dark:hover:bg-slate-50 text-white dark:text-slate-900 font-bold py-3.5 px-6 rounded-xl transition-all"
                >
                  {isFr ? 'Créer mon espace et commencer' : 'Create workspace & start'}
                </Link>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Credit Packs PAYG Section */}
      <section className="relative px-4 py-16 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 dark:bg-blue-900/30 border border-blue-200/30">
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">PREPAID CREDITS</span>
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-4">
              {isFr ? 'Packs de crédits Data (one-shot)' : 'Prepaid Data Credit Packs'}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-3 max-w-xl mx-auto">
              {isFr 
                ? 'Sécurisez des crédits data rechargeables d\'avance pour vos plus grosses campagnes.' 
                : 'Purchase prepaid data credits to run massive data sourcing jobs.'}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* PRO Credit Packs */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Coins className="text-blue-500" size={20} />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isFr ? 'Packs PRO (Leads Standard)' : 'PRO Packs (Standard Leads)'}
                </h3>
              </div>
              <div className="space-y-3">
                {[
                  { credits: '1 000', price: '25€', per: '0,025€/crédit', label: 'Pack PRO 1K' },
                  { credits: '3 000', price: '60€', per: '0,020€/crédit', label: 'Pack PRO 3K' },
                  { credits: '10 000', price: '150€', per: '0,015€/crédit', label: 'Pack PRO 10K' },
                ].map((p, i) => (
                  <div key={i} className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150 dark:border-slate-850">
                    <div>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{p.label}</span>
                      <p className="text-xs text-slate-500">{p.credits} {isFr ? 'crédits Standard' : 'Standard credits'}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-slate-900 dark:text-white">{p.price} HT</span>
                      <p className="text-[10px] text-slate-400">{p.per}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* MAX Credit Packs */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Coins className="text-amber-500" size={20} />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {isFr ? 'Packs MAX (Leads Premium)' : 'MAX Packs (Premium Leads)'}
                </h3>
              </div>
              <div className="space-y-3">
                {[
                  { credits: '200', price: '50€', per: '0,250€/crédit', label: 'Pack MAX 200' },
                  { credits: '500', price: '100€', per: '0,200€/crédit', label: 'Pack MAX 500' },
                  { credits: '1 500', price: '250€', per: '0,160€/crédit', label: 'Pack MAX 1.5K' },
                ].map((p, i) => (
                  <div key={i} className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150 dark:border-slate-850">
                    <div>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{p.label}</span>
                      <p className="text-xs text-slate-500">{p.credits} {isFr ? 'crédits Max' : 'Max credits'}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-slate-900 dark:text-white">{p.price} HT</span>
                      <p className="text-[10px] text-slate-400">{p.per}</p>
                    </div>
                  </div>
                ))}
              </div>
                  </div>

                  {/* Addon 4: Social Agent */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="p-3 bg-pink-50 dark:bg-pink-950/40 text-pink-600 rounded-xl mt-0.5">
                        <Megaphone size={20} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white">Social Media Agent</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                          {isFr 
                            ? 'Agent IA réseaux sociaux : planification, génération de posts et publication sur 33+ plateformes. Nécessite l\'addon AI Agents.'
                            : 'AI social media agent: scheduling, post generation and publishing across 33+ platforms. Requires AI Agents addon.'}
                        </p>
                      </div>
                    </div>
                    <div className="text-left md:text-right shrink-0">
                      <span className="text-xl font-black text-slate-900 dark:text-white">
                        +€{isYearly ? prices.SOCIAL_AGENT.yearly : prices.SOCIAL_AGENT.monthly}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">/{isYearly ? (isFr ? 'an' : 'year') : (isFr ? 'mois' : 'month')}</span>
                    </div>
                  </div>
                </div>
        </div>
      </section>

      {/* API Search & Enrichment Costs */}
      <section className="relative px-4 py-16 bg-white dark:bg-slate-900 border-t border-slate-200/60 dark:border-slate-800/80">
        <div className="max-w-5xl mx-auto">
          <div className="max-w-xl">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 dark:bg-blue-900/30 border border-blue-200/30">
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {getTxt('pricingPage.searchApi.eyebrow', 'API DE RECHERCHE & ENRICHISSEMENT')}
              </span>
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-4">
              {getTxt('pricingPage.searchApi.title', 'Allax API')}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mt-3 text-sm leading-relaxed">
              {isFr 
                ? 'Accédez directement à nos infrastructures d\'enrichissement et de recherche B2B via notre API REST.' 
                : 'Directly consume our B2B lead enrichment infrastructure via our REST API.'}
            </p>
          </div>

          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200/60 dark:border-slate-850">
            <table className="w-full min-w-[600px] border-collapse bg-white dark:bg-slate-900">
              <thead>
                <tr className="border-b border-slate-200/60 dark:border-slate-850 bg-slate-50 dark:bg-slate-950 text-left">
                  <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Endpoint</th>
                  <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Description</th>
                  <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 text-right">Prix</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { name: 'Web Search', endpoint: 'POST /v1/search', data: isFr ? 'Recherche web (DuckDuckGo)' : 'Web Search (DuckDuckGo)', price: '€0.001', unit: '/ req' },
                  { name: 'Leads Standard', endpoint: 'POST /v1/leads/extract', data: isFr ? 'INSEE + Pappers + Societe.com + site web' : 'INSEE + Pappers + Societe.com + site', price: '€0.02', unit: '/ contact' },
                  { name: 'Leads Premium', endpoint: 'POST /v2/leads/extract', data: isFr ? 'Standard + scoring IA + résumé' : 'Standard + AI scoring + summary', price: '€0.25', unit: '/ contact' },
                  { name: 'Batch', endpoint: 'POST /v1/leads/jobs', data: isFr ? 'Enrichissement de masse (jusqu\'à 1 000 SIREN)' : 'Bulk enrichment (up to 1,000 SIREN)', price: '€0.005', unit: '/ entry' },
                ].map((ep, idx) => (
                  <tr key={idx} className="border-b border-slate-100 dark:border-slate-850 hover:bg-slate-50/50 dark:hover:bg-slate-950/50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400">
                          {ep.name}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">{ep.endpoint}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-450">{ep.data}</td>
                    <td className="px-5 py-4 text-right">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{ep.price}</span>
                      <span className="text-xs text-slate-400 ml-1">{ep.unit}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="relative px-4 py-16 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 dark:bg-blue-900/30 border border-blue-200/30">
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{getTxt('pricingPage.faq.eyebrow', 'FAQ')}</span>
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-4">
              {getTxt('pricingPage.faq.title', 'Questions fréquentes')}
            </h2>
          </div>
          <div className="space-y-3">
            {faqItems.map((item, idx) => (
              <details key={idx} className="group bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl [&[open]]:shadow-md transition-shadow">
                <summary className="flex items-center justify-between px-6 py-4.5 cursor-pointer text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-600 transition-colors">
                  {item.q}
                  <ChevronDown size={16} className="text-slate-400 group-open:rotate-180 transition-transform" />
                </summary>
                <div className="px-6 pb-5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="relative px-4 py-20 md:py-28 bg-gradient-to-br from-blue-700 via-indigo-850 to-slate-900 text-white overflow-hidden">
        <div aria-hidden className="absolute top-[-100px] right-[-100px] w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        <div className="max-w-3xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">
            {isFr ? 'Prêt à propulser votre prospection ?' : 'Ready to boost your sales prospecting?'}
          </h2>
          <p className="mt-4 text-lg text-blue-200">
            {isFr ? '5 € de crédits offerts à la création de votre compte.' : '€5 of credits offered upon signup. No card required.'}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-8">
            <Link to="/signin" className="inline-flex items-center gap-2 px-8 py-3.5 bg-white text-blue-700 font-bold rounded-2xl hover:bg-blue-50 transition-all shadow-xl">
              {isFr ? 'Créer un compte' : 'Get started'}
            </Link>
            <a href="mailto:hello@allax.ai?subject=Allax%20pricing" className="inline-flex items-center gap-2 px-8 py-3.5 border border-white/20 text-white hover:bg-white/10 font-semibold rounded-2xl transition-all">
              {isFr ? 'Contacter un expert' : 'Contact sales'}
            </a>
          </div>
        </div>
      </section>
    </MarketingPageShell>
  );
}
