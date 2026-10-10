import React, { useState } from 'react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import {
    GraduationCap,
    Calendar,
    User,
    Clock,
    CheckCircle2,
    AlertCircle,
    XCircle,
    RefreshCw,
    Video,
    Activity
} from 'lucide-react';
import api, { Lead, User as UserType } from '../services/api';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useToast } from './ui/Toast';

interface LeadTrainingSectionProps {
    lead: Lead;
    onUpdate: (data: any) => Promise<void>;
    users: UserType[];
}

export const LeadTrainingSection: React.FC<LeadTrainingSectionProps> = ({ lead, onUpdate, users }) => {
    const { success, error: toastError } = useToast();
    const [isPlanning, setIsPlanning] = useState(false);

    // Filtrage des formateurs (exclure les partenaires)
    const trainers = users.filter(u =>
        !['PARTNER', 'PARTENAIRE'].includes(u.role?.toUpperCase() || '')
    );

    const handleSave = async (field: string, newValue: string) => {
        const standardFields = ['contactName', 'email', 'company', 'phone', 'status', 'source', 'siren', 'siret', 'address', 'city', 'postalCode', 'department'];

        const updateData: any = {};
        if (standardFields.includes(field)) {
            updateData[field] = newValue;
        } else {
            updateData.customFields = {
                ...lead.customFields,
                [field]: newValue
            };
        }
        await onUpdate(updateData);
    };

    const trainingDate = lead.trainingDate || lead.customFields?.trainingDate;
    const trainingTrainerId = lead.trainingTrainerId || lead.customFields?.trainingTrainerId;
    const trainingDuration = lead.trainingDuration || lead.customFields?.trainingDuration;
    const manualTrainingStatus = lead.trainingStatus || lead.customFields?.trainingStatus;

    // Calcul automatique du statut
    const getAutoStatus = () => {
        const hasUR = lead.resultUnits && lead.resultUnits.length > 0;
        const isValidatedUR = lead.resultUnits?.some(ur => ur.status === 'VALIDATED');
        const trainingApp = lead.appointments?.find(app => (app.title || '').includes('Formation'));

        if (!hasUR) return 'NOT_ELIGIBLE';
        if (trainingApp) {
            if (trainingApp.status === 'COMPLETED') return 'DONE';
            if (trainingApp.status === 'CANCELLED') return 'CANCELLED';
            if (trainingApp.status === 'NOSHOW') return 'POSTPONED';
            if (trainingApp.status === 'CONFIRMED') return 'VALIDATED'; // Supposition : validée par le lead
            return 'PLANIFIED';
        }
        if (isValidatedUR) return 'TO_PLAN';

        return 'TO_PLAN'; // Par défaut si UR existe mais pas encore validée
    };

    const trainingStatus = getAutoStatus();

    const handlePlanify = async () => {
        if (!trainingDate || !trainingTrainerId || !trainingDuration) {
            toastError("Veuillez remplir la date, le formateur et la durée avant de planifier.");
            return;
        }

        setIsPlanning(true);
        try {
            // 2. Mapping de la durée pour le template d'appointment (1=30m, 2=60m, 3=45m)
            let templateId = '1';
            let durationMin = 30;

            if (trainingDuration === '1h') {
                templateId = '2';
                durationMin = 60;
            } else if (trainingDuration === '1h30') {
                templateId = '2'; // Fallback for old backends
                durationMin = 90;
            } else if (trainingDuration === '2h') {
                templateId = '2'; // Fallback for old backends
                durationMin = 120;
            } else if (trainingDuration === '2h30') {
                templateId = '2';
                durationMin = 150;
            } else if (trainingDuration === '3h') {
                templateId = '2';
                durationMin = 180;
            } else if (trainingDuration === 'plus') {
                templateId = '2';
                durationMin = 240; // Example for "plus", adjust as needed
            } else if (trainingDuration === '45min') {
                templateId = '3';
                durationMin = 45;
            }

            // 3. Création réelle du rendez-vous Appointment via l'API
            await api.createAppointment({
                leadId: lead.id,
                assignedToId: trainingTrainerId,
                templateId,
                durationMin, // New explicit duration field
                startTime: new Date(trainingDate).toISOString(),
                title: `Formation Visio - ${lead.company}`,
                description: `Formation initiale pour le partenaire ${lead.contactName} (${lead.company}). Durée prévue : ${trainingDuration}.`,
            });

            // On rafraîchit le lead via le drawer (parent)
            if (onUpdate) await onUpdate({});

            success("Formation planifiée et rendez-vous LiveKit créé !");
        } catch (err: any) {
            console.error("Failed to planify training", err);
            toastError("Erreur lors de la planification de la formation.");
        } finally {
            setIsPlanning(false);
        }
    };

    const statusOptions = [
        { value: 'NOT_ELIGIBLE', label: 'Non éligible', color: 'text-slate-400', icon: AlertCircle },
        { value: 'TO_PLAN', label: 'À planifier', color: 'text-amber-500', icon: AlertCircle },
        { value: 'PLANIFIED', label: 'Planifiée', color: 'text-blue-500', icon: Calendar },
        { value: 'CANCELLED', label: 'Annulée', color: 'text-red-500', icon: XCircle },
        { value: 'POSTPONED', label: 'Reportée', color: 'text-orange-500', icon: RefreshCw },
        { value: 'DONE', label: 'Réalisée', color: 'text-emerald-500', icon: CheckCircle2 },
        { value: 'VALIDATED', label: 'Validée', color: 'text-primary-600', icon: GraduationCap },
    ];

    const currentStatus = statusOptions.find(s => s.value === trainingStatus) || statusOptions[0];

    return (
        <div className="space-y-6 animate-fadeIn">
            {/* Header avec bouton de planification réelle */}
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary-100 dark:bg-primary-900/40 rounded-lg">
                        <GraduationCap className="text-primary-600" size={18} />
                    </div>
                    <div>
                        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            Planification Formation
                        </h3>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mt-0.5">En visioconférence/e-learning</p>
                    </div>
                </div>
                <Button
                    onClick={handlePlanify}
                    isLoading={isPlanning}
                    className="bg-primary-600 hover:bg-primary-700 text-white gap-2 h-9 text-[10px] font-black uppercase tracking-widest px-6"
                >
                    <Video size={14} />
                    Planifier Formation
                </Button>
            </div>

            {/* Grid des paramètres avec polices réduites */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-slate-200 dark:border-slate-800 p-4">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <Activity size={14} className="text-primary-600" />
                            Statut de Formation
                        </h3>
                        <span className="text-[8px] font-black bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded uppercase tracking-tighter">Auto</span>
                    </div>
                    <div className={`flex items-center gap-2 ${currentStatus.color} font-black text-xs uppercase pl-2`}>
                        <currentStatus.icon size={16} />
                        {currentStatus.label}
                    </div>
                </Card>

                <Card className="border-slate-200 dark:border-slate-800 p-4">
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
                        <Calendar size={14} className="text-primary-600" />
                        Date & Heure
                    </h3>
                    <input
                        type="datetime-local"
                        value={trainingDate ? format(new Date(trainingDate), "yyyy-MM-dd'T'HH:mm") : ''}
                        onChange={(e) => handleSave('trainingDate', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-primary-600 transition-all cursor-pointer"
                    />
                </Card>

                <Card className="border-slate-200 dark:border-slate-800 p-4">
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
                        <User size={14} className="text-primary-600" />
                        Formateur
                    </h3>
                    <select
                        value={trainingTrainerId || ''}
                        onChange={(e) => handleSave('trainingTrainerId', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-primary-600 transition-all cursor-pointer"
                    >
                        <option value="">Sélectionner...</option>
                        {trainers.map(u => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                        ))}
                    </select>
                </Card>

                <Card className="border-slate-200 dark:border-slate-800 p-4">
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
                        <Clock size={14} className="text-primary-600" />
                        Durée
                    </h3>
                    <select
                        value={trainingDuration || ''}
                        onChange={(e) => handleSave('trainingDuration', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-xs font-bold outline-none focus:ring-2 focus:ring-primary-600 transition-all cursor-pointer"
                    >
                        <option value="">Sélectionner...</option>
                        <option value="30min">30 minutes</option>
                        <option value="1h">1 heure</option>
                        <option value="1h30">1h30</option>
                        <option value="2h">2 heures</option>
                        <option value="2h30">2h30</option>
                        <option value="3h">3 heures</option>
                        <option value="plus">Plus de 3h</option>
                    </select>
                </Card>
            </div>

            {/* État de la formation résumé */}
            <Card className="bg-primary-50/30 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/30 overflow-hidden relative">
                <div className="absolute top-0 right-0 p-3 opacity-5">
                    <GraduationCap size={100} />
                </div>
                <div className="flex items-center gap-4 relative z-10">
                    <div className={`p-4 rounded-xl bg-white dark:bg-slate-900 shadow-sm ${currentStatus.color} border border-slate-100 dark:border-slate-800`}>
                        <currentStatus.icon size={28} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] font-black bg-white dark:bg-slate-900 px-2 py-0.5 rounded-full border border-slate-100 dark:border-slate-800 shadow-sm uppercase tracking-tighter">
                                Statut Actuel
                            </span>
                            <h4 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                                {currentStatus.label}
                            </h4>
                        </div>
                        <div className="space-y-1">
                            <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-bold">
                                <Clock size={12} className="text-slate-400" />
                                {trainingDate
                                    ? format(new Date(trainingDate), "EEEE d MMMM yyyy 'à' HH:mm", { locale: fr })
                                    : "Aucune planification"}
                                {trainingDuration && (
                                    <span className="text-[10px] text-primary-600 bg-primary-50 dark:bg-primary-900/20 px-2 py-0.5 rounded-md">
                                        {trainingDuration}
                                    </span>
                                )}
                            </p>
                            {trainingTrainerId && (
                                <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-bold">
                                    <User size={12} className="text-slate-400" />
                                    Formateur : <span className="text-primary-600">{trainers.find(u => u.id === trainingTrainerId)?.name || 'Inconnu'}</span>
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </Card>
        </div>
    );
};
