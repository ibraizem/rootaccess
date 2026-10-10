import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, Zap, ShieldCheck, ArrowRight, Megaphone, MessageCircle, Brain, TrendingUp, Share2 } from 'lucide-react';

export function PricingGrid() {
  const { t, i18n } = useTranslation();
  const isFr = i18n.language === 'fr';

  return (
    <section id="pricing" className="relative px-4 py-20 md:py-28 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 dark:bg-blue-900/30 border border-blue-200/30">
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              {isFr ? 'TARIFS TRANSPARENTS' : 'TRANSPARENT PRICING'}
            </span>
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-3">
            {isFr ? 'Payez à l\'usage, sans pack imposé.' : 'Pay as you go, no packages imposed.'}
          </h2>
          <p className="text-lg text-slate-500 dark:text-slate-400 mt-3">
            {isFr 
              ? 'Un abonnement de base abordable, puis activez uniquement ce dont vous avez besoin.' 
              : 'An affordable base subscription, then enable only what you need.'}
          </p>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          
          {/* CRM Base Card */}
          <div className="lg:col-span-5 flex">
            <div className="w-full bg-white dark:bg-slate-900 border border-blue-500/30 rounded-3xl p-8 shadow-xl shadow-blue-500/5 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider py-1.5 px-4 rounded-bl-2xl">
                {isFr ? 'FONDATION' : 'CORE PLAN'}
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">CRM Base</h3>
                <p className="text-sm text-slate-500 mt-2">
                  {isFr 
                    ? 'L\'outil indispensable pour piloter votre prospection.' 
                    : 'The essential tool to run your sales prospecting.'}
                </p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900 dark:text-white">€4.90</span>
                  <span className="text-sm text-slate-500">HT / {isFr ? 'mois' : 'month'}</span>
                </div>
                <p className="text-[10px] text-blue-600 dark:text-blue-450 font-bold mt-1">
                  {isFr ? 'Ou 49,00 € HT / an (2 mois offerts !)' : 'Or €49.00 HT / year (2 months free!)'}
                </p>
              </div>

              <hr className="my-6 border-slate-100 dark:border-slate-800" />

              <ul className="space-y-3 flex-1 mb-8">
                {[
                  isFr ? '1 Espace de travail' : '1 Workspace',
                  isFr ? 'Séquences d\'emails & LinkedIn' : 'Email & LinkedIn sequences',
                  isFr ? 'Pipeline Kanban & statuts personnalisés' : 'Kanban Pipeline & custom statuses',
                  isFr ? 'Tableau de bord de prospection' : 'Sales Dashboard',
                ].map((feat, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-350">
                    <Check size={14} className="text-blue-600 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <Link
                to="/signup"
                className="block w-full text-center bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl transition-all"
              >
                {isFr ? 'Créer un compte' : 'Start free trial'}
              </Link>
            </div>
          </div>

          {/* Add-ons & Option Showcase */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="bg-slate-100/50 dark:bg-slate-900/30 border border-slate-200/50 dark:border-slate-850 rounded-3xl p-6 md:p-8 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {isFr ? 'Add-ons optionnels' : 'Optional Add-ons'}
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  {isFr 
                    ? 'Activez des capacités supplémentaires en un clic.' 
                    : 'Activate extra powers in a single click.'}
                </p>
              </div>

              <div className="space-y-3.5 mt-6">
                {/* AI Agents */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-violet-50 dark:bg-violet-950/40 text-violet-600 rounded-lg shrink-0">
                      <Zap size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">AI Agents</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? '4 agents IA spécialisés en tâche de fond (BullMQ).' : '4 specialized background AI agents.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€49.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* Emma */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-purple-50 dark:bg-purple-950/40 text-purple-600 rounded-lg shrink-0">
                      <MessageCircle size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Emma (Standardiste)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Accueil omnicanal : WhatsApp, email, agenda 24/7.' : 'Omnichannel reception: WhatsApp, email, calendar 24/7.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€19.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* Thomas */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-violet-50 dark:bg-violet-950/40 text-violet-600 rounded-lg shrink-0">
                      <Brain size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Thomas (Stratégie)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Campagnes, SEO audit & conformité.' : 'Campaigns, SEO audit & compliance.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€9.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* Axel */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg shrink-0">
                      <TrendingUp size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Axel (Commercial + Sourcing)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Maps, recherche avancée LinkedIn, messages & RDV.' : 'Maps, advanced LinkedIn search, messages & meetings.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€9.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* John */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-lg shrink-0">
                      <Share2 size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">John (Social Media)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Contenu LinkedIn, Twitter, Instagram + visuels.' : 'LinkedIn, Twitter, Instagram content + visuals.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€9.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* Artisan Reno */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 text-amber-600 rounded-lg shrink-0">
                      <ShieldCheck size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Artisan Réno</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Annuaire et vérification de conformité.' : 'Directory & legal validation.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€29.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>

                {/* Social Media Agent */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-pink-50 dark:bg-pink-950/40 text-pink-600 rounded-lg shrink-0">
                      <Megaphone size={18} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Social Media Agent</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isFr ? 'Agent IA réseaux sociaux 33+ plateformes.' : 'AI social media agent for 33+ platforms.'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-bold text-slate-905 dark:text-white">+€9.90</span>
                    <p className="text-[10px] text-slate-400">/{isFr ? 'mois' : 'mo'}</p>
                  </div>
                </div>
              </div>

              <div className="mt-8 text-center md:text-right">
                <Link
                  to="/pricing"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {isFr ? 'Voir le simulateur & la grille complète' : 'View cost simulator & full grid'}
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
