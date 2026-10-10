import React, { useState, useEffect } from 'react';
import { Drawer } from './ui/Drawer';
import api, { Task, TaskType, Lead } from '../services/api';
import { useToast } from './ui/Toast';
import { Button } from './ui/Button';
import { Video } from 'lucide-react';
import { format } from 'date-fns';
import { ScheduleAppointmentModal } from './ScheduleAppointmentModal';
import { useProcess } from '../contexts/ProcessContext';

interface TaskDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    editingTask?: Task | null;
    initialLeadId?: string;
    bulkLeadIds?: string[];
}

export const TaskDrawer: React.FC<TaskDrawerProps> = ({
    isOpen,
    onClose,
    onSuccess,
    editingTask,
    initialLeadId,
    bulkLeadIds
}) => {
    const { success, error: toastError } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [leads, setLeads] = useState<Lead[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const { activeProcessId } = useProcess();

    const [newTask, setNewTask] = useState({
        title: '',
        description: '',
        type: 'CALL' as TaskType,
        dueAt: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        leadId: '',
        userId: '',
        processId: activeProcessId || '',
    });

    const [checklistItems, setChecklistItems] = useState<string[]>([]);
    const [processes, setProcesses] = useState<any[]>([]);

    const [noteContent, setNoteContent] = useState('');
    const [isNativeScheduleOpen, setIsNativeScheduleOpen] = useState(false);

    useEffect(() => {
        if (isOpen) {
            fetchLeads();
            fetchProcesses();
            if (editingTask) {
                setNewTask({
                    title: editingTask.title,
                    description: editingTask.description || '',
                    type: editingTask.type,
                    dueAt: format(new Date(editingTask.dueAt), "yyyy-MM-dd'T'HH:mm"),
                    leadId: editingTask.leadId || '',
                    userId: editingTask.userId || '',
                    processId: editingTask.processId || ''
                });
                // Checklist fetching handled by separate component or here
            } else if (initialLeadId) {
                setNewTask(prev => ({ ...prev, leadId: initialLeadId, title: '', description: '', type: 'CALL', processId: activeProcessId || '', userId: '' }));
            } else {
                resetForm();
            }
        }
    }, [isOpen, editingTask, initialLeadId, bulkLeadIds]);

    const fetchProcesses = async () => {
        try {
            const data = await api.getProcesses();
            setProcesses(data);
        } catch (err) {
            console.error("Failed to fetch processes", err);
        }
    };

    const fetchLeads = async () => {
        try {
            const response = await api.getLeads();
            setLeads(response.data);

            // Also fetch users for assignment, excluding partners
            const usersResponse = await api.getUsers();
            setUsers(usersResponse.filter((u: any) => u.role !== 'PARTNER'));
        } catch (err) {
            console.error("Failed to fetch leads or users", err);
        }
    };

    const resetForm = () => {
        setNewTask({
            title: '',
            description: '',
            type: 'CALL',
            dueAt: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
            leadId: initialLeadId || '',
            userId: '',
            processId: activeProcessId || '',
        });
        setChecklistItems([]);
    };

    const [selectedProcess, setSelectedProcess] = useState<any>(null);

    useEffect(() => {
        if (newTask.processId) {
            const proc = processes.find(p => p.id === newTask.processId);
            setSelectedProcess(proc);
            setSelectedProcess(proc);
        } else {
            setSelectedProcess(null);
        }
    }, [newTask.processId, processes]);

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTask.title || !newTask.dueAt || !newTask.type) {
            toastError('Veuillez remplir les champs obligatoires');
            return;
        }

        try {
            setIsSubmitting(true);
            const taskData = {
                ...newTask,
                leadId: newTask.leadId || undefined,
                userId: newTask.userId || undefined,
                processId: newTask.processId || undefined,
            };

            if (editingTask) {
                await api.updateTask(editingTask.id, taskData);
                await api.createNotification({
                    title: "Tâche Mise à Jour",
                    message: `La tâche "${newTask.title}" a été modifiée avec succès.`,
                    type: "info",
                    link: `/tasks`
                });

                if (newTask.leadId) {
                    await api.addLeadActivity(newTask.leadId, {
                        type: 'NOTE',
                        title: 'Tâche modifiée',
                        description: `La tâche "${newTask.title}" a été mise à jour.`
                    });
                }

                success('Tâche mise à jour avec succès');
            } else if (bulkLeadIds && bulkLeadIds.length > 0) {
                await api.createTasksBulk({
                    ...taskData,
                    leadIds: bulkLeadIds
                });
                await api.createNotification({
                    title: "Tâches Créées en Masse",
                    message: `${bulkLeadIds.length} nouvelles tâches "${newTask.title}" ont été créées.`,
                    type: "success",
                    link: `/tasks`
                });
                success(`${bulkLeadIds.length} tâches créées avec succès`);
            } else {
                await api.createTask(taskData);
                await api.createNotification({
                    title: "Nouvelle Tâche",
                    message: `La tâche "${newTask.title}" a été créée avec succès.`,
                    type: "success",
                    link: `/tasks`
                });

                if (newTask.leadId) {
                    await api.addLeadActivity(newTask.leadId, {
                        type: 'NOTE',
                        title: 'Nouvelle tâche',
                        description: `Une nouvelle tâche "${newTask.title}" a été planifiée pour ce contact.`
                    });
                }

                success('Tâche créée avec succès');
            }

            if (onSuccess) onSuccess();
            onClose();
        } catch (err) {
            toastError(editingTask ? 'Impossible de mettre à jour' : 'Impossible de créer');
            console.error(err);
        } finally {
            setIsSubmitting(false);
        }
    };

    const isBulk = bulkLeadIds && bulkLeadIds.length > 0 && !editingTask;

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={editingTask ? "Modifier" : "Nouvelle Tâche"}
            size="md"
        >
            <form onSubmit={handleFormSubmit} className="flex flex-col h-full">
                <div className="flex-1 space-y-5 p-6 overflow-y-auto">

                    {/* Industrial Process Section - No longer manual UR creation here */}

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            Titre de la tâche <span className="text-red-500">*</span>
                        </label>
                        <input
                            autoFocus
                            type="text"
                            placeholder="ex: Appeler Marc"
                            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 transition-all outline-none"
                            value={newTask.title}
                            onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                Canal / Type <span className="text-red-500">*</span>
                            </label>
                            <select
                                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                value={newTask.type}
                                onChange={e => setNewTask({ ...newTask, type: e.target.value as TaskType })}
                            >
                                <option value="CALL">Appel</option>
                                <option value="EMAIL">Email</option>
                                <option value="SMS">SMS</option>
                                <option value="WHATSAPP">WhatsApp</option>
                                <option value="LINKEDIN">LinkedIn</option>
                                <option value="MEETING">Réunion</option>
                                <option value="OTHER">Autre</option>
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                Échéance <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="datetime-local"
                                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                value={newTask.dueAt}
                                onChange={e => setNewTask({ ...newTask, dueAt: e.target.value })}
                            />
                        </div>
                    </div>

                    {(newTask.type === 'CALL' || newTask.type === 'MEETING') && newTask.leadId && (
                        <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/30 rounded-xl flex items-center justify-between animate-fadeIn">
                            <div className="flex gap-3 items-center">
                                <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600">
                                    <Video size={16} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-indigo-900 dark:text-indigo-400">Planning Natif disponible</p>
                                    <p className="text-[10px] text-indigo-700/70 dark:text-indigo-400/60">Générez un lien Jitsi et envoyez une invitation par email.</p>
                                </div>
                            </div>
                            <Button
                                size="sm"
                                type="button"
                                onClick={() => setIsNativeScheduleOpen(true)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                            >
                                Planifier
                            </Button>
                        </div>
                    )}

                    {!isBulk && (
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Lead / Client (Optionnel)
                                </label>
                                <select
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none disabled:opacity-60 disabled:bg-slate-200 dark:disabled:bg-slate-900 disabled:cursor-not-allowed"
                                    value={newTask.leadId}
                                    onChange={e => setNewTask({ ...newTask, leadId: e.target.value })}
                                    disabled={!!initialLeadId}
                                >
                                    <option value="">Choisir un lead...</option>
                                    {initialLeadId && !leads.find(l => l.id === initialLeadId) && (
                                        <option value={initialLeadId}>Lead pré-sélectionné</option>
                                    )}
                                    {leads.map(lead => (
                                        <option key={lead.id} value={lead.id}>
                                            {lead.contactName} ({lead.company})
                                        </option>
                                    ))}
                                </select>
                                {initialLeadId && (
                                    <p className="text-[10px] text-slate-500 mt-1">
                                        Impossible de choisir un autre lead car la tâche est créée depuis le profil du prospect.
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Assigner à (Utilisateur)
                                </label>
                                <select
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                                    value={newTask.userId}
                                    onChange={e => setNewTask({ ...newTask, userId: e.target.value })}
                                >
                                    <option value="">Non assigné (Libre)</option>
                                    {users.map(user => (
                                        <option key={user.id} value={user.id}>
                                            {user.name} ({user.role})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    )}

                    {isBulk && (
                        <div className="p-3 bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 rounded-lg">
                            <p className="text-xs text-primary-700 dark:text-primary-300 font-medium">
                                Cette tâche sera assignée à {bulkLeadIds!.length} leads sélectionnés.
                            </p>
                        </div>
                    )}

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            Description
                        </label>
                        <textarea
                            rows={4}
                            placeholder="Détails supplémentaires..."
                            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 transition-all outline-none resize-none"
                            value={newTask.description}
                            onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                        />
                    </div>
                </div>

                <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-50 transition-all"
                    >
                        Annuler
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className={`flex-[2] px-3 py-1.5 rounded-lg text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 shadow-primary-500/20 text-white ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                        {isSubmitting ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                {editingTask ? 'Mise à jour...' : 'Traitement...'}
                            </>
                        ) : (
                            editingTask ? 'Enregistrer' : 'Créer Tâche'
                        )}
                    </button>
                </div>
            </form>

            {isNativeScheduleOpen && leads.find(l => l.id === newTask.leadId) && (
                <ScheduleAppointmentModal
                    isOpen={isNativeScheduleOpen}
                    onClose={() => setIsNativeScheduleOpen(false)}
                    lead={leads.find(l => l.id === newTask.leadId)!}
                    onSuccess={() => {
                        setIsNativeScheduleOpen(false);
                        onClose();
                        if (onSuccess) onSuccess();
                    }}
                />
            )}
        </Drawer>
    );
};
