
import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { CalendarCheck, Clock, Users, ExternalLink, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export default function CalendarSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.4', { returnObjects: true }) as Record<string, any>;

  const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
  const slots = [
    { time: '09:00', available: [true, false, true, true, false] },
    { time: '09:30', available: [true, true, false, true, true] },
    { time: '10:00', available: [false, true, true, false, true] },
    { time: '10:30', available: [true, false, true, true, false] },
    { time: '11:00', available: [true, true, false, true, true] },
  ];

  const agents = [
    { name: 'Sophie', booked: 4, color: 'bg-blue-500' },
    { name: 'Thomas', booked: 2, color: 'bg-purple-500' },
    { name: 'Marie', booked: 3, color: 'bg-pink-500' },
  ];

  return (
    <FeatureSection
      id="calendar"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={CalendarCheck}
      gradient="from-indigo-500 to-purple-600"
      iconColor="text-indigo-500"
      bgColor="bg-indigo-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={true}
      pricing={
        <div className="flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="text-slate-500 text-xs">Inclus dans la licence CRM</div>
            <div className="text-indigo-600 font-bold">Gratuit</div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-indigo-500 to-purple-600">
        <div className="w-full h-full bg-linear-to-br from-indigo-50 to-purple-50 p-5 flex flex-col justify-center">
          <div className="bg-white rounded-xl shadow-sm border border-indigo-200 overflow-hidden">

            {/* Header */}
            <div className="bg-linear-to-r from-indigo-500 to-purple-600 text-white px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wider opacity-80 font-semibold">Booking public</div>
                  <div className="text-sm font-bold">allax.io/book/sophie</div>
                </div>
                <div className="bg-white/20 backdrop-blur-sm rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <ExternalLink className="w-3 h-3" />
                  <span className="text-[10px] font-bold">Copier le lien</span>
                </div>
              </div>
            </div>

            {/* Calendar Grid */}
            <div className="p-3">
              <div className="grid grid-cols-6 gap-1 mb-2">
                <div className="text-[9px] text-gray-400 font-medium" />
                {days.map((day) => (
                  <div key={day} className="text-center text-[9px] font-bold text-gray-500 uppercase">{day}</div>
                ))}
              </div>

              <div className="space-y-1">
                {slots.map((slot, si) => (
                  <div key={slot.time} className="grid grid-cols-6 gap-1">
                    <div className="text-[10px] text-gray-400 font-mono flex items-center">{slot.time}</div>
                    {slot.available.map((avail, di) => (
                      <motion.div
                        key={`${si}-${di}`}
                        className={`h-6 rounded text-[8px] flex items-center justify-center font-bold ${
                          avail
                            ? 'bg-indigo-100 text-indigo-600 border border-indigo-200 hover:bg-indigo-200 cursor-pointer'
                            : 'bg-gray-50 text-gray-300 border border-gray-100'
                        }`}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.3 + si * 0.05 + di * 0.02 }}
                        whileHover={avail ? { scale: 1.1 } : {}}
                      >
                        {avail ? <Check className="w-2.5 h-2.5" /> : '—'}
                      </motion.div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Agent Round-Robin */}
            <div className="px-3 pb-3">
              <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-100">
                <div className="flex items-center gap-1.5 mb-2">
                  <Users className="w-3 h-3 text-indigo-500" />
                  <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-wider">Round-Robin Auto</span>
                </div>
                <div className="flex items-center gap-3">
                  {agents.map((a, i) => (
                    <motion.div
                      key={a.name}
                      className="flex items-center gap-1.5"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.7 + i * 0.1 }}
                    >
                      <div className={`w-2 h-2 rounded-full ${a.color}`} />
                      <span className="text-[10px] text-gray-600 font-medium">{a.name}</span>
                      <span className="text-[9px] text-gray-400">{a.booked} RDV</span>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-indigo-50 border-t border-indigo-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-indigo-600 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                Slots 15 min • Sync Google/Outlook
              </div>
              <span className="text-indigo-400 font-medium">92% show rate</span>
            </div>
          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}
