import React, { useState, useEffect } from 'react';
import {
    Briefcase,
    Users,
    Calendar,
    CheckCircle,
    TrendingUp,
    CreditCard,
    Plus,
    Search,
    ArrowRightLeft,
    X,
    UserPlus,
    Trash2,
    Clock,
    ExternalLink,
    ChevronRight,
    FileText,
    AlertCircle,
    DollarSign
} from 'lucide-react';
import api, { SubcontractingContract, Workspace, User } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../components/ui/Toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '../lib/utils';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { PageHeader } from '../components/PageHeader';
import { ConfirmModal } from '../components/ui/ConfirmModal';

export const Subcontracting: React.FC = () => {
    const { user: currentUser } = useAuth();
    const [contracts, setContracts] = useState<SubcontractingContract[]>([]);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [availableUsers, setAvailableUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const { success, error: showError } = useToast();

    // Modals state
    const [isContractModalOpen, setIsContractModalOpen] = useState(false);
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [selectedContract, setSelectedContract] = useState<SubcontractingContract | null>(null);

    // Form state
    const [contractForm, setContractForm] = useState({
        name: '',
        clientWorkspaceId: '',
        startDate: format(new Date(), 'yyyy-MM-dd'),
        endDate: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
        userQuota: 1,
        pricePerUR: 0,
    });

    const [assignForm, setAssignForm] = useState({
        userId: '',
        expiresAt: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
    });

    const [processing, setProcessing] = useState(false);

    useEffect(() => {
        if (currentUser) {
            fetchData();
        }
    }, [currentUser?.id]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [contractsData, workspacesData, usersData] = await Promise.all([
                api.getSubcontractingContracts(),
                api.getWorkspaces(),
                api.getUsers(currentUser?.workspaceId),
            ]);
            setContracts(contractsData);
            setWorkspaces(workspacesData.filter(w => w.id !== currentUser?.workspaceId));
            // On ne propose que les agents/managers pour l'affectation
            setAvailableUsers(usersData.filter(u => u.role !== 'SUPER_ADMIN' && u.role !== 'PARTNER'));
        } catch (err) {
            showError('Erreur lors du chargement des données de sous-traitance.');
        } finally {
            setLoading(false);
        }
    };

    const handleCreateContract = async (e: React.FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        try {
            await api.createSubcontractingContract({
                ...contractForm,
                startDate: new Date(contractForm.startDate).toISOString(),
                endDate: new Date(contractForm.endDate).toISOString(),
            });
            success('Le contrat de sous-traitance a été créé. Les administrateurs clients ont été notifiés.');
            setIsContractModalOpen(false);
            setContractForm({
                name: '',
                clientWorkspaceId: '',
                startDate: format(new Date(), 'yyyy-MM-dd'),
                endDate: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
                userQuota: 1,
                pricePerUR: 0,
            });
            fetchData();
        } catch (err) {
            showError('Erreur lors de la création du contrat.');
        } finally {
            setProcessing(false);
        }
    };

    const handleAssignUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedContract) return;
        setProcessing(true);
        try {
            await api.assignUserToContract(
                selectedContract.id,
                assignForm.userId,
                new Date(assignForm.expiresAt).toISOString()
            );
            success('L\'agent a été affecté au contrat. Il recevra une notification dès maintenant.');
            setIsAssignModalOpen(false);
            setAssignForm({
                userId: '',
                expiresAt: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
            });
            fetchData();
        } catch (err) {
            showError('Erreur lors de l\'affectation de l\'utilisateur.');
        } finally {
            setProcessing(false);
        }
    };

    const handleDeleteAssignment = async (assignmentId: string) => {
        if (!window.confirm('Voulez-vous vraiment annuler cette affectation ?')) return;
        try {
            await api.deleteSubcontractingAssignment(assignmentId);
            success('L\'affectation a été annulée avec succès.');
            fetchData();
        } catch (err) {
            showError('Erreur lors de l\'annulation de l\'affectation.');
        }
    };

    const handleDeleteContract = async (contractId: string) => {
        if (!window.confirm('Voulez-vous vraiment supprimer ce contrat et toutes ses affectations ?')) return;
        try {
            await api.deleteSubcontractingContract(contractId);
            success('Le contrat et ses affectations ont été supprimés définitivement.');
            fetchData();
        } catch (err) {
            showError('Erreur lors de la suppression du contrat.');
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'ACTIVE':
                return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">ACTIF</span>;
            case 'EXPIRED':
                return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">EXPIRÉ</span>;
            case 'CANCELLED':
                return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">ANNULÉ</span>;
            default:
                return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400">{status}</span>;
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="relative min-h-full bg-slate-50 dark:bg-slate-950">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <ArrowRightLeft size={16} className="text-blue-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">Gestion de la Sous-traitance</h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">Pilotage des ressources et suivi de production</p>
                        </div>
                    </div>
                }
                right={
                    <Button onClick={() => setIsContractModalOpen(true)} size="sm">
                        <Plus size={13} className="mr-1" /> Nouveau Contrat
                    </Button>
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {/* Contrats Actifs */}
                    <div className="border-l-4 transition-all rounded-xl border-l-blue-500">
                        <Card noPadding className="border-l-0 rounded-l-none">
                            <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">Contrats Actifs</p>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{contracts.filter(c => c.status === 'ACTIVE').length}</h3>
                                </div>
                                <div className="p-1 rounded bg-blue-50 dark:bg-blue-950 text-blue-500 bg-opacity-50">
                                    <Briefcase size={16} />
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* UR Produites */}
                    <div className="border-l-4 transition-all rounded-xl border-l-green-500">
                        <Card noPadding className="border-l-0 rounded-l-none">
                            <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">UR Produites</p>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                                        {contracts.reduce((acc, c) => acc + (c.stats?.producedUR || 0), 0)}
                                    </h3>
                                </div>
                                <div className="p-1 rounded bg-green-50 dark:bg-green-950 text-green-500 bg-opacity-50">
                                    <CheckCircle size={16} />
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* RDV Complétés */}
                    <div className="border-l-4 transition-all rounded-xl border-l-amber-500">
                        <Card noPadding className="border-l-0 rounded-l-none">
                            <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">RDV Complétés</p>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                                        {contracts.reduce((acc, c) => acc + (c.stats?.completedAppointments || 0), 0)}
                                    </h3>
                                </div>
                                <div className="p-1 rounded bg-amber-50 dark:bg-amber-950 text-amber-500 bg-opacity-50">
                                    <Calendar size={16} />
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* Total Facturable */}
                    <div className="border-l-4 transition-all rounded-xl border-l-slate-400">
                        <Card noPadding className="border-l-0 rounded-l-none">
                            <div className="py-1.5 px-2 flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">Total Facturable</p>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                                        {contracts.reduce((acc, c) => acc + (c.stats?.totalBilling || 0), 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
                                    </h3>
                                </div>
                                <div className="p-1 rounded bg-slate-50 dark:bg-slate-900 text-slate-400 bg-opacity-50">
                                    <DollarSign size={16} />
                                </div>
                            </div>
                        </Card>
                    </div>
                </div>

                <div className="space-y-4">
                    {contracts.length === 0 ? (
                        <Card className="p-12 text-center border-dashed border-2 border-slate-200 dark:border-slate-800">
                            <div className="w-16 h-16 bg-slate-100 dark:bg-slate-900 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Briefcase size={32} className="text-slate-400" />
                            </div>
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white">Aucun contrat de sous-traitance</h3>
                            <p className="text-[10px] text-slate-500 max-w-sm mx-auto mt-2">Commencez par créer un contrat pour affecter des ressources à vos clients.</p>
                            <Button onClick={() => setIsContractModalOpen(true)} className="mt-6 bg-blue-600 hover:bg-blue-700">
                                Créer mon premier contrat
                            </Button>
                        </Card>
                    ) : (
                        contracts.map(contract => (
                            <Card key={contract.id} noPadding className="overflow-hidden border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
                                <div className="p-4 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black shadow-lg shadow-blue-500/20">
                                            {contract.name[0].toUpperCase()}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-tight">{contract.name}</h3>
                                                {getStatusBadge(contract.status)}
                                            </div>
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mt-0.5">
                                                <Users size={12} /> Client : <span className="text-blue-600 dark:text-blue-400">{contract.clientWorkspace.name}</span>
                                                <span className="mx-1">•</span>
                                                <Calendar size={12} /> Du {format(new Date(contract.startDate), 'dd MMM yyyy', { locale: fr })} au {format(new Date(contract.endDate), 'dd MMM yyyy', { locale: fr })}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button variant="outline" size="sm" className="h-8 text-[11px] font-bold" onClick={() => { setSelectedContract(contract); setIsAssignModalOpen(true); }}>
                                            <UserPlus size={14} className="mr-1.5" /> Affecter un Agent
                                        </Button>
                                        <Button variant="outline" size="sm" className="h-8 text-[11px] font-bold text-red-500 border-red-200 hover:bg-red-50" onClick={() => handleDeleteContract(contract.id)}>
                                            <Trash2 size={14} />
                                        </Button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12">
                                    <div className="md:col-span-8 p-4 border-r border-slate-200 dark:border-slate-800">
                                        <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-3">Ressources Affectées ({contract.assignments.length}/{contract.userQuota})</h4>
                                        {contract.assignments.length === 0 ? (
                                            <p className="text-xs text-slate-400 italic py-4">Aucun agent affecté à ce contrat.</p>
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {contract.assignments.map(assign => (
                                                    <div key={assign.id} className="flex items-center justify-between p-2 pl-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl group transition-all">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 text-[10px] font-bold uppercase tracking-tighter">
                                                                {assign.user.name[0]}
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-bold text-slate-900 dark:text-white leading-none">{assign.user.name}</p>
                                                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1 flex items-center gap-1">
                                                                    <Clock size={10} /> Expire le {format(new Date(assign.expiresAt), 'dd/MM/yy')}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button onClick={() => handleDeleteAssignment(assign.id)} className="p-1.5 text-slate-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100">
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="md:col-span-4 p-4 bg-slate-50/30 dark:bg-slate-900/10">
                                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">Indicateurs de Production</h4>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded bg-green-100 dark:bg-green-900/30 flex items-center justify-center text-green-600 dark:text-green-400">
                                                        <CheckCircle size={12} />
                                                    </div>
                                                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">UR Validées</span>
                                                </div>
                                                <span className="text-xs font-black text-slate-900 dark:text-white">{contract.stats?.producedUR || 0}</span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center text-orange-600 dark:text-orange-400">
                                                        <Calendar size={12} />
                                                    </div>
                                                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">RDV Complétés</span>
                                                </div>
                                                <span className="text-xs font-black text-slate-900 dark:text-white">{contract.stats?.completedAppointments || 0}</span>
                                            </div>
                                            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Montant Facturable</span>
                                                    <span className="text-sm font-black text-blue-600 dark:text-blue-400">
                                                        {(contract.stats?.totalBilling || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
                                                    </span>
                                                </div>
                                                <p className="text-[9px] text-slate-400 mt-1 uppercase font-bold text-right italic">({contract.pricePerUR}€ / UR)</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        ))
                    )}
                </div>
            </div>

            {/* Contract Modal */}
            {isContractModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
                    <Card className="w-full max-w-md bg-white dark:bg-[#0f172a] shadow-2xl animate-scaleUp overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                                    <Briefcase size={16} />
                                </div>
                                <h3 className="text-xs font-bold text-slate-900 dark:text-white">Nouveau Contrat de Sous-traitance</h3>
                            </div>
                            <button onClick={() => setIsContractModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                                <X size={18} className="text-slate-500" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateContract} className="p-5 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Nom du contrat</label>
                                <input
                                    type="text"
                                    required
                                    value={contractForm.name}
                                    onChange={e => setContractForm({ ...contractForm, name: e.target.value })}
                                    placeholder="Ex: Mission Support Mars 2026"
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Workspace Client</label>
                                <select
                                    required
                                    value={contractForm.clientWorkspaceId}
                                    onChange={e => setContractForm({ ...contractForm, clientWorkspaceId: e.target.value })}
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                >
                                    <option value="">Sélectionner un client</option>
                                    {workspaces.map(w => (
                                        <option key={w.id} value={w.id}>{w.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Date début</label>
                                    <input
                                        type="date"
                                        required
                                        value={contractForm.startDate}
                                        onChange={e => setContractForm({ ...contractForm, startDate: e.target.value })}
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Date fin</label>
                                    <input
                                        type="date"
                                        required
                                        value={contractForm.endDate}
                                        onChange={e => setContractForm({ ...contractForm, endDate: e.target.value })}
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Quota Agents</label>
                                    <input
                                        type="number"
                                        min="1"
                                        required
                                        value={contractForm.userQuota}
                                        onChange={e => setContractForm({ ...contractForm, userQuota: parseInt(e.target.value) })}
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Prix par UR (€)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        required
                                        value={contractForm.pricePerUR}
                                        onChange={e => setContractForm({ ...contractForm, pricePerUR: parseFloat(e.target.value) })}
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                    />
                                </div>
                            </div>
                            <div className="pt-4 flex gap-3">
                                <Button type="button" variant="outline" onClick={() => setIsContractModalOpen(false)} className="flex-1 font-bold h-11 rounded-xl">Annuler</Button>
                                <Button type="submit" disabled={processing} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 rounded-xl shadow-lg shadow-blue-500/20">
                                    {processing ? 'Chargement...' : 'Créer le contrat'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Assign Modal */}
            {isAssignModalOpen && selectedContract && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
                    <Card className="w-full max-w-sm bg-white dark:bg-[#0f172a] shadow-2xl animate-scaleUp overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
                                    <UserPlus size={16} />
                                </div>
                                <h3 className="font-bold text-slate-900 dark:text-white">Affecter à {selectedContract.name}</h3>
                            </div>
                            <button onClick={() => setIsAssignModalOpen(false)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                                <X size={18} className="text-slate-500" />
                            </button>
                        </div>
                        <form onSubmit={handleAssignUser} className="p-5 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Choisir l'agent</label>
                                <select
                                    required
                                    value={assignForm.userId}
                                    onChange={e => setAssignForm({ ...assignForm, userId: e.target.value })}
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                >
                                    <option value="">Sélectionner un agent</option>
                                    {availableUsers.map(u => (
                                        <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Date d'expiration</label>
                                <input
                                    type="date"
                                    required
                                    value={assignForm.expiresAt}
                                    onChange={e => setAssignForm({ ...assignForm, expiresAt: e.target.value })}
                                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                />
                            </div>
                            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/50 rounded-xl">
                                <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed font-medium">
                                    <AlertCircle size={10} className="inline mr-1" /> Cet agent sera visible et utilisable par <strong>{selectedContract.clientWorkspace.name}</strong> jusqu'à la date indiquée.
                                </p>
                            </div>
                            <div className="pt-4 flex gap-3">
                                <Button type="button" variant="outline" onClick={() => setIsAssignModalOpen(false)} className="flex-1 font-bold h-11 rounded-xl">Annuler</Button>
                                <Button type="submit" disabled={processing} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 rounded-xl shadow-lg shadow-blue-500/20">
                                    {processing ? 'Affectation...' : 'Confirmer'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

        </div>
    );
};
