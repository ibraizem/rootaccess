import React from 'react';
import { motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { Clock, BarChart3, Users } from 'lucide-react';
import { SlaIndicator } from '../ui/SlaIndicator';
import { cn } from '../../lib/utils';

interface DashboardUsersProps {
    cockpit: any;
}

export const DashboardUsers: React.FC<DashboardUsersProps> = ({ cockpit }) => {
    const { capacity, teamStatus } = cockpit;

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Capacity & Load */}
                <div className="lg:col-span-1">
                    <Card className="h-full flex flex-col border-l-4 border-l-primary-500 bg-white/80 dark:bg-slate-900/40 backdrop-blur border-slate-200 dark:border-slate-800">
                        <h3 className="text-[10px] font-black text-slate-800 dark:text-white uppercase tracking-widest mb-4 flex items-center gap-1.5">
                            <Clock size={14} className="text-primary-500" /> Capacité & Charge
                        </h3>

                        <div className="space-y-4 flex-1">
                            <div className="grid grid-cols-2 gap-2">
                                <div className="p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 group hover:border-primary-500/30 transition-colors">
                                    <p className="text-[8px] font-black text-slate-500 uppercase mb-0.5 tracking-widest">Heures Prod.</p>
                                    <p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{capacity.totalHours}<span className="text-[9px] ml-0.5">h</span></p>
                                </div>
                                <div className="p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 group hover:border-primary-500/30 transition-colors">
                                    <p className="text-[8px] font-black text-slate-500 uppercase mb-0.5 tracking-widest">Moy. / Agent</p>
                                    <p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{capacity.avgHoursPerAgent}<span className="text-[9px] ml-0.5">h</span></p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Agents Actifs</span>
                                        <span className="text-[10px] font-black text-primary-500">{capacity.activeAgents} / {capacity.activeAgents + capacity.inactiveAgents}</span>
                                    </div>
                                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${(capacity.activeAgents / (capacity.activeAgents + capacity.inactiveAgents || 1)) * 100}%` }}
                                            transition={{ duration: 1, delay: 0.2 }}
                                            className="bg-primary-500 h-full rounded-full shadow-[0_0_12px_rgba(37,99,235,0.4)]"
                                        />
                                    </div>
                                </div>

                                <div className="p-3 bg-primary-500/10 rounded-xl border border-primary-500/20 relative overflow-hidden group">
                                    <div className="relative z-10">
                                        <div className="flex items-center gap-1.5 mb-1">
                                            <BarChart3 size={12} className="text-primary-500" />
                                            <span className="text-[9px] font-black uppercase text-primary-600 dark:text-primary-400 tracking-widest">Efficacité Industrielle</span>
                                        </div>
                                        <p className="text-base font-black text-slate-900 dark:text-white">
                                            {capacity.urPerHour.toFixed(1)} <span className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">UR / Heure</span>
                                        </p>
                                    </div>
                                    <BarChart3 size={48} className="absolute -right-2 -bottom-2 opacity-[0.05] group-hover:scale-110 transition-transform duration-500" />
                                </div>

                                <SlaIndicator
                                    value={capacity.slaGlobalRiskPercent}
                                    status={capacity.slaGlobalRiskPercent > 15 ? 'WARNING' : 'OK'}
                                    className="w-full bg-white/50 dark:bg-black/20 text-[9px] py-1 px-2"
                                />
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Team Status Sector */}
                <div className="lg:col-span-2">
                    <Card className="h-full border-l-4 border-l-slate-700 bg-white/80 dark:bg-slate-900/40 backdrop-blur-md border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-[10px] font-black text-slate-800 dark:text-white uppercase tracking-widest flex items-center gap-1.5 italic">
                                <Users size={14} className="text-slate-500" /> ÉQUIPE OPÉRATIONNELLE <span className="text-[8px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full not-italic tracking-normal">{teamStatus.filter((u: any) => u.isOnline).length} ONLINE</span>
                            </h3>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {teamStatus.map((user: any, i: number) => (
                                <motion.div
                                    key={user.id}
                                    whileHover={{ scale: 1.02 }}
                                    className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow transition-all relative overflow-hidden group"
                                >
                                    <div className="relative z-10">
                                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-700 dark:to-slate-800 flex items-center justify-center font-black text-slate-500 dark:text-slate-300 uppercase tracking-tighter text-[10px] shadow-inner group-hover:from-primary-500 group-hover:to-primary-600 group-hover:text-white transition-all">
                                            {user.name?.split(' ').map((n: string) => n[0]).join('') || '?'}
                                        </div>
                                        <div className={cn(
                                            "absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-50 dark:border-slate-900",
                                            user.isOnline ? 'bg-green-500' : 'bg-slate-400 dark:bg-slate-600'
                                        )} />
                                    </div>
                                    <div className="flex-1 min-w-0 relative z-10">
                                        <h4 className="text-[10px] font-black text-slate-800 dark:text-white truncate uppercase mb-0 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">{user.name}</h4>
                                        <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-tight italic m-0">{user.role}</p>
                                    </div>

                                    {user.isOnline && (
                                        <motion.div
                                            className="absolute inset-0 bg-primary-500/5 pointer-events-none"
                                            animate={{ opacity: [0, 0.5, 0] }}
                                            transition={{ duration: 3, repeat: Infinity, delay: i * 0.5 }}
                                        />
                                    )}
                                </motion.div>
                            ))}
                        </div>
                    </Card>
                </div>
            </div>
        </motion.div>
    );
};
