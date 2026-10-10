import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2, FileText, AlertCircle, Download, ExternalLink, FileCode, FileSpreadsheet, Image as ImageIcon } from 'lucide-react';
import apiService from '../../services/api';
import { cn } from '../../lib/utils';

interface DocumentPreviewProps {
    isOpen: boolean;
    onClose: () => void;
    itemId: string;
    documentName: string;
    requiresSignature?: boolean;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
    isOpen,
    onClose,
    itemId,
    documentName,
    requiresSignature
}) => {
    const [loading, setLoading] = useState(true);
    const [url, setUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [mimeType, setMimeType] = useState<string>('');

    const isPdf = mimeType === 'pdf' || mimeType === 'application/pdf' || documentName.toLowerCase().endsWith('.pdf');
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'image/png', 'image/jpeg', 'image/webp'].includes(mimeType.toLowerCase());
    const isSpreadsheet = ['csv', 'xls', 'xlsx', 'spreadsheet'].includes(mimeType.toLowerCase());

    useEffect(() => {
        if (isOpen && itemId) {
            loadDocument();
        }
        return () => {
            if (url) URL.revokeObjectURL(url);
        };
    }, [isOpen, itemId]);

    const loadDocument = async () => {
        setLoading(true);
        setError(null);
        try {
            const blob = await apiService.getChecklistDocumentBlob(itemId);
            if (blob.size === 0) throw new Error('Document vide');

            const objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
            setMimeType(blob.type);

            // Determine type from blob or filename
            const isPdfType = blob.type === 'application/pdf' || documentName.toLowerCase().endsWith('.pdf');

            console.log('[DocumentPreview] Loaded blob:', { type: blob.type, size: blob.size, isPdf: isPdfType });

        } catch (err: any) {
            console.error('Error loading document:', err);
            const status = err.response?.status;
            const message = err.message || 'Erreur inconnue';
            setError(`Échec du chargement ${status ? `(Erreur ${status})` : ''}: ${message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleDownload = () => {
        if (!url) return;
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', documentName);
        document.body.appendChild(link);
        link.click();
        link.remove();
    };

    const handleOpenNewTab = () => {
        if (!url) return;
        window.open(url, '_blank');
    };

    if (!isOpen) return null;

    // const isPdf handled in state now


    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />

            {/* Content */}
            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-white dark:bg-slate-900 w-full max-w-6xl h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 z-10">
                    <div className="flex items-center gap-3">
                        <div className={cn(
                            "p-2 rounded-lg",
                            isPdf ? "bg-red-50 text-red-600 dark:bg-red-900/20" :
                                isImage ? "bg-green-50 text-green-600 dark:bg-green-900/20" :
                                    isSpreadsheet ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20" :
                                        "bg-blue-50 text-blue-600 dark:bg-blue-900/20"
                        )}>
                            {isPdf ? <FileText size={20} /> :
                                isImage ? <ImageIcon size={20} /> :
                                    isSpreadsheet ? <FileSpreadsheet size={20} /> :
                                        <FileText size={20} />}
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-900 dark:text-white truncate max-w-md">
                                {documentName}
                            </h3>
                            {requiresSignature && (
                                <span className="text-[10px] font-black uppercase text-orange-500 tracking-wider">
                                    Document à signer
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleDownload}
                            disabled={!url}
                            className={`p-2 rounded-lg transition-colors ${url ? 'text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20' : 'text-slate-300 cursor-not-allowed'
                                }`}
                            title="Télécharger"
                        >
                            <Download size={20} />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 bg-slate-100 dark:bg-slate-950 relative overflow-hidden flex items-center justify-center">
                    {loading ? (
                        <div className="flex flex-col items-center gap-3">
                            <Loader2 className="animate-spin text-blue-600" size={40} />
                            <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Chargement du document...</p>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center gap-4 text-center px-4">
                            <AlertCircle size={48} className="text-red-500 opacity-50" />
                            <div>
                                <h4 className="font-bold text-slate-900 dark:text-white mb-1">{error}</h4>
                                <p className="text-sm text-slate-500">Vérifiez votre connexion ou réessayez plus tard.</p>
                            </div>
                            <button
                                onClick={loadDocument}
                                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all"
                            >
                                Réessayer
                            </button>
                        </div>
                    ) : url ? (
                        isPdf ? (
                            <iframe
                                src={`${url}#toolbar=0`}
                                className="w-full h-full border-none"
                                title="Aperçu PDF"
                            />
                        ) : isImage ? (
                            <div className="w-full h-full overflow-auto p-4 flex items-center justify-center">
                                <img
                                    src={url}
                                    alt={documentName}
                                    className="max-w-full max-h-full object-contain shadow-lg"
                                />
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-4 text-center">
                                <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800">
                                    <FileSpreadsheet size={64} className="text-emerald-500 mx-auto mb-4" />
                                    <h4 className="font-black text-slate-900 dark:text-white uppercase italic">Aperçu non disponible</h4>
                                    <p className="text-sm text-slate-500 max-w-xs mx-auto mt-2">Ce type de fichier ({mimeType}) ne peut pas être visualisé directement dans le navigateur.</p>
                                    <button
                                        onClick={handleDownload}
                                        className="mt-6 px-8 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-xs tracking-widest rounded-2xl transition-all shadow-lg shadow-emerald-200 flex items-center gap-2 mx-auto"
                                    >
                                        <Download size={18} />
                                        Télécharger pour consulter
                                    </button>
                                </div>
                            </div>
                        )
                    ) : null}
                </div>

                {/* Footer / Instructions */}
                <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-4">
                        <span>Format detecté: <b className="uppercase">{mimeType}</b></span>
                        {requiresSignature && (
                            <span className="flex items-center gap-1 text-orange-500 font-bold">
                                <AlertCircle size={14} />
                                Vérifiez la présence et la validité de la signature
                            </span>
                        )}
                    </div>
                    <div className="flex gap-4">
                        <button
                            onClick={handleOpenNewTab}
                            disabled={!url}
                            className={`flex items-center gap-1 font-bold transition-colors ${url ? 'hover:text-blue-600 text-slate-500' : 'text-slate-300 cursor-not-allowed'
                                }`}
                        >
                            <ExternalLink size={14} />
                            Ouvrir dans un nouvel onglet
                        </button>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};
