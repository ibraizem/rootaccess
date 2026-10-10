import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Sparkles, Check, MessageSquare, Zap,
  Bot, Share2, Globe, WalletCards, Rocket, Star,
  ChevronRight, Play,
} from 'lucide-react';
import MarketingPageShell from '@/components/landing/MarketingPageShell';

interface AgentDef {
  id: string;
  name: string;
  role: string;
  desc: string;
  features: string[];
  gradient: string;
  darkGradient: string;
  iconBg: string;
  mockUser: string;
  mockAgent: string;
  mockAgentNote?: string;
}

const agents: AgentDef[] = [
  {
    id: 'emma', name: 'Emma', role: 'Standardiste',
    desc: 'Plus jamais un appel manqué. Je décroche vos appels 24h/24 et je réponds par message à vos clients. Je qualifie chaque demande, je place les rendez-vous dans votre agenda et je vous envoie un compte-rendu après chaque échange.',
    features: ['Décroche vos appels 24h/24, 7j/7', 'Répond sur votre site et sur WhatsApp', 'Prend les rendez-vous dans votre agenda', 'Transfert qualifié vers l\'humain avec contexte'],
    gradient: 'from-purple-500 to-pink-600',
    darkGradient: 'from-purple-950/80 to-pink-950/80',
    iconBg: 'bg-purple-100',
    mockUser: 'Un client appelle pour demander un devis plomberie.',
    mockAgent: 'Appel traité. J\'ai qualifié le besoin (réparation fuite, urgence, Paris 11ème), créé le contact dans le CRM et pris RDV pour demain 9h. Contexte transmis à l\'équipe.',
  },
  {
    id: 'thomas', name: 'Thomas', role: 'Stratégie',
    desc: 'Votre chef d\'orchestre. Je gère vos campagnes de A à Z : j\'analyse le marché, je rédige vos emails, newsletters et landing pages, je vérifie la conformité KBIS/URSSAF et j\'optimise votre SEO. Je pilote aussi vos autres agents depuis une seule conversation.',
    features: ['Analyse le marché et la concurrence', 'Rédige emails, newsletters & landing pages', 'Vérifie conformité KBIS/URSSAF & audit SEO', 'Orchestre Axel, John & Emma'],
    gradient: 'from-violet-600 to-purple-600',
    darkGradient: 'from-violet-950/80 to-purple-950/80',
    iconBg: 'bg-violet-100',
    mockUser: 'Analyse le marché de la platrierie en Île-de-France et crée une campagne complète.',
    mockAgent: 'Marché analysé : 142 entreprises, 3 segments. Emails, newsletter et landing page générés. Conformité KBIS vérifiée. SEO audit terminé. Axel → sourcing, John → contenu social.',
  },
  {
    id: 'axel', name: 'Axel', role: 'Commercial + Sourcing',
    desc: 'Vos opportunités se multiplient toutes seules. Je découvre vos prospects via Google Maps et LinkedIn, j\'automatise les demandes de connexion, je rédige les messages personnalisés et je place les rendez-vous qualifiés dans votre agenda.',
    features: ['Trouve vos prospects via Google Maps', 'Découvre les profils sur LinkedIn', 'Automatise les demandes de connexion', 'Rédige messages & argumentaires sur mesure', 'Planifie les RDV dans votre agenda'],
    gradient: 'from-emerald-500 to-teal-600',
    darkGradient: 'from-emerald-950/80 to-teal-950/80',
    iconBg: 'bg-emerald-100',
    mockUser: 'Trouve-moi 50 électriciens en région parisienne et automatise les prises de contact.',
    mockAgent: '52 électriciens trouvés via Maps. 89 profils LinkedIn identifiés. Demandes de connexion automatiques envoyées. Messages personnalisés rédigés. 12 RDV qualifiés planifiés.',
  },
  {
    id: 'john', name: 'John', role: 'Social Media',
    desc: 'Je gère vos réseaux sociaux de A à Z. Je planifie vos posts sur 33 plateformes, je construis votre audience, je capture vos leads et je fais croître votre activité. Je mesure vos performances avec des analytics détaillés et je vous conseille pour maximiser votre portée.',
    features: ['Planifie sur 33 plateformes (LinkedIn, Instagram, TikTok, YouTube, X…)', 'Construit votre audience & capture des leads', 'Mesure performances avec analytics détaillés', 'Conseille stratégie & optimise la croissance'],
    gradient: 'from-blue-600 to-indigo-600',
    darkGradient: 'from-blue-950/80 to-indigo-950/80',
    iconBg: 'bg-blue-100',
    mockUser: 'Crée 5 posts LinkedIn et Instagram pour cette semaine.',
    mockAgent: '5 posts planifiés sur LinkedIn, Instagram, TikTok et Twitter. Audience : +340 nouveaux abonnés cette semaine. +12% d\'engagement. Rapport de performance envoyé.',
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

function AgentSection({ agent, index }: { agent: AgentDef; index: number }) {
  const isReversed = index % 2 === 1;

  return (
    <motion.div
      className="relative overflow-hidden"
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.6 }}
    >
      {/* Background gradient per agent */}
      <div className={`absolute inset-0 bg-linear-to-br ${agent.darkGradient} opacity-[0.03]`} />

      <div className={`relative z-10 max-w-7xl mx-auto px-4 py-16 md:py-24 flex flex-col ${isReversed ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-12 md:gap-16`}>
        {/* Left: Avatar + Info */}
        <div className="flex-1 text-center md:text-left space-y-6">
          <motion.div
            initial={{ opacity: 0, x: isReversed ? 30 : -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="flex flex-col md:flex-row items-center md:items-start gap-5"
          >
            <div className="relative shrink-0">
              <div className={`w-24 h-24 md:w-28 md:h-28 rounded-3xl overflow-hidden shadow-xl ring-2 ring-white/80 bg-linear-to-br ${agent.gradient} p-[2px]`}>
                <div className="w-full h-full rounded-[22px] overflow-hidden bg-white">
                  <img src={`/${agent.id}.png`} alt={agent.name} className="w-full h-full object-cover" />
                </div>
              </div>
              <div className={`absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-linear-to-br ${agent.gradient} flex items-center justify-center shadow-md`}>
                <Zap className="w-4 h-4 text-white" />
              </div>
            </div>
            <div>
              <span className={`inline-block text-xs font-bold tracking-widest uppercase bg-linear-to-r ${agent.gradient} bg-clip-text text-transparent mb-1`}>
                {agent.role}
              </span>
              <h3 className="text-3xl md:text-4xl font-bold text-foreground">{agent.name}</h3>
            </div>
          </motion.div>

          <motion.p
            className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-lg mx-auto md:mx-0"
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            {agent.desc}
          </motion.p>

          <motion.div
            className="space-y-3"
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            {agent.features.map((feat, j) => (
              <div key={j} className="flex items-start gap-3 text-sm md:text-base">
                <div className={`w-6 h-6 rounded-full bg-linear-to-br ${agent.gradient} flex items-center justify-center shrink-0 mt-0.5 shadow-sm`}>
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                </div>
                <span className="text-foreground/80">{feat}</span>
              </div>
            ))}
          </motion.div>

          <motion.div
            className="pt-2 flex flex-col sm:flex-row gap-3 justify-center md:justify-start"
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <Link
              to={`/ai/${agent.id}`}
              className={`group inline-flex items-center justify-center gap-2 bg-linear-to-r ${agent.gradient} text-white px-6 py-3 text-sm font-semibold rounded-xl shadow-md hover:shadow-lg transition-all duration-300`}
            >
              <Play className="w-4 h-4" />
              <span>Activer {agent.name}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </motion.div>
        </div>

        {/* Right: Mock conversation */}
        <motion.div
          className="flex-1 w-full max-w-lg"
          initial={{ opacity: 0, x: isReversed ? -30 : 30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <div className="bg-white rounded-2xl border border-gray-100 shadow-xl shadow-black/5 overflow-hidden">
            {/* Mock header */}
            <div className={`px-5 py-3 bg-linear-to-r ${agent.gradient} flex items-center gap-3`}>
              <div className="w-8 h-8 rounded-full overflow-hidden ring-2 ring-white/40 bg-white/20">
                <img src={`/${agent.id}.png`} alt="" className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white truncate">{agent.name}</p>
                <p className="text-[11px] text-white/70">Agent IA · En ligne</p>
              </div>
              <div className="flex gap-1">
                <div className="w-2 h-2 rounded-full bg-white/50" />
                <div className="w-2 h-2 rounded-full bg-white/50" />
                <div className="w-2 h-2 rounded-full bg-white/50" />
              </div>
            </div>

            {/* Chat body */}
            <div className="p-5 space-y-4 bg-gray-50/50 min-h-[200px]">
              {/* User message */}
              <div className="flex items-start gap-2.5 justify-end">
                <div className="bg-blue-500 text-white rounded-2xl rounded-br-md px-4 py-2.5 max-w-[85%]">
                  <p className="text-sm leading-relaxed">{agent.mockUser}</p>
                </div>
                <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold text-gray-500">VOUS</span>
                </div>
              </div>

              {/* Typing indicator */}
              <motion.div
                className="flex items-center gap-1.5 px-1"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.5 }}
              >
                <motion.div
                  className="flex gap-1"
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                >
                  <div className={`w-1.5 h-1.5 rounded-full bg-linear-to-r ${agent.gradient}`} style={{ background: 'linear-gradient(to right, var(--tw-gradient-stops))' }} />
                  <div className={`w-1.5 h-1.5 rounded-full`} style={{ background: 'linear-gradient(to right, var(--tw-gradient-stops))' }} />
                  <div className={`w-1.5 h-1.5 rounded-full`} style={{ background: 'linear-gradient(to right, var(--tw-gradient-stops))' }} />
                </motion.div>
                <span className="text-[11px] text-gray-400">{agent.name} réfléchit...</span>
              </motion.div>

              {/* Agent response */}
              <motion.div
                className="flex items-start gap-2.5"
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.7, duration: 0.4 }}
              >
                <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 ring-1 ring-gray-200 bg-white">
                  <img src={`/${agent.id}.png`} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="bg-white border border-gray-100 rounded-2xl rounded-bl-md px-4 py-2.5 max-w-[85%] shadow-sm">
                  <p className="text-sm text-gray-700 leading-relaxed">{agent.mockAgent}</p>
                </div>
              </motion.div>
            </div>

            {/* Mock footer */}
            <div className="px-5 py-3 border-t border-gray-100 bg-white flex items-center gap-2">
              <div className="flex-1 bg-gray-100 rounded-full px-4 py-2 text-xs text-gray-400">
                Tapez votre message...
              </div>
              <div className={`w-8 h-8 rounded-full bg-linear-to-br ${agent.gradient} flex items-center justify-center`}>
                <ArrowRight className="w-3.5 h-3.5 text-white" />
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

export default function AiAgentsPage() {
  const title = 'Agents IA — Allax CRM';
  const description = 'Découvrez nos 4 agents IA spécialisés : Thomas (Stratégie), Axel (Commercial + Sourcing), John (Social Media) et Emma (Standardiste) — pour automatiser votre prospection de A à Z.';
  const canonical = 'https://allax.ai/ai-agents';

  return (
    <MarketingPageShell
      title={title}
      description={description}
      canonical={canonical}
    >
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="absolute top-[-200px] left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-blue-400/10 rounded-full blur-[120px]" />
        <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 py-16 md:py-24">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">

            {/* Bloc texte — gauche */}
            <motion.div
              className="space-y-6 text-center lg:text-left"
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
            >
              <motion.h1
                className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.6 }}
              >
                <span className="text-foreground">Le premier CRM où vos agents IA </span>
                <span className="bg-clip-text text-transparent bg-linear-to-r from-blue-600 via-purple-600 to-cyan-600">
                  gèrent votre croissance en autonomie.
                </span>
              </motion.h1>

              <motion.p
                className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.5 }}
              >
                Prospection multicanal, scraping de leads en temps réel et gestion de vos réseaux sociaux.
                Libérez-vous des tâches répétitives, vos agents vivent et bossent directement dans votre CRM.
              </motion.p>

              <motion.div
                className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.5 }}
              >
                <Link to="/signin"
                  className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-blue-500/25 transition-all duration-300"
                >
                  <Rocket className="w-5 h-5" />
                  <span>Déployer mon équipe IA</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <a href="#"
                  className="inline-flex items-center justify-center gap-2 border-2 border-blue-200 text-blue-700 hover:bg-blue-50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
                >
                  <MessageSquare className="w-5 h-5" />
                  Réserver une démo
                </a>
              </motion.div>
            </motion.div>

            {/* Mockup animé — droite : les 4 agents discutent */}
            <motion.div
              className="relative"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
            >
              <div className="absolute inset-0 bg-linear-to-br from-blue-400/20 via-purple-400/20 to-cyan-400/20 rounded-3xl blur-3xl scale-110" />

              <div className="relative bg-white/90 backdrop-blur-xl rounded-2xl border border-gray-100 shadow-2xl shadow-blue-500/10 overflow-hidden">
                <div className="px-5 py-3 bg-linear-to-r from-blue-600 via-purple-600 to-cyan-600 flex items-center gap-3">
                  <div className="flex gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-red-400" />
                    <div className="w-3 h-3 rounded-full bg-yellow-400" />
                    <div className="w-3 h-3 rounded-full bg-green-400" />
                  </div>
                  <span className="text-xs text-white/80 ml-2 font-medium">Allax Agent Hub — Session active</span>
                </div>

                <div className="flex border-b border-gray-100 bg-gray-50/50">
                  {[
                    { name: 'Emma', color: 'text-purple-600 border-purple-600', active: false },
                    { name: 'Thomas', color: 'text-violet-600 border-violet-600', active: true },
                    { name: 'Axel', color: 'text-emerald-600 border-emerald-600', active: false },
                    { name: 'John', color: 'text-blue-600 border-blue-600', active: false },
                  ].map((tab) => (
                    <div key={tab.name} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 ${tab.active ? tab.color : 'text-gray-400 border-transparent'}`}>
                      <img src={`/${tab.name.toLowerCase()}.png`} alt="" className="w-4 h-4 rounded-full object-cover" />
                      {tab.name}
                    </div>
                  ))}
                </div>

                <div className="p-5 space-y-4 min-h-[280px] bg-gray-50/30">
                  <motion.div className="flex items-start gap-2.5"
                    initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8, duration: 0.4 }}
                  >
                    <img src="/thomas.png" alt="Thomas" className="w-7 h-7 rounded-full object-cover ring-2 ring-violet-200 shrink-0" />
                    <div>
                      <span className="text-[10px] font-semibold text-violet-600 mb-0.5 block">Thomas · Stratégie</span>
                      <div className="bg-violet-50 border border-violet-100 rounded-2xl rounded-bl-md px-4 py-2.5 max-w-sm">
                        <p className="text-sm text-gray-700">Marché analysé. Axel, lance le sourcing sur les électriciens IDF. John, prépare 3 posts LinkedIn.</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div className="flex items-start gap-2.5 justify-end"
                    initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2, duration: 0.4 }}
                  >
                    <div>
                      <span className="text-[10px] font-semibold text-emerald-600 mb-0.5 block text-right">Axel · Commercial</span>
                      <div className="bg-emerald-50 border border-emerald-100 rounded-2xl rounded-br-md px-4 py-2.5 max-w-sm">
                        <p className="text-sm text-gray-700">47 profils identifiés sur Maps. Je lance les demandes de connexion LinkedIn.</p>
                      </div>
                    </div>
                    <img src="/axel.png" alt="Axel" className="w-7 h-7 rounded-full object-cover ring-2 ring-emerald-200 shrink-0" />
                  </motion.div>

                  <motion.div className="flex items-start gap-2.5"
                    initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.6, duration: 0.4 }}
                  >
                    <img src="/john.png" alt="John" className="w-7 h-7 rounded-full object-cover ring-2 ring-blue-200 shrink-0" />
                    <div>
                      <span className="text-[10px] font-semibold text-blue-600 mb-0.5 block">John · Social Media</span>
                      <div className="bg-blue-50 border border-blue-100 rounded-2xl rounded-bl-md px-4 py-2.5 max-w-sm">
                        <p className="text-sm text-gray-700">3 posts planifiés sur LinkedIn et Instagram pour jeudi. Je monitorerai l'engagement.</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div className="flex items-start gap-2.5"
                    initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 2.0, duration: 0.4 }}
                  >
                    <img src="/emma.png" alt="Emma" className="w-7 h-7 rounded-full object-cover ring-2 ring-purple-200 shrink-0" />
                    <div>
                      <span className="text-[10px] font-semibold text-purple-600 mb-0.5 block">Emma · Standardiste</span>
                      <div className="bg-purple-50 border border-purple-100 rounded-2xl rounded-bl-md px-4 py-2.5 max-w-sm">
                        <p className="text-sm text-gray-700">Un client a appelé. RDV pris demain 10h avec Paul D. (artisan BTP, Paris 15ème).</p>
                      </div>
                    </div>
                  </motion.div>
                </div>

                <div className="px-5 py-3 border-t border-gray-100 bg-white flex items-center justify-between">
                  <span className="text-[10px] text-gray-400">Pipeline mis à jour · 3 leads qualifiés aujourd'hui</span>
                  <div className="flex gap-1.5 items-center">
                    <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    <span className="text-[10px] text-green-600 font-medium">4 agents actifs</span>
                  </div>
                </div>
              </div>
            </motion.div>

          </div>
        </div>
      </section>

      {/* Agent sections — limova-style full-width alternating */}
      <section className="relative bg-white pt-16 md:pt-20">
        <div className="max-w-7xl mx-auto">
          <motion.div className="text-center space-y-4 mb-8 px-4"
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-purple-200 bg-purple-50 text-purple-700 text-xs font-semibold tracking-wider uppercase">
              <Bot className="w-3.5 h-3.5" />
              Votre équipe IA complète
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground">
              4 agents spécialisés,<br />
              <span className="text-transparent bg-clip-text bg-linear-to-r from-blue-600 to-purple-600">un seul objectif : votre croissance.</span>
            </h2>
          </motion.div>
        </div>

        {agents.map((agent, i) => (
          <div key={agent.id}>
            {i > 0 && (
              <div className="max-w-7xl mx-auto px-4">
                <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
              </div>
            )}
            <AgentSection agent={agent} index={i} />
          </div>
        ))}
      </section>

      {/* 3 étapes */}
      <section className="relative px-4 py-20 md:py-28 overflow-hidden">
        <div aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-purple-400/5 rounded-full blur-[120px]" />
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">

            {/* Texte — gauche */}
            <motion.div
              className="space-y-6 text-center lg:text-left"
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <motion.div
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-purple-200 bg-purple-50 text-purple-700 text-xs font-semibold tracking-wider uppercase mx-auto lg:mx-0"
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.1, duration: 0.4 }}
              >
                <Rocket className="w-3.5 h-3.5" />
                Démarrage rapide
              </motion.div>

              <motion.h2
                className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight leading-tight"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.2, duration: 0.6 }}
              >
                <span className="text-foreground">Commencez à utiliser Allax Agents </span>
                <span className="bg-clip-text text-transparent bg-linear-to-r from-purple-600 to-pink-600">
                  en 3 étapes.
                </span>
              </motion.h2>

              <motion.p
                className="text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.35, duration: 0.5 }}
              >
                Notre équipe (bien humaine !) vous accompagne pas à pas pour vous aider à prendre en main la plateforme de manière simple et efficace.
              </motion.p>

              <motion.div
                className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.45, duration: 0.5 }}
              >
                <Link to="/signin"
                  className="group inline-flex items-center justify-center gap-2 bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-4 text-base font-semibold rounded-xl shadow-lg shadow-purple-500/25 transition-all duration-300"
                >
                  <Rocket className="w-5 h-5" />
                  <span>Essayer gratuitement</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <a href="#"
                  className="inline-flex items-center justify-center gap-2 border-2 border-purple-200 text-purple-700 hover:bg-purple-50 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
                >
                  <MessageSquare className="w-5 h-5" />
                  Réserver une démo
                </a>
              </motion.div>
            </motion.div>

            {/* 3 mockups — droite, apparaissent 1 à 1 */}
            <div className="relative" style={{ minHeight: 480 }}>

              {/* Étape 1 — Onboarding visio */}
              <motion.div
                className="absolute inset-0"
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.2 }}
              >
                <div className="bg-white rounded-2xl border border-gray-100 shadow-2xl shadow-purple-500/10 overflow-hidden h-full">
                  {/* Header visio */}
                  <div className="px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full overflow-hidden ring-2 ring-white/40">
                        <img src="/emma.png" alt="" className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">Session onboarding</p>
                        <p className="text-[10px] text-white/70">00:12:34</p>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                        <span className="text-[8px] text-white">🎤</span>
                      </div>
                      <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                        <span className="text-[8px] text-white">📹</span>
                      </div>
                      <div className="w-6 h-6 rounded-full bg-red-400 flex items-center justify-center">
                        <span className="text-[8px] text-white font-bold">FIN</span>
                      </div>
                    </div>
                  </div>

                  {/* Corps de la visio */}
                  <div className="relative bg-gray-900 h-36 flex items-center justify-center">
                    <div className="absolute inset-0 bg-gradient-to-br from-purple-900/30 to-pink-900/30" />
                    {/* Avatar agent */}
                    <div className="relative z-10 flex flex-col items-center gap-2">
                      <div className="w-16 h-16 rounded-full overflow-hidden ring-3 ring-purple-400 shadow-lg shadow-purple-500/30">
                        <img src="/emma.png" alt="Agent" className="w-full h-full object-cover" />
                      </div>
                      <span className="text-[10px] font-medium text-white/80">Agent Allax</span>
                      <div className="flex gap-0.5">
                        <motion.div className="w-1 h-3 bg-purple-400 rounded-full" animate={{ scaleY: [1, 2, 1] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0 }} />
                        <motion.div className="w-1 h-3 bg-purple-400 rounded-full" animate={{ scaleY: [1, 2.5, 1] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }} />
                        <motion.div className="w-1 h-3 bg-purple-400 rounded-full" animate={{ scaleY: [1, 1.8, 1] }} transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }} />
                      </div>
                    </div>
                    {/* Vous en petit */}
                    <div className="absolute bottom-2 right-2 z-10">
                      <div className="w-12 h-9 rounded-lg bg-gray-700 border border-gray-600 flex items-center justify-center overflow-hidden">
                        <span className="text-[8px] font-bold text-gray-300">VOUS</span>
                      </div>
                    </div>
                  </div>

                  {/* Sidebar progression */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-white" strokeWidth={3} />
                      </div>
                      <div className="flex-1">
                        <div className="h-2 bg-purple-500 rounded-full w-full" />
                        <span className="text-[10px] text-gray-500 mt-0.5 block">Compte créé</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-white" strokeWidth={3} />
                      </div>
                      <div className="flex-1">
                        <div className="h-2 bg-purple-500 rounded-full w-full" />
                        <span className="text-[10px] text-gray-500 mt-0.5 block">Outils connectés</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-purple-200 flex items-center justify-center shrink-0">
                        <motion.div className="w-2 h-2 rounded-full bg-purple-500" animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                      </div>
                      <div className="flex-1">
                        <div className="h-2 bg-gray-200 rounded-full w-full overflow-hidden">
                          <motion.div className="h-full bg-purple-400 rounded-full" initial={{ width: '0%' }} whileInView={{ width: '60%' }} viewport={{ once: true }} transition={{ duration: 1.5, delay: 0.5 }} />
                        </div>
                        <span className="text-[10px] text-purple-600 font-medium mt-0.5 block">Personnalisation en cours...</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Étape 2 — Configuration (se superpose après delay) */}
              <motion.div
                className="absolute inset-0"
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 1.2 }}
              >
                <div className="bg-white rounded-2xl border border-gray-100 shadow-2xl shadow-violet-500/10 overflow-hidden h-full">
                  {/* Header config */}
                  <div className="px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full overflow-hidden ring-2 ring-white/40">
                        <img src="/thomas.png" alt="" className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">Configuration agents</p>
                        <p className="text-[10px] text-white/70">Thomas orchestre la mise en place</p>
                      </div>
                    </div>
                    <span className="text-[9px] bg-white/20 text-white px-2 py-0.5 rounded-full font-medium">3/5 connectés</span>
                  </div>

                  {/* Liste des intégrations */}
                  <div className="p-4 space-y-2.5">
                    {[
                      { name: 'CRM Allax', status: 'connected', color: 'bg-green-500', icon: '🔗' },
                      { name: 'Email (Gmail/Outlook)', status: 'connected', color: 'bg-green-500', icon: '📧' },
                      { name: 'LinkedIn', status: 'connected', color: 'bg-green-500', icon: '💼' },
                      { name: 'Google Maps API', status: 'configuring', color: 'bg-yellow-500', icon: '🗺️' },
                      { name: 'WhatsApp Business', status: 'pending', color: 'bg-gray-300', icon: '💬' },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center gap-3 p-2 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors">
                        <span className="text-base">{item.icon}</span>
                        <span className="flex-1 text-xs font-medium text-gray-700">{item.name}</span>
                        {item.status === 'connected' && (
                          <div className="flex items-center gap-1">
                            <div className={`w-1.5 h-1.5 rounded-full ${item.color}`} />
                            <span className="text-[9px] text-green-600 font-medium">Connecté</span>
                          </div>
                        )}
                        {item.status === 'configuring' && (
                          <div className="flex items-center gap-1">
                            <motion.div className="w-1.5 h-1.5 rounded-full bg-yellow-500" animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                            <span className="text-[9px] text-yellow-600 font-medium">Configuration...</span>
                          </div>
                        )}
                        {item.status === 'pending' && (
                          <span className="text-[9px] text-gray-400 font-medium">En attente</span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Footer */}
                  <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between">
                    <span className="text-[10px] text-gray-400">Thomas configure vos préférences</span>
                    <div className="flex items-center gap-1.5">
                      <motion.div className="flex gap-0.5" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.2, repeat: Infinity }}>
                        <div className="w-1 h-1 rounded-full bg-violet-500" />
                        <div className="w-1 h-1 rounded-full bg-violet-500" />
                        <div className="w-1 h-1 rounded-full bg-violet-500" />
                      </motion.div>
                      <span className="text-[10px] text-violet-600 font-medium">En cours</span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Étape 3 — Automatisation (se superpose après delay) */}
              <motion.div
                className="absolute inset-0"
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 2.2 }}
              >
                <div className="bg-white rounded-2xl border border-gray-100 shadow-2xl shadow-emerald-500/10 overflow-hidden h-full">
                  {/* Header dashboard */}
                  <div className="px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex -space-x-1.5">
                        <img src="/emma.png" alt="" className="w-6 h-6 rounded-full object-cover ring-2 ring-white/40" />
                        <img src="/thomas.png" alt="" className="w-6 h-6 rounded-full object-cover ring-2 ring-white/40" />
                        <img src="/axel.png" alt="" className="w-6 h-6 rounded-full object-cover ring-2 ring-white/40" />
                        <img src="/john.png" alt="" className="w-6 h-6 rounded-full object-cover ring-2 ring-white/40" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">Dashboard agents</p>
                        <p className="text-[10px] text-white/70">4 agents en action</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-300 animate-pulse" />
                      <span className="text-[9px] text-white/80 font-medium">Live</span>
                    </div>
                  </div>

                  {/* Stats rapides */}
                  <div className="grid grid-cols-3 gap-2 p-4 pb-2">
                    {[
                      { label: 'Leads qualifiés', value: '12', trend: '+4' },
                      { label: 'RDV planifiés', value: '5', trend: '+2' },
                      { label: 'Posts publiés', value: '8', trend: '+3' },
                    ].map((stat, i) => (
                      <div key={i} className="bg-gray-50 rounded-xl p-2.5 text-center">
                        <div className="text-lg font-bold text-gray-900">{stat.value}</div>
                        <div className="text-[9px] text-gray-500">{stat.label}</div>
                        <div className="text-[9px] text-emerald-600 font-semibold">{stat.trend} aujourd'hui</div>
                      </div>
                    ))}
                  </div>

                  {/* Tâches en cours */}
                  <div className="px-4 pb-2 space-y-2">
                    {[
                      { agent: 'Axel', task: 'Sourcing LinkedIn en cours...', dotClass: 'bg-emerald-500', avatar: '/axel.png' },
                      { agent: 'John', task: 'Publication Instagram...', dotClass: 'bg-blue-500', avatar: '/john.png' },
                      { agent: 'Emma', task: 'Appel entrant traité', dotClass: 'bg-purple-500', avatar: '/emma.png' },
                    ].map((task, i) => (
                      <div key={i} className="flex items-center gap-2.5 p-2 rounded-xl bg-gray-50">
                        <img src={task.avatar} alt="" className="w-5 h-5 rounded-full object-cover" />
                        <div className="flex-1 min-w-0">
                          <span className="text-[10px] font-semibold text-gray-700">{task.agent}</span>
                          <span className="text-[10px] text-gray-400 ml-1">{task.task}</span>
                        </div>
                        <motion.div className={`w-1.5 h-1.5 rounded-full ${task.dotClass}`} animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />
                      </div>
                    ))}
                  </div>

                  {/* Footer */}
                  <div className="px-4 py-2.5 border-t border-gray-100 bg-emerald-50/50 flex items-center justify-between mt-auto">
                    <span className="text-[10px] text-emerald-700 font-medium">Pipeline mis à jour automatiquement</span>
                    <div className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span className="text-[10px] text-emerald-600 font-medium">3 leads convertis</span>
                    </div>
                  </div>
                </div>
              </motion.div>

            </div>
          </div>
        </div>
      </section>

      {/* Value Proposition */}
      <section className="relative px-4 py-20 md:py-28 overflow-hidden">
        <div aria-hidden className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-blue-400/5 rounded-full blur-[120px]" />
        <div className="max-w-7xl mx-auto relative z-10">
          <motion.div className="text-center space-y-4 mb-16"
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold tracking-wider uppercase">
              <Star className="w-3.5 h-3.5" />
              Infrastructure Allax
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground">
              Pourquoi les agents Allax sont <span className="text-transparent bg-clip-text bg-linear-to-r from-blue-600 to-cyan-600">plus intelligents</span> ?
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                icon: Globe,
                gradient: 'from-blue-600 to-cyan-600',
                title: 'Data Scraping & Crawling natif',
                desc: 'Vos agents ne devinent pas, ils cherchent. Grâce à nos API intégrées (Google Maps, LinkedIn, Web Crawl), ils se nourrissent de données fraîches et enrichies.'
              },
              {
                icon: Share2,
                gradient: 'from-purple-600 to-pink-600',
                title: 'Multi-canalité intégrée',
                desc: 'LinkedIn, WhatsApp, Email, Téléphonie, Réseaux Sociaux... Vos agents exécutent leurs tâches là où se trouvent vos clients.'
              },
              {
                icon: Bot,
                gradient: 'from-cyan-500 to-blue-600',
                title: 'Au cœur de votre CRM',
                desc: 'Pas de copier-coller ou d\'intégration Zapier bancale. Les agents écrivent, qualifient et mettent à jour votre pipeline Allax en temps réel.'
              },
            ].map((item, i) => (
              <motion.div key={i}
                className="relative group"
                initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
              >
                <div className="bg-white border border-gray-200 rounded-2xl p-8 h-full hover:border-gray-300 hover:shadow-md transition-all duration-300">
                  <div className={`w-14 h-14 rounded-2xl bg-linear-to-br ${item.gradient} flex items-center justify-center mb-6 shadow-md`}>
                    <item.icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-foreground mb-3">{item.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative px-4 py-24 overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-linear-to-br from-blue-600 via-blue-700 to-blue-800" />
        <div aria-hidden className="absolute top-10 left-10 w-40 h-40 bg-white/5 rounded-full blur-3xl" />
        <div aria-hidden className="absolute bottom-10 right-10 w-60 h-60 bg-cyan-400/10 rounded-full blur-3xl" />
        <motion.div className="max-w-3xl mx-auto text-center relative z-10"
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}
        >
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Prêt à déployer votre équipe d'agents IA ?
          </h2>
          <p className="text-lg text-blue-100 mb-8 max-w-2xl mx-auto">
            4 agents IA spécialisés connectés à vos outils, un seul objectif : remplir votre pipeline de leads qualifiés.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/signin"
              className="inline-flex items-center justify-center gap-2 bg-white text-purple-700 hover:bg-blue-50 px-8 py-4 text-base font-semibold rounded-xl shadow-lg transition-all duration-300"
            >
              <Rocket className="w-5 h-5" />
              <span>Démarrer mon essai gratuit</span>
            </Link>
            <a href="#"
              className="inline-flex items-center justify-center gap-2 border-2 border-white/30 text-white hover:bg-white/10 px-8 py-4 text-base font-semibold rounded-xl transition-all duration-300"
            >
              <MessageSquare className="w-5 h-5" />
              Parler à un expert
            </a>
          </div>
        </motion.div>
      </section>
    </MarketingPageShell>
  );
}
