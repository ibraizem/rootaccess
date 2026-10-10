import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { Megaphone, Phone, Mail, MessageSquare, Target, CheckCircle2, Clock, Heart, Eye, BarChart3 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export default function CampaignsSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.1', { returnObjects: true }) as Record<string, any>;
  const channels = [
    { icon: Phone, label: 'Appels', count: '1,234', sub: 'passés', status: 'En cours', statusColor: 'bg-green-400' },
    { icon: Mail, label: 'Email', count: '3,456', sub: 'envoyés', status: '24% ouvert', statusColor: 'bg-blue-400' },
    { icon: MessageSquare, label: 'SMS', count: '2,890', sub: 'livrés', status: '12% conv.', statusColor: 'bg-amber-400' },
  ];

  const socialKpis = [
    { icon: CheckCircle2, value: '48', label: 'Posts publiés', color: 'text-emerald-500', bg: 'bg-emerald-50', change: '+12%' },
    { icon: Clock, value: '12', label: 'Programmés', color: 'text-blue-500', bg: 'bg-blue-50', change: '+5%' },
    { icon: Heart, value: '2.4K', label: 'Engagements', color: 'text-red-500', bg: 'bg-red-50', change: '+8%' },
    { icon: Eye, value: '48K', label: 'Impressions', color: 'text-purple-500', bg: 'bg-purple-50', change: '+23%' },
  ];

  const platforms = [
    { name: 'LinkedIn', gradient: 'from-blue-600 to-blue-800', initial: 'in' },
    { name: 'X', gradient: 'from-slate-800 to-slate-700', initial: 'X' },
    { name: 'Instagram', gradient: 'from-pink-500 to-purple-600', initial: 'Ig' },
    { name: 'Facebook', gradient: 'from-blue-500 to-blue-700', initial: 'Fb' },
  ];

  return (
    <FeatureSection
      id="campaigns"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={Megaphone}
      gradient="from-rose-500 to-pink-600"
      iconColor="text-rose-500"
      bgColor="bg-rose-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={false}
      pricing={
        <div className="flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-pink-500 to-rose-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-slate-800">Social Media Agent</div>
            <div className="text-pink-600 font-bold">9,90 € / mois <span className="text-[10px] font-normal text-slate-400">(nécessite AI Agents)</span></div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-rose-500 to-pink-600">
        <div className="w-full h-full bg-linear-to-br from-rose-50 to-pink-50 p-4 md:p-6 flex flex-col justify-center">
          <div className="bg-white rounded-lg shadow-sm border border-rose-200 overflow-hidden">

            {/* Header */}
            <div className="bg-linear-to-r from-rose-500 to-pink-600 text-white p-3 md:p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs opacity-90 font-medium">Campagne Active</div>
                  <div className="text-base md:text-lg font-bold">Prospection Multicanal</div>
                </div>
                <span className="text-[10px] font-bold bg-white/20 px-2 py-1 rounded-full">Q2 2026</span>
              </div>
            </div>

            {/* Social KPIs - from real SocialDashboard */}
            <div className="p-3 md:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1">
                <BarChart3 size={12} className="text-rose-500" />
                Social Analytics
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {socialKpis.map((kpi, idx) => (
                  <motion.div
                    key={kpi.label}
                    className={`${kpi.bg} rounded-lg p-2 text-center border border-transparent`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 + idx * 0.08 }}
                    whileHover={{ scale: 1.05 }}
                  >
                    <kpi.icon className={`w-3 h-3 ${kpi.color} mx-auto mb-0.5`} />
                    <div className="text-xs md:text-sm font-bold text-slate-800">{kpi.value}</div>
                    <div className="text-[8px] md:text-[10px] text-slate-500 leading-tight">{kpi.label}</div>
                    <div className="text-[8px] font-semibold text-green-600">{kpi.change}</div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Divider */}
            <div className="mx-3 md:mx-4 h-px bg-rose-100" />

            {/* Campaign channels - enriched from real module */}
            <div className="p-3 md:p-4">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Canaux de prospection</div>
              <div className="grid grid-cols-3 gap-2">
                {channels.map((channel, index) => (
                  <motion.div
                    key={channel.label}
                    className="bg-slate-50 rounded-lg p-2.5 border border-slate-100"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + index * 0.1 }}
                    whileHover={{ scale: 1.02 }}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <channel.icon className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-[10px] font-semibold text-slate-700">{channel.label}</span>
                    </div>
                    <div className="text-base font-bold text-slate-800">{channel.count}</div>
                    <div className="text-[9px] text-slate-400">{channel.sub}</div>
                    <div className="flex items-center gap-1 mt-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${channel.statusColor}`} />
                      <span className="text-[9px] font-medium text-slate-500">{channel.status}</span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Platform badges - from real social module */}
            <div className="mx-3 md:mx-4 mb-2">
              <div className="flex flex-wrap gap-1">
                {platforms.map((p) => (
                  <span
                    key={p.name}
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[9px] font-bold text-white bg-gradient-to-r ${p.gradient} shadow-sm`}
                  >
                    {p.initial}
                  </span>
                ))}
              </div>
            </div>

            {/* Conversion + CTA */}
            <div className="px-3 md:px-4 pb-3">
              <div className="bg-rose-50 rounded-lg p-2.5 border border-rose-100">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-medium text-slate-600">Taux de conversion global</span>
                  <span className="text-xs font-bold text-rose-600">18.5%</span>
                </div>
                <div className="w-full bg-rose-200 rounded-full h-1.5">
                  <div className="bg-linear-to-r from-rose-500 to-pink-600 h-1.5 rounded-full" style={{ width: '18.5%' }} />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-rose-100 p-3 md:p-4 bg-rose-50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-rose-500" />
                  <span className="text-xs text-slate-600 font-medium">Leads contactés</span>
                </div>
                <span className="text-sm font-bold text-rose-600">2,847 aujourd'hui</span>
              </div>
            </div>

          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}
