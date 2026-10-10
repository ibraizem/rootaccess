import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    Plus,
    Search,
    Filter,
    Calendar as CalendarIcon,
    CheckCircle2,
    Clock,
    MoreVertical,
    Phone,
    Mail,
    MessageSquare,
    Linkedin,
    Trash2,
    Edit2,
    History, // Added for "Détails exécution"
    ListChecks, // Added for Checklist
    Clock4, // Added for Timeline
    AlertCircle
} from 'lucide-react';
import apiService from '../services/api';
import { Task, TaskStatus, TaskType, isAdmin, isValidator } from '../types';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../hooks/useAuth';
import { format, isAfter, isBefore, startOfDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Drawer } from '../components/ui/Drawer';
import { Lead } from '../types';
import { TaskDrawer } from '../components/TaskDrawer';
import { TaskExecutionDetail } from '../components/TaskExecutionDetail';
import { ShieldCheck, XCircle } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useProcess } from '../contexts/ProcessContext';
import { PageHeader } from '../components/PageHeader';
import { Card } from '../components/ui/Card';
import { cn } from '../lib/utils';

const ACCENT_MAP = {
    blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
    green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
    slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
    amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500' },
    purple: { border: 'border-l-purple-500', iconBg: 'bg-purple-50 dark:bg-purple-950', iconText: 'text-purple-500' },
};

