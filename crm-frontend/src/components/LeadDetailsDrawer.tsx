import React, { useState, useEffect } from 'react';
import { Drawer } from './ui/Drawer';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Lead, LeadActivity, User as UserType } from '../services/api';
import api from '../services/api';
import {
    User,
    Mail,
    Phone,
    Calendar,
    Clock,
    MessageSquare,
    CheckCircle,
    Target,
    Activity,
    PlusCircle,
    Send,
    UserPlus,
    Video,
    Eye,
    Edit3,
    Filter,
    Search,
    Download,
    Share2,
    ShieldCheck,
    AlertTriangle,
    TrendingUp,
    Users,
    Building2,
    MapPin,
    Award,
    Database,
    Loader2,
    Zap,
    Trash2,
    Ban,
    ClipboardCheck,
    GraduationCap,
    Bot
} from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { TaskDrawer } from './TaskDrawer';
import { ActionEmailModal } from './ActionEmailModal';
import { ActionSmsModal } from './ActionSmsModal';
import { ActionCallModal } from './ActionCallModal';
import { ActionMeetingModal } from './ActionMeetingModal';
import { ScheduleAppointmentModal } from './ScheduleAppointmentModal';
import { PartnerInvitationModal } from './PartnerInvitationModal';
import { LeadDetailsSection } from './LeadDetailsSection';
import { LeadInsightsSection } from './LeadInsightsSection';
import { AllaxSection } from './allax/AllaxSection';
import { LeadInterviewReport } from './LeadInterviewReport';
import { LeadTrainingSection } from './LeadTrainingSection';
import { LeadSocialOutreachSection } from './LeadSocialOutreachSection';
import { useToast } from './ui/Toast';
import { useProcess } from '../contexts/ProcessContext';

interface LeadDetailsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    lead: Lead | null;
    onLeadUpdate?: () => void;
    onLeadDelete?: (leadId: string) => void;
    columns?: any[];
    availableStatuses?: string[];
}

