
import React, { useState, useEffect } from 'react';
import { Card } from '../components/ui/Card';
import {
    FileText,
    Download,
    Plus,
    Clock,
    Euro,
    Loader2,
    FileSpreadsheet,
    FileType,
    ChevronDown,
    LayoutTemplate,
    Receipt,
    History,
    FileX
} from 'lucide-react';
import apiService, { BillingStats, InvoiceTemplate } from '../services/api';
import { useToast } from '../components/ui/Toast';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth';
import { isAdmin } from '../types';
import { Button } from '../components/ui/Button';
import { PeriodSelector } from '../components/billing/PeriodSelector';
import { BillingStatsCard } from '../components/billing/BillingStatsCard';
import { InvoiceTemplateDrawer } from '../components/billing/InvoiceTemplateDrawer';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';


export const Billing: React.FC = () => {
    // Period State
    const now = new Date();
    const [currentMonth, setCurrentMonth] = useState(now.getMonth() + 1);
    const [currentYear, setCurrentYear] = useState(now.getFullYear());

    // Data State
    const [invoices, setInvoices] = useState<any[]>([]);
    const [stats, setStats] = useState<BillingStats | null>(null);
    const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

    // Export Format State
    const [exportFormat, setExportFormat] = useState<'pdf' | 'excel' | 'word'>('pdf');

    // UI State
    const [showTemplateDrawer, setShowTemplateDrawer] = useState(false);

    // Loading State
    const [isLoading, setIsLoading] = useState(true);
    const [statsLoading, setStatsLoading] = useState(true);
    const [isGenerating, setIsGenerating] = useState(false);

    const { success, error: toastError } = useToast();
    const { user } = useAuth();
    const workspaceId = user?.workspaceId || '';

    useEffect(() => {
        fetchInvoices();
        fetchTemplates();
    }, []);

    useEffect(() => {
        fetchStats();
    }, [currentMonth, currentYear]);

    const fetchInvoices = async () => {
        try {
            const data = await apiService.getInvoices(workspaceId);
            setInvoices(data);
        } catch (err) {
            console.error("Failed to fetch invoices", err);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchTemplates = async () => {
        try {
            const data = await apiService.getInvoiceTemplates(workspaceId);
            setTemplates(data);
            // Auto-select default or first
            if (data.length > 0 && !selectedTemplateId) {
                const def = data.find(t => t.isDefault) || data[0];
                setSelectedTemplateId(def.id);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const fetchStats = async () => {
        setStatsLoading(true);
        try {
            const data = await apiService.getBillingStats(workspaceId, currentMonth, currentYear);
            setStats(data);
        } catch (err) {
            console.error("Failed to fetch billing stats", err);
        } finally {
            setStatsLoading(false);
        }
    };

    const handleGenerateInvoice = async () => {
        setIsGenerating(true);
        try {
            // Export dans le format sélectionné
            switch (exportFormat) {
                case 'pdf':
                    await apiService.exportInvoicesPdf(workspaceId, currentMonth, currentYear);
                    break;
                case 'excel':
                    await apiService.exportInvoicesExcel(workspaceId, currentMonth, currentYear);
                    break;
                case 'word':
                    await apiService.exportInvoicesWord(workspaceId, currentMonth, currentYear);
                    break;
            }
            success(`Export ${exportFormat.toUpperCase()} téléchargé`);
        } catch (err: any) {
            toastError(apiService.getErrorMessage(err) || 'Erreur lors de l\'export');
        } finally {
            setIsGenerating(false);
        }
    };

    const handlePeriodChange = (m: number, y: number) => {
        setCurrentMonth(m);
        setCurrentYear(y);
    };



    const drafts = invoices.filter(inv => inv.status === 'DRAFT');
    const history = invoices.filter(inv => inv.status !== 'DRAFT');

    // Empty State Component
    const EmptyState = ({ icon: Icon, title, description }: { icon: any, title: string, description: string }) => (
        <div className="flex flex-col items-center justify-center py-4 px-3">
            <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg mb-2">
                <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{title}</p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{description}</p>
        </div>
    );

    // Invoice Item Component
    const InvoiceItem: React.FC<{ invoice: any; showStatus?: boolean }> = ({ invoice, showStatus = false }) => (
        <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-700/50 hover:border-primary-300 dark:hover:border-primary-500/50 hover:bg-white dark:hover:bg-slate-800 transition-all duration-200 group cursor-pointer">
            <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-white dark:bg-slate-700 rounded shadow-sm group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 transition-all">
                    <Receipt className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors" />
                </div>
                <div>
                    <div className="flex items-center gap-1.5">
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">#{invoice.number || 'BROUILLON'}</p>
                        {showStatus && <StatusBadge status={invoice.status} />}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">{new Date(invoice.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
            </div>
            <div className="flex items-center gap-2">
                <div className="text-right">
                    <span className="text-xs font-black text-slate-900 dark:text-white">{invoice.totalAmount?.toLocaleString('fr-FR')} €</span>
                </div>
                <button
                    onClick={(e) => { e.stopPropagation(); apiService.downloadInvoicePdf(invoice.id); }}
                    className="p-1 bg-white dark:bg-slate-700 text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded shadow-sm transition-all opacity-0 group-hover:opacity-100"
                    title="Télécharger PDF"
                >
                    <Download size={12} />
                </button>
            </div>
        </div>
    );

    return (
        <div className="animate-fadeIn min-h-full bg-slate-50 dark:bg-slate-950">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <Receipt size={16} className="text-primary-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Facturation
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Gestion des factures et flux financiers
                            </p>
                        </div>
                    </div>
                }
                right={
                    <PeriodSelector month={currentMonth} year={currentYear} onChange={handlePeriodChange} />
                }
            />

            <div className="max-w-7xl mx-auto px-4 py-2 space-y-4 mt-6 relative z-10">
                {/* Stats Row */}
                <BillingStatsCard stats={stats} isLoading={statsLoading} />

                {/* Actions Row */}
                <Card className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2.5">
                        {/* Template Selection */}
                        <div className="flex items-center gap-2.5 flex-1">
                            <div className="flex items-center gap-2">
                                <div className="p-1 bg-slate-100 dark:bg-slate-800 rounded text-slate-500 dark:text-slate-400">
                                    <LayoutTemplate size={12} />
                                </div>
                                <div>
                                    <h3 className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 leading-none">Modèle</h3>
                                    <div className="relative mt-0.5">
                                        <select
                                            value={selectedTemplateId}
                                            onChange={(e) => setSelectedTemplateId(e.target.value)}
                                            className="appearance-none bg-transparent pr-4 text-[11px] font-bold text-slate-700 dark:text-slate-200 outline-none cursor-pointer hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
                                        >
                                            {templates.length === 0 && <option value="">Défaut système</option>}
                                            {templates.map(t => (
                                                <option key={t.id} value={t.id}>{t.name} {t.isDefault ? '(Défaut)' : ''}</option>
                                            ))}
                                        </select>
                                        <ChevronDown size={10} className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowTemplateDrawer(true)}
                                className="text-[10px] font-bold text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300 px-1.5 py-0.5 rounded hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-all"
                            >
                                Gérer les modèles
                            </button>
                        </div>

                        {/* Format Selection + Generate */}
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                                <button onClick={() => setExportFormat('pdf')} className={`p-1 rounded transition-all ${exportFormat === 'pdf' ? 'bg-red-500 text-white shadow-sm' : 'text-slate-500 hover:bg-white dark:hover:bg-slate-700 hover:text-red-600'}`} title="Format PDF">
                                    <FileType size={12} />
                                </button>
                                <button onClick={() => setExportFormat('excel')} className={`p-1 rounded transition-all ${exportFormat === 'excel' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500 hover:bg-white dark:hover:bg-slate-700 hover:text-emerald-600'}`} title="Format Excel">
                                    <FileSpreadsheet size={12} />
                                </button>
                                <button onClick={() => setExportFormat('word')} className={`p-1 rounded transition-all ${exportFormat === 'word' ? 'bg-blue-500 text-white shadow-sm' : 'text-slate-500 hover:bg-white dark:hover:bg-slate-700 hover:text-blue-600'}`} title="Format Word">
                                    <FileText size={12} />
                                </button>
                            </div>

                            {isAdmin(user) && (
                                <Button
                                    onClick={handleGenerateInvoice}
                                    disabled={isGenerating}
                                    className="px-2 py-1 text-[11px] bg-primary-600 hover:bg-primary-700 text-white rounded font-bold shadow-sm shadow-primary-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed uppercase"
                                >
                                    {isGenerating ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                        <>
                                            <Download size={12} className="mr-1" />
                                            Exporter {exportFormat}
                                        </>
                                    )}
                                </Button>
                            )}
                        </div>
                    </div>
                </Card>

                {/* Invoices Lists */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {/* Drafts */}
                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <div className="p-1 bg-amber-100 dark:bg-amber-900/30 rounded text-amber-600 dark:text-amber-400">
                                    <Clock className="w-3.5 h-3.5" />
                                </div>
                                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white">Brouillons</h3>
                            </div>
                            {drafts.length > 0 && (
                                <span className="text-[9px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full">{drafts.length}</span>
                            )}
                        </div>
                        <div className="p-2 space-y-1.5">
                            {drafts.length === 0 ? (
                                <EmptyState icon={FileX} title="Aucun brouillon" description="Les brouillons non validés apparaîtront ici" />
                            ) : (
                                drafts.map((invoice: any) => (
                                    <InvoiceItem key={invoice.id} invoice={invoice} />
                                ))
                            )}
                        </div>
                    </Card>

                    {/* History */}
                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <div className="p-1 bg-emerald-100 dark:bg-emerald-900/30 rounded text-emerald-600 dark:text-emerald-400">
                                    <History className="w-3.5 h-3.5" />
                                </div>
                                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 dark:text-white">Historique</h3>
                            </div>
                            {history.length > 0 && (
                                <span className="text-[9px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full">{history.length}</span>
                            )}
                        </div>
                        <div className="p-2 space-y-1.5">
                            {history.length === 0 ? (
                                <EmptyState icon={Receipt} title="Aucune facture" description="Votre historique de facturation apparaître ici" />
                            ) : (
                                history.map((invoice: any) => (
                                    <InvoiceItem key={invoice.id} invoice={invoice} showStatus />
                                ))
                            )}
                        </div>
                    </Card>
                </div>

                <InvoiceTemplateDrawer
                    isOpen={showTemplateDrawer}
                    onClose={() => setShowTemplateDrawer(false)}
                    onUpdate={fetchTemplates}
                />
            </div>
        </div>
    );
};
