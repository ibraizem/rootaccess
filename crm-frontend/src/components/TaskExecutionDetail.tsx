import React, { useState, useEffect } from 'react';
import { Drawer } from './ui/Drawer';
import { Task, TaskEvent, TaskChecklistItem } from '../types';
import apiService, { Communication } from '../services/api';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
    Clock,
    CheckCircle2,
    Circle,
    History,
    AlertCircle,
    Activity,
    User,
    Check,
    Phone,
    Mail,
    MessageSquare,
    Calendar,
    Tag,
    Globe,
    Edit3,
    Trash2
} from 'lucide-react';
import { useToast } from './ui/Toast';
import { ActionEmailModal } from './ActionEmailModal';
import { ActionSmsModal } from './ActionSmsModal';
import { ActionCallModal } from './ActionCallModal';
import { ScheduleAppointmentModal } from './ScheduleAppointmentModal';

interface TaskExecutionDetailProps {
    isOpen: boolean;
    onClose: () => void;
    taskId: string | null;
    onEdit?: (task: Task) => void;
    onDelete?: (taskId: string) => void;
    onStatusChange?: (taskId: string, newStatus: string) => void;
}

export const TaskExecutionDetail: React.FC<TaskExecutionDetailProps> = ({
    isOpen,
    onClose,
    taskId,
    onEdit,
    onDelete,
    onStatusChange
}) => {
    const [task, setTask] = useState<Task | null>(null);
    const [events, setEvents] = useState<TaskEvent[]>([]);
    const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);
    const [recentComms, setRecentComms] = useState<Communication[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const { success, error: toastError } = useToast();

    // Modals state
    const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
    const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
    const [isCallModalOpen, setIsCallModalOpen] = useState(false);
    const [isApptModalOpen, setIsApptModalOpen] = useState(false);

    useEffect(() => {
        if (isOpen && taskId) {
            fetchData();
        }
    }, [isOpen, taskId]);

    const fetchData = async () => {
        if (!taskId) return;
        setIsLoading(true);
        try {
            const tasks = await apiService.getTasks();
            const foundTask = tasks.find(t => t.id === taskId);
            setTask(foundTask || null);

            const [eventsData, checklistData] = await Promise.all([
                apiService.getTaskEvents(taskId),
                apiService.getTaskChecklist(taskId)
            ]);
            setEvents(eventsData);
            setChecklist(checklistData);

            if (foundTask?.leadId) {
                const commsRes = await apiService.getCommunications({ leadId: foundTask.leadId, take: 3 });
                setRecentComms(commsRes.data || []);
            } else if (foundTask?.lead?.id) {
                const commsRes = await apiService.getCommunications({ leadId: foundTask.lead.id, take: 3 });
                setRecentComms(commsRes.data || []);
            }
        } catch (err) {
            console.error("Failed to fetch execution details", err);
        } finally {
            setIsLoading(true); // Small delay feel or sync
            setIsLoading(false);
        }
    };

    const handleToggleChecklist = async (itemId: string, currentStatus: boolean) => {
        try {
            await apiService.toggleChecklistItem(itemId, !currentStatus);
            setChecklist(prev => prev.map(item =>
                item.id === itemId ? { ...item, isValid: !currentStatus } : item
            ));
            success('Critère de conformité mis à jour');
        } catch (err) {
            toastError("Erreur lors de la mise à jour du critère");
        }
    };

    if (!taskId) return null;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title="Détails de la tâche"
            size="lg"
        >
            <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
                {isLoading ? (
                    <div className="flex-1 flex items-center justify-center">
                        <div className="w-8 h-8 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
                    </div>
                ) : task ? (
                    <div className="flex-1 overflow-y-auto p-6">
                        {/* Unified Action Card */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                            {/* Header: Task Info */}
                            <div className="p-4 md:p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                                <div className="flex justify-between items-start mb-3">
                                    <div className="space-y-1">
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{task.title}</h3>
                                        <p className="text-xs text-slate-600 dark:text-slate-400">{task.description}</p>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${task.status === 'VALIDATED' ? 'bg-blue-100 text-blue-700' :
                                        task.status === 'COMPLETED' ? 'bg-green-100 text-green-700' :
                                            'bg-amber-100 text-amber-700'
                                        }`}>
                                        {task.status}
                                    </span>
                                </div>
                                <div className="flex items-center gap-5 mt-3">
                                    <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                                        <Clock size={14} className="text-slate-400" />
                                        <span>Échéance: <span className="font-semibold text-slate-800 dark:text-slate-200">{format(new Date(task.dueAt), 'dd/MM/yyyy HH:mm')}</span></span>
                                    </div>
                                    {task.process && (
                                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                                            <Activity size={14} className="text-blue-500" />
                                            <span>Processus: <span className="font-semibold text-slate-800 dark:text-slate-200">{task.process.name}</span></span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Body: Lead Info */}
                            {task.lead ? (
                                <div className="p-4 md:p-5 border-b border-slate-100 dark:border-slate-800">
                                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                        <User size={14} className="text-slate-400" />
                                        Informations du Contact associé
                                    </h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3 gap-x-6">
                                        <div className="space-y-1">
                                            <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Nom du Contact</p>
                                            <p className="font-semibold text-slate-900 dark:text-white text-sm">{task.lead.contactName}</p>
                                        </div>
                                        {task.lead.company && (
                                            <div className="space-y-1">
                                                <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Société</p>
                                                <p className="font-semibold text-slate-900 dark:text-white text-xs">{task.lead.company}</p>
                                            </div>
                                        )}
                                        {task.lead.email && (
                                            <div className="space-y-1">
                                                <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Email</p>
                                                <a href={`mailto:${task.lead.email}`} className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5 text-xs">
                                                    <Mail size={12} /> {task.lead.email}
                                                </a>
                                            </div>
                                        )}
                                        {task.lead.phone && (
                                            <div className="space-y-1">
                                                <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Téléphone</p>
                                                <a href={`tel:${task.lead.phone}`} className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5 text-xs">
                                                    <Phone size={12} /> {task.lead.phone}
                                                </a>
                                            </div>
                                        )}
                                        {task.lead.source && (
                                            <div className="space-y-1">
                                                <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">Source</p>
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                                    <Globe size={12} className="text-slate-400" />
                                                    {task.lead.source}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 md:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-slate-500 bg-slate-50/50 dark:bg-slate-900/50">
                                    <AlertCircle size={16} className="text-amber-500" />
                                    <p className="text-xs">Aucun contact spécifique n'est associé à cette tâche.</p>
                                </div>
                            )}

                            {/* Footer: Actions */}
                            <div className="p-4 md:p-5 bg-slate-50 dark:bg-slate-900/50">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                    <Activity size={14} className="text-slate-400" />
                                    Actions Disponibles
                                </h4>
                                <div className="flex flex-col md:flex-row gap-4">
                                    {/* Task Actions */}
                                    <div className="flex-1 space-y-2.5">
                                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Gestion de la tâche</p>
                                        <div className="flex flex-wrap gap-2">
                                            <select
                                                value={task.status}
                                                onChange={(e) => {
                                                    if (onStatusChange) {
                                                        onStatusChange(task.id, e.target.value);
                                                        onClose();
                                                    }
                                                }}
                                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-md font-medium transition-colors border border-blue-200 dark:border-blue-800 outline-none cursor-pointer appearance-none pr-8 relative bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%24%2024%22%20fill%3D%22none%22%20stroke%3D%22%232563eb%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:14px] bg-[right_8px_center] bg-no-repeat"
                                            >
                                                <option value="PENDING">À faire</option>
                                                <option value="IN_PROGRESS">En cours</option>
                                                <option value="COMPLETED">Terminé</option>
                                                <option value="CANCELLED">Annulé</option>
                                            </select>
                                            <button
                                                onClick={() => {
                                                    if (onEdit) {
                                                        onEdit(task);
                                                        onClose();
                                                    }
                                                }}
                                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md font-medium transition-colors border border-slate-200 dark:border-slate-700"
                                            >
                                                <Edit3 size={14} />
                                                Modifier
                                            </button>
                                            <button
                                                onClick={() => {
                                                    if (window.confirm('Voulez-vous vraiment supprimer cette tâche ?') && onDelete) {
                                                        onDelete(task.id);
                                                        onClose();
                                                    }
                                                }}
                                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-50 dark:bg-red-900/20 text-red-600 hover:bg-red-100 dark:hover:bg-red-900/40 rounded-md font-medium transition-colors border border-red-200 dark:border-red-900/30"
                                            >
                                                <Trash2 size={14} />
                                                Supprimer
                                            </button>
                                        </div>
                                    </div>

                                    {/* Lead Actions */}
                                    {task.lead && (
                                        <div className="flex-1 space-y-2.5 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-3 md:pt-0 md:pl-5">
                                            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Communication Contact</p>
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    onClick={() => setIsCallModalOpen(true)}
                                                    className="flex items-center justify-center gap-1.5 p-1.5 text-xs bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/40 rounded-md font-medium transition-colors border border-green-200 dark:border-green-800/50"
                                                >
                                                    <Phone size={14} /> Appeler
                                                </button>
                                                <button
                                                    onClick={() => setIsEmailModalOpen(true)}
                                                    className="flex items-center justify-center gap-1.5 p-1.5 text-xs bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-md font-medium transition-colors border border-slate-200 dark:border-slate-700/50"
                                                >
                                                    <Mail size={14} /> Email
                                                </button>
                                                <button
                                                    onClick={() => setIsSmsModalOpen(true)}
                                                    className="flex items-center justify-center gap-1.5 p-1.5 text-xs bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-md font-medium transition-colors border border-slate-200 dark:border-slate-700/50"
                                                >
                                                    <MessageSquare size={14} /> SMS
                                                </button>
                                                <button
                                                    onClick={() => setIsApptModalOpen(true)}
                                                    className="flex items-center justify-center gap-1.5 p-1.5 text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-400 dark:hover:bg-indigo-900/40 rounded-md font-medium transition-colors border border-indigo-200 dark:border-indigo-800/50"
                                                >
                                                    <Calendar size={14} /> RDV
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Recent Communications */}
                        {recentComms.length > 0 && (
                            <div className="mt-6 space-y-3">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5 pl-1">
                                    <MessageSquare size={14} className="text-slate-400" />
                                    Communications Récentes
                                </h4>
                                <div className="space-y-2">
                                    {recentComms.map(comm => (
                                        <div key={comm.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-sm flex gap-3 shadow-sm">
                                            <div className="mt-0.5">
                                                {comm.type === 'CALL' ? <Phone size={14} className="text-blue-500" /> :
                                                    comm.type === 'SMS' ? <MessageSquare size={14} className="text-green-500" /> :
                                                        <Mail size={14} className="text-slate-500" />}
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex justify-between items-start mb-1">
                                                    <span className="font-semibold text-slate-900 dark:text-white text-xs">
                                                        {comm.direction === 'INBOUND' ? 'Entrant' : 'Sortant'} - {comm.type}
                                                    </span>
                                                    <span className="text-[10px] text-slate-500">
                                                        {format(new Date(comm.createdAt), 'dd/MM HH:mm')}
                                                    </span>
                                                </div>
                                                <p className="text-slate-600 dark:text-slate-400 text-xs">
                                                    {comm.type === 'CALL' ? `Durée: ${Math.floor((comm.duration || 0) / 60)}m ${(comm.duration || 0) % 60}s` : (comm.content || '-')}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="flex-1 right-0 flex flex-col items-center justify-center text-slate-500">
                        <AlertCircle size={48} className="mb-4 opacity-20" />
                        <p>Tâche introuvable ou erreur de chargement.</p>
                    </div>
                )}
            </div>

            {/* Modals for Quick Actions */}
            {
                task?.lead && (
                    <>
                        <ActionEmailModal
                            isOpen={isEmailModalOpen}
                            onClose={() => setIsEmailModalOpen(false)}
                            lead={task.lead}
                            onSuccess={fetchData}
                        />
                        <ActionSmsModal
                            isOpen={isSmsModalOpen}
                            onClose={() => setIsSmsModalOpen(false)}
                            lead={task.lead}
                            onSuccess={fetchData}
                        />
                        <ActionCallModal
                            isOpen={isCallModalOpen}
                            onClose={() => setIsCallModalOpen(false)}
                            lead={task.lead}
                            onSuccess={fetchData}
                        />
                        <ScheduleAppointmentModal
                            isOpen={isApptModalOpen}
                            onClose={() => setIsApptModalOpen(false)}
                            lead={task.lead}
                            onSuccess={fetchData}
                        />
                    </>
                )
            }
        </Drawer >
    );
};
