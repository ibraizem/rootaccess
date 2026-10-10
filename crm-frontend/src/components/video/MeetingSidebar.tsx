import React, { useState } from 'react';
import { 
    X, Info, FileText, ShieldCheck, Users, 
    Star, Check, Clock, Shield, BarChart3, Building2, MapPin,
    PlusCircle, Mail, MessageSquare, Phone, Calendar, UserPlus, Zap, Send, ClipboardCheck,
    Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Lead } from '@/types';
import api from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { LeadInterviewReport } from '@/components/LeadInterviewReport';
import { ActionEmailModal } from '@/components/ActionEmailModal';
import { ActionSmsModal } from '@/components/ActionSmsModal';
import { ActionCallModal } from '@/components/ActionCallModal';
import { ActionMeetingModal } from '@/components/ActionMeetingModal';
import { ScheduleAppointmentModal } from '@/components/ScheduleAppointmentModal';
import { PartnerInvitationModal } from '@/components/PartnerInvitationModal';
import { TaskDrawer } from '@/components/TaskDrawer';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface MeetingSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead | null;
    onUpdateLead: (data: any) => Promise<void>;
}

export const MeetingSidebar: React.FC<MeetingSidebarProps> = ({
    isOpen,
    onClose,
    lead,
    onUpdateLead
}) => {
    const { success, error: toastError } = useToast();
    const [activeTab, setActiveTab] = useState<'intel' | 'interview' | 'docs' | 'actions'>('intel');
    
    // Modal states
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
    const [isCallModalOpen, setIsCallModalOpen] = useState(false);
    const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
    const [isNativeScheduleOpen, setIsNativeScheduleOpen] = useState(false);
    const [isPartnerInvitationOpen, setIsPartnerInvitationOpen] = useState(false);
    const [isTaskDrawerOpen, setIsTaskDrawerOpen] = useState(false);

    if (!isOpen) return null;

    return (
        <aside className="relative h-full w-[400px] z-[250] bg-white border-l border-slate-200 flex flex-col shadow-2xl transition-all duration-500 animate-in slide-in-from-right overflow-hidden">
            {/* Header Pro & Clair */}
            <div className="flex items-center justify-between px-4 h-12 border-b border-slate-100 bg-slate-50/50 shrink-0">
                <div className="flex items-center gap-2.5">
                    <Info size={14} className="text-blue-600" />
                    <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest italic">Informations Partenaire</h3>
                </div>
                <button
                    onClick={onClose}
                    className="p-1.5 hover:bg-slate-200/50 rounded-lg transition-all text-slate-400 hover:text-slate-600 border border-transparent"
                >
                    <X size={16} />
                </button>
            </div>

            {/* Onglets Épurés */}
            <div className="flex px-4 py-2.5 gap-1 bg-white border-b border-slate-100 overflow-x-auto no-scrollbar">
                <TabBtn active={activeTab === 'intel'} onClick={() => setActiveTab('intel')} label="Infos" />
                <TabBtn active={activeTab === 'interview'} onClick={() => setActiveTab('interview')} label="Entretien" />
                <TabBtn active={activeTab === 'docs'} onClick={() => setActiveTab('docs')} label="Documents" />
                <TabBtn active={activeTab === 'actions'} onClick={() => setActiveTab('actions')} label="Actions" />
            </div>

            {/* Contenu Pro */}
            <div className="flex-1 overflow-y-auto custom-scrollbar bg-white">
                {!lead ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8">
                        <Loader2 className="animate-spin mb-4 text-slate-300" />
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Chargement des données...</p>
                    </div>
                ) : (
                    <div className="p-4 space-y-6">
                        {activeTab === 'intel' && <IntelTab lead={lead} />}
                        {activeTab === 'interview' && (
                            <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <LeadInterviewReport 
                                    lead={lead} 
                                    onUpdate={onUpdateLead}
                                    hideHeader={true}
                                />
                            </div>
                        )}
                        {activeTab === 'docs' && <DocsTab lead={lead} />}
                        {activeTab === 'actions' && (
                            <ActionsTab 
                                lead={lead} 
                                onEmail={() => setIsEmailModalOpen(true)}
                                onSms={() => setIsSmsModalOpen(true)}
                                onCall={() => setIsCallModalOpen(true)}
                                onSchedule={() => setIsNativeScheduleOpen(true)}
                                onTask={() => setIsTaskDrawerOpen(true)}
                                onPartner={() => setIsPartnerInvitationOpen(true)}
                            />
                        )}
                    </div>
                )}
            </div>

            {/* Modals */}
            {isEmailModalOpen && lead && (
                <ActionEmailModal 
                    isOpen={isEmailModalOpen} 
                    onClose={() => setIsEmailModalOpen(false)} 
                    lead={lead as any} 
                    onSuccess={() => onUpdateLead({})}
                />
            )}
            {isSmsModalOpen && lead && (
                <ActionSmsModal 
                    isOpen={isSmsModalOpen} 
                    onClose={() => setIsSmsModalOpen(false)} 
                    lead={lead as any} 
                    onSuccess={() => onUpdateLead({})}
                />
            )}
            {isCallModalOpen && lead && (
                <ActionCallModal 
                    isOpen={isCallModalOpen} 
                    onClose={() => setIsCallModalOpen(false)} 
                    lead={lead as any} 
                    onSuccess={() => onUpdateLead({})}
                    availableStatuses={Array.from(new Set([
                        ...(lead.cdo?.customStatuses || []),
                        ...(lead.campaign?.process?.customStatuses || []),
                        ...((lead as any).campaigns?.[0]?.campaign?.process?.customStatuses || []),
                        ...((lead.cdo as any)?.stage1Statuses || []),
                        ...((lead.campaign?.process as any)?.stage1Statuses || []),
                        ...((lead as any).campaigns?.[0]?.campaign?.process?.stage1Statuses || []),
                        ...(lead.status ? [lead.status] : [])
                    ])).filter(Boolean)}
                />
            )}
            {isNativeScheduleOpen && lead && (
                <ScheduleAppointmentModal 
                    isOpen={isNativeScheduleOpen} 
                    onClose={() => setIsNativeScheduleOpen(false)} 
                    lead={lead as any} 
                    onSuccess={() => onUpdateLead({})}
                />
            )}
            {isPartnerInvitationOpen && lead && (
                <PartnerInvitationModal 
                    isOpen={isPartnerInvitationOpen} 
                    onClose={() => setIsPartnerInvitationOpen(false)} 
                    lead={lead as any} 
                    onSuccess={() => onUpdateLead({})}
                />
            )}
            {isTaskDrawerOpen && lead && (
                <TaskDrawer 
                    isOpen={isTaskDrawerOpen} 
                    onClose={() => setIsTaskDrawerOpen(false)} 
                    initialLeadId={lead.id}
                    onSuccess={() => onUpdateLead({})}
                />
            )}
        </aside>
    );
};

