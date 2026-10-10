import React from 'react';
import { motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { TrendingUp, Zap, ArrowRight } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { UpcomingAppointments } from './UpcomingAppointments';
import { cn } from '../../lib/utils';
import { getWorkflowTerm } from '../../lib/workflowTerms';

interface DashboardCampaignsProps {
    cockpit: any;
    timeline: any[];
}

export const DashboardCampaigns: React.FC<DashboardCampaignsProps> = ({ cockpit, timeline }) => {
    const { funnel, globalType } = cockpit;
    const terms = getWorkflowTerm(globalType);

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Upcoming Appointments List */}
                <div className="lg:col-span-1">
                    <UpcomingAppointments />
                </div>

                {/* Tunnel d'efficacité */}
                <div className="lg:col-span-2">
                    <Card className="h-full relative overflow-hidden group bg-white/80 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 p-3">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-[10px] font-black text-slate-800 dark:text-white uppercase tracking-widest flex items-center gap-1.5">
                                <TrendingUp size={14} className="text-primary-500" /> Tunnel d'Efficacité
                            </h3>
                            <Zap size={14} className="text-slate-400 dark:text-slate-600" />
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                            {Object.entries(funnel.data).map(([key, value], index) => {
                                const colors = [
                                    'bg-blue-500 shadow-blue-500/20',
                                    'bg-indigo-500 shadow-indigo-500/20',
                                    'bg-purple-500 shadow-purple-500/20',
                                    'bg-green-500 shadow-green-500/20',
                                    'bg-red-500 shadow-red-500/20',
                                    'bg-orange-500 shadow-orange-500/20'
                                ];
                                const color = colors[index % colors.length];
                                const labelMap: Record<string, string> = {
                                    'RDV_PLANIFIE': 'RDV planifiés',
                                    'RDV_OK': 'RDV honorés',
                                    'RDV_KO': 'RDV perdus',
                                    'UR_VALIDATED': `${terms.validation}s`
                                };
                                const label = labelMap[key] || key.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());

                                return (
                                    <motion.div
                                        key={key}
                                        whileHover={{ y: -2 }}
                                        className="p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-primary-500/20 transition-all flex flex-col justify-between"
                                    >
                                        <p className="text-[8px] font-black text-slate-500 uppercase mb-1 tracking-widest truncate">{label}</p>
                                        <div className="flex justify-between items-end">
                                            <p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{value as number}</p>
                                            <div className={cn("w-2 h-2 rounded-full", color)} />
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </div>

                        <div className="mt-4 flex flex-col sm:flex-row gap-3">
                            <div className="flex-1 p-3 bg-green-500/10 rounded-xl border border-green-500/20 flex items-center justify-between group/box">
                                <div>
                                    <p className="text-[8px] font-black text-green-400 uppercase tracking-widest mb-0.5 italic">Taux Conversion</p>
                                    <p className="text-base font-black text-green-400">{Math.round(funnel.ratios.rdvOkRate)}%</p>
                                </div>
                                <ArrowRight className="text-green-800 group-hover/box:translate-x-1 transition-transform" size={20} />
                            </div>
                            <div className="flex-1 p-3 bg-red-500/10 rounded-xl border border-red-500/20 flex items-center justify-between group/box">
                                <div>
                                    <p className="text-[8px] font-black text-red-400 uppercase tracking-widest mb-0.5 italic">Perte (RDV KO)</p>
                                    <p className="text-base font-black text-red-400">{Math.round(funnel.ratios.rdvKoRate)}%</p>
                                </div>
                                <Zap className="text-red-800 group-hover/box:scale-110 transition-transform" size={20} />
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* Dynamique de production AreaChart */}
            <Card className="bg-white dark:bg-slate-900 border-none shadow-sm p-3">
                <h3 className="text-[9px] font-black uppercase tracking-[0.2em] mb-4 text-slate-400 dark:text-slate-500 italic">Dynamique de Production</h3>
                <div className="min-h-[220px] w-full">
                    <ResponsiveContainer width="100%" height={220}>
                        <AreaChart data={timeline}>
                            <defs>
                                <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.5} />
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <XAxis dataKey="name" hide />
                            <YAxis hide domain={['auto', 'auto']} />
                            <Tooltip
                                contentStyle={{ borderRadius: '16px', border: 'none', background: 'rgba(15, 23, 42, 0.95)', backdropFilter: 'blur(8px)', color: '#fff', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)' }}
                                itemStyle={{ color: '#60a5fa', fontWeight: 'bold' }}
                            />
                            <Area
                                type="monotone"
                                dataKey="sales"
                                name={terms.produced}
                                stroke="#3b82f6"
                                strokeWidth={4}
                                fillOpacity={1}
                                fill="url(#colorProd)"
                                animationDuration={2000}
                            />
                            <Area
                                type="monotone"
                                dataKey="leads"
                                name="RDV planifiés"
                                stroke="rgba(255,255,255,0.2)"
                                strokeWidth={1}
                                strokeDasharray="4 4"
                                fillOpacity={0}
                            />
                            <Legend verticalAlign="top" align="right" height={36} iconType="circle" wrapperStyle={{ fontSize: '9px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.1em', paddingTop: '10px' }} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </Card>
        </motion.div>
    );
};
