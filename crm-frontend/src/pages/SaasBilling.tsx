import React, { useState, useEffect } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/PageHeader';
import {
    Zap,
    TrendingUp,
    FileText,
    Users,
    AlertTriangle,
    Check,
    Clock,
    Euro,
    Loader2,
    Plus,
    X,
    ChevronDown,
    ChevronRight,
    CreditCard,
    Activity,
    ArrowUpRight,
    Receipt,
} from 'lucide-react';
import apiService from '../services/api';
import { useToast } from '../components/ui/Toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth';

// ==================== STATUS CONFIGS ====================
const SUBSCRIPTION_STATUS: Record<string, { label: string; color: string; bg: string }> = {
    ACTIVE: { label: 'Actif', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-900/50' },
    TRIAL: { label: 'Essai', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-900/50' },
    SUSPENDED: { label: 'Suspendu', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-900/50' },
    CANCELLED: { label: 'Annulé', color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-900/50' },
};

const INVOICE_STATUS: Record<string, { label: string; color: string; bg: string }> = {
    PENDING: { label: 'En attente', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/20' },
    PAID: { label: 'Payée', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/20' },
    OVERDUE: { label: 'En retard', color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20' },
    CANCELLED: { label: 'Annulée', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
    REFUNDED: { label: 'Remboursée', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
};

export const SaasBilling: React.FC = () => {
    const [dashboard, setDashboard] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [activeTab, setActiveTab] = useState<'overview' | 'invoices' | 'workflows'>('overview');
    const { user } = useAuth();
    const { success, error: toastError } = useToast();

    const workspaceId = user?.workspaceId || '';

    useEffect(() => {
        loadDashboard();
    }, []);

    const loadDashboard = async () => {
        setLoading(true);
        try {
            const data = await apiService.getSaasDashboard(workspaceId);
            setDashboard(data);
        } catch (err) {
            console.error('Failed to load SaaS dashboard', err);
            toastError('Impossible de charger le tableau de bord SaaS');
        } finally {
            setLoading(false);
        }
    };

    const handleGenerateInvoice = async () => {
        setGenerating(true);
        const now = new Date();
        try {
            await apiService.generateSaasInvoice(workspaceId, now.getMonth() + 1, now.getFullYear());
            success('Facture SaaS générée avec succès');
            loadDashboard();
        } catch (err: any) {
            const msg = err?.response?.data?.message;
            if (msg === 'INVOICE_ALREADY_EXISTS_FOR_PERIOD') {
                toastError('Une facture existe déjà pour cette période');
            } else if (msg === 'NO_ACTIVE_WORKFLOWS') {
                toastError('Aucun workflow actif à facturer');
            } else {
                toastError('Erreur lors de la génération de la facture');
            }
        } finally {
            setGenerating(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="animate-spin text-primary-500" size={24} />
            </div>
        );
    }

    const sub = dashboard?.subscription;
    const usage = dashboard?.usage;
    const billing = dashboard?.billing;
    const users = dashboard?.users;
    const subStatus = sub ? SUBSCRIPTION_STATUS[sub.status] || SUBSCRIPTION_STATUS.ACTIVE : null;

    // ==================== STAT CARD ====================
    const StatCard = ({ icon: Icon, label, value, sub: subtitle, accent = 'blue' }: {
        icon: any; label: string; value: string | number; sub?: string; accent?: string;
    }) => (
        <Card className="relative overflow-hidden">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">{label}</p>
                    <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{value}</p>
                    {subtitle && <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-medium">{subtitle}</p>}
                </div>
                <div className={`p-1.5 rounded-lg bg-${accent}-50 dark:bg-${accent}-900/20 text-${accent}-500`}>
                    <Icon size={16} />
                </div>
            </div>
        </Card>
    );

    // ==================== OVERVIEW TAB ====================
    const renderOverview = () => (
        <div className="space-y-4 animate-fadeIn">
            {/* KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard
                    icon={Zap}
                    label="Licences actives"
                    value={usage?.activeWorkflows || 0}
                    sub={`${(usage?.monthlyEstimateHT || 0).toLocaleString('fr-FR')} € HT/mois`}
                />
                <StatCard
                    icon={Euro}
                    label="Estimation mensuelle TTC"
                    value={`${(usage?.monthlyEstimateTTC || 0).toLocaleString('fr-FR')} €`}
                    sub={`${sub?.pricePerWorkflow || 100} € par Workspace`}
                    accent="emerald"
                />
                <StatCard
                    icon={Check}
                    label="Total payé"
                    value={`${(billing?.totalPaid || 0).toLocaleString('fr-FR')} €`}
                    sub="Factures réglées"
                    accent="blue"
                />
                <StatCard
                    icon={billing?.overdueCount > 0 ? AlertTriangle : Clock}
                    label="En attente"
                    value={`${(billing?.totalPending || 0).toLocaleString('fr-FR')} €`}
                    sub={billing?.overdueCount > 0 ? `${billing.overdueCount} en retard` : 'À jour'}
                    accent={billing?.overdueCount > 0 ? 'red' : 'slate'}
                />
            </div>

            {/* Subscription + Users */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* Subscription Card */}
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">
                        Abonnement
                    </h3>
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500 font-medium">Statut</span>
                            {subStatus && (
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border uppercase ${subStatus.bg} ${subStatus.color}`}>
                                    {subStatus.label}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500 font-medium">Tarif / Workflow</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{sub?.pricePerWorkflow || 100} € HT/mois</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500 font-medium">Mode de paiement</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white capitalize">{(sub?.paymentMethod || 'CARD').toLowerCase().replace('_', ' ')}</span>
                        </div>
                        {sub?.trialEndsAt && sub.status === 'TRIAL' && (
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] text-slate-500 font-medium">Fin d'essai</span>
                                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                    {format(new Date(sub.trialEndsAt), 'd MMM yyyy', { locale: fr })}
                                </span>
                            </div>
                        )}
                    </div>
                </Card>

                {/* Users Card */}
                <Card>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5 uppercase tracking-wider">
                        Utilisateurs
                    </h3>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500 font-medium">Total utilisateurs</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{users?.totalUsers || 0}</span>
                        </div>
                        {users?.breakdown?.map((b: any) => (
                            <div key={b.role} className="flex items-center justify-between">
                                <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">{b.role}</span>
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{b.count}</span>
                            </div>
                        ))}
                        <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800">
                            <p className="text-[10px] text-slate-400 leading-tight">
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">1 Admin</span> inclus par workflow.
                                Utilisateurs Partenaire, Agent, Manager, Validateur : <span className="font-bold text-emerald-600 dark:text-emerald-400">illimités</span>.
                            </p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Recent Invoices */}
            <Card>
                <div className="flex items-center justify-between mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Dernières factures SaaS
                    </h3>
                    <button
                        onClick={() => setActiveTab('invoices')}
                        className="text-[10px] font-bold text-primary-600 hover:text-primary-700 dark:text-primary-400 flex items-center gap-0.5 transition-colors"
                    >
                        Tout voir <ChevronRight size={10} />
                    </button>
                </div>
                <div className="space-y-1.5">
                    {billing?.recentInvoices?.length === 0 && (
                        <p className="text-[11px] text-slate-400 text-center py-4">Aucune facture SaaS générée.</p>
                    )}
                    {billing?.recentInvoices?.slice(0, 5).map((inv: any) => {
                        const invStatus = INVOICE_STATUS[inv.status] || INVOICE_STATUS.PENDING;
                        return (
                            <div key={inv.id} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 hover:border-primary-300 dark:hover:border-primary-500/50 transition-all group cursor-pointer">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-1.5 bg-white dark:bg-slate-700 rounded shadow-sm">
                                        <FileText className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-1.5">
                                            <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">{inv.number}</p>
                                            <span className={`text-[8px] font-bold px-1 py-0.5 rounded-full uppercase ${invStatus.bg} ${invStatus.color}`}>
                                                {invStatus.label}
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                                            {format(new Date(inv.periodStart), 'MMM yyyy', { locale: fr })} • {inv.workflowCount} licence{inv.workflowCount > 1 ? 's' : ''}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-xs font-black text-slate-900 dark:text-white">{inv.totalAmount?.toLocaleString('fr-FR')} €</span>
                                    <p className="text-[9px] text-slate-400">TTC</p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </Card>
        </div>
    );

    // ==================== INVOICES TAB ====================
    const renderInvoices = () => (
        <div className="space-y-3 animate-fadeIn">
            <Card>
                <div className="flex items-center justify-between mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Historique des factures SaaS
                    </h3>
                </div>
                <div className="space-y-1.5">
                    {billing?.recentInvoices?.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-8">
                            <FileText className="text-slate-300 dark:text-slate-600 mb-2" size={24} />
                            <p className="text-[11px] font-bold text-slate-400">Aucune facture</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">Les factures générées apparaîtront ici</p>
                        </div>
                    )}
                    {billing?.recentInvoices?.map((inv: any) => {
                        const invStatus = INVOICE_STATUS[inv.status] || INVOICE_STATUS.PENDING;
                        return (
                            <div key={inv.id} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 hover:border-primary-300 dark:hover:border-primary-500/50 transition-all group">
                                <div className="flex items-center gap-3">
                                    <div className="p-1.5 bg-white dark:bg-slate-700 rounded shadow-sm group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 transition-all">
                                        <FileText className="w-4 h-4 text-slate-400 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{inv.number}</p>
                                        <p className="text-[10px] text-slate-500 mt-0.5">
                                            Période : {format(new Date(inv.periodStart), 'd MMM', { locale: fr })} — {format(new Date(inv.periodEnd), 'd MMM yyyy', { locale: fr })}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="text-right">
                                        <span className="text-[10px] text-slate-400 block">HT: {inv.subtotal?.toLocaleString('fr-FR')} €</span>
                                        <span className="text-xs font-black text-slate-900 dark:text-white">{inv.totalAmount?.toLocaleString('fr-FR')} € TTC</span>
                                    </div>
                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase ${invStatus.bg} ${invStatus.color}`}>
                                        {invStatus.label}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </Card>
        </div>
    );

    // ==================== WORKFLOWS TAB ====================
    const renderWorkflows = () => (
        <div className="space-y-3 animate-fadeIn">
            <Card>
                <div className="flex items-center justify-between mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                            Détails des Licences
                        </h3>
                        <p className="text-[10px] text-slate-400 mt-0.5">Chaque workspace actif est facturé {sub?.pricePerWorkflow || 100} € HT/mois</p>
                    </div>
                    <div className="text-right">
                        <p className="text-lg font-black text-slate-900 dark:text-white leading-none">{usage?.activeWorkflows || 0}</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wider font-bold">Actifs</p>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wider font-bold">Actives</p>
                    </div>
                </div>
                <div className="space-y-1.5">
                    {usage?.workflows?.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-8">
                            <Activity className="text-slate-300 dark:text-slate-600 mb-2" size={24} />
                            <p className="text-[11px] font-bold text-slate-400">Aucune licence active</p>
                        </div>
                    )}
                    {usage?.workflows?.map((wf: any) => (
                        <div key={wf.id} className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 transition-all">
                            <div className="flex items-center gap-2.5">
                                <div className="p-1.5 bg-primary-50 dark:bg-primary-900/20 rounded text-primary-500">
                                    <Zap size={14} />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{wf.name}</p>
                                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">{wf.code}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <div className="text-right">
                                    <p className="text-[10px] text-slate-400">{wf.resultUnitsCount} UR</p>
                                    <p className="text-[10px] text-slate-400">{wf.ordersCount} Commandes</p>
                                </div>
                                <span className="text-xs font-black text-primary-600 dark:text-primary-400">
                                    {sub?.pricePerWorkflow || 100} €
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
                {usage?.workflows?.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">Total mensuel</span>
                        <div className="text-right">
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                                {(usage?.monthlyEstimateHT || 0).toLocaleString('fr-FR')} € HT
                            </span>
                            <span className="text-[10px] text-slate-400 ml-2">
                                ({(usage?.monthlyEstimateTTC || 0).toLocaleString('fr-FR')} € TTC)
                            </span>
                        </div>
                    </div>
                )}
            </Card>
        </div>
    );

    // ==================== TAB NAV ====================
    const tabs = [
        { id: 'overview' as const, label: 'Vue d\'ensemble', icon: TrendingUp },
        { id: 'workflows' as const, label: 'Licences', icon: Zap },
        { id: 'invoices' as const, label: 'Factures', icon: FileText },
    ];

    return (
        <div className="animate-fadeIn min-h-full bg-slate-50 dark:bg-slate-950">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <Receipt size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Facturation SaaS Globale
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Pilotage multi-tenant et revenus de l'OS
                            </p>
                        </div>
                    </div>
                }
                right={
                    <div className="flex items-center gap-2">
                        {/* Pas de bouton rapide ici pour le SuperAdmin, gestion via onglets ou admin */}
                    </div>
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-6 relative z-10">
                {/* Tabs */}
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800/50 rounded-lg w-fit">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all duration-200 ${isActive
                                    ? 'bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-sm border border-slate-200 dark:border-slate-700'
                                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                                    }`}
                            >
                                <tab.icon size={12} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Content */}
                {activeTab === 'overview' && renderOverview()}
                {activeTab === 'workflows' && renderWorkflows()}
                {activeTab === 'invoices' && renderInvoices()}
            </div>
        </div>
    );
};
