import React, { useState, useEffect, useMemo } from 'react';
import {
    Users, UserPlus, Shield, Crown, Search,
    Target, BarChart3, Filter, MoveRight,
    ChevronRight, LayoutGrid, List, AlertCircle,
    CheckCircle2, Clock, Briefcase, TrendingUp, Pencil, RefreshCw,
    UserMinus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../components/ui/Toast';

const ACCENT_MAP = {
    blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500', text: 'text-blue-600' },
    green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500', text: 'text-green-600' },
    amber: { border: 'border-l-amber-500', iconBg: 'bg-amber-50 dark:bg-amber-950', iconText: 'text-amber-500', text: 'text-amber-600' },
    purple: { border: 'border-l-purple-500', iconBg: 'bg-purple-50 dark:bg-purple-950', iconText: 'text-purple-500', text: 'text-purple-600' },
};

const KpiCard: React.FC<{ label: string; value: string | number; sub?: string; icon: React.ReactNode; accent?: keyof typeof ACCENT_MAP }> = ({ label, value, sub, icon, accent = 'blue' }) => {
    const a = ACCENT_MAP[accent];
    return (
        <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
            <Card noPadding className="border-l-0 rounded-l-none">
                <div className="py-2 px-3 flex justify-between items-start gap-2">
                    <div className="min-w-0 flex-1">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
                        {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight truncate">{sub}</p>}
                    </div>
                    <div className={cn('p-1.5 rounded-lg bg-opacity-50 shrink-0', a.iconBg, a.iconText)}>
                        {React.isValidElement(icon) ?
                            React.cloneElement(icon, { size: 14 } as any) :
                            icon
                        }
                    </div>
                </div>
            </Card>
        </div>
    );
};

export const Teams: React.FC = () => {
    const { user: currentUser } = useAuth();
    const { success, error: toastError } = useToast();
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);

    // Data
    const [users, setUsers] = useState<any[]>([]);
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [orders, setOrders] = useState<any[]>([]);
    const [leads, setLeads] = useState<any[]>([]);
    const [workspaces, setWorkspaces] = useState<{ id: string, name: string }[]>([]);
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('all');

    // Selection
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'members' | 'sectors' | 'dispatch'>('members');

    // Geo Logic
    const [editingSectorsUserId, setEditingSectorsUserId] = useState<string | null>(null);
    const [sectorZipCodes, setSectorZipCodes] = useState<string>('');
    const [sectorDepts, setSectorDepts] = useState<string>('');

    // Dispatch States
    const [dispatchCampaignId, setDispatchCampaignId] = useState<string>('');
    const [dispatchOrderId, setDispatchOrderId] = useState<string>('');
    const [selectedAgentsForDispatch, setSelectedAgentsForDispatch] = useState<string[]>([]);
    const [totalDispatchUR, setTotalDispatchUR] = useState<number>(0);
    const [orderQuota, setOrderQuota] = useState<number>(0);

    useEffect(() => {
        fetchData();
    }, [selectedWorkspaceId]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [u, c, o, l] = await Promise.all([
                api.getUsers(selectedWorkspaceId === 'all' ? undefined : selectedWorkspaceId),
                api.getCampaigns({ includeArchived: false }),
                api.getOrders(),
                api.getLeads({ limit: 1000 }) // Get leads for count mapping
            ]);
            setUsers(u);
            setCampaigns(c);
            setOrders(o);
            setLeads(l.data);

            const managers = u.filter((usr: any) => usr.role === 'MANAGER' || usr.role === 'ADMIN' || usr.role === 'SUPER_ADMIN');
            if (managers.length > 0 && !selectedTeamId) {
                setSelectedTeamId(managers[0].id);
            }
        } catch (err) {
            toastError("Erreur lors du chargement des données");
        } finally {
            setLoading(false);
        }
    };

    // Fetch workspaces for Super Admin
    useEffect(() => {
        if (currentUser?.role === 'SUPER_ADMIN') {
            api.getWorkspaces().then(data => setWorkspaces(data)).catch(() => { });
        }
    }, [currentUser]);

    const teams = useMemo(() => {
        return users.reduce((acc: any[], user: any) => {
            if (user.role === 'MANAGER' || user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
                const members = users.filter((u: any) => u.managerId === user.id);
                acc.push({
                    ...user,
                    members,
                    stats: {
                        activeAgents: members.filter((m: any) => m.role === 'AGENT' || m.role === 'VALIDATOR').length,
                        totalLeads: leads.filter(l => members.some(m => m.id === l.assignedToId)).length
                    }
                });
            }
            return acc;
        }, []);
    }, [users, leads]);

    const selectedTeam = teams.find(t => t.id === selectedTeamId);
    const unassignedAgents = users.filter(u => (u.role === 'AGENT' || u.role === 'VALIDATOR') && !u.managerId);

    // Business Logic Actions
    const handleCampaignDispatch = async () => {
        if (!dispatchCampaignId || !selectedTeamId) {
            toastError("Sélectionnez une campagne et une équipe cible");
            return;
        }
        setProcessing(true);
        try {
            const { count } = await api.bulkAssignLeads({
                campaignId: dispatchCampaignId,
                assignedToId: selectedTeamId // On assigne au manager pour redistribution ou dispatch auto
            });
            success(`${count} leads de la campagne ont été affectés à l'unité ${selectedTeam?.name}`);
            fetchData();
        } catch (err) {
            toastError("Échec du dispatch de campagne");
        } finally {
            setProcessing(false);
        }
    };

    const handleOrderAllocation = async () => {
        if (!dispatchOrderId || !selectedTeamId) {
            toastError("Sélectionnez une commande et une équipe");
            return;
        }
        setProcessing(true);
        try {
            const order = orders.find(o => o.id === dispatchOrderId);
            const currentAssignments = order.agentAssignments || [];

            // On vérifie si le manager est déjà dans les assignments ou si on injecte un quota global
            // Pour V10, on met à jour la configuration JSON de la commande
            const updatedAssignments = [...currentAssignments.filter((a: any) => a.agentId !== selectedTeamId), {
                agentId: selectedTeamId,
                quota: orderQuota,
                regions: [] // Optionnel
            }];

            await api.updateOrder(dispatchOrderId, { agentAssignments: updatedAssignments });
            success(`Quota de ${orderQuota} UR mis à jour pour l'équipe ${selectedTeam?.name}`);
            fetchData();
        } catch (err) {
            toastError("Échec de la mise à jour du quota");
        } finally {
            setProcessing(false);
        }
    };

    const handleAgentReassignment = async (agentId: string, newManagerId: string | null) => {
        setProcessing(true);
        try {
            await api.updateUser(agentId, { managerId: newManagerId });
            success("Structure d'équipe mise à jour");
            fetchData();
        } catch (err) {
            toastError("Échec de la réorganisation");
        } finally {
            setProcessing(false);
        }
    };

    const getAgentLeadCount = (agentId: string) => {
        return leads.filter(l => l.assignedToId === agentId).length;
    };

    return (
        <div className="min-h-full bg-slate-50 dark:bg-slate-950 p-6">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <Users size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">Équipes & Affectations</h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">Pilotage des ressources et dispatch</p>
                        </div>
                    </div>
                }
                right={
                    <div className="flex items-center gap-2">
                        <div className="flex bg-slate-200/50 dark:bg-slate-800/50 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                            {[
                                { id: 'members', label: 'Squads', icon: <Shield size={10} /> },
                                { id: 'sectors', label: 'Répartition Géo', icon: <Target size={10} /> },
                                { id: 'dispatch', label: 'Dispatching UR', icon: <TrendingUp size={10} /> }
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={cn(
                                        "px-2.5 py-1 rounded-md text-[9px] font-black tracking-wider uppercase transition-all flex items-center gap-1.5",
                                        activeTab === tab.id
                                            ? "bg-white dark:bg-slate-700 text-primary-600 shadow-sm"
                                            : "text-slate-500 hover:text-slate-700"
                                    )}
                                >
                                    {tab.icon}
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                }
            />

            <div className="max-w-7xl mx-auto">
                {currentUser?.role === 'SUPER_ADMIN' && (
                    <div className="flex items-center gap-2 mt-4 mb-6">
                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Filtrer par Workspace :</span>
                        <select
                            value={selectedWorkspaceId}
                            onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                            className="px-3 py-1.5 text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:ring-1 focus:ring-violet-500/50 rounded-lg outline-none transition-all font-black text-violet-600 appearance-none cursor-pointer shadow-sm hover:border-violet-500/30"
                        >
                            <option value="all">Tous les Workspaces</option>
                            {workspaces.map(ws => (
                                <option key={ws.id} value={ws.id}>{ws.name}</option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
                <KpiCard label="Équipes Actives" value={teams.length} icon={<Shield />} accent="blue" />
                <KpiCard label="Agents Supervisés" value={users.filter(u => (u.role === 'AGENT' || u.role === 'VALIDATOR') && u.managerId).length} icon={<Users />} accent="purple" />
                <KpiCard label="Agents Isolés" value={unassignedAgents.length} icon={<AlertCircle />} accent="amber" />
                <KpiCard label="Flux Leads" value={leads.length} sub={`${leads.filter(l => !l.assignedToId).length} en attente`} icon={<Target />} accent="green" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 pb-20">
                {/* Sidebar: Teams List */}
                <div className="lg:col-span-3 space-y-4">
                    <div className="flex items-center justify-between mb-2">
                        <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Managers & Squads</h2>
                    </div>
                    <div className="space-y-2">
                        {teams.map((team: any) => (
                            <motion.div
                                key={team.id}
                                whileHover={{ x: 4 }}
                                onClick={() => setSelectedTeamId(team.id)}
                                className={cn(
                                    "p-3 rounded-xl border transition-all cursor-pointer group",
                                    selectedTeamId === team.id
                                        ? "bg-white dark:bg-slate-900 border-primary-500/30 shadow-md shadow-primary-500/5 ring-1 ring-primary-500/10"
                                        : "bg-white/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-slate-300"
                                )}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 flex items-center justify-center font-bold text-[10px] text-slate-600 border border-slate-200/50 shadow-inner">
                                        {team.name?.[0]}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className={cn("text-xs font-black truncate", selectedTeamId === team.id ? "text-primary-600" : "text-slate-900 dark:text-white")}>
                                            {team.name}
                                        </p>
                                        <p className="text-[10px] text-slate-500 font-medium">{team.members.length} agents • {team.stats.totalLeads} leads</p>
                                    </div>
                                    <ChevronRight size={14} className={cn("transition-all", selectedTeamId === team.id ? "text-primary-500 translate-x-1" : "text-slate-300 opacity-0 group-hover:opacity-100")} />
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    {unassignedAgents.length > 0 && (
                        <div className="mt-8">
                            <h2 className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-3">Non Affectés</h2>
                            <div className="space-y-1.5">
                                {unassignedAgents.map((agent: any) => (
                                    <div key={agent.id} className="flex items-center gap-2 p-2 rounded-lg bg-rose-50/50 dark:bg-rose-950/10 border border-rose-100/50 dark:border-rose-900/20 group">
                                        <div className="w-5 h-5 rounded-full bg-rose-100 dark:bg-rose-900/50 flex items-center justify-center text-rose-600 text-[8px] font-bold">
                                            {agent.name?.[0]}
                                        </div>
                                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 truncate flex-1">{agent.name}</span>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8 opacity-0 group-hover:opacity-100 text-primary-600 hover:bg-primary-50"
                                            onClick={() => selectedTeamId && handleAgentReassignment(agent.id, selectedTeamId)}
                                        >
                                            <UserPlus size={14} />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Main Panel */}
                <div className="lg:col-span-9 space-y-6">
                    <AnimatePresence mode="wait">
                        {activeTab === 'members' && (
                            <motion.div
                                key="structure"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="grid grid-cols-1 md:grid-cols-2 gap-6"
                            >
                                <Card noPadding className="overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-800/60 shadow-xl shadow-slate-200/20">
                                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                        <div>
                                            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Effectifs Squad</h3>
                                            <p className="text-[10px] text-slate-500 font-medium">Composition de l'équipe de {selectedTeam?.name}</p>
                                        </div>
                                    </div>
                                    <div className="p-2 space-y-1 max-h-[500px] overflow-y-auto font-sans">
                                        {selectedTeam?.members.map((member: any) => (
                                            <div key={member.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all border border-transparent hover:border-slate-100 dark:hover:border-slate-800 group">
                                                <div className="relative">
                                                    <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 border-2 border-white dark:border-slate-900 flex items-center justify-center font-black text-xs text-slate-500 shadow-sm">
                                                        {member.name?.[0]}
                                                    </div>
                                                    <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-white dark:border-slate-900" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">{member.name}</span>
                                                        <span className={cn("px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-tighter", member.role === 'VALIDATOR' ? "bg-amber-100 text-amber-600" : "bg-blue-100 text-blue-600")}>
                                                            {member.role}
                                                        </span>
                                                    </div>
                                                    <p className="text-[10px] text-slate-400 font-medium truncate">{member.email}</p>
                                                </div>
                                                <div className="flex items-center gap-4 pr-2">
                                                    <div className="text-right">
                                                        <p className="text-[10px] font-black text-slate-900 dark:text-white leading-none">{getAgentLeadCount(member.id)}</p>
                                                        <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Leads</p>
                                                    </div>
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 opacity-0 group-hover:opacity-100 text-rose-500 hover:bg-rose-50"
                                                        onClick={() => handleAgentReassignment(member.id, null)}
                                                        title="Dé-affilier de l'équipe"
                                                    >
                                                        <UserMinus size={14} />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                        {(!selectedTeam?.members || selectedTeam.members.length === 0) && (
                                            <div className="py-20 text-center">
                                                <Users size={32} className="mx-auto text-slate-200 mb-4" />
                                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Aucun agent dans cette équipe</p>
                                            </div>
                                        )}
                                    </div>
                                </Card>

                                <div className="space-y-6">
                                    <Card className="p-6 bg-gradient-to-br from-primary-600 to-indigo-700 border-none text-white overflow-hidden relative group shadow-2xl shadow-primary-500/20">
                                        <div className="absolute top-0 right-0 p-8 opacity-10 scale-150 rotate-12 group-hover:scale-110 transition-transform duration-500">
                                            <TrendingUp size={100} />
                                        </div>
                                        <div className="relative z-10">
                                            <h3 className="text-[10px] font-black uppercase tracking-widest opacity-80 mb-1">Charge de l'unité</h3>
                                            <div className="flex items-baseline gap-2">
                                                <span className="text-4xl font-black">
                                                    {selectedTeam?.members.length > 0 ? Math.round((selectedTeam.stats.totalLeads / (selectedTeam.members.length * 50)) * 100) : 0}
                                                </span>
                                                <span className="text-xs font-bold opacity-80">%</span>
                                            </div>
                                            <p className="text-[10px] font-medium mt-4 opacity-70">Basé sur une capacité nominale de 50 leads/agent</p>
                                        </div>
                                    </Card>

                                    <Card noPadding className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-800/60 p-5">
                                        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider mb-4">Top Campagnes (Squad)</h3>
                                        <div className="space-y-4">
                                            {campaigns.slice(0, 3).map(camp => {
                                                const campLeads = leads.filter(l => l.campaigns?.some((c: any) => c.campaignId === camp.id));
                                                const squadLeads = campLeads.filter(l => selectedTeam?.members.some((m: any) => m.id === l.assignedToId));
                                                const pct = campLeads.length > 0 ? Math.round((squadLeads.length / campLeads.length) * 100) : 0;

                                                return (
                                                    <div key={camp.id} className="space-y-1.5">
                                                        <div className="flex items-center justify-between text-[10px] font-bold">
                                                            <span className="text-slate-600 dark:text-slate-300 truncate pr-4">{camp.name}</span>
                                                            <span className="text-slate-400">{pct}%</span>
                                                        </div>
                                                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                            <motion.div
                                                                initial={{ width: 0 }}
                                                                animate={{ width: `${pct}%` }}
                                                                className="h-full bg-primary-500 rounded-full"
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </Card>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'sectors' && (
                            <motion.div
                                key="sectors"
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="space-y-6"
                            >
                                <Card noPadding className="border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl shadow-slate-200/10">
                                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
                                        <div>
                                            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Répartition Géographique</h3>
                                            <p className="text-[10px] text-slate-500 font-medium whitespace-pre-wrap">Configurez les départements (ex: 75, 92) ou CP par agent pour l'auto-dispatch.</p>
                                        </div>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-slate-50 dark:bg-slate-800/20">
                                                    <th className="px-4 py-3 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">Agent</th>
                                                    <th className="px-4 py-3 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">Secteurs Actifs</th>
                                                    <th className="px-4 py-3 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {selectedTeam?.members.map((member: any) => {
                                                    const sectors = member.sectors || { zipCodes: [], departments: [] };
                                                    const isEditing = editingSectorsUserId === member.id;

                                                    return (
                                                        <tr key={member.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                            <td className="px-4 py-4 border-b border-slate-50 dark:border-slate-800/50">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="w-6 h-6 rounded bg-primary-100 text-primary-600 flex items-center justify-center text-[8px] font-black">
                                                                        {member.name?.[0]}
                                                                    </div>
                                                                    <span className="text-xs font-bold text-slate-900 dark:text-white">{member.name}</span>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-4 border-b border-slate-50 dark:border-slate-800/50">
                                                                {isEditing ? (
                                                                    <div className="flex items-center gap-2">
                                                                        <input
                                                                            value={sectorDepts}
                                                                            onChange={e => setSectorDepts(e.target.value)}
                                                                            placeholder="Depts (ex: 75, 92)"
                                                                            className="px-2 py-1 text-[10px] bg-white border border-slate-200 rounded outline-none ring-primary-500/20 focus:ring-2 flex-1"
                                                                        />
                                                                        <input
                                                                            value={sectorZipCodes}
                                                                            onChange={e => setSectorZipCodes(e.target.value)}
                                                                            placeholder="CP (ex: 75001)"
                                                                            className="px-2 py-1 text-[10px] bg-white border border-slate-200 rounded outline-none ring-primary-500/20 focus:ring-2 flex-1"
                                                                        />
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex flex-wrap gap-1">
                                                                        {sectors.departments?.map((d: string) => (
                                                                            <span key={d} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-[8px] font-bold border border-blue-100">{d}</span>
                                                                        ))}
                                                                        {sectors.zipCodes?.map((z: string) => (
                                                                            <span key={z} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[8px] font-bold border border-slate-200">{z}</span>
                                                                        ))}
                                                                        {(!sectors.departments?.length && !sectors.zipCodes?.length) && <span className="text-[10px] text-slate-400 italic font-medium">Aucun secteur</span>}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-4 border-b border-slate-50 dark:border-slate-800/50 text-right">
                                                                {isEditing ? (
                                                                    <Button
                                                                        size="sm"
                                                                        className="h-7 text-[9px]"
                                                                        disabled={processing}
                                                                        onClick={async () => {
                                                                            setProcessing(true);
                                                                            try {
                                                                                const sectors = {
                                                                                    departments: sectorDepts.split(',').map(s => s.trim()).filter(Boolean),
                                                                                    zipCodes: sectorZipCodes.split(',').map(s => s.trim()).filter(Boolean)
                                                                                };
                                                                                await api.updateUser(member.id, { sectors });
                                                                                success(`Secteurs mis à jour pour ${member.name}`);
                                                                                setEditingSectorsUserId(null);
                                                                                fetchData();
                                                                            } catch (err) {
                                                                                toastError("Erreur lors de la mise à jour");
                                                                            } finally {
                                                                                setProcessing(false);
                                                                            }
                                                                        }}
                                                                    >
                                                                        Sauver
                                                                    </Button>
                                                                ) : (
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-8 w-8 text-slate-400 hover:text-primary-600"
                                                                        onClick={() => {
                                                                            setEditingSectorsUserId(member.id);
                                                                            setSectorDepts(sectors.departments?.join(', ') || '');
                                                                            setSectorZipCodes(sectors.zipCodes?.join(', ') || '');
                                                                        }}
                                                                    >
                                                                        <Pencil size={12} />
                                                                    </Button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </Card>
                            </motion.div>
                        )}

                        {activeTab === 'dispatch' && (
                            <motion.div
                                key="dispatch"
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="space-y-6"
                            >
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div className="md:col-span-1 space-y-4">
                                        <Card className="p-4 border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/20">
                                            <h3 className="text-xs font-black uppercase text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                                                <BarChart3 size={14} className="text-blue-500" />
                                                Paramètres Dispatch
                                            </h3>

                                            <div className="space-y-4">
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Commande cible</label>
                                                    <select
                                                        value={dispatchOrderId}
                                                        onChange={(e) => setDispatchOrderId(e.target.value)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-2.5 px-3 text-xs font-bold outline-none ring-primary-500/20 focus:ring-2"
                                                    >
                                                        <option value="">Sélectionner une commande...</option>
                                                        {orders.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                                                    </select>
                                                </div>

                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Volume Global UR</label>
                                                    <input
                                                        type="number"
                                                        value={totalDispatchUR}
                                                        onChange={e => setTotalDispatchUR(parseInt(e.target.value) || 0)}
                                                        className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs font-bold"
                                                        placeholder="Ex: 100"
                                                    />
                                                </div>

                                                <div className="pt-4 border-t border-slate-100">
                                                    <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 mb-4">
                                                        <p className="text-[8px] font-black text-blue-400 uppercase tracking-widest leading-relaxed">Répartition suggérée :</p>
                                                        <p className="text-sm font-black text-blue-600">
                                                            {selectedAgentsForDispatch.length > 0 ? Math.round(totalDispatchUR / selectedAgentsForDispatch.length) : 0} UR / agent
                                                        </p>
                                                    </div>

                                                    <Button
                                                        className="w-full h-10 shadow-lg shadow-primary-500/20"
                                                        disabled={processing || !dispatchOrderId || selectedAgentsForDispatch.length === 0}
                                                        onClick={async () => {
                                                            setProcessing(true);
                                                            try {
                                                                const order = orders.find(o => o.id === dispatchOrderId);
                                                                const baseAssignments = order.agentAssignments || [];
                                                                const perAgent = Math.round(totalDispatchUR / selectedAgentsForDispatch.length);

                                                                const updatedAssignments = [...baseAssignments];
                                                                selectedAgentsForDispatch.forEach(agentId => {
                                                                    const idx = updatedAssignments.findIndex((a: any) => a.agentId === agentId);
                                                                    if (idx >= 0) {
                                                                        updatedAssignments[idx] = { ...updatedAssignments[idx], quota: perAgent };
                                                                    } else {
                                                                        updatedAssignments.push({ agentId, quota: perAgent, regions: [] });
                                                                    }
                                                                });

                                                                await api.updateOrder(dispatchOrderId, { agentAssignments: updatedAssignments });
                                                                success(`Dispatch de ${totalDispatchUR} UR effectué sur ${selectedAgentsForDispatch.length} agents`);
                                                                setSelectedAgentsForDispatch([]);
                                                                setTotalDispatchUR(0);
                                                                fetchData();
                                                            } catch (err) {
                                                                toastError("Échec du dispatching");
                                                            } finally {
                                                                setProcessing(false);
                                                            }
                                                        }}
                                                    >
                                                        Lancer le Dispatch UR <MoveRight size={14} className="ml-2" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </Card>
                                    </div>

                                    <div className="md:col-span-2">
                                        <Card noPadding className="border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl shadow-slate-200/10 h-full">
                                            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                                                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Sélection Agents Cibles</h3>
                                                <div className="flex gap-2">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-[9px] h-7"
                                                        onClick={() => setSelectedAgentsForDispatch(selectedTeam?.members.map((m: any) => m.id) || [])}
                                                    >
                                                        Tous
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-[9px] h-7"
                                                        onClick={() => setSelectedAgentsForDispatch([])}
                                                    >
                                                        Aucun
                                                    </Button>
                                                </div>
                                            </div>
                                            <div className="p-2 grid grid-cols-2 gap-2 overflow-y-auto max-h-[400px]">
                                                {selectedTeam?.members.map((member: any) => {
                                                    const isSelected = selectedAgentsForDispatch.includes(member.id);
                                                    return (
                                                        <div
                                                            key={member.id}
                                                            onClick={() => {
                                                                setSelectedAgentsForDispatch(prev =>
                                                                    prev.includes(member.id) ? prev.filter(id => id !== member.id) : [...prev, member.id]
                                                                );
                                                            }}
                                                            className={cn(
                                                                "p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3",
                                                                isSelected
                                                                    ? "bg-primary-50 border-primary-200 shadow-sm"
                                                                    : "bg-slate-50 border-slate-100 opacity-60 grayscale-[0.5]"
                                                            )}
                                                        >
                                                            <div className={cn("w-2 h-2 rounded-full", isSelected ? "bg-primary-500 animate-pulse" : "bg-slate-300")} />
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-xs font-black text-slate-900 truncate">{member.name}</p>
                                                                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Agent</p>
                                                            </div>
                                                            {isSelected && <CheckCircle2 size={16} className="text-primary-500" />}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </Card>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};
