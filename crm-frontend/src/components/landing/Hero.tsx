import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/lp/button';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import FloatingOrbs from './FloatingOrbs';
import type { LucideIcon } from 'lucide-react';
import {
    Sparkles,
    TrendingUp,
    ArrowRight,
    Database,
    CheckCircle2,
    Play,
    Bot,
    MessageSquare,
    Check,
    Zap,
} from 'lucide-react';

const agents = [
    {
        id: 'emma',
        name: 'Emma',
        role: 'Standardiste',
        desc: 'Appels 24/7, WhatsApp, email, RDV',
        gradient: 'from-purple-500 to-pink-600',
        step: 1,
    },
    {
        id: 'thomas',
        name: 'Thomas',
        role: 'Stratégie',
        desc: 'Emails, newsletters, SEO, conformité',
        gradient: 'from-violet-500 to-purple-600',
        step: 2,
    },
    {
        id: 'axel',
        name: 'Axel',
        role: 'Commercial + Sourcing',
        desc: 'LinkedIn, appels, RDV, stratégie',
        gradient: 'from-emerald-500 to-teal-600',
        step: 3,
    },
    {
        id: 'john',
        name: 'John',
        role: 'Social Media',
        desc: '33 plateformes, audience, leads, stats',
        gradient: 'from-blue-500 to-indigo-600',
        step: 4,
    },
];

const agentData = [
  { id: 'emma', name: 'Emma', role: 'Standardiste · Appels, WhatsApp, email', gradient: 'from-purple-500 to-pink-600', glow: 'shadow-purple-500/30' },
  { id: 'thomas', name: 'Thomas', role: 'Stratégie · Contenu, SEO, conformité', gradient: 'from-violet-500 to-purple-600', glow: 'shadow-violet-500/30' },
  { id: 'axel', name: 'Axel', role: 'Commercial · Maps, LinkedIn, scripts', gradient: 'from-emerald-500 to-teal-600', glow: 'shadow-emerald-500/30' },
  { id: 'john', name: 'John', role: 'Social Media · Posts, visuels, multi-plateforme', gradient: 'from-blue-500 to-indigo-600', glow: 'shadow-blue-500/30' },
];