export const LeadDetailsDrawer: React.FC<LeadDetailsDrawerProps> = ({
    isOpen,
    onClose,
    lead,
    onLeadUpdate,
    onLeadDelete,
    columns = [],
    availableStatuses = []
}) => {
    const { success, error: toastError } = useToast();
    const { processes, activeProcessId } = useProcess();
    const activeProcess = processes.find(p => p.id === activeProcessId);
    const isProspection = activeProcess?.type === 'PROSPECTION';
    const [localLead, setLocalLead] = useState<Lead | null>(lead);
    const [activities, setActivities] = useState<LeadActivity[]>([]);
    const [loadingActivities, setLoadingActivities] = useState(false);
    const [noteContent, setNoteContent] = useState('');
    const [isSubmittingNote, setIsSubmittingNote] = useState(false);

    const [isTaskDrawerOpen, setIsTaskDrawerOpen] = useState(false);
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
    const [isCallModalOpen, setIsCallModalOpen] = useState(false);
    const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
    const [isNativeScheduleOpen, setIsNativeScheduleOpen] = useState(false);
    const [isPartnerInvitationOpen, setIsPartnerInvitationOpen] = useState(false);
    type DrawerTab = 'contact' | 'entreprise' | 'activite' | 'interview' | 'training' | 'social';
    const [activeTab, setActiveTab] = useState<DrawerTab>('contact');

    // Tabs dynamiques selon le workflow
    const allTabs: { key: DrawerTab; label: string }[] = isProspection
        ? [
            { key: 'contact', label: 'Contact' },
            { key: 'entreprise', label: 'Entreprise' },
            { key: 'activite', label: 'Activité' },
            { key: 'social', label: 'Social' },
        ]
        : [
            { key: 'contact', label: 'Contact' },
            { key: 'interview', label: 'Interview' },
            { key: 'training', label: 'Formation' },
            { key: 'activite', label: 'Activité' },
            { key: 'social', label: 'Social' },
        ];
    // Le lead est issu d'Allax Lead si on a un payload allaxData côté serveur.
    // On affiche l'onglet uniquement dans ce cas pour ne pas polluer les leads CRM manuels.
    const hasAllax = !!(localLead as any)?.allaxData || (localLead as any)?.allaxIntentScore != null;
    const [users, setUsers] = useState<UserType[]>([]);
    const [activityFilter, setActivityFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');

    // Si l'onglet actif n'existe pas dans le workflow courant, revenir à 'contact'
    useEffect(() => {
        if (!allTabs.find(t => t.key === activeTab)) {
            setActiveTab('contact');
        }
    }, [isProspection]);

    useEffect(() => {
        if (isOpen && lead) {
            fetchFullLead(lead.id);
            fetchActivities();
            fetchUsers();
        }
    }, [isOpen, lead]);

    useEffect(() => {
        let interval: any = null;
        if (isOpen && localLead?.id && localLead?.enrichmentStatus === 'IN_PROGRESS') {
            interval = setInterval(() => {
                fetchFullLead(localLead.id);
            }, 3000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isOpen, localLead?.id, localLead?.enrichmentStatus]);

    const fetchFullLead = async (id: string) => {
        try {
            const fullLead = await api.getLead(id);
            setLocalLead(fullLead);
        } catch (error) {
            console.error("Failed to fetch full lead", error);
        }
    };

    const fetchUsers = async () => {
        try {
            const data = await api.getUsers();
            setUsers(data);
        } catch (error) {
            console.error("Failed to fetch users", error);
        }
    };

    const fetchActivities = async () => {
        if (!localLead) return;
        setLoadingActivities(true);
        try {
            const data = await api.getLeadActivities(localLead.id);
            setActivities(data);
        } catch (error) {
            console.error("Failed to fetch activities", error);
        } finally {
            setLoadingActivities(false);
        }
    };

    const handleAddNote = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!localLead || !noteContent.trim()) return;

        setIsSubmittingNote(true);
        try {
            await api.addLeadNote(localLead.id, noteContent);
            setNoteContent('');
            fetchActivities(); // Refresh timeline

            if (onLeadUpdate) onLeadUpdate();
        } catch (error) {
            console.error("Failed to add note", error);
        } finally {
            setIsSubmittingNote(false);
        }
    };

    // Lead action handlers
    const handleValidateLead = async () => {
        if (!localLead) return;
        try {
            await api.validateLead(localLead.id);
            if (onLeadUpdate) onLeadUpdate();
            fetchActivities();
            success('Lead validé avec succès !');
        } catch (error: any) {
            console.error("Failed to validate lead", error);
            toastError(`Erreur lors de la validation: ${error?.response?.data?.message || 'Erreur inconnue'}`);
        }
    };

    const handleRejectLead = async () => {
        if (!localLead) return;
        const reason = prompt("Raison du rejet (optionnel) :");
        if (reason === null) return; // User cancelled
        try {
            await api.rejectLead(localLead.id, reason || undefined);
            if (onLeadUpdate) onLeadUpdate();
            fetchActivities();
            success('Lead rejeté avec succès !');
        } catch (error: any) {
            console.error("Failed to reject lead", error);
            toastError(`Erreur lors du rejet: ${error?.response?.data?.message || 'Erreur inconnue'}`);
        }
    };

    const handleConvertToClient = async () => {
        if (!localLead) return;
        if (confirm(`Convertir ${localLead.contactName} en client ?`)) {
            try {
                await api.convertLeadToClient(localLead.id);
                if (onLeadUpdate) onLeadUpdate();
                fetchActivities();
                success('Lead converti en client avec succès !');
            } catch (error: any) {
                console.error("Failed to convert lead to client", error);
                toastError(`Erreur lors de la conversion: ${error?.response?.data?.message || 'Erreur inconnue'}`);
            }
        }
    };

    const handleConvertToUR = async () => {
        if (!localLead) return;
        if (confirm(`Convertir ${localLead.contactName} en Unité de Résultat ?\n\nCela créera une Unité de Résultat et figera le lead.`)) {
            try {
                const urData = await api.convertLeadToUR(localLead.id);

                await api.createNotification({
                    title: "Lead Converti en UR",
                    message: `${localLead.contactName} (${localLead.company}) a été converti en Unité de Résultat avec succès.`,
                    type: "success",
                    link: `/dossiers` // Adjust link as needed.
                });

                if (onLeadUpdate) onLeadUpdate();
                fetchActivities();
                success('Unité de Résultat créée avec succès !');
            } catch (error: any) {
                console.error("Failed to convert lead to UR", error);
                toastError(`Erreur lors de la création de l'UR: ${error?.response?.data?.message || 'Erreur inconnue'}`);
            }
        }
    };

    const handleBlockLead = async () => {
        if (!localLead) return;
        const reason = prompt("Raison du blocage (optionnel) :");
        if (reason === null) return; // User cancelled
        try {
            await api.blockLead(localLead.id, reason || undefined);
            if (onLeadUpdate) onLeadUpdate();
            fetchActivities();
            success('Lead bloqué avec succès !');
        } catch (error: any) {
            console.error("Failed to block lead", error);
            toastError(`Erreur lors du blocage: ${error?.response?.data?.message || 'Erreur inconnue'}`);
        }
    };

    const handleUpdateLead = async (updateData: any) => {
        if (!localLead) return;
        try {
            const updated = await api.updateLead(localLead.id, updateData);

            // Mise à jour immédiate de l'état local pour refléter les changements sur l'UI
            setLocalLead(updated.lead);

            // On notifie le parent pour rafraîchir la liste et l'objet 'lead' passé en prop
            if (onLeadUpdate) {
                await onLeadUpdate();
            }

            // On rafraîchit l'historique car la mise à jour crée une activité
            fetchActivities();
            success('Mis à jour !');
        } catch (error: any) {
            console.error("Failed to update lead", error);
            const errorMsg = error?.response?.data?.message || 'Erreur inconnue';
            toastError(`Erreur lors de la mise à jour: ${errorMsg}`);
            throw error; // On propage l'erreur pour que EditableField puisse la gérer (reset du champ)
        }
    };

    const handleMonitorLead = async () => {
        if (!localLead) return;
        try {
            await api.monitorLead(localLead.id);
            if (onLeadUpdate) onLeadUpdate();
            fetchActivities();
            success('Lead mis en surveillance avec succès !');
        } catch (error: any) {
            console.error("Failed to monitor lead", error);
            toastError(`Erreur lors de la mise en surveillance: ${error?.response?.data?.message || 'Erreur inconnue'}`);
        }
    };

    const handleDeleteLead = async () => {
        if (!localLead) return;
        if (confirm(`Êtes-vous sûr de vouloir supprimer définitivement le lead ${localLead.contactName} ? Cette action est irréversible.`)) {
            try {
                await api.deleteLead(localLead.id);

                await api.createNotification({
                    title: "Lead Supprimé",
                    message: `Le lead ${localLead.contactName} (${localLead.company}) a été définitivement supprimé.`,
                    type: "warning",
                    link: `/leads`
                });

                success('Lead supprimé définitivement.');
                if (onLeadDelete) {
                    onLeadDelete(localLead.id);
                } else if (onLeadUpdate) {
                    onLeadUpdate();
                }
                onClose();
            } catch (error: any) {
                console.error("Failed to delete lead", error);
                toastError(`Erreur lors de la suppression: ${error?.response?.data?.message || 'Erreur inconnue'}`);
            }
        }
    };

    const getScoreColor = (score: number) => {
        if (score >= 80) return 'text-green-600 bg-green-50 border-green-200';
        if (score >= 50) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
        return 'text-slate-600 bg-slate-50 border-slate-200';
    };

    const getActivityIcon = (type: string) => {
        switch (type) {
            case 'EMAIL_SENT': return <Mail size={16} />;
            case 'CALL': return <Phone size={16} />;
            case 'MEETING': return <Calendar size={16} />;
            case 'NOTE': return <MessageSquare size={16} />;
            case 'STATUS_CHANGE': return <Activity size={16} />;
            case 'SCORE_CHANGE': return <Target size={16} />;
            default: return <Clock size={16} />;
        }
    };

    if (!localLead) return null;

    // Filter activities based on search query and type
    const filteredActivities = activities.filter(activity => {
        const matchesFilter = activityFilter === 'all' || activity.type === activityFilter;
        const matchesSearch = searchQuery === '' ||
            activity.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (activity.description && activity.description.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchesFilter && matchesSearch;
    });

    // Navigation Tabs for Drawer Header
    const navigationTabs = (
        <div className="flex overflow-x-auto no-scrollbar h-full flex-1 items-center">
            {allTabs.map(({ key, label }) => (
                <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={`flex items-center gap-2 px-4 h-full text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === key
                        ? 'text-primary-600 border-b-2 border-primary-600 bg-primary-50/30'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                        }`}
                >
                    {label}
                </button>
            ))}
        </div>
    );

    return (
        <Drawer isOpen={isOpen} onClose={onClose} title={navigationTabs} width="max-w-3xl">
            <div className="space-y-6">
                {/* Status Bar for Closed Leads or Liquidation */}
                {localLead.solvencyStatus === 'RED_FLAG' && (
                    <div className="bg-rose-600 text-white p-4 rounded-xl shadow-lg animate-pulse flex items-center gap-4">
                        <div className="p-3 bg-white/20 rounded-full">
                            <AlertTriangle size={24} />
                        </div>
                        <div>
                            <p className="text-sm font-black uppercase tracking-widest leading-none">Alerte Critique : Procédure Collective</p>
                            <p className="text-xs opacity-90 font-medium">Cette entreprise est enregistrée en liquidation ou redressement judiciaire. Red Flag Anti-Fraude activé.</p>
                        </div>
                    </div>
                )}

                {localLead.solvencyStatus === 'CLOSED' && (
                    <div className="bg-slate-900 text-white p-4 rounded-xl flex items-center gap-4 border border-slate-700">
                        <div className="p-3 bg-white/10 rounded-full">
                            <Ban size={24} />
                        </div>
                        <div>
                            <p className="text-sm font-black uppercase tracking-widest leading-none">Entreprise Fermée (Sirene)</p>
                            <p className="text-xs opacity-90 font-medium">Cet établissement est déclaré comme fermé administrativement selon l'INSEE.</p>
                        </div>
                    </div>
                )}

                {/* Info Bar for Frozen Leads */}
                {localLead.frozenAt && (
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 p-3 rounded-xl flex items-center gap-3">
                        <div className="p-2 bg-amber-100 dark:bg-amber-900/40 rounded-lg text-amber-600 dark:text-amber-400">
                            <ShieldCheck size={18} />
                        </div>
                        <div>
                            <p className="text-xs font-black text-amber-900 dark:text-amber-200 uppercase tracking-tight">Lead Figé (UR Active)</p>
                            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">L'identité est verrouillée. Seuls les rapports et formations peuvent être enrichis.</p>
                        </div>
                    </div>
                )}

                {/* Navigation Tabs have been moved to the header */}

                {/* Tab Content */}
                {activeTab === 'contact' && (
                    <>
                        <LeadDetailsSection
                            lead={localLead}
                            onUpdate={handleUpdateLead}
                            onEnrichUpdate={(updatedLead) => {
                                setLocalLead(updatedLead);
                                if (onLeadUpdate) onLeadUpdate();
                            }}
                            columns={columns}
                            section="contact"
                        />
                        {hasAllax && (
                            <AllaxSection lead={localLead} />
                        )}
                    </>
                )}

                {activeTab === 'entreprise' && (
                    <>
                        <LeadDetailsSection
                            lead={localLead}
                            onUpdate={handleUpdateLead}
                            onEnrichUpdate={(updatedLead) => {
                                setLocalLead(updatedLead);
                                if (onLeadUpdate) onLeadUpdate();
                            }}
                            columns={columns}
                            section="company"
                        />
                        <LeadInsightsSection lead={localLead} />
                    </>
                )}

                {activeTab === 'interview' && (
                    <LeadInterviewReport lead={localLead} onUpdate={handleUpdateLead} />
                )}

                {activeTab === 'training' && localLead && (
                    <LeadTrainingSection lead={localLead} onUpdate={handleUpdateLead} users={users} />
                )}

                {activeTab === 'social' && localLead && (
                    <LeadSocialOutreachSection
                        lead={localLead}
                        onUpdate={onLeadUpdate}
                        fetchActivities={fetchActivities}
                    />
                )}


                {activeTab === 'activite' && (
                    <div className="space-y-6">
                        {/* Filters and Search */}
                        <div className="flex flex-col sm:flex-row gap-4">
                            <div className="flex-1 relative">
                                <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Rechercher dans l'historique..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-primary-600 outline-none text-sm font-bold"
                                />
                            </div>
                            <select
                                value={activityFilter}
                                onChange={(e) => setActivityFilter(e.target.value)}
                                className="px-4 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-primary-600 outline-none text-xs font-black uppercase tracking-tight"
                            >
                                <option value="all">Toutes les activités</option>
                                <option value="EMAIL_SENT">Emails</option>
                                <option value="CALL">Appels</option>
                                <option value="MEETING">Réunions</option>
                                <option value="NOTE">Notes</option>
                                <option value="STATUS_CHANGE">Changements de statut</option>
                                <option value="SCORE_CHANGE">Changements de score</option>
                            </select>
                        </div>

                        {/* Add Note Section */}
                        <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
                                <MessageSquare size={14} className="text-primary-600" />
                                Ajouter une note
                            </h3>
                            <form onSubmit={handleAddNote}>
                                <div className="relative">
                                    <textarea
                                        value={noteContent}
                                        onChange={(e) => setNoteContent(e.target.value)}
                                        placeholder="Ajouter une note ou un résumé d'appel..."
                                        className="w-full min-h-[80px] p-3 pr-12 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none resize-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!noteContent.trim() || isSubmittingNote}
                                        className="absolute right-3 bottom-3 p-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
                                    >
                                        <Send size={16} />
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* Timeline */}
                        <div className="space-y-4">
                            {loadingActivities ? (
                                <div className="flex justify-center py-8">
                                    <div className="flex items-center gap-3 text-slate-500">
                                        <Loader2 size={20} className="animate-spin" />
                                        <span>Chargement de l'historique...</span>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {filteredActivities.length === 0 ? (
                                        <div className="text-center py-8 text-slate-500">
                                            <Activity size={48} className="mx-auto mb-4 opacity-20" />
                                            <p>Aucune activité correspondante trouvée</p>
                                        </div>
                                    ) : (
                                        <div className="relative border-l-2 border-slate-200 dark:border-slate-800 ml-3 space-y-8">
                                            {filteredActivities.map((activity) => (
                                                <div key={activity.id} className="relative pl-6">
                                                    <div className={`absolute -left-2.5 top-0 w-5 h-5 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center ${activity.type === 'EMAIL_SENT' ? 'bg-blue-100 text-blue-600' :
                                                        activity.type === 'CALL' ? 'bg-green-100 text-green-600' :
                                                            activity.type === 'MEETING' ? 'bg-purple-100 text-purple-600' :
                                                                activity.type === 'NOTE' ? 'bg-yellow-100 text-yellow-600' :
                                                                    activity.type === 'STATUS_CHANGE' ? 'bg-orange-100 text-orange-600' :
                                                                        activity.type === 'SCORE_CHANGE' ? 'bg-emerald-100 text-emerald-600' :
                                                                            'bg-slate-100 text-slate-600'
                                                        }`}>
                                                        <div className="scale-75">{getActivityIcon(activity.type)}</div>
                                                    </div>
                                                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-1">
                                                        <span className="font-semibold text-slate-900 dark:text-white text-sm">{activity.title}</span>
                                                        <span className="text-xs text-slate-400 whitespace-nowrap">
                                                            {format(new Date(activity.createdAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                                                        {activity.description || "Aucune description"}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Action Buttons Grid */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
                            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-6">
                                <Zap size={14} className="text-primary-600" />
                                Actions Rapides
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsEmailModalOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <Mail size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Envoyer Email</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsSmsModalOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <MessageSquare size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Envoyer SMS</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsCallModalOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <Phone size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Appeler</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsNativeScheduleOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <Calendar size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Planifier RDV</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsTaskDrawerOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <PlusCircle size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Créer Tâche</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => setIsPartnerInvitationOpen(true)}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <UserPlus size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Inviter Partenaire</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={() => {
                                        const historyText = activities.map(a =>
                                            `${format(new Date(a.createdAt), "d MMM yyyy HH:mm", { locale: fr })} - ${a.title}: ${a.description || ''}`
                                        ).join('\n');
                                        const blob = new Blob([historyText], { type: 'text/plain' });
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = `historique-${localLead.contactName.replace(/\s+/g, '-')}.txt`;
                                        document.body.appendChild(a);
                                        a.click();
                                        document.body.removeChild(a);
                                        URL.revokeObjectURL(url);
                                    }}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-primary-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 group-hover:text-primary-600 transition-colors">
                                        <Download size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight">Exporter Historique</span>
                                </Button>

                                <Button
                                    variant="outline"
                                    size="lg"
                                    onClick={handleDeleteLead}
                                    className="flex flex-col items-center gap-3 p-6 h-auto hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-600 hover:shadow-md transition-all duration-200 group border-slate-200 dark:border-slate-800"
                                >
                                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center group-hover:bg-red-100 dark:group-hover:bg-red-900/40 group-hover:text-red-600 transition-colors">
                                        <Trash2 size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-tight text-red-600 dark:text-red-400">Supprimer Lead</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            {isNativeScheduleOpen && localLead && (
                <ScheduleAppointmentModal
                    isOpen={isNativeScheduleOpen}
                    onClose={() => setIsNativeScheduleOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                />
            )}
            {isEmailModalOpen && localLead && (
                <ActionEmailModal
                    isOpen={isEmailModalOpen}
                    onClose={() => setIsEmailModalOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                />
            )}
            {isSmsModalOpen && localLead && (
                <ActionSmsModal
                    isOpen={isSmsModalOpen}
                    onClose={() => setIsSmsModalOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                />
            )}
            {isCallModalOpen && localLead && (
                <ActionCallModal
                    isOpen={isCallModalOpen}
                    onClose={() => setIsCallModalOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                    availableStatuses={availableStatuses.length > 0 ? availableStatuses : Array.from(new Set([
                        ...(localLead?.cdo?.customStatuses || []),
                        ...(localLead?.campaign?.process?.customStatuses || []),
                        ...((localLead as any)?.campaigns?.[0]?.campaign?.process?.customStatuses || []),
                        ...((localLead?.cdo as any)?.stage1Statuses || []),
                        ...((localLead?.campaign?.process as any)?.stage1Statuses || []),
                        ...((localLead as any)?.campaigns?.[0]?.campaign?.process?.stage1Statuses || []),
                        ...(localLead?.status ? [localLead.status] : [])
                    ])).filter(Boolean)}
                />
            )}
            {isTaskDrawerOpen && (
                <TaskDrawer
                    isOpen={isTaskDrawerOpen}
                    onClose={() => setIsTaskDrawerOpen(false)}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                    initialLeadId={localLead.id}
                />
            )}
            {isPartnerInvitationOpen && localLead && (
                <PartnerInvitationModal
                    isOpen={isPartnerInvitationOpen}
                    onClose={() => setIsPartnerInvitationOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                />
            )}
            {isMeetingModalOpen && localLead && (
                <ActionMeetingModal
                    isOpen={isMeetingModalOpen}
                    onClose={() => setIsMeetingModalOpen(false)}
                    lead={localLead as any}
                    onSuccess={() => {
                        if (onLeadUpdate) onLeadUpdate();
                        fetchActivities();
                    }}
                />
            )}
        </Drawer>
    );
};