const TabBtn: React.FC<{ active: boolean; onClick: () => void; label: string }> = ({
    active, onClick, label
}) => (
    <button
        onClick={onClick}
        className={cn(
            "flex-1 py-1.5 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all duration-200 border",
            active 
                ? "bg-blue-50 border-blue-100 text-blue-600 shadow-sm" 
                : "bg-transparent border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-700"
        )}
    >
        {label}
    </button>
);

const IntelTab: React.FC<{ lead: Lead }> = ({ lead }) => {
    let enriched = lead.enrichedData;
    if (typeof enriched === 'string' && enriched !== '') {
        try {
            enriched = JSON.parse(enriched);
        } catch (e) {
            console.error("Failed to parse enrichedData", e);
        }
    }
    const googleData = enriched?.google;

    const score = lead.rating || (lead.noteGoogle ? parseFloat(lead.noteGoogle) : 0);
    const labelRep = score >= 4.5 ? "Excellent" : score >= 3.5 ? "Bon" : score > 0 ? "Moyen" : "N/A";

    return (
        <div className="space-y-4 pb-8">
            {/* Section SIRENE épurée */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                 <div className="flex items-start justify-between">
                     <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100">
                            <Building2 size={20} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-900 leading-none">Sirene</h3>
                                <span className="text-[8px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold">INSEE</span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-medium mt-1">Données officielles</p>
                        </div>
                     </div>
                     <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-50 text-green-600 rounded-full border border-green-100 text-[8px] font-bold uppercase">
                        Actif
                     </div>
                 </div>

                 <div className="grid grid-cols-1 gap-1 pt-2">
                     <p className="text-sm font-bold text-slate-800">{lead.company || "Société non renseignée"}</p>
                     <div className="grid grid-cols-1 gap-2 mt-2">
                         <IntelCard label="SIREN" value={lead.siren || "Non renseigné"} />
                         <IntelCard label="Activité" value={lead.activite || lead.status || "Non renseignée"} />
                         <IntelCard label="Adresse" value={lead.address ? `${lead.address}, ${lead.postalCode || ''} ${lead.city || ''}` : "Non renseignée"} />
                     </div>
                 </div>

                 <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
                    <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wide mb-1">Chiffre d'affaires</p>
                        <p className="text-base font-bold text-slate-900">{lead.customFields?.ca || lead.customFields?.turnover || "N/A"}</p>
                    </div>
                    <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wide mb-1">Effectif</p>
                        <p className="text-base font-bold text-slate-900">{lead.customFields?.effectif || lead.customFields?.employees || "N/A"}</p>
                    </div>
                    <div className="col-span-2">
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wide mb-1">Dirigeants</p>
                        <p className="text-xs font-bold text-slate-700">{lead.gerant || lead.manager || lead.contactName || "Non renseigné"}</p>
                    </div>
                 </div>
            </div>

            {/* Réputation épurée */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wide flex items-center gap-2">
                        <Star size={12} className="text-amber-400 fill-amber-400" /> Réputation Web
                    </h4>
                    <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{labelRep}</span>
                </div>
                <div className="flex items-center gap-3">
                    <p className="text-2xl font-bold text-slate-900">{score > 0 ? score.toFixed(1) : "N/A"}</p>
                    <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map(s => (
                            <Star 
                                key={s} 
                                size={12} 
                                fill={score >= s ? "#f59e0b" : "transparent"} 
                                className={score >= s ? "text-amber-400" : "text-slate-200"} 
                            />
                        ))}
                    </div>
                </div>

                {/* Avis Clients (Top vs Critical) */}
                {googleData?.reviews && googleData.reviews.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {/* Top Review */}
                    {(() => {
                      const topReview = [...googleData.reviews].sort((a, b) => b.rating - a.rating)[0];
                      if (topReview && topReview.rating >= 4) {
                        return (
                          <div className="p-3 bg-green-50/50 border border-green-100 rounded-xl relative overflow-hidden group">
                            <div className="flex items-center gap-1 mb-1.5">
                              <div className="flex gap-0.5">
                                {[1, 2, 3, 4, 5].map(s => (
                                  <Star key={s} size={8} fill={topReview.rating >= s ? "#22c55e" : "transparent"} className={topReview.rating >= s ? "text-green-500" : "text-slate-100"} />
                                ))}
                              </div>
                              <span className="text-[7px] font-bold text-green-600 uppercase ml-1.5 tracking-widest">Avis Positif</span>
                            </div>
                            <p className="text-[10px] text-slate-600 italic leading-relaxed line-clamp-2 font-medium">
                              "{typeof topReview.text === 'object' ? topReview.text.text : (topReview.text || '')}"
                            </p>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    {/* Critical Review */}
                    {(() => {
                      const criticalReview = [...googleData.reviews].sort((a, b) => a.rating - b.rating)[0];
                      if (criticalReview && criticalReview.rating <= 3) {
                        return (
                          <div className="p-3 bg-rose-50/50 border border-rose-100 rounded-xl relative overflow-hidden group">
                            <div className="flex items-center gap-1 mb-1.5">
                              <div className="flex gap-0.5">
                                {[1, 2, 3, 4, 5].map(s => (
                                  <Star key={s} size={8} fill={criticalReview.rating >= s ? "#f43f5e" : "transparent"} className={criticalReview.rating >= s ? "text-rose-500" : "text-slate-100"} />
                                ))}
                              </div>
                              <span className="text-[7px] font-bold text-rose-600 uppercase ml-1.5 tracking-widest">Avis Critique</span>
                            </div>
                            <p className="text-[10px] text-slate-600 italic leading-relaxed line-clamp-2 font-medium">
                              "{typeof criticalReview.text === 'object' ? criticalReview.text.text : (criticalReview.text || '')}"
                            </p>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                )}
            </div>
        </div>
    );
};

const IntelCard: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wide">{label}</span>
        <span className="text-xs text-slate-700 font-medium break-words">{value}</span>
    </div>
);

const DocsTab: React.FC<{ lead: Lead }> = ({ lead }) => (
    <div className="space-y-4 pb-8">
        <div className="p-6 bg-slate-50 border border-slate-100 rounded-2xl text-center space-y-3">
            <div className="w-12 h-12 bg-white rounded-xl mx-auto flex items-center justify-center text-blue-600 shadow-sm border border-slate-100">
                <ShieldCheck size={24} />
            </div>
            <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Vérification Documents</h3>
                <p className="text-[10px] text-slate-500 mt-1">Contrôle de conformité officiel</p>
            </div>
        </div>

        <div className="space-y-2">
            {lead.resultUnits && lead.resultUnits.length > 0 ? (
                lead.resultUnits[0].checklistItems?.map((item: any) => (
                    <DocRow key={item.id} label={item.label} status={item.isValid ? 'valid' : 'absent'} />
                ))
            ) : (
                <div className="py-12 text-center text-slate-300">
                    <FileText size={32} className="mx-auto mb-2 opacity-20" />
                    <p className="text-[10px] font-bold uppercase tracking-widest">Aucun document déposé</p>
                </div>
            )}
        </div>
    </div>
);

const DocRow: React.FC<{ label: string; status: 'valid' | 'pending' | 'absent' }> = ({ label, status }) => (
    <div className="flex items-center justify-between p-3 bg-white hover:bg-slate-50 rounded-xl border border-slate-100 transition-all group">
        <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition-colors border border-slate-100/50">
                <FileText size={14} />
            </div>
            <span className="text-xs text-slate-600 font-medium truncate flex-1">{label}</span>
        </div>
        <div className={cn(
            "w-2 h-2 rounded-full shrink-0 ml-3",
            status === 'valid' ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.2)]" :
            status === 'pending' ? "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.2)]" :
            "bg-slate-200"
        )} />
    </div>
);

const ActionsTab: React.FC<{ 
    lead: Lead; 
    onEmail: () => void;
    onSms: () => void;
    onCall: () => void;
    onSchedule: () => void;
    onTask: () => void;
    onPartner: () => void;
}> = ({ lead, onEmail, onSms, onCall, onSchedule, onTask, onPartner }) => (
    <div className="space-y-6 animate-in fade-in duration-500">
        <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-2">
            <div className="flex items-center gap-2 mb-2">
                <Zap size={14} className="text-blue-600" />
                <h3 className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">Pilotage Opérationnel</h3>
            </div>
            <p className="text-[10px] text-slate-500 font-medium">Accédez aux outils de gestion du lead directement pendant l'entretien.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 pb-8">
            <ActionButton icon={<Mail size={18} />} label="Email" onClick={onEmail} />
            <ActionButton icon={<MessageSquare size={18} />} label="SMS" onClick={onSms} />
            <ActionButton icon={<Phone size={18} />} label="Appel" onClick={onCall} />
            <ActionButton icon={<Calendar size={18} />} label="Rendez-vous" onClick={onSchedule} />
            <ActionButton icon={<PlusCircle size={18} />} label="Tâche" onClick={onTask} />
            <ActionButton icon={<UserPlus size={18} />} label="Partenaire" onClick={onPartner} />
        </div>
    </div>
);

const ActionButton: React.FC<{ icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }> = ({ icon, label, onClick, danger }) => (
    <button
        onClick={onClick}
        className={cn(
            "flex flex-col items-center justify-center p-4 bg-white border rounded-2xl transition-all group gap-2.5 active:scale-[0.98]",
            danger 
                ? "border-slate-200 hover:border-red-500 hover:shadow-red-500/5" 
                : "border-slate-200 hover:border-blue-500 hover:shadow-blue-500/5"
        )}
    >
        <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center border transition-colors",
            danger
                ? "bg-slate-50 text-slate-400 group-hover:bg-red-50 group-hover:text-red-600 border-slate-100"
                : "bg-slate-50 text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-600 border-slate-100"
        )}>
            {icon}
        </div>
        <span className={cn(
            "text-[9px] font-black uppercase tracking-tight",
            danger ? "text-slate-600 group-hover:text-red-600" : "text-slate-600 group-hover:text-slate-900"
        )}>{label}</span>
    </button>
);

// Suppression de la déclaration locale conflictuelle de Loader2
