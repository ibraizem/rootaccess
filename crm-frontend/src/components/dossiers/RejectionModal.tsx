import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShieldAlert, AlertTriangle, Send, Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';

interface RejectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => void;
    title?: string;
    description?: string;
}

export const RejectionModal: React.FC<RejectionModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title = "Rejet du Dossier",
    description = "Veuillez indiquer le motif du rejet. Ce motif sera transmis au partenaire."
}) => {
    const [reason, setReason] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reason.trim()) return;

        setIsSubmitting(true);
        try {
            await onConfirm(reason);
            onClose();
            setReason('');
        } catch (error) {
            console.error('Rejection error:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[110]"
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="fixed inset-0 z-[110] flex items-center justify-center p-4 pointer-events-none"
                    >
                        <form
                            onSubmit={handleSubmit}
                            className="bg-white dark:bg-slate-900 rounded-[32px] shadow-[0_32px_80px_-16px_rgba(0,0,0,0.4)] max-w-lg w-full overflow-hidden pointer-events-auto border border-slate-200 dark:border-slate-800"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Header */}
                            <div className="bg-red-600 px-8 py-8 flex items-center justify-between relative overflow-hidden">
                                {/* Decorative elements */}
                                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-xl" />

                                <div className="flex items-center gap-4 relative z-10">
                                    <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-sm border border-white/30 text-white">
                                        <ShieldAlert size={28} />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-bold text-white uppercase tracking-wider italic leading-none mb-1">
                                            {title}
                                        </h2>
                                        <p className="text-xs text-red-100 font-bold uppercase tracking-widest opacity-80">
                                            Action irréversible
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-all text-white border border-white/20 relative z-10"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Body */}
                            <div className="p-8 space-y-6">
                                <div className="flex items-start gap-4 p-4 bg-red-50 dark:bg-red-900/10 rounded-2xl border border-red-100 dark:border-red-900/20">
                                    <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
                                    <p className="text-sm text-red-800 dark:text-red-200 font-medium leading-relaxed">
                                        {description}
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] text-slate-500 uppercase font-black tracking-widest ml-1">
                                        Motif du rejet <span className="text-red-500">*</span>
                                    </label>
                                    <textarea
                                        required
                                        value={reason}
                                        onChange={(e) => setReason(e.target.value)}
                                        placeholder="Ex: Document non conforme, signature manquante..."
                                        className="w-full bg-slate-50 dark:bg-slate-950 border-2 border-slate-100 dark:border-slate-800 rounded-[20px] p-5 text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-red-500/50 focus:ring-4 focus:ring-red-500/5 transition-all outline-none min-h-[140px] font-medium resize-none"
                                    />
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="px-8 py-6 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-4">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="flex-1 py-4 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-black uppercase text-xs tracking-widest rounded-2xl transition-all border border-slate-200 dark:border-slate-800 shadow-sm"
                                >
                                    Annuler
                                </button>
                                <button
                                    type="submit"
                                    disabled={!reason.trim() || isSubmitting}
                                    className="flex-1 py-4 bg-red-600 hover:bg-red-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-black uppercase text-xs tracking-widest rounded-2xl transition-all shadow-[0_8px_20px_rgba(220,38,38,0.25)] flex items-center justify-center gap-2 group"
                                >
                                    {isSubmitting ? (
                                        <Loader2 size={18} className="animate-spin" />
                                    ) : (
                                        <>
                                            <Send size={18} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                            Confirmer le rejet
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};
