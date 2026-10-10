import React, { useState, useEffect } from 'react';
import { MessageCircle, Phone, Filter, Search, Calendar, Clock, ArrowUpRight, ArrowDownLeft, ChevronDown, Activity } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import apiService, { Communication } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { cn } from '../lib/utils';
import { Card } from '../components/ui/Card';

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

export const Communications = () => {
    const [communications, setCommunications] = useState<Communication[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<'ALL' | 'CALL_INBOUND' | 'CALL_OUTBOUND' | 'SMS_INBOUND' | 'SMS_OUTBOUND'>('ALL');

    useEffect(() => {
        fetchData();
    }, [typeFilter]);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const params: any = { take: 100 };
            if (typeFilter !== 'ALL') {
                params.type = typeFilter.split('_')[0];
            }
            const res = await apiService.getCommunications(params);
            setCommunications(res.data);
        } catch (error) {
            console.error('Failed to fetch communications', error);
        } finally {
            setIsLoading(false);
        }
    };

    const formatDuration = (seconds?: number) => {
        if (!seconds) return '-';
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}m ${secs}s`;
    };

    const getTypeIcon = (type: string, direction: string) => {
        if (type === 'CALL') return <Phone size={16} className={direction === 'INBOUND' ? 'text-green-500' : 'text-blue-500'} />;
        if (type === 'SMS') return <MessageCircle size={16} className={direction === 'INBOUND' ? 'text-green-500' : 'text-blue-500'} />;
        return <Phone size={16} className="text-slate-400" />;
    };

    const filteredLogs = communications.filter(comm => {
        const matchesSearch =
            (comm.lead?.contactName?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
            (comm.lead?.company?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
            (comm.content?.toLowerCase() || '').includes(searchTerm.toLowerCase());
        const isNotEmail = comm.type !== 'EMAIL';
        if (!isNotEmail) return false;
        if (!matchesSearch) return false;

        if (typeFilter === 'ALL') return true;

        const [type, direction] = typeFilter.split('_');
        return comm.type === type && comm.direction === direction;
    });

    const callsCount = filteredLogs.filter(c => c.type === 'CALL').length;
    const smsCount = filteredLogs.filter(c => c.type === 'SMS').length;
    const totalDuration = filteredLogs.reduce((acc, curr) => (curr.type === 'CALL' ? acc + (curr.duration || 0) : acc), 0);

    const TABS: { id: 'ALL' | 'CALL_INBOUND' | 'CALL_OUTBOUND' | 'SMS_INBOUND' | 'SMS_OUTBOUND'; label: string }[] = [
        { id: 'ALL', label: 'Tous' },
        { id: 'CALL_INBOUND', label: 'Appels Entrants' },
        { id: 'CALL_OUTBOUND', label: 'Appels Sortants' },
        { id: 'SMS_INBOUND', label: 'SMS Entrants' },
        { id: 'SMS_OUTBOUND', label: 'SMS Sortants' },
    ];

    return (
        <div className="space-y-3 pb-6">
            <PageHeader
                left={
                    <div className="flex items-center gap-2">
                        <MessageCircle size={16} className="text-blue-500" />
                        <div>
                            <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                                Historique Omnicanal
                            </h1>
                            <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium tracking-wide">
                                Suivi temps réel des appels et SMS
                            </p>
                        </div>
                    </div>
                }
                right={
                    <div className="relative">
                        <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none">
                            <Filter size={12} />
                        </div>
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value as any)}
                            className="pl-8 pr-8 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-black uppercase tracking-widest appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-750 shadow-sm min-w-[160px]"
                        >
                            {TABS.map((tab) => (
                                <option key={tab.id} value={tab.id}>{tab.label}</option>
                            ))}
                        </select>
                        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                            <ChevronDown size={12} />
                        </div>
                    </div>
                }
            />

            <div className="max-w-7xl mx-auto px-4 mt-4 grid grid-cols-2 lg:grid-cols-4 gap-2">
                <KpiCard
                    label="Appels Enregistrés"
                    value={callsCount}
                    icon={<Phone size={16} />}
                    accent="green"
                />
                <KpiCard
                    label="Durée (Appels)"
                    value={formatDuration(totalDuration)}
                    icon={<Clock size={16} />}
                    accent="blue"
                />
                <KpiCard
                    label="SMS Traités"
                    value={smsCount}
                    icon={<MessageCircle size={16} />}
                    accent="purple"
                />
                <KpiCard
                    label="Total Activité"
                    value={filteredLogs.length}
                    sub="Communications totales"
                    icon={<Activity size={16} />}
                    accent="slate"
                />
            </div>

            <div className="max-w-7xl mx-auto px-4">
                <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2 justify-between bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="relative w-full sm:w-80">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                            <input
                                type="text"
                                placeholder="Rechercher un lead, un message..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                                    <th className="px-3 py-1.5">Direct.</th>
                                    <th className="px-3 py-1.5">Date &amp; Heure</th>
                                    <th className="px-3 py-1.5">Contact (Lead)</th>
                                    <th className="px-3 py-1.5">Type</th>
                                    <th className="px-3 py-1.5">Détails / Contenu</th>
                                    <th className="px-3 py-1.5">Agent</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                                            Chargement de l'historique...
                                        </td>
                                    </tr>
                                ) : filteredLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                                            Aucune communication trouvée.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredLogs.map(comm => (
                                        <tr key={comm.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                            <td className="px-3 py-1.5">
                                                {comm.direction === 'INBOUND' ? (
                                                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-green-600 bg-green-50 dark:bg-green-900/20 px-1.5 py-0.5 rounded w-max border border-green-200 dark:border-green-900/50">
                                                        <ArrowDownLeft size={10} /> Entrant
                                                    </span>
                                                ) : (
                                                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-1.5 py-0.5 rounded w-max border border-blue-200 dark:border-blue-900/50">
                                                        <ArrowUpRight size={10} /> Sortant
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar size={12} className="text-slate-400" />
                                                    {format(new Date(comm.createdAt), 'dd MMM yyyy à HH:mm', { locale: fr })}
                                                </div>
                                            </td>
                                            <td className="px-3 py-1.5 font-bold text-slate-900 dark:text-white">
                                                {comm.lead ? (
                                                    <div className="leading-tight">
                                                        <p>{comm.lead.contactName}</p>
                                                        <p className="text-[10px] text-slate-500 font-normal">{comm.lead.company}</p>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400 italic">Inconnu</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                                    {getTypeIcon(comm.type, comm.direction)}
                                                    <span className="text-[11px] font-medium">{comm.type}</span>
                                                </div>
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {comm.type === 'CALL' ? (
                                                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                                                        <Clock size={12} /> Durée : {formatDuration(comm.duration)}
                                                    </div>
                                                ) : (
                                                    <p className="text-slate-600 dark:text-slate-400 max-w-xs truncate" title={comm.content || ''}>
                                                        {comm.content || '-'}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">
                                                {comm.user?.name || '-'}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            <div className="h-4"></div>
        </div>
    );
};
