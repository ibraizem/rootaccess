import React from 'react';
import { Card } from './ui/Card';
import {
    User,
    Building2,
    Calendar,
    Clock,
    Mail,
    Phone,
    AlertTriangle,
    ClipboardCheck,
    Star,
    MessageSquare,
    Activity,
    Award,
    Zap,
    TrendingUp,
    Heart
} from 'lucide-react';
import apiService, { Lead } from '../services/api';
import { EditableField } from './ui/EditableField';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { User as UserType } from '../types';

interface LeadInterviewReportProps {
    lead: Lead;
    onUpdate: (data: any) => Promise<void>;
    hideHeader?: boolean;
}

export const LeadInterviewReport: React.FC<LeadInterviewReportProps> = ({ lead, onUpdate, hideHeader }) => {
    const [users, setUsers] = React.useState<UserType[]>([]);

    React.useEffect(() => {
        const fetchUsers = async () => {
            try {
                const workspaceUsers = await apiService.getUsers(lead.workspaceId);
                const filteredUsers = workspaceUsers.filter(u =>
                    u.role && ['ADMIN', 'MANAGER', 'VALIDATOR', 'AGENT'].includes(u.role)
                );
                setUsers(filteredUsers);
            } catch (error) {
                console.error("Erreur lors de la récupération des utilisateurs:", error);
            }
        };
        fetchUsers();
    }, [lead.workspaceId]);

    const autoUpdateAttempted = React.useRef<string | null>(null);

    React.useEffect(() => {
        const currentInterviewedBy = (lead as any).interviewedBy || lead.customFields?.interviewedBy;

        if (!currentInterviewedBy && users.length > 0 && autoUpdateAttempted.current !== lead.id) {
            let assignedUserId = null;

            if (lead.appointments && lead.appointments.length > 0) {
                const appt = lead.appointments.find((a: any) => a.assignedToId || a.userId);
                if (appt) {
                    assignedUserId = appt.assignedToId || appt.userId;
                }
            }

            if (!assignedUserId && lead.tasks && lead.tasks.length > 0) {
                const meetingTask = lead.tasks.find((t: any) => t.type === 'MEETING' && t.userId);
                if (meetingTask) {
                    assignedUserId = meetingTask.userId;
                }
            }

            if (assignedUserId) {
                const assignedUser = users.find(u => u.id === assignedUserId);
                if (assignedUser) {
                    const valueToSet = assignedUser.name || assignedUser.email || assignedUser.id;
                    autoUpdateAttempted.current = lead.id;
                    onUpdate({ interviewedBy: valueToSet }).catch(console.error);
                }
            }
        }
    }, [lead, onUpdate, users]);

    const userOptions = users.map(u => ({
        label: u.name || u.email || 'Sans nom',
        value: u.name || u.email || u.id
    }));

    const [statusOptions, setStatusOptions] = React.useState<{label: string, value: string}[]>([]);

    React.useEffect(() => {
        const fetchStatuses = async () => {
            try {
                let processToUse: any = null;
                let cdoIdToFetch = lead.cdoId && lead.cdoId !== 'default' ? lead.cdoId : null;
                let campaignIdToFetch = lead.campaignId;
                const leadCampaigns = (lead as any).campaigns;
                if (!campaignIdToFetch && leadCampaigns && leadCampaigns.length > 0) {
                    const firstCamp = leadCampaigns[0].campaign || leadCampaigns[0];
                    campaignIdToFetch = firstCamp.id;
                    if (!cdoIdToFetch && firstCamp.cdoId && firstCamp.cdoId !== 'default') {
                        cdoIdToFetch = firstCamp.cdoId;
                    }
                    if (firstCamp.process) {
                        processToUse = firstCamp.process;
                    }
                }

                if (!processToUse) {
                    if (cdoIdToFetch) {
                        const cdo = await apiService.getCdoById(cdoIdToFetch);
                        processToUse = lead.processId
                            ? cdo.processes?.find(p => p.id === lead.processId)
                            : (cdo.processes?.find(p => p.isActive) || cdo.processes?.[0]);
                    } else if (campaignIdToFetch) {
                        const campaign = await apiService.getCampaignById(campaignIdToFetch);
                        if ((campaign as any).process) {
                            processToUse = (campaign as any).process;
                        } else if (campaign.cdoId && campaign.cdoId !== 'default') {
                            const cdo = await apiService.getCdoById(campaign.cdoId);
                            processToUse = campaign.processId
                                ? cdo.processes?.find(p => p.id === campaign.processId)
                                : (cdo.processes?.find(p => p.isActive) || cdo.processes?.[0]);
                        }
                    }
                }

                let statuses: string[] = [];
                if (processToUse) {
                    statuses = Array.from(new Set([
                        ...(processToUse.stage1Statuses || []),
                        ...(processToUse.stage2Statuses || []),
                        ...(processToUse.customStatuses || [])
                    ]));
                }

                if (lead.status && !statuses.includes(lead.status)) {
                    statuses.push(lead.status);
                }

                if (statuses.length > 0) {
                    setStatusOptions(statuses.map((s: string) => ({ label: s, value: s })));
                } else {
                    setStatusOptions([{ label: lead.status || "Aucun", value: lead.status || "" }]);
                }
            } catch (error) {
                console.error("Erreur lors du fetch des statuts:", error);
                if (lead.status) setStatusOptions([{ label: lead.status, value: lead.status }]);
            }
        };
        fetchStatuses();
    }, [lead]);

    const handleSave = async (field: string, newValue: string) => {
        let valueToSave: any = newValue;
        if (field === 'noteET') {
            const parsed = parseInt(newValue, 10);
            valueToSave = isNaN(parsed) ? null : parsed;
        }
        await onUpdate({ [field]: valueToSave });
    };

    return (
        <div className="space-y-6 animate-fadeIn pb-10">
            {/* Section 1: Infos Lead */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <User size={14} className="text-blue-600" />
                        Infos Lead "Candidat"
                    </h3>
                </div>
                <div className="grid grid-cols-1 gap-4">
                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide block mb-1">ID Prospect</span>
                        <p className="text-xs font-bold text-slate-900">{lead.id.substring(0, 8)}</p>
                    </div>
                    <EditableField
                        label="Société (Nom Légal)"
                        value={lead.company}
                        field="company"
                        onSave={handleSave}
                    />
                    <EditableField
                        label="Entretien par"
                        value={(lead as any).interviewedBy || lead.customFields?.interviewedBy || ''}
                        field="interviewedBy"
                        onSave={handleSave}
                        type="select"
                        options={userOptions}
                    />
                    <EditableField
                        label="Statut"
                        value={lead.status}
                        field="status"
                        onSave={handleSave}
                        type="select"
                        options={statusOptions}
                    />
                    <EditableField
                        label="E-Mail"
                        value={lead.email}
                        field="email"
                        onSave={handleSave}
                        type="email"
                    />
                    <EditableField
                        label="Téléphone"
                        value={lead.phone || ''}
                        field="phone"
                        onSave={handleSave}
                    />
                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide block mb-1">Date entretien</span>
                        <p className="text-xs font-bold text-slate-900">
                            {lead.createdAt ? format(new Date(lead.createdAt), "d/M/yyyy HH:mm", { locale: fr }) : '-'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Section 2: Motifs de refus */}
            {(lead.status === 'REJECTED' || (lead as any).rejectionReason || lead.customFields?.rejectionReason) && (
                <div className="bg-rose-50 rounded-2xl p-5 border border-rose-100">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-bold text-rose-500 uppercase tracking-widest flex items-center gap-2">
                            <AlertTriangle size={14} />
                            Motifs Refus
                        </h3>
                    </div>
                    <EditableField
                        label="Commentaire de refus"
                        value={(lead as any).rejectionComment || lead.customFields?.rejectionComment || ''}
                        field="rejectionComment"
                        onSave={handleSave}
                        type="textarea"
                    />
                </div>
            )}

            {/* Section 3: Questionnaire */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <ClipboardCheck size={14} className="text-blue-600" />
                        Questionnaire de Qualification
                    </h3>
                </div>
                <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4">
                        <EditableField label="Qualifications" value={(lead as any).qualifications || lead.customFields?.qualifications || ''} field="qualifications" onSave={handleSave} type="textarea" />
                        <EditableField label="Clients actuels" value={(lead as any).currentClients || lead.customFields?.currentClients || ''} field="currentClients" onSave={handleSave} type="textarea" />
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                        <EditableField label="Sous-traitance" value={(lead as any).subcontracting || lead.customFields?.subcontracting || ''} field="subcontracting" onSave={handleSave} />
                        <EditableField label="Ancienneté entreprise" value={(lead as any).companySeniority || lead.customFields?.companySeniority || ''} field="companySeniority" onSave={handleSave} />
                        <EditableField label="Type de travaux" value={(lead as any).workType || lead.customFields?.workType || ''} field="workType" onSave={handleSave} />
                        <EditableField label="Fournisseurs matériaux" value={(lead as any).materialSuppliers || lead.customFields?.materialSuppliers || ''} field="materialSuppliers" onSave={handleSave} />
                        <EditableField label="Interventions urgence" value={(lead as any).emergencyInterventions || lead.customFields?.emergencyInterventions || ''} field="emergencyInterventions" onSave={handleSave} />
                        <EditableField label="Tarifs (MO + Dep HT)" value={(lead as any).rates || lead.customFields?.rates || ''} field="rates" onSave={handleSave} />
                        <EditableField label="Délai intervention" value={(lead as any).avgLeadTime || lead.customFields?.avgLeadTime || ''} field="avgLeadTime" onSave={handleSave} />
                        <EditableField label="Délai SAV" value={(lead as any).afterSalesTime || lead.customFields?.afterSalesTime || ''} field="afterSalesTime" onSave={handleSave} />
                        <EditableField label="Expérience métier" value={(lead as any).experienceTime || lead.customFields?.experienceTime || ''} field="experienceTime" onSave={handleSave} />
                    </div>
                </div>
            </div>

            {/* Section 4: Ressenti recruteur */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <Star size={14} className="text-blue-600" />
                        Ressenti recruteur
                    </h3>
                </div>
                <div className="grid grid-cols-1 gap-4">
                    <EditableField label="Note ET" value={(lead as any).noteET?.toString() || lead.customFields?.noteET?.toString() || ''} field="noteET" onSave={handleSave} type="number" />
                    <EditableField label="Expression" value={(lead as any).expressionCapacity || lead.customFields?.expressionCapacity || ''} field="expressionCapacity" onSave={handleSave} />
                    <EditableField label="Dynamisme" value={(lead as any).dynamism || lead.customFields?.dynamism || ''} field="dynamism" onSave={handleSave} />
                    <EditableField label="Motivation" value={(lead as any).motivation || lead.customFields?.motivation || ''} field="motivation" onSave={handleSave} />
                </div>
            </div>

            {/* Section 5: Notes */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <MessageSquare size={14} className="text-blue-600" />
                        Notes Entretien
                    </h3>
                </div>
                <EditableField
                    label="Commentaire détaillé"
                    value={(lead as any).interviewNotes || lead.customFields?.interviewNotes || ''}
                    field="interviewNotes"
                    onSave={handleSave}
                    type="textarea"
                    placeholder="Saisissez ici les commentaires détaillés..."
                />
            </div>
        </div>
    );
};
