import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, TrendingUp, CheckCircle2, ChevronRight } from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../../lib/utils';

interface OrderProduction {
    id: string;
    name: string;
    targetUR: number;
    validUR: number;
    realizedPercent: number;
    hasSlaRisk: boolean;
    caNet: number;
}

interface ProductionTableProps {
    orders: OrderProduction[];
}

export const ProductionTable: React.FC<ProductionTableProps> = ({ orders }) => {
    const navigate = useNavigate();
    return (
        <Card noPadding className="overflow-hidden flex flex-col border-slate-200/60 dark:border-slate-800/60 shadow-lg shadow-slate-200/20 dark:shadow-none">
            <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-sm">
                <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <div className="p-1 bg-primary-500 rounded-md text-white shadow-lg shadow-primary-500/20">
                        <Zap size={12} />
                    </div>
                    Suivi des plans de production
                </h3>
                <span className="text-[9px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-full">
                    AUTOMATISÉ
                </span>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                    <thead className="bg-slate-50/80 dark:bg-slate-900/80 text-slate-500 text-[10px] font-black uppercase tracking-tighter border-b border-slate-100 dark:border-slate-800 sticky top-0 z-10 backdrop-blur-md">
                        <tr>
                            <th className="px-4 py-2">Plan de marche</th>
                            <th className="px-3 py-2 text-center">Objectifs</th>
                            <th className="px-3 py-2 text-center">Validés</th>
                            <th className="px-3 py-2 min-w-[100px]">Rendu</th>
                            <th className="px-3 py-2 text-center">Risque</th>
                            <th className="px-4 py-2 text-right">% réalisé sur objectif</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        <AnimatePresence mode="popLayout">
                            {orders.map((order, index) => (
                                <motion.tr
                                    key={order.id}
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 20 }}
                                    transition={{ duration: 0.3, delay: index * 0.05 }}
                                    className="hover:bg-primary-500/[0.02] dark:hover:bg-primary-500/[0.05] transition-colors group cursor-default"
                                >
                                    <td className="px-4 py-2">
                                        <div className="flex flex-col">
                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                                                {order.name}
                                            </span>
                                            <span className="text-[9px] text-slate-400 font-medium">#{order.id.slice(0, 8)}</span>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-slate-400">{order.targetUR}</span>
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        <motion.span
                                            whileHover={{ scale: 1.1 }}
                                            className="inline-flex items-center justify-center bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded-md font-black text-[10px] min-w-[32px]"
                                        >
                                            {order.validUR}
                                        </motion.span>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="flex flex-col gap-1">
                                            <div className="flex justify-between items-center px-0.5">
                                                <span className="text-[8px] font-black text-slate-400">{Math.round(order.realizedPercent)}%</span>
                                            </div>
                                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                                                <motion.div
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${order.realizedPercent}%` }}
                                                    transition={{ duration: 1, delay: 0.5 + (index * 0.05) }}
                                                    className={cn(
                                                        "h-full rounded-full transition-all duration-700",
                                                        order.realizedPercent > 90 ? 'bg-green-500' :
                                                            order.realizedPercent > 50 ? 'bg-orange-500' :
                                                                'bg-red-500'
                                                    )}
                                                />
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                        {order.hasSlaRisk ? (
                                            <motion.div
                                                animate={{ scale: [1, 1.2, 1] }}
                                                transition={{ repeat: Infinity, duration: 2 }}
                                            >
                                                <TrendingUp size={14} className="text-red-500 mx-auto" />
                                            </motion.div>
                                        ) : (
                                            <CheckCircle2 size={13} className="text-green-500 mx-auto opacity-30 group-hover:opacity-100 transition-opacity" />
                                        )}
                                    </td>
                                    <td className="px-4 py-2 text-right font-black text-xs text-slate-900 dark:text-white tabular-nums">
                                        {Math.round(order.realizedPercent)}%
                                    </td>
                                </motion.tr>
                            ))}
                        </AnimatePresence>
                    </tbody>
                </table>
            </div>

            <div className="p-3 bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 text-center">
                <button
                    onClick={() => navigate('/campaigns')}
                    className="text-[10px] font-black text-primary-500 uppercase tracking-widest hover:text-primary-600 transition-colors flex items-center gap-1 mx-auto"
                >
                    Voir tous les plans de production <ChevronRight size={12} />
                </button>
            </div>
        </Card>
    );
};