function TypingIndicator({ name }: { name: string }) {
  return (
    <motion.div
      className="flex items-center gap-2 px-4 py-2"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
    >
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="w-2 h-2 rounded-full bg-purple-400"
            animate={{ y: [0, -6, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
      <span className="text-xs text-muted-foreground font-medium">{name} réfléchit...</span>
    </motion.div>
  );
}


function AgentConsole({ agent }: { agent: typeof agentData[0] }) {
  const { t } = useTranslation();
  const agents = t('productPages.aiAgents.agents', { returnObjects: true }) as Array<{
    id: string; name: string; role: string; desc: string; steps: string[];
  }>;
  const agentInfo = agents.find(a => a.id === agent.id);
  const [showTyping, setShowTyping] = useState(true);
  const [visibleMessages, setVisibleMessages] = useState(0);

  const mockConversation = {
    emma: [
      { from: 'user' as const, text: 'Appel entrant : prospect veut une démo plomberie' },
      { from: 'agent' as const, text: 'Qualification : Pierre Dupont, artisan plombier, Paris 11ème, 5 salariés.' },
      { from: 'agent' as const, text: 'RDV confirmé : Vendredi 10h30 avec Thomas. Contexte transmis.' },
      { from: 'agent' as const, text: '✅ Email de confirmation envoyé. Contact créé dans le pipeline.' },
    ],
    thomas: [
      { from: 'user' as const, text: 'Analyse le marché BTP en Île-de-France et crée une campagne complète' },
      { from: 'agent' as const, text: 'Marché analysé : 1 247 entreprises, 4 segments prioritaires identifiés.' },
      { from: 'agent' as const, text: 'Emails, newsletter et landing page générés. Conformité KBIS vérifiée.' },
      { from: 'agent' as const, text: '✅ Axel → sourcing 287 leads. John → 12 posts sociaux planifiés. SEO audit OK.' },
    ],
    axel: [
      { from: 'user' as const, text: 'Trouve 50 électriciens RGE en Provence et prépare un script d\'appel' },
      { from: 'agent' as const, text: 'Google Maps : 67 résultats. 43 profils LinkedIn vérifiés.' },
      { from: 'agent' as const, text: '51 leads enrichis (téléphone + email). Scripts d\'appel : 3 variantes générées.' },
      { from: 'agent' as const, text: '✅ Argumentaire + relances LinkedIn. Campagne CRM créée avec 51 contacts.' },
    ],
    john: [
      { from: 'user' as const, text: 'Crée 5 posts LinkedIn et Instagram sur l\'IA dans le BTP' },
      { from: 'agent' as const, text: 'Tendance identifiée : "IA + artisanat". Hooks et visuels IA générés.' },
      { from: 'agent' as const, text: '5 posts créés. Adaptés LinkedIn, Instagram, TikTok, Twitter. Planifiés Lun-Ven.' },
      { from: 'agent' as const, text: '✅ Statistiques : +12% engagement première journée. Rapport envoyé.' },
    ],
  };

  const messages = mockConversation[agent.id as keyof typeof mockConversation] || mockConversation.thomas;

  useEffect(() => {
    setShowTyping(true);
    setVisibleMessages(0);
    const typingTimer = setTimeout(() => {
      setShowTyping(false);
      let i = 0;
      const interval = setInterval(() => {
        i++;
        setVisibleMessages(i);
        if (i >= messages.length) clearInterval(interval);
      }, 400);
      return () => clearInterval(interval);
    }, 800);
    return () => clearTimeout(typingTimer);
  }, [agent.id, messages.length]);

  return (
    <motion.div
      key={agent.id}
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.98 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/60 dark:border-slate-700/60 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className={`relative bg-linear-to-r ${agent.gradient} px-6 py-5 overflow-hidden`}>
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMjAiIGN5PSIyMCIgcj0iMSIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwwLjEpIi8+PC9zdmc+')] opacity-40" />
        <div className="relative flex items-center gap-4">
          <div className="relative shrink-0">
            <div className="w-40 h-40 rounded-2xl overflow-hidden ring-2 ring-white/40 shadow-xl">
              <img src={`/${agent.id}.png`} alt={agent.name} className="w-full h-full object-cover" />
            </div>
            <motion.div
              className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-400 rounded-full border-2 border-white flex items-center justify-center"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Zap className="w-2.5 h-2.5 text-white" />
            </motion.div>
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xl font-bold text-white">{agent.name}</h4>
            <p className="text-sm text-white/80 mb-2">{agent.role}</p>
            <p className="text-[12px] font-bold text-white leading-relaxed">{agentInfo?.desc}</p>
          </div>
          <div className="flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-3 py-1.5 shrink-0">
            <motion.div
              className="w-2 h-2 bg-green-400 rounded-full"
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.5, repeat: Infinity }}
            />
            <span className="text-xs font-semibold text-white">En ligne</span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-6">
        {/* Steps */}
        <div className="space-y-2 mb-5">
          {agentInfo?.steps.map((step: string, j: number) => (
            <motion.div
              key={j}
              className="flex items-center gap-2.5 text-sm"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 + j * 0.1 }}
            >
              <div className={`w-5 h-5 rounded-full bg-linear-to-br ${agent.gradient} flex items-center justify-center shrink-0`}>
                <Check className="w-3 h-3 text-white" strokeWidth={3} />
              </div>
              <span className="text-slate-700 dark:text-slate-300">{step}</span>
            </motion.div>
          ))}
        </div>

        {/* Chat Console */}
        <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            Console d'action en direct
          </div>
          <div className="space-y-3 min-h-[180px]">
            <AnimatePresence>
              {messages.slice(0, visibleMessages).map((msg, k) => (
                <motion.div
                  key={k}
                  className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                >
                  {msg.from === 'agent' && (
                    <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 mr-2 ring-1 ring-slate-200 dark:ring-slate-600">
                      <img src={`/${agent.id}.png`} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    msg.from === 'user'
                      ? 'bg-blue-500 text-white rounded-br-md shadow-md shadow-blue-500/20'
                      : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 rounded-bl-md shadow-sm'
                  }`}>
                    {msg.text}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            {showTyping && <TypingIndicator name={agent.name} />}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

const notifications = [
  { agentId: 'thomas', text: 'Thomas a terminé l\'analyse', detail: 'Stratégie de campagne prête' },
  { agentId: 'axel', text: 'Axel a trouvé 847 leads', detail: 'Sourcing Maps + LinkedIn' },
  { agentId: 'john', text: 'John a publié 5 posts', detail: 'Adaptés pour 3 plateformes' },
  { agentId: 'emma', text: 'Emma a qualifié 12 appels', detail: '6 RDV planifiés' },
];

function NotificationToast() {
  const [current, setCurrent] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setCurrent(c => (c + 2) % notifications.length);
        setVisible(true);
      }, 400);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex justify-center py-4 md:py-6">
      <AnimatePresence mode="wait">
        {visible && (
          <motion.div
            key={current}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex gap-3 md:gap-4"
          >
            {[notifications[current], notifications[(current + 1) % notifications.length]].map((n, i) => (
              <motion.div
                key={n.agentId}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 1, type: 'spring', stiffness: 400, damping: 25 }}
                className="flex items-center gap-3 bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200/60 dark:border-slate-700/60 px-5 py-3"
              >
                <div className="relative">
                  <div className="w-10 h-10 rounded-xl overflow-hidden ring-2 ring-green-400/40 shadow-md">
                    <img src={`/${n.agentId}.png`} alt="" className="w-full h-full object-cover" />
                  </div>
                  <motion.div
                    className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white dark:border-slate-800 flex items-center justify-center"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500 }}
                  >
                    <Check className="w-2.5 h-2.5 text-white" strokeWidth={4} />
                  </motion.div>
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-200">{n.text}</div>
                  <div className="text-xs text-muted-foreground">{n.detail}</div>
                </div>
                <motion.div
                  className="w-1.5 h-1.5 rounded-full bg-green-500"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                />
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Hero() {
    const { t } = useTranslation();
    const [selectedAgent, setSelectedAgent] = useState(0);
    const activeAgent = agentData[selectedAgent];

    const statIcons = [Database, MessageSquare, TrendingUp];

    return (
        <section className="relative overflow-hidden">
            <FloatingOrbs />
            <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 py-4 md:py-6">
                <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
                    {/* Bloc texte */}
                    <motion.div
                        className="space-y-4 text-center lg:text-left"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        {/* H1 */}
                        <motion.h1
                            className="text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-bold tracking-tight"
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.25, duration: 0.5 }}
                        >
                            <span className="block bg-clip-text text-transparent bg-linear-to-r from-slate-900 via-blue-900 to-slate-800">
                                Ne louez plus un CRM vide.
                            </span>
                            <span className="block mt-2 bg-clip-text text-transparent bg-linear-to-r from-blue-500 via-blue-600 to-indigo-600">
                                Activez un CRM qui travaille pour vous.
                            </span>
                        </motion.h1>

                        {/* Sous-titre */}
                        <motion.p
                            className="text-base md:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0"
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.35, duration: 0.5 }}
                        >
                            Le premier CRM qui prospecte par appel, SMS, email et 33 réseaux sociaux, planifie vos RDV en round-robin, reçoit vos clients en visio native, et sécurise chaque dossier avec KYC, coffre-fort numérique et signature électronique, piloté par 4 agents IA qui exécutent à votre place.
                        </motion.p>

                        {/* Boutons CTA */}
                        <motion.div
                            className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: 0.45, duration: 0.5 }}
                        >
                            <Button
                                size="md"
                                variant="outline"
                                className="group border-2 border-blue-600 text-blue-600 hover:bg-blue-50 px-5 py-2.5 text-sm rounded-xl shadow-sm transition-all duration-300"
                                asChild
                            >
                                <Link to="/signin" className="flex items-center gap-2">
                                    <Play className="w-5 h-5 fill-blue-600" />
                                    <span className="font-bold">Activer mon premier Agent IA</span>
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </Button>

                            <Button
                                size="md"
                                className="group relative overflow-hidden bg-linear-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 px-5 py-2.5 text-sm rounded-xl shadow-lg hover:shadow-blue-500/25 transition-all duration-300"
                                asChild
                            >
                                <a href="#features">
                                    <span className="font-bold">Voir le CRM en action</span>
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </a>
                            </Button>
                        </motion.div>

                        {/* Preuve sociale */}
                        <motion.div
                            className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-4 sm:gap-8 justify-center lg:justify-start"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.55 }}
                        >
                            <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                <span className="text-sm font-medium text-slate-600">
                                    <strong className="text-slate-900">+10 000</strong> artisans qualifiés et certifiés
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Database className="w-4 h-4 text-blue-500" />
                                <span className="text-sm font-medium text-slate-600">
                                    Plus de <strong className="text-slate-900">2,5M</strong> de données traitées
                                </span>
                            </div>
                        </motion.div>
                    </motion.div>

                    {/* Bloc visuel — Dashboard + Agents */}
                    <motion.div
                        className="relative lg:min-h-[680px] flex items-center justify-center -mt-16"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.2, duration: 0.8 }}
                    >
                        <HeroVisual />
                    </motion.div>
                </div>

            {/* Notification toast divider */}
            <NotificationToast />

            {/* AiSection content merged */}
            <div className="relative z-10 mt-4 md:mt-6 pb-2">

              {/* Hero title */}
              <motion.div
                className="text-center mb-8"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                <h2 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight mb-6 leading-[1.1]">
                  <span className="text-foreground">Vous recrutez une </span>
                  <span className="bg-clip-text text-transparent bg-linear-to-r from-violet-500 via-purple-600 to-pink-500">
                    équipe,
                  </span>
                  <br />
                  <span className="text-foreground">pas une fonctionnalité.</span>
                </h2>
                <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
                  Chaque agent a son expertise. Ensemble, ils forment un pipeline autonome qui transforme votre stratégie en résultats.
                </p>
              </motion.div>

              {/* Interactive Agent Tabs */}
              <div className="mb-6">
                <div className="flex flex-wrap gap-[11px] justify-center">
                  {agentData.map((agent, i) => (
                    <motion.button
                      key={agent.id}
                      onClick={() => setSelectedAgent(i)}
                      className={`relative shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl text-[14px] font-bold transition-all duration-200 ${
                        selectedAgent === i
                          ? `bg-linear-to-r ${agent.gradient} text-white shadow-lg ring-2 ring-white/40`
                          : 'bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md'
                      }`}
                      initial={{ opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.05 + i * 0.03 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      <img src={`/${agent.id}.png`} alt={agent.name} className="w-12 h-12 rounded-full object-cover ring-2 ring-white/60 shadow-md" />
                      <span>{agent.name}</span>
                    </motion.button>
                  ))}
                </div>

                <div className="mt-3">
                  <AnimatePresence mode="wait">
                    <AgentConsole agent={activeAgent} />
                  </AnimatePresence>
                </div>
              </div>

              {/* CTA */}
              <motion.div
                className="flex justify-center mb-6"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
                <Link to="/ai-agents">
                  <Button
                    size="lg"
                    className="bg-linear-to-r from-violet-600 via-purple-600 to-pink-600 hover:from-violet-700 hover:via-purple-700 hover:to-pink-700 text-white px-10 py-4 text-base font-bold rounded-2xl shadow-2xl shadow-purple-500/30 transition-all duration-300 group"
                  >
                    <Play className="w-5 h-5 mr-2 group-hover:scale-110 transition-transform" />
                    <span>{t('productPages.aiAgents.cta.cta_primary')}</span>
                    <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </Link>
              </motion.div>

              {/* Pricing grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Bundle 4 agents */}
                <div className="sm:col-span-2 lg:col-span-1 bg-white dark:bg-slate-800 rounded-2xl border-2 border-violet-400 dark:border-violet-500 shadow-lg p-5 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 via-purple-500 to-pink-500" />
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>
                    <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">4 agents IA</div>
                  </div>
                  <div className="text-2xl font-bold text-violet-600 mb-1">49,90 €<span className="text-xs font-normal text-slate-400">/mois</span></div>
                  <div className="text-[10px] text-slate-500 mb-3">Le bundle complet</div>
                  <div className="flex flex-wrap gap-1">
                    {['Emma', 'Thomas', 'Axel', 'John'].map((name) => (
                      <span key={name} className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">{name}</span>
                    ))}
                  </div>
                </div>

                {/* Emma */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md p-4 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-400 to-pink-500" />
                  <div className="flex items-center gap-2 mb-2">
                    <img src="/emma.png" alt="Emma" className="w-8 h-8 rounded-full object-cover ring-2 ring-purple-400/40" />
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200">Emma</div>
                  </div>
                  <div className="text-[10px] text-slate-500 mb-2">Standardiste · 24/7 · Voix</div>
                  <div className="text-xl font-bold text-purple-600">19,90 €<span className="text-[10px] font-normal text-slate-400">/mois</span></div>
                </div>

                {/* Thomas */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md p-4 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-400 to-purple-500" />
                  <div className="flex items-center gap-2 mb-2">
                    <img src="/thomas.png" alt="Thomas" className="w-8 h-8 rounded-full object-cover ring-2 ring-violet-400/40" />
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200">Thomas</div>
                  </div>
                  <div className="text-[10px] text-slate-500 mb-2">Stratégie · Emails · SEO</div>
                  <div className="text-xl font-bold text-violet-600">9,90 €<span className="text-[10px] font-normal text-slate-400">/mois</span></div>
                </div>

                {/* Axel */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md p-4 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 to-teal-500" />
                  <div className="flex items-center gap-2 mb-2">
                    <img src="/axel.png" alt="Axel" className="w-8 h-8 rounded-full object-cover ring-2 ring-emerald-400/40" />
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200">Axel</div>
                  </div>
                  <div className="text-[10px] text-slate-500 mb-2">Commercial · Sourcing</div>
                  <div className="text-xl font-bold text-emerald-600">9,90 €<span className="text-[10px] font-normal text-slate-400">/mois</span></div>
                </div>

                {/* John */}
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md p-4 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-400 to-indigo-500" />
                  <div className="flex items-center gap-2 mb-2">
                    <img src="/john.png" alt="John" className="w-8 h-8 rounded-full object-cover ring-2 ring-blue-400/40" />
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-200">John</div>
                  </div>
                  <div className="text-[10px] text-slate-500 mb-2">Social Media · 33 plateformes</div>
                  <div className="text-xl font-bold text-blue-600">9,90 €<span className="text-[10px] font-normal text-slate-400">/mois</span></div>
                </div>
              </div>
            </div>
            </div>
        </section>
    );
}

function HeroVisual() {
    return (
        <div className="relative w-full max-w-xl mx-auto perspective-1000">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-blue-500/15 filter blur-[100px] rounded-full pointer-events-none" />

            <motion.div
                className="relative z-10 bg-white/80 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/60 overflow-hidden"
                initial={{ y: 20 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.8, type: 'spring' }}
            >
                <div className="absolute inset-0 bg-linear-to-tr from-white/0 via-white/40 to-white/0 animate-shimmer-slow pointer-events-none" />

                {/* Split horizontal : Tableau | Agents */}
                <div className="flex flex-col md:flex-row">
                    {/* Gauche — Tableur Excel-like */}
                    <div className="flex-1 p-4 border-r border-slate-100">
                        <div className="flex items-center gap-2 mb-3">
                            <Database className="w-4 h-4 text-blue-600" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">2,5M données traitées</span>
                        </div>
                        <div className="overflow-hidden rounded-lg border border-slate-200">
                            <table className="w-full text-[9px]">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="text-left px-2 py-1.5 font-bold text-slate-600">Entreprise</th>
                                        <th className="text-left px-2 py-1.5 font-bold text-slate-600">Contact</th>
                                        <th className="text-right px-2 py-1.5 font-bold text-slate-600">Score</th>
                                        <th className="text-center px-2 py-1.5 font-bold text-slate-600">Statut</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[
                                        { company: 'Artisans BTP Paris', contact: 'Sophie M.', score: 92, status: 'Qualifié' },
                                        { company: 'EURL Dupont Renov', contact: 'Paul D.', score: 88, status: 'Appelé' },
                                        { company: 'SARL Batinext', contact: 'Léa K.', score: 76, status: 'Email' },
                                        { company: 'Menuiserie Moderne', contact: 'Marc T.', score: 95, status: 'RDV' },
                                        { company: 'Plomberie Express', contact: 'Emma L.', score: 71, status: 'Contact' },
                                        { company: 'ElectroBat Lyon', contact: 'Hugo R.', score: 84, status: 'Qualifié' },
                                        { company: 'Charpente Duralp', contact: 'Sara B.', score: 69, status: 'Email' },
                                        { company: 'Peinture Pro IDF', contact: 'Lucas N.', score: 91, status: 'RDV' },
                                        { company: 'Isolation Thermix', contact: 'Chloe V.', score: 78, status: 'Appelé' },
                                    ].map((row, i) => (
                                        <tr key={i} className="border-b border-slate-100 hover:bg-blue-50/50 transition-colors">
                                            <td className="px-2 py-1.5 font-semibold text-slate-800">{row.company}</td>
                                            <td className="px-2 py-1.5 text-slate-500">{row.contact}</td>
                                            <td className="px-2 py-1.5 text-right">
                                                <span className={`font-bold ${row.score >= 90 ? 'text-emerald-600' : row.score >= 80 ? 'text-blue-600' : 'text-amber-600'}`}>
                                                    {row.score}
                                                </span>
                                            </td>
                                            <td className="px-2 py-1.5 text-center">
                                                <span className={`inline-block px-1.5 py-0.5 rounded-full text-[7px] font-bold
                                                    ${row.status === 'Qualifié' ? 'bg-emerald-100 text-emerald-700' : ''}
                                                    ${row.status === 'Appelé' ? 'bg-blue-100 text-blue-700' : ''}
                                                    ${row.status === 'Email' ? 'bg-purple-100 text-purple-700' : ''}
                                                    ${row.status === 'RDV' ? 'bg-amber-100 text-amber-700' : ''}
                                                    ${row.status === 'Contact' ? 'bg-slate-100 text-slate-700' : ''}
                                                `}>{row.status}</span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="flex items-center justify-between mt-2 text-[9px] text-slate-400">
                            <span>1–5 sur 48 342 lignes</span>
                            <div className="flex gap-1">
                                <span className="w-5 h-4 rounded bg-blue-100 text-blue-600 font-bold flex items-center justify-center">1</span>
                                <span className="w-5 h-4 rounded bg-slate-50 flex items-center justify-center">2</span>
                                <span className="w-5 h-4 rounded bg-slate-50 flex items-center justify-center">3</span>
                                <span className="w-5 h-4 rounded bg-slate-50 flex items-center justify-center">...</span>
                            </div>
                        </div>
                    </div>

                    {/* Droite — Pipeline multi-agents */}
                    <div className="w-full md:w-52 p-4 bg-gradient-to-b from-slate-50 to-white flex flex-col justify-center">
                        <div className="flex items-center gap-2 mb-4">
                            <Bot className="w-4 h-4 text-indigo-600" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Agents IA</span>
                        </div>
                        <div className="space-y-0">
                            {agents.map((agent, i) => (
                                <motion.div
                                    key={agent.id}
                                    className="flex items-center gap-3"
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.5 + i * 0.2 }}
                                >
                                    <div className="flex flex-col items-center">
                                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${agent.gradient} p-0.5 shadow-lg`}>
                                            <img src={`/${agent.id}.png`} alt={agent.name} className="w-full h-full rounded-xl object-cover" />
                                        </div>
                                        {i < agents.length - 1 && (
                                            <div className="w-0.5 h-6 bg-gradient-to-b from-slate-300 to-slate-200 my-1" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-slate-800">{agent.name}</span>
                                            <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-gradient-to-r ${agent.gradient} text-white`}>
                                                {agent.role}
                                            </span>
                                        </div>
                                        <div className="text-[9px] text-slate-500 mt-0.5">{agent.desc}</div>
                                        {i < agents.length - 1 && (
                                            <div className="flex items-center gap-1 mt-0.5">
                                                <span className="text-[8px] text-slate-400 font-medium">Terminé</span>
                                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                                            </div>
                                        )}
                                        {i === agents.length - 1 && (
                                            <div className="flex items-center gap-1 mt-0.5">
                                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                                                <span className="text-[8px] text-amber-600 font-medium">En cours</span>
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </div>
            </motion.div>

            {/* Floating Cards */}
            <FloatingCard
                icon={Sparkles}
                text="Scoring IA terminé"
                subtext="2 543 leads notés"
                color="bg-indigo-500"
                position="-top-5 -right-5"
                delay={1}
            />
            <FloatingCard
                icon={CheckCircle2}
                text="Pipeline actif"
                subtext="3 agents en production"
                color="bg-emerald-500"
                position="-bottom-5 -left-5"
                delay={1.5}
            />

            <svg className="absolute inset-0 pointer-events-none -z-10 overflow-visible">
                <motion.path
                    d="M 100 100 Q 150 50 200 100"
                    fill="none"
                    stroke="url(#gradient-line)"
                    strokeWidth="2"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.2 }}
                    transition={{ duration: 2, delay: 0.5 }}
                />
                <defs>
                    <linearGradient id="gradient-line" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0" />
                        <stop offset="50%" stopColor="#6366f1" stopOpacity="1" />
                        <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
                    </linearGradient>
                </defs>
            </svg>
        </div>
    );
}

interface FloatingCardProps {
    icon: LucideIcon;
    text: string;
    subtext: string;
    color: string;
    position: string;
    delay: number;
}

function FloatingCard({ icon: Icon, text, subtext, color, position, delay }: FloatingCardProps) {
    return (
        <motion.div
            className={`absolute ${position} z-20 bg-white rounded-2xl shadow-xl border border-white/50 p-3 flex items-center gap-3 pr-6`}
            initial={{ opacity: 0, y: 20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay, type: 'spring', stiffness: 200 }}
            whileHover={{ scale: 1.05, y: -5 }}
        >
            <div className={`w-10 h-10 rounded-full ${color} flex items-center justify-center text-white shadow-lg`}>
                <Icon className="w-5 h-5" />
            </div>
            <div>
                <div className="text-xs font-bold text-gray-900">{text}</div>
                <div className="text-[10px] text-gray-500 font-medium">{subtext}</div>
            </div>
        </motion.div>
    );
}

export default Hero;
