import React from 'react';
import { useProcess } from '../../contexts/ProcessContext';
import { Zap, ChevronDown, Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { AnimatePresence, motion } from 'framer-motion';

export const ProcessSelector: React.FC = () => {
    const { processes, activeProcessId, setActiveProcessId, isLoading } = useProcess();
    const [isOpen, setIsOpen] = React.useState(false);

    const activeProcess = processes.find(p => p.id === activeProcessId);

    const toggle = () => setIsOpen(!isOpen);

    // Close when clicking outside
    React.useEffect(() => {
        const handleClickOutside = () => setIsOpen(false);
        if (isOpen) {
            document.addEventListener('click', handleClickOutside);
        }
        return () => document.removeEventListener('click', handleClickOutside);
    }, [isOpen]);

    return (
        <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
                onClick={toggle}
                disabled={isLoading}
                className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all duration-200 border",
                    isOpen
                        ? "bg-white dark:bg-slate-900 border-blue-500/50 shadow-lg shadow-blue-500/10"
                        : "bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-blue-500/30"
                )}
            >
                <div className={cn(
                    "w-6 h-6 rounded-lg flex items-center justify-center transition-colors",
                    activeProcessId ? "bg-blue-600 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                )}>
                    <Zap size={14} className={activeProcessId ? "fill-current" : ""} />
                </div>

                <div className="flex flex-col items-start min-w-[120px]">
                    <span className="text-[8px] font-black uppercase text-slate-400 leading-none mb-0.5">Métier Actif</span>
                    <span className="text-[10px] font-black uppercase text-slate-900 dark:text-white truncate max-w-[140px]">
                        {activeProcess ? activeProcess.name : (isLoading ? "Chargement..." : "Tous les Métiers")}
                    </span>
                </div>

                <ChevronDown size={14} className={cn("text-slate-400 transition-transform duration-200", isOpen && "rotate-180")} />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute left-0 mt-2 w-64 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-[100] p-2 overflow-hidden backdrop-blur-xl"
                    >
                        <div className="px-2 py-1.5 mb-1">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Sélectionner un Métier</span>
                        </div>

                        <div className="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
                            <button
                                onClick={() => { setActiveProcessId(null); setIsOpen(false); }}
                                className={cn(
                                    "w-full flex items-center justify-between px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all",
                                    !activeProcessId
                                        ? "bg-blue-50 dark:bg-blue-600/10 text-blue-600 dark:text-blue-400"
                                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                                )}
                            >
                                <span>Tous les Métiers</span>
                                {!activeProcessId && <Check size={14} />}
                            </button>

                            {processes.map((p) => (
                                <button
                                    key={p.id}
                                    onClick={() => { setActiveProcessId(p.id); setIsOpen(false); }}
                                    className={cn(
                                        "w-full flex items-center justify-between px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all",
                                        activeProcessId === p.id
                                            ? "bg-blue-50 dark:bg-blue-600/10 text-blue-600 dark:text-blue-400"
                                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                                    )}
                                >
                                    <span className="truncate">{p.name}</span>
                                    {activeProcessId === p.id && <Check size={14} />}
                                </button>
                            ))}

                            {processes.length === 0 && !isLoading && (
                                <div className="px-3 py-4 text-center">
                                    <p className="text-[10px] font-bold text-slate-400">Aucun métier configuré</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};
