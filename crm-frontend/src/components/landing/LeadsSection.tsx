
import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { Target, Sparkles, CheckCircle, Building2, MapPin, Brain, Database, Globe } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export default function LeadsSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.0', { returnObjects: true }) as Record<string, any>;

  const pipelineSteps = [
    { icon: Database, label: 'Import CSV', status: 'Terminé', statusColor: 'text-emerald-500', bg: 'bg-emerald-50' },
    { icon: Building2, label: 'SIRENE', status: '8,234 leads', statusColor: 'text-blue-500', bg: 'bg-blue-50' },
    { icon: MapPin, label: 'Google Maps', status: '5,678 leads', statusColor: 'text-purple-500', bg: 'bg-purple-50' },
    { icon: Brain, label: 'Scoring IA', status: '7,890 notés', statusColor: 'text-amber-500', bg: 'bg-amber-50' },
  ];

  const enrichmentStats = [
    { label: 'Emails enrichis', value: '8,234', percent: '66%' },
    { label: 'Téléphones ajoutés', value: '5,678', percent: '45%' },
    { label: 'Entreprises enrichies', value: '7,890', percent: '63%' },
    { label: 'Avis Google extraits', value: '12,4K', percent: '38%' },
  ];

  return (
    <FeatureSection
      id="leads"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={Target}
      gradient="from-emerald-500 to-teal-600"
      iconColor="text-emerald-500"
      bgColor="bg-emerald-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={true}
      pricing={
        <div className="flex items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-linear-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-xs font-bold">Pro</div>
            <div>
              <div className="font-semibold text-slate-800">Allax Lead Pro</div>
              <div className="text-emerald-600 font-bold">0,02 € / lead</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-linear-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">Max</div>
            <div>
              <div className="font-semibold text-slate-800">Allax Lead Max</div>
              <div className="text-purple-600 font-bold">0,25 € / lead</div>
            </div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-emerald-500 to-teal-600">
        <div className="w-full h-full bg-linear-to-br from-emerald-50 to-teal-50 p-4 md:p-6 flex flex-col justify-center">
          <div className="bg-white rounded-lg shadow-sm border border-emerald-200 overflow-hidden">

            {/* Header */}
            <div className="bg-linear-to-r from-emerald-500 to-teal-600 text-white p-3 md:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs opacity-90 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Pipeline · Multisource
                  </div>
                  <div className="text-base md:text-lg font-bold">leads_database.csv</div>
                </div>
                <span className="text-[10px] font-bold bg-white/20 px-2 py-1 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-300 animate-pulse" />
                  IN_PROGRESS
                </span>
              </div>
              <div className="text-xs opacity-80 mt-1">12,450 lignes · enrichissement multisource</div>
            </div>

            {/* Pipeline Steps - from real API backend */}
            <div className="p-3 md:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1">
                <Globe size={12} className="text-emerald-500" />
                Pipeline API
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {pipelineSteps.map((step, idx) => (
                  <motion.div
                    key={step.label}
                    className={`${step.bg} rounded-lg p-2 text-center border border-transparent`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 + idx * 0.08 }}
                    whileHover={{ scale: 1.05 }}
                  >
                    <step.icon className={`w-3.5 h-3.5 ${step.statusColor} mx-auto mb-1`} />
                    <div className="text-[9px] font-semibold text-slate-700">{step.label}</div>
                    <div className={`text-[8px] font-medium ${step.statusColor}`}>{step.status}</div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Divider */}
            <div className="mx-3 md:mx-4 h-px bg-emerald-100" />

            {/* Enrichment Stats */}
            <div className="p-3 md:p-4 space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Résultats enrichissement</div>
              {enrichmentStats.map((item, index) => (
                <motion.div
                  key={item.label}
                  className="bg-emerald-50 rounded-lg p-2 border border-emerald-100"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + index * 0.08 }}
                >
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span className="text-slate-600 font-medium">{item.label}</span>
                    <span className="text-emerald-600 font-bold">{item.value}</span>
                  </div>
                  <div className="w-full bg-emerald-200 rounded-full h-1.5">
                    <div
                      className="bg-linear-to-r from-emerald-500 to-teal-600 h-1.5 rounded-full"
                      style={{ width: item.percent }}
                    />
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Footer - Quality Score */}
            <div className="border-t border-emerald-100 p-3 md:p-4 bg-linear-to-r from-emerald-500 to-teal-600 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] opacity-80 flex items-center gap-1">
                    <Brain size={12} />
                    Score qualité moyen (scoring IA)
                  </div>
                  <div className="text-xl md:text-2xl font-bold">8.7/10</div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-[9px] font-bold bg-white/20 px-2 py-1 rounded-md">API</div>
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center border-2 border-white/30">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}