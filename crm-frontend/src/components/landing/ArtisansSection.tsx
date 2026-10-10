import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { Wrench, Search, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

const artisans = [
  { name: 'Plomberie Martin', trade: 'Plomberie', dept: '75 · Paris', status: 'Disponible', statusColor: 'bg-green-400' },
  { name: 'Élec Dupont & Fils', trade: 'Électricité', dept: '92 · Hauts-de-Seine', status: 'Disponible', statusColor: 'bg-green-400' },
  { name: 'Chauffage Bernard', trade: 'Chauffage', dept: '78 · Yvelines', status: 'En intervention', statusColor: 'bg-amber-400' },
  { name: 'SARL Lefèvre', trade: 'Plomberie & Chauffage', dept: '95 · Val-d\'Oise', status: 'Disponible', statusColor: 'bg-green-400' },
];

const tracking = [
  { label: 'RC Pro', date: 'Expire le 15/09/2026', status: 'À jour', statusColor: 'bg-green-400' },
  { label: 'Décennale', date: 'Expire le 02/03/2027', status: 'À jour', statusColor: 'bg-green-400' },
  { label: 'URSSAF', date: 'Échéance dans 30 jours', status: 'Relance envoyée', statusColor: 'bg-amber-400' },
];

export default function ArtisansSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.2', { returnObjects: true }) as Record<string, any>;

  return (
    <FeatureSection
      id="artisans"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={Wrench}
      gradient="from-amber-500 to-orange-600"
      iconColor="text-amber-500"
      bgColor="bg-amber-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={true}
      pricing={
        <div className="flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-slate-800">Allax artisans</div>
            <div className="text-amber-600 font-bold">29,90 € / mois</div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-amber-500 to-orange-600">
        <div className="w-full h-full bg-linear-to-br from-amber-50 to-orange-50 overflow-y-auto">
          <div className="p-3 md:p-4 space-y-3">

            {/* Stats row */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: '+10k', label: 'artisans vérifiés', color: 'text-amber-600', bg: 'bg-amber-100' },
                { value: '~20', label: 'métiers couverts', color: 'text-orange-600', bg: 'bg-orange-100' },
                { value: '8', label: 'pièces contrôlées / artisan', color: 'text-amber-600', bg: 'bg-amber-100' },
              ].map((stat, i) => (
                <motion.div
                  key={stat.label}
                  className={`${stat.bg} rounded-lg p-2.5 text-center border border-amber-200/50`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.08 }}
                >
                  <div className={`text-lg md:text-xl font-bold ${stat.color}`}>{stat.value}</div>
                  <div className="text-[9px] md:text-[10px] text-amber-800/70 leading-tight">{stat.label}</div>
                </motion.div>
              ))}
            </div>

            {/* Par zone et par métier */}
            <div className="bg-white rounded-xl shadow-sm border border-amber-200 overflow-hidden">
              <div className="bg-linear-to-r from-amber-500 to-orange-600 text-white px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  <span className="text-xs font-bold uppercase tracking-wider">Recherche ciblée</span>
                </div>
              </div>
              <div className="p-3 space-y-2">
                <div className="flex gap-1.5">
                  {[
                    { label: 'Métier · PLOM', color: 'bg-amber-100 text-amber-700 border-amber-200' },
                    { label: 'Dép. · 75', color: 'bg-orange-100 text-orange-700 border-orange-200' },
                    { label: 'Région · IDF', color: 'bg-amber-100 text-amber-700 border-amber-200' },
                  ].map((f) => (
                    <span key={f.label} className={`text-[9px] font-semibold px-2 py-1 rounded-full border ${f.color}`}>
                      {f.label}
                    </span>
                  ))}
                </div>
                <div className="space-y-1">
                  {artisans.map((a, i) => (
                    <motion.div
                      key={a.name}
                      className="flex items-center justify-between p-2 rounded-lg bg-amber-50/50 border border-amber-100"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5 + i * 0.06 }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 truncate">{a.name}</div>
                        <div className="text-[9px] text-slate-500 flex items-center gap-1">
                          <span>{a.trade}</span>
                          <span className="text-slate-300">·</span>
                          <span>{a.dept}</span>
                        </div>
                      </div>
                      <span className={`w-1.5 h-1.5 rounded-full ${a.statusColor} shrink-0`} />
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>

            {/* Toujours à jour */}
            <div className="bg-white rounded-xl shadow-sm border border-amber-200 overflow-hidden">
              <div className="bg-linear-to-r from-amber-500 to-orange-600 text-white px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="text-xs font-bold uppercase tracking-wider">Toujours à jour</span>
                </div>
                <span className="text-[9px] bg-white/20 px-1.5 py-0.5 rounded-full font-bold">8 pièces / artisan</span>
              </div>
              <div className="p-3 space-y-1.5">
                <p className="text-[10px] text-slate-600 mb-1.5">
                  Les échéances des attestations sont suivies en continu et les artisans relancés.
                </p>
                {tracking.map((item, i) => (
                  <motion.div
                    key={item.label}
                    className="flex items-center justify-between p-2 rounded-lg bg-amber-50/50 border border-amber-100"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.9 + i * 0.08 }}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${item.statusColor}`} />
                      <div>
                        <div className="text-[10px] font-semibold text-slate-700">{item.label}</div>
                        <div className="text-[8px] text-slate-400">{item.date}</div>
                      </div>
                    </div>
                    <span className="text-[8px] font-semibold text-slate-500">{item.status}</span>
                  </motion.div>
                ))}
                <div className="flex items-center gap-1 text-[8px] text-amber-600 font-medium justify-center pt-1">
                  <RefreshCw className="w-2.5 h-2.5" />
                  Statut réseau tenu à jour en permanence
                </div>
              </div>
            </div>

          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}
