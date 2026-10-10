
import FeatureSection from './FeatureSection';
import SidePanel from './SidePanel';
import { ShieldCheck, FileCheck, Camera, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';

export default function KYCSection() {
  const { t } = useTranslation();
  const d = t('landingPages.features.5', { returnObjects: true }) as Record<string, any>;

  const checklist = [
    { label: 'K-Bis', status: 'valid', date: '12/2025' },
    { label: 'CIN + Selfie', status: 'valid', date: '03/2026' },
    { label: 'RC Pro BTP', status: 'valid', date: '06/2026' },
    { label: 'Assurance Décennale', status: 'warning', date: '08/2026' },
    { label: 'URSSAF', status: 'valid', date: '01/2026' },
    { label: 'Diplômes', status: 'pending', date: '—' },
  ];

  return (
    <FeatureSection
      id="kyc"
      title={d.title}
      subtitle={d.subtitle}
      description={d.description}
      features={d.features}
      icon={ShieldCheck}
      gradient="from-emerald-500 to-teal-600"
      iconColor="text-emerald-500"
      bgColor="bg-emerald-50"
      badge={{
        text: d.badge.text,
        stat: d.badge.stat,
      }}
      reverse={false}
      pricing={
        <div className="flex items-center gap-3 text-sm">
          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="text-slate-500 text-xs">Inclus dans la licence CRM</div>
            <div className="text-emerald-600 font-bold">Gratuit</div>
          </div>
        </div>
      }
    >
      <SidePanel gradient="from-emerald-500 to-teal-600">
        <div className="w-full h-full bg-linear-to-br from-emerald-50 to-teal-50 p-5 flex flex-col justify-center">
          <div className="bg-white rounded-xl shadow-sm border border-emerald-200 overflow-hidden">

            {/* Header */}
            <div className="bg-linear-to-r from-emerald-500 to-teal-600 text-white px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-wider opacity-80 font-semibold">Dossier Partenaire</div>
                  <div className="text-sm font-bold">Artisan BTP — Entreprise ABC</div>
                </div>
                <div className="bg-white/20 backdrop-blur-sm rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <Lock className="w-3 h-3" />
                  <span className="text-[10px] font-bold">eIDAS</span>
                </div>
              </div>
            </div>

            {/* Compliance Checklist */}
            <div className="p-3">
              <div className="flex items-center gap-1.5 mb-2">
                <FileCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">Checklist Compliance</span>
                <span className="ml-auto text-[10px] font-bold text-emerald-600">5/6</span>
              </div>
              <div className="space-y-1.5">
                {checklist.map((item, index) => (
                  <motion.div
                    key={item.label}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-100"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4 + index * 0.08 }}
                    whileHover={{ scale: 1.01 }}
                  >
                    {item.status === 'valid' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    {item.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    {item.status === 'pending' && <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-300 shrink-0" />}
                    <span className="text-[10px] font-medium text-gray-700 flex-1">{item.label}</span>
                    <span className={`text-[9px] font-bold ${
                      item.status === 'valid' ? 'text-emerald-500' :
                      item.status === 'warning' ? 'text-amber-500' : 'text-gray-400'
                    }`}>
                      {item.date}
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* OCR Preview */}
            <div className="px-3 pb-3">
              <div className="bg-emerald-50 rounded-lg p-3 border border-emerald-100">
                <div className="flex items-center gap-1.5 mb-2">
                  <Camera className="w-3 h-3 text-emerald-500" />
                  <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider">OCR Automatique</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-white rounded p-2 border border-emerald-100">
                    <div className="text-[8px] text-gray-400 uppercase font-medium mb-0.5">SIRET</div>
                    <div className="text-[10px] font-bold text-gray-800 font-mono">832 947 291 00012</div>
                  </div>
                  <div className="bg-white rounded p-2 border border-emerald-100">
                    <div className="text-[8px] text-gray-400 uppercase font-medium mb-0.5">Expiration</div>
                    <div className="text-[10px] font-bold text-amber-600 font-mono">08/2026</div>
                  </div>
                  <div className="bg-white rounded p-2 border border-emerald-100">
                    <div className="text-[8px] text-gray-400 uppercase font-medium mb-0.5">Activité</div>
                    <div className="text-[10px] font-bold text-gray-800">BTP RGE</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-emerald-50 border-t border-emerald-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-emerald-600 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Certificat PDF exportable
              </div>
              <span className="text-emerald-400 font-medium">SHA-256 audit trail</span>
            </div>
          </div>
        </div>
      </SidePanel>
    </FeatureSection>
  );
}
