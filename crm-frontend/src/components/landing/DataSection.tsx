import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { Database, Users, TrendingUp, ArrowRight, BarChart3, Target, PhoneCall, Mail, MapPin, FileSearch } from 'lucide-react';
import { Button } from '@/components/ui/lp/button';

const stats = [
  { value: '10M', label: 'Leads en régie' },
  { value: '15M', label: 'Données référencées' },
  { value: '3.5M', label: 'Individus uniques' },
  { value: '2.7M', label: 'Adresses postales' },
  { value: '2.7M', label: 'Téléphones' },
  { value: '1.8M', label: 'Emails' },
];

const services = [
  {
    icon: PhoneCall,
    iconColor: 'text-emerald-600',
    title: 'Activation Commerciale',
    subtitle: 'Qualification & prise de RDV',
    description: "Qualification téléphonique de vos leads, prise de RDV et vente directe par nos agents dédiés.",
    items: [
      { icon: PhoneCall, text: "Détection d'intérêt par téléphone" },
      { icon: Users, text: 'Prise de RDV & closing' },
      { icon: TrendingUp, text: 'Relances & réactivation' },
    ],
    color: 'emerald',
  },
  {
    icon: TrendingUp,
    iconColor: 'text-purple-600',
    title: 'Data Monétisation',
    subtitle: 'Exploitation de vos bases',
    description: "Exploitation de vos leads inexploitables, location de données et activation de campagnes ciblées avec des offres affinitaires.",
    items: [
      { icon: Database, text: 'Commercialisation de vos bases' },
      { icon: Mail, text: 'Campagnes ciblées & offres négociées' },
      { icon: Users, text: 'Audiences jumelles & segments' },
    ],
    color: 'purple',
  },
];

const colorMap: Record<string, { bg: string; ring: string; iconBg: string; checkBg: string; checkText: string }> = {
  blue: { bg: 'bg-blue-50', ring: 'ring-blue-100', iconBg: 'bg-blue-100', checkBg: 'bg-blue-100', checkText: 'text-blue-600' },
  emerald: { bg: 'bg-emerald-50', ring: 'ring-emerald-100', iconBg: 'bg-emerald-100', checkBg: 'bg-emerald-100', checkText: 'text-emerald-600' },
  purple: { bg: 'bg-purple-50', ring: 'ring-purple-100', iconBg: 'bg-purple-100', checkBg: 'bg-purple-100', checkText: 'text-purple-600' },
};

export default function DataSection() {
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

  return (
    <section className="relative py-8 md:py-12 overflow-hidden">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10">
        <div ref={ref}>
          <motion.div
            className="text-center mb-12"
            initial={{ opacity: 0, y: 20 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.5 }}
          >
            <motion.div
              className="inline-flex items-center px-4 py-1.5 rounded-full bg-blue-100 border border-blue-200 mb-4"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={inView ? { scale: 1, opacity: 1 } : {}}
              transition={{ delay: 0.1, duration: 0.5 }}
            >
              <BarChart3 className="w-4 h-4 mr-2 text-blue-600" />
              <span className="text-xs font-semibold text-blue-600">Data & Monétisation</span>
              <span className="mx-2 text-blue-300">•</span>
              <span className="text-xs font-bold text-blue-700">10M de leads en régie</span>
            </motion.div>

            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight mb-3 bg-clip-text text-transparent bg-linear-to-r from-blue-500 via-blue-950 to-blue-500">
              Vos données deviennent un levier de revenus
            </h2>
            <p className="text-lg md:text-xl font-medium text-blue-600 mb-4">
              Générez, qualifiez et monétisez vos données marketing
            </p>
            <p className="text-base text-gray-600 max-w-3xl mx-auto leading-relaxed">
              Développez de nouvelles lignes de revenus à partir de vos données, confiées en régie et hébergées dans notre infrastructure dédiée. Du lead brut au closing, on s'occupe de tout.
            </p>

            <motion.div
              className="inline-flex items-center px-3 py-1 rounded-full bg-gray-100 border border-gray-200 mt-4"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={inView ? { opacity: 1, scale: 1 } : {}}
              transition={{ delay: 0.25, duration: 0.4 }}
            >
              <Database className="w-3 h-3 mr-1.5 text-gray-500" />
              <span className="text-[11px] font-medium text-gray-500">Notre référenciel data : 10 sources d'information</span>
            </motion.div>

            <motion.div
              className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mt-8 max-w-5xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              {stats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  className="bg-white rounded-xl border border-gray-200 p-4 text-center shadow-sm"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={inView ? { opacity: 1, scale: 1 } : {}}
                  transition={{ delay: 0.4 + index * 0.1, duration: 0.4 }}
                >
                  <div className="text-2xl md:text-3xl font-bold text-blue-600 mb-1">{stat.value}</div>
                  <div className="text-xs text-gray-500 font-medium">{stat.label}</div>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-5xl mx-auto">
            {services.map((service, index) => {
              const Icon = service.icon;
              const colors = colorMap[service.color];
              return (
                <motion.div
                  key={service.title}
                  className={`relative bg-white rounded-2xl border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-all duration-300 group`}
                  initial={{ opacity: 0, y: 30 }}
                  animate={inView ? { opacity: 1, y: 0 } : {}}
                  transition={{ delay: 0.2 + index * 0.15, duration: 0.5 }}
                >
                  <div className="flex items-center gap-4 mb-5">
                    <div className={`w-14 h-14 rounded-2xl ${colors.bg} ring-1 ${colors.ring} flex items-center justify-center shrink-0`}>
                      <Icon className={`w-7 h-7 ${service.iconColor}`} />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900">{service.title}</h3>
                      <p className="text-sm font-medium text-gray-400">{service.subtitle}</p>
                    </div>
                  </div>

                  <p className="text-sm text-gray-600 leading-relaxed mb-5">{service.description}</p>

                  <div className={`rounded-xl ${colors.bg} p-4`}>
                    <ul className="space-y-3">
                      {service.items.map((item, i) => {
                        const ItemIcon = item.icon;
                        return (
                          <li key={i} className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg ${colors.checkBg} flex items-center justify-center shrink-0`}>
                              <ItemIcon className={`w-4 h-4 ${colors.checkText}`} />
                            </div>
                            <span className="text-sm font-medium text-gray-700">{item.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <motion.div
            className="mt-10 text-center"
            initial={{ opacity: 0, y: 20 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ delay: 0.6, duration: 0.5 }}
          >
            <Button
              onClick={() => {
                const el = document.getElementById('contact');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="group bg-linear-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-medium py-3 px-8 rounded-lg transition-all duration-300 shadow-sm hover:shadow-md"
            >
              <Target className="w-4 h-4 mr-2" />
              Demander un devis
              <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