const KpiCard: React.FC<{ label: string; value: string | number; sub?: string; icon: React.ReactNode; accent?: keyof typeof ACCENT_MAP; onClick?: () => void }> = ({ label, value, sub, icon, accent = 'blue', onClick }) => {
    const a = ACCENT_MAP[accent];
    return (
        <div
            className={cn('border-l-4 transition-all rounded-xl', a.border, onClick && 'cursor-pointer hover:shadow-md')}
            onClick={onClick}
        >
            <Card noPadding className="border-l-0 rounded-l-none">
                <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                    <div className="min-w-0">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
                        {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
                    </div>
                    <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
                </div>
            </Card>
        </div>
    );
};

export const Tasks: React.FC = () => {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const { success, error: toastError } = useToast();
    const { user } = useAuth();
    const { activeProcessId } = useProcess();

    useEffect(() => {
        fetchTasks();
    }, [activeProcessId]);

    const fetchTasks = async () => {
        try {
            setLoading(true);
            const params = activeProcessId ? { processId: activeProcessId } : {};
            const data = await apiService.getTasks(params);
            setTasks(data as any);
        } catch (error) {
            toastError('Impossible de charger les tâches');
        } finally {
            setLoading(false);
        }
    };

    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);

    const handleDeleteTask = async (id: string) => {
        if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette tâche ?')) return;
        try {
            await apiService.deleteTask(id);
            setTasks(prev => prev.filter(t => t.id !== id));

            // Notifications & Lead Activity
            const task = tasks.find(t => t.id === id);
            if (task) {
                await apiService.createNotification({
                    title: "Tâche Supprimée",
                    message: `La tâche "${task.title}" a été supprimée.`,
                    type: "warning",
                });
                if (task.leadId) {
                    await apiService.addLeadActivity(task.leadId, {
                        type: 'NOTE',
                        title: 'Tâche supprimée',
                        description: `La tâche "${task.title}" a été supprimée du système.`
                    });
                }
            }

            success('Tâche supprimée avec succès');
        } catch (error) {
            toastError('Impossible de supprimer la tâche');
        }
    };

    const handleEditClick = (task: Task) => {
        setEditingTask(task);
        setIsDrawerOpen(true);
    };

    const handleStatusChange = async (task: Task, newStatus: TaskStatus) => {
        try {
            await apiService.updateTask(task.id, { status: newStatus });
            setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t));

            // Notifications & Lead Activity
            await apiService.createNotification({
                title: "Statut de Tâche Modifié",
                message: `La tâche "${task.title}" est passée au statut ${newStatus}.`,
                type: "info",
                link: `/tasks`
            });

            if (task.leadId) {
                await apiService.addLeadActivity(task.leadId, {
                    type: 'TASK',
                    title: 'Changement de statut',
                    description: `La tâche "${task.title}" a été passée en statut ${newStatus}.`
                });
            }

            success(`Statut mis à jour : ${newStatus}`);
        } catch (error: any) {
            const msg = apiService.getErrorMessage(error);
            toastError(msg || 'Impossible de mettre à jour le statut');
        }
    };

    const getTypeIcon = (type: TaskType) => {
        switch (type) {
            case 'CALL': return <Phone size={16} />;
            case 'EMAIL': return <Mail size={16} />;
            case 'SMS': return <MessageSquare size={16} />;
            case 'WHATSAPP': return <MessageSquare size={16} className="text-green-500" />;
            case 'LINKEDIN': return <Linkedin size={16} className="text-blue-600" />;
            default: return <Clock size={16} />;
        }
    };



    const filteredTasks = tasks.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (task.lead?.contactName || '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || task.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    return (
        <div className="space-y-4 pb-8">
            <PageHeader
                left={
                    <div className="flex items-center gap-3">
                        <ListChecks size={16} className="text-primary-600 dark:text-primary-400" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Gestion des Tâches
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                                Planifiez et suivez vos interactions clients
                            </p>
                        </div>
                    </div>
                }
                right={
                    <button
                        onClick={() => {
                            setEditingTask(null);
                            setIsDrawerOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-all shadow-sm font-bold text-[10px] uppercase tracking-wider"
                    >
                        <Plus size={13} />
                        Nouvelle Tâche
                    </button>
                }
            />

            <div className="max-w-7xl mx-auto px-4 space-y-4 mt-4">

                {/* Stats Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    <KpiCard
                        label="Total Tâches"
                        value={tasks.length}
                        sub="Tâches enregistrées"
                        icon={<Clock size={16} />}
                        accent="blue"
                        onClick={() => setStatusFilter('ALL')}
                    />
                    <KpiCard
                        label="En retard"
                        value={tasks.filter(t => t.status === 'PENDING' && isBefore(new Date(t.dueAt), startOfDay(new Date()))).length}
                        sub="Échéance dépassée"
                        icon={<AlertCircle size={16} />}
                        accent="amber"
                        onClick={() => setStatusFilter('PENDING')}
                    />
                    <KpiCard
                        label="Complétées"
                        value={tasks.filter(t => t.status === 'COMPLETED').length}
                        sub="Tâches terminées"
                        icon={<CheckCircle2 size={16} />}
                        accent="green"
                        onClick={() => setStatusFilter('COMPLETED')}
                    />
                    <KpiCard
                        label="À venir"
                        value={tasks.filter(t => t.status === 'PENDING' && isAfter(new Date(t.dueAt), new Date())).length}
                        sub="Prochaines étapes"
                        icon={<CalendarIcon size={16} />}
                        accent="purple"
                        onClick={() => setStatusFilter('PENDING')}
                    />
                </div>

                <div className="bg-white/80 dark:bg-slate-900/50 backdrop-blur-xl rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-2xl overflow-hidden">
                    <div className="p-4 border-b border-slate-200/60 dark:border-slate-800/60 flex flex-col md:flex-row gap-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <input
                                type="text"
                                placeholder="Rechercher une tâche..."
                                className="w-full pl-10 pr-4 py-2 bg-white/50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 outline-none hover:bg-white dark:hover:bg-slate-950 transition-all shadow-sm"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <Filter size={18} className="text-slate-400" />
                            <select
                                className="bg-white/50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl text-sm px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value as any)}
                            >
                                <option value="ALL">Tous les statuts</option>
                                <option value="PENDING">En attente</option>
                                <option value="COMPLETED">Terminées</option>
                                <option value="CANCELLED">Annulées</option>
                            </select>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur text-slate-500 dark:text-slate-400 text-[10px] font-black uppercase tracking-widest border-b border-slate-200 dark:border-slate-800">
                                    <th className="px-4 py-2">Tâche</th>
                                    <th className="px-4 py-2">Lead / Client</th>
                                    <th className="px-4 py-2">Type</th>
                                    <th className="px-4 py-2">Échéance</th>
                                    <th className="px-4 py-2">Statut</th>
                                    <th className="px-4 py-2 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <tr key={i} className="animate-pulse">
                                            <td className="px-4 py-2"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-48"></div></td>
                                            <td className="px-4 py-2"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-32"></div></td>
                                            <td className="px-4 py-2"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-16"></div></td>
                                            <td className="px-4 py-2"><div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-24"></div></td>
                                            <td className="px-4 py-2"><div className="h-5 bg-slate-200 dark:bg-slate-700 rounded-full w-20"></div></td>
                                            <td className="px-4 py-2"></td>
                                        </tr>
                                    ))
                                ) : filteredTasks.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-4 py-8 text-center">
                                            <div className="flex flex-col items-center gap-2 text-slate-500">
                                                <CalendarIcon size={40} className="mb-2 opacity-20" />
                                                <p>Aucune tâche trouvée</p>
                                                <button
                                                    onClick={() => fetchTasks()}
                                                    className="text-primary-600 text-sm hover:underline"
                                                >
                                                    Actualiser la liste
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredTasks.map((task) => (
                                        <tr
                                            key={task.id}
                                            onClick={() => {
                                                setSelectedTaskId(task.id);
                                                setIsDetailOpen(true);
                                            }}
                                            className="bg-white/40 dark:bg-slate-900/40 hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
                                        >
                                            <td className="px-4 py-2">
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextStatus = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
                                                            handleStatusChange(task, nextStatus);
                                                        }}
                                                        className={`flex-shrink-0 w-5 h-5 rounded border transition-colors flex items-center justify-center ${task.status === 'COMPLETED'
                                                            ? 'bg-primary-600 border-primary-600 text-white'
                                                            : 'border-slate-300 dark:border-slate-600 hover:border-primary-500'
                                                            }`}
                                                    >
                                                        {task.status === 'COMPLETED' && <CheckCircle2 size={12} />}
                                                    </button>
                                                    <div className="min-w-0">
                                                        <p className={`text-sm font-medium truncate ${task.status === 'COMPLETED' ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>
                                                            {task.title}
                                                        </p>
                                                        {task.description && <p className="text-xs text-slate-500 truncate mt-0.5">{task.description}</p>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-2">
                                                {task.lead ? (
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] text-slate-600">
                                                            {task.lead.contactName[0]}
                                                        </div>
                                                        <span className="text-sm text-slate-600 dark:text-slate-300">{task.lead.contactName}</span>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-400 italic">Non assigné</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-2">
                                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                                    {getTypeIcon(task.type)}
                                                    <span className="text-xs capitalize">{task.type.toLowerCase()}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-2">
                                                <div className="flex flex-col">
                                                    <span className="text-sm text-slate-700 dark:text-slate-300">
                                                        {format(new Date(task.dueAt), 'dd MMM yyyy', { locale: fr })}
                                                    </span>
                                                    <span className="text-[10px] text-slate-500 uppercase">
                                                        {format(new Date(task.dueAt), 'HH:mm')}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-2">
                                                <select
                                                    value={task.status}
                                                    onClick={(e) => e.stopPropagation()}
                                                    onChange={(e) => {
                                                        e.stopPropagation();
                                                        handleStatusChange(task, e.target.value as TaskStatus);
                                                    }}
                                                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium transition-colors border outline-none cursor-pointer appearance-none pr-8 relative bg-[length:14px] bg-[right_8px_center] bg-no-repeat ${task.status === 'COMPLETED'
                                                        ? "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%24%2024%22%20fill%3D%22none%22%20stroke%3D%22%2315803d%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')]"
                                                        : task.status === 'IN_PROGRESS'
                                                            ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%24%2024%22%20fill%3D%22none%22%20stroke%3D%22%231d4ed8%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')]"
                                                            : task.status === 'CANCELLED'
                                                                ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%24%2024%22%20fill%3D%22none%22%20stroke%3D%22%23b91c1c%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')]"
                                                                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%24%2024%22%20fill%3D%22none%22%20stroke%3D%22%23334155%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')]"
                                                        }`}
                                                >
                                                    <option value="PENDING">À faire</option>
                                                    <option value="IN_PROGRESS">En cours</option>
                                                    <option value="COMPLETED">Terminé</option>
                                                    <option value="CANCELLED">Annulé</option>
                                                </select>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleEditClick(task);
                                                        }}
                                                        className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                                                        title="Modifier la tâche"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDeleteTask(task.id);
                                                        }}
                                                        className="p-1.5 bg-red-50 dark:bg-red-900/20 text-red-600 hover:bg-red-100 dark:hover:bg-red-900/40 rounded transition-colors"
                                                        title="Supprimer la tâche"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                <TaskDrawer
                    isOpen={isDrawerOpen}
                    onClose={() => {
                        setIsDrawerOpen(false);
                        setEditingTask(null);
                    }}
                    editingTask={editingTask}
                    onSuccess={() => {
                        fetchTasks();
                    }}
                />
                <TaskExecutionDetail
                    isOpen={isDetailOpen}
                    onClose={() => setIsDetailOpen(false)}
                    taskId={selectedTaskId}
                    onEdit={(task) => handleEditClick(task)}
                    onDelete={(id) => handleDeleteTask(id)}
                    onStatusChange={async (id, status) => {
                        try {
                            await apiService.updateTask(id, { status: status as TaskStatus });
                            setTasks(prev => prev.map(t => t.id === id ? { ...t, status: status as TaskStatus } : t));
                            success(`Tâche passée en ${status}`);
                        } catch (error: any) {
                            toastError(apiService.getErrorMessage(error) || 'Impossible de mettre à jour le statut');
                        }
                    }}
                />
            </div>
        </div>
    );
};
