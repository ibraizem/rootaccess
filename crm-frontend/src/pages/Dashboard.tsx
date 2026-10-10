import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle, Zap, ShieldAlert, ShoppingCart, Megaphone, Users, BarChart3, Share2
} from 'lucide-react';
import { useDashboard, type DashboardPeriod } from '../hooks/useDashboard';
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton';
import apiService from '../services/api';
import { DashboardOrders } from '../components/dashboard/DashboardOrders';
import { DashboardCampaigns } from '../components/dashboard/DashboardCampaigns';
import { DashboardUsers } from '../components/dashboard/DashboardUsers';
import { DashboardAnalytics } from '../components/dashboard/DashboardAnalytics';
import { SocialDashboard } from './social/SocialDashboard';
import { Card } from '../components/ui/Card';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { getWorkflowTerm } from '../lib/workflowTerms';
import { useAuth } from '@/hooks/useAuth';

type Tab = 'ORDERS' | 'CAMPAIGNS' | 'USERS' | 'ANALYTICS' | 'SOCIAL';

export const Dashboard: React.FC = () => {
    const { user } = useAuth();
    const { cockpit, timeline, loading, error, period, setPeriod } = useDashboard('30d', user?.workspaceId || 'default');
    const [searchParams, setSearchParams] = useSearchParams();

    // Determine initial tab based on query parameters
    const tabParam = searchParams.get('tab')?.toUpperCase();
    const initialTab: Tab = (tabParam === 'ORDERS' || tabParam === 'CAMPAIGNS' || tabParam === 'USERS' || tabParam === 'ANALYTICS' || tabParam === 'SOCIAL')
        ? tabParam as Tab
        : 'ORDERS';

    const [activeTab, setActiveTab] = useState<Tab>(initialTab);

    // Sync tab param if searchParams change externally
    useEffect(() => {
        const param = searchParams.get('tab')?.toUpperCase();
        if (param && (param === 'ORDERS' || param === 'CAMPAIGNS' || param === 'USERS' || param === 'ANALYTICS' || param === 'SOCIAL')) {
            setActiveTab(param as Tab);
        }
    }, [searchParams]);

    const handleTabChange = (tab: Tab) => {
        setActiveTab(tab);
        setSearchParams({ tab: tab.toLowerCase() });
    };

    const isSuperAdmin = user?.role === 'SUPER_ADMIN';



    if (loading) return <DashboardSkeleton />;

    if (error || !cockpit) {
        return (
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-6"
            >
                <Card className="border-red-500/20 bg-red-500/5 backdrop-blur-sm">
                    <div className="flex flex-col items-center justify-center p-12 text-center">
                        <ShieldAlert size={48} className="text-red-500 mb-4 animate-bounce" />
                        <h2 className="text-sm font-bold text-white mb-2 italic uppercase">Hors de contrôle</h2>
                        <p className="text-slate-400 max-w-md font-medium">{error || "Impossible de synchroniser le cockpit industriel."}</p>
                        <button
                            onClick={() => window.location.reload()}
                            className="mt-6 px-6 py-2 bg-red-500 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-red-600 transition-colors"
                        >
                            Retenter la connexion
                        </button>
                    </div>
                </Card>
            </motion.div>
        );
    }

    const { healthBandeau, productionByOrder, funnel, capacity } = cockpit;

    // Logic for Alert Banner
    const isSlaCritical = capacity.slaGlobalRiskPercent > 20;
    const isProductionLow = healthBandeau.realizedPercent < 70;
    const showAlert = isSlaCritical || isProductionLow;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="min-h-full bg-slate-50 dark:bg-slate-950 overflow-x-hidden"
        >
            {/* Background Decorative Element */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

            {/* Header via Portal */}
            <PageHeader
                left={
                    <>
                        <Zap size={16} className="text-primary-500" />
                        <div className="ml-2">
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Console de supervision
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400">
                                Système de pilotage actif
                            </p>
                        </div>
                    </>
                }
                right={
                    <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                        {(['7d', '30d', 'year'] as DashboardPeriod[]).map((p) => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={cn(
                                    "px-2 py-1 text-[10px] font-bold rounded transition-all uppercase",
                                    period === p
                                        ? 'bg-white dark:bg-slate-700 text-primary-600 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700'
                                )}
                            >
                                {p === '7d' ? '7J' : p === '30d' ? '30J' : 'Année'}
                            </button>
                        ))}
                    </div>
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-6 relative z-10">
                {/* Alert Banner */}
                <AnimatePresence>
                    {showAlert && (
                        <motion.div
                            initial={{ height: 0, opacity: 0, y: -20 }}
                            animate={{ height: 'auto', opacity: 1, y: 0 }}
                            exit={{ height: 0, opacity: 0, y: -20 }}
                            className={cn(
                                "p-2.5 rounded-lg border flex items-center gap-3 relative overflow-hidden",
                                isSlaCritical ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
                            )}
                        >
                            <div className={cn(
                                "p-1.5 rounded-md text-white",
                                isSlaCritical ? 'bg-red-500' : 'bg-orange-500'
                            )}>
                                <AlertTriangle size={14} />
                            </div>
                            <div className="flex-1">
                                <h4 className="font-bold text-[10px] uppercase tracking-widest">Alerte critique</h4>
                                <p className="text-xs opacity-90">
                                    {isSlaCritical && `SLA global à risque : ${Math.round(capacity.slaGlobalRiskPercent)}%. `}
                                    {isProductionLow && `Production à ${Math.round(healthBandeau.realizedPercent)}% de l'objectif.`}
                                </p>
                            </div>


                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Main Content Area with Tabs inside the spacing container */}
                <div className="space-y-4">
                    {/* Tabs Header */}
                    <div className="sticky top-[41px] z-10 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 -mx-4 px-4 mb-3">
                        <div className="flex gap-4">
                            <button
                                onClick={() => handleTabChange('ORDERS')}
                                className={cn(
                                    "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
                                    activeTab === 'ORDERS'
                                        ? "border-primary-500 text-primary-600 dark:text-primary-400"
                                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                )}
                            >
                                <ShoppingCart size={14} />
                                {getWorkflowTerm(cockpit?.globalType).ordersTab}
                            </button>
                            <button
                                onClick={() => handleTabChange('CAMPAIGNS')}
                                className={cn(
                                    "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
                                    activeTab === 'CAMPAIGNS'
                                        ? "border-primary-500 text-primary-600 dark:text-primary-400"
                                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                )}
                            >
                                <Megaphone size={14} />
                                Campagnes & Leads
                            </button>
                            <button
                                onClick={() => handleTabChange('ANALYTICS')}
                                className={cn(
                                    "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
                                    activeTab === 'ANALYTICS'
                                        ? "border-primary-500 text-primary-600 dark:text-primary-400"
                                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                )}
                            >
                                <BarChart3 size={14} />
                                Analytiques
                            </button>
                            <button
                                onClick={() => handleTabChange('SOCIAL')}
                                className={cn(
                                    "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
                                    activeTab === 'SOCIAL'
                                        ? "border-primary-500 text-primary-600 dark:text-primary-400"
                                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                )}
                            >
                                <Share2 size={14} />
                                Réseaux Sociaux
                            </button>
                        </div>
                    </div>

                    <div className="animate-fadeIn">
                        {activeTab === 'ORDERS' && <DashboardOrders cockpit={cockpit} />}
                        {activeTab === 'CAMPAIGNS' && <DashboardCampaigns cockpit={cockpit} timeline={timeline} />}
                        {activeTab === 'USERS' && <DashboardUsers cockpit={cockpit} />}
                        {activeTab === 'ANALYTICS' && <DashboardAnalytics workspaceId={user?.workspaceId || 'default'} period={period} />}
                        {activeTab === 'SOCIAL' && <SocialDashboard isTab />}
                    </div>
                </div>
            </div>
        </motion.div>
    );
};