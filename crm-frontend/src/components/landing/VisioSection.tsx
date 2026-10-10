
import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { Video, Mic, MicOff, VideoOff, MonitorUp, PhoneOff, MessageSquare, Circle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export default function VisioSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.3', { returnObjects: true }) as Record<string, any>;

  return (
    <FeatureSection
      id="visio"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={Video}
      gradient="from-red-500 to-rose-600"
      iconColor="text-red-500"
      bgColor="bg-red-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={false}
      pricing={
        <div className="flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-red-500 to-rose-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <div className="text-slate-500 text-xs">Inclus dans la licence CRM</div>
            <div className="text-red-600 font-bold">Gratuit</div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-red-500 to-rose-600">
        <div className="w-full h-full bg-linear-to-br from-red-50 to-rose-50 p-5 flex flex-col justify-center">
          <div className="bg-white rounded-xl shadow-sm border border-red-200 overflow-hidden">

            {/* Header bar */}
            <div className="bg-linear-to-r from-red-500 to-rose-600 text-white px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                <span className="text-xs font-bold uppercase tracking-wider">En direct</span>
              </div>
              <div className="flex items-center gap-2">
                <Circle className="w-3 h-3 text-red-300 fill-red-300 animate-pulse" />
                <span className="text-xs font-mono opacity-90">14:32</span>
              </div>
            </div>

            {/* Video Grid - single composite image */}
            <div className="p-3">
              <div className="rounded-lg overflow-hidden bg-slate-900">
                <img src="/visio.png" alt="Participants en visio" className="w-full h-auto object-cover" />
              </div>
            </div>

            {/* Controls Bar */}
            <motion.div
              className="px-4 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-center gap-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
            >
              <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-gray-100 transition-colors">
                <Mic className="w-4 h-4 text-gray-700" />
              </div>
              <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-gray-100 transition-colors">
                <Video className="w-4 h-4 text-gray-700" />
              </div>
              <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-gray-100 transition-colors">
                <MonitorUp className="w-4 h-4 text-gray-700" />
              </div>
              <div className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-gray-100 transition-colors relative">
                <MessageSquare className="w-4 h-4 text-gray-700" />
                <div className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 rounded-full text-[8px] text-white font-bold flex items-center justify-center">2</div>
              </div>
              <div className="w-9 h-9 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 transition-colors ml-2">
                <PhoneOff className="w-4 h-4 text-white" />
              </div>
            </motion.div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-red-50 border-t border-red-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-red-600 font-semibold">
                <Video className="w-3.5 h-3.5" />
                Room: RDV-Entreprise-A
              </div>
              <span className="text-red-400 font-medium">4 participants</span>
            </div>
          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}
