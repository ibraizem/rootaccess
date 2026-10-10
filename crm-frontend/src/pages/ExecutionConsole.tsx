import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import apiService, { Task, TaskStatus } from '../services/api';
import {
    Clock,
    CheckSquare,
    FileText,
    AlertTriangle,
    History,
    CheckCircle2,
    XCircle,
    ArrowLeft,
    ShieldCheck,
    Play,
    Plus,
    Settings
} from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

export const ExecutionConsole = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { success, error: toastError } = useToast();

    const [task, setTask] = useState<Task | null>(null);
    const [checklist, setChecklist] = useState<any[]>([]);
    const [events, setEvents] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // CDO Creation Modal State
    const [isCdoModalOpen, setIsCdoModalOpen] = useState(false);
    const [cdoFormData, setCdoFormData] = useState({
        name: '',
        processName: '',
        unitPriceHT: 0,
        triggerStatus: 'RDV_OK',
        checklistItems: [{ label: '', required: true }]
    });
    const [isCreatingCdo, setIsCreatingCdo] = useState(false);

    // Fetch data
    useEffect(() => {
        if (!id) return;

        const fetchData = async () => {
            try {
                setLoading(true);
                // Parallel fetch for simplified loading state
                const [taskData, checklistData, eventsData] = await Promise.all([
                    apiService.getTaskById(id),
                    apiService.getTaskChecklist(id),
                    apiService.getTaskEvents(id)
                ]);

                setTask(taskData);
                setChecklist(checklistData);
                setEvents(eventsData);
            } catch (err) {
                console.error("Failed to load execution console", err);
                toastError("Impossible de charger la console d'exécution");
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [id]);

    const handleChecklistToggle = async (itemId: string, currentStatus: boolean) => {
        try {
            await apiService.toggleChecklistItem(itemId, !currentStatus);
            setChecklist(prev => prev.map(item =>
                item.id === itemId ? { ...item, isValid: !currentStatus } : item
            ));
        } catch (err) {
            toastError("Erreur lors de la mise à jour de la checklist");
        }
    };

    const handleValidate = async () => {
        if (!id) return;
        if (!checklist.every(i => i.isValid)) {
            toastError("La checklist doit être complétée à 100%");
            return;
        }

        if (window.confirm("Valider cette Unité de Résultat ? Cette action est irréversible.")) {
            try {
                await apiService.validateTask(id);
                success("UR Validée avec succès");
                // Refresh
                window.location.reload();
            } catch (err) {
                toastError("Erreur lors de la validation");
            }
        }
    };

    const handleReject = async () => {
        if (!id) return;
        const reason = prompt("Motif du rejet :");
        if (reason) {
            try {
                await apiService.rejectTask(id, reason);
                success("UR Refusée");
                window.location.reload();
            } catch (err) {
                toastError("Erreur lors du rejet");
            }
        }
    };

    if (loading) {
        return <div className="p-12 text-center text-slate-500">Chargement de la console...</div>;
    }

    if (!task) {
        return <div className="p-12 text-center text-red-500">Unité de Résultat introuvable</div>;
    }

    const checklistProgress = Math.round(
        (checklist.filter(i => i.isValid).length / (checklist.length || 1)) * 100
    );

    const isPendingValidation = task.status === 'COMPLETED' || (checklistProgress === 100 && task.status === 'IN_PROGRESS'); // Simplify logic
    const canValidate = checklistProgress === 100; // And simplified roles for now

    return (
        <div className="space-y-6 animate-fadeIn pb-20">
            {/* Header / Breadcrumb */}
            <div className="flex items-center gap-4 text-sm text-slate-500 mb-2">
                <button onClick={() => navigate('/dossiers')} className="hover:text-primary-600 flex items-center gap-1">
                    <ArrowLeft size={14} /> Dossiers
                </button>
                <span>/</span>
                <span className="font-semibold text-slate-900 dark:text-white">UR #{task.id.slice(-6)}</span>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
                {/* LEFT COLUMN - EXECUTION CONTEXT */}
                <div className="flex-[2] space-y-6">

                    {/* UR HEADER CARD */}
                    <Card noPadding className="border-l-4 border-l-blue-500 overflow-hidden">
                        <div className="p-6">
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <h1 className="text-sm font-bold text-slate-900 dark:text-white">{task.title}</h1>
                                        {/* SLA Badge Mockup */}
                                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-green-100 text-green-700 border border-green-200">
                                            SLA OK
                                        </span>
                                    </div>
                                    <p className="text-slate-500">{task.lead?.contactName} - {task.lead?.company || 'Particulier'}</p>
                                </div>
                                <div className={`text-sm px-3 py-1 rounded-full font-bold border ${task.status === 'VALIDATED' ? 'bg-green-50 text-green-600 border-green-200' :
                                    task.status === 'REJECTED' ? 'bg-red-50 text-red-600 border-red-200' :
                                        'bg-blue-50 text-blue-600 border-blue-200'
                                    }`}>
                                    {task.status}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-100 dark:border-slate-800">
                                <div>
                                    <p className="text-xs text-slate-400 uppercase font-semibold">Référent</p>
                                    <p className="text-sm font-medium">{(task as any).assignedTo?.name || 'Non assigné'}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 uppercase font-semibold">Processus</p>
                                    <p className="text-sm font-medium">{(task as any).process?.name || 'Standard'}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 uppercase font-semibold">Engagement SLA</p>
                                    <p className="text-sm font-medium">45 min</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 uppercase font-semibold">Temps Écoulé</p>
                                    <p className="text-sm font-medium flex items-center gap-1 text-orange-600">
                                        <Clock size={14} /> 32 min
                                    </p>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* COMPLIANCE CHECKLIST */}
                    <Card>
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="text-indigo-500" size={20} />
                                <h3 className="font-bold text-slate-900 dark:text-white">Conformité Industrielle</h3>
                            </div>
                            <span className="text-sm font-semibold text-indigo-600">{checklistProgress}%</span>
                        </div>

                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full mb-6 overflow-hidden">
                            <div
                                className="bg-indigo-500 h-full transition-all duration-500"
                                style={{ width: `${checklistProgress}%` }}
                            />
                        </div>

                        <div className="space-y-3">
                            {checklist.map((item) => (
                                <div
                                    key={item.id}
                                    className={`flex items-center p-3 rounded-lg border transition-colors ${item.isValid
                                        ? 'bg-green-50 border-green-200 dark:bg-green-900/10 dark:border-green-900/30'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                                        }`}
                                >
                                    <button
                                        onClick={() => handleChecklistToggle(item.id, item.isValid)}
                                        disabled={task.status === 'VALIDATED' || task.status === 'REJECTED'}
                                        className={`mr-3 p-1 rounded-md transition-colors ${item.isValid ? 'text-green-600 bg-green-100' : 'text-slate-300 hover:text-slate-500 bg-slate-100'
                                            }`}
                                    >
                                        <CheckCircle2 size={18} />
                                    </button>
                                    <span className={`text-sm ${item.isValid ? 'text-slate-700 font-medium' : 'text-slate-500'}`}>
                                        {item.label}
                                    </span>
                                </div>
                            ))}
                            {checklist.length === 0 && (
                                <p className="text-sm text-slate-400 italic text-center py-4">Aucun point de contrôle pour ce processus.</p>
                            )}
                        </div>
                    </Card>

                </div>

                {/* RIGHT COLUMN - TIMELINE & ACTIONS */}
                <div className="flex-1 space-y-6">

                    {/* ACTIONS CARD */}
                    <Card className="bg-slate-50/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800">
                        <h3 className="font-bold text-slate-900 dark:text-white mb-4">Actions de Validation</h3>

                        <div className="space-y-3">
                            {task.status !== 'VALIDATED' && task.status !== 'REJECTED' ? (
                                <>
                                    <Button
                                        fullWidth
                                        onClick={handleValidate}
                                        disabled={!canValidate}
                                        className={canValidate ? 'bg-green-600 hover:bg-green-700 text-white' : 'opacity-50 cursor-not-allowed bg-slate-300'}
                                    >
                                        <CheckCircle2 size={16} className="mr-2" /> Valider l'Unité de Résultat
                                    </Button>
                                    <Button
                                        fullWidth
                                        variant="outline"
                                        onClick={handleReject}
                                        className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20"
                                    >
                                        <XCircle size={16} className="mr-2" /> Rejeter pour non-conformité
                                    </Button>
                                </>
                            ) : (
                                <div className={`p-3 rounded-lg text-center font-medium ${task.status === 'VALIDATED' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                                    }`}>
                                    Dossier Clôturé ({task.status})
                                </div>
                            )}
                        </div>

                        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Documents liés</h4>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm p-2 bg-white dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                                    <span className="flex items-center gap-2 text-slate-600"><FileText size={14} /> Rapport d'intervention</span>
                                    <span className="text-xs text-blue-500 cursor-pointer">Voir</span>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* EVENT TIMELINE */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
                        <div className="flex items-center gap-2 mb-6">
                            <History size={18} className="text-slate-400" />
                            <h3 className="font-bold text-slate-900 dark:text-white">Historique d'Exécution</h3>
                        </div>

                        <div className="space-y-6 relative before:absolute before:inset-y-0 before:left-3.5 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                            {events.map((event, i) => (
                                <div key={i} className="relative pl-10">
                                    <div className="absolute left-1 top-1 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 flex items-center justify-center">
                                        <div className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600"></div>
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                                            {event.type.replace(/_/g, ' ')}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            {format(new Date(event.createdAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}
                                        </p>
                                        {event.metadata && (
                                            <div className="mt-2 text-xs bg-slate-50 dark:bg-slate-950 p-2 rounded border border-slate-100 dark:border-slate-800 font-mono text-slate-600">
                                                {JSON.stringify(event.metadata)}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {events.length === 0 && (
                                <p className="pl-10 text-sm text-slate-400 italic">Aucun événement enregistré.</p>
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};