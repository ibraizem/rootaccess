import React, { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { PenTool, RotateCcw, Check, AlertCircle, Loader2, ChevronLeft } from 'lucide-react';
import { apiService } from '@/services/api';
import { useToast } from '@/components/ui/Toast';

interface PartnerSignatureViewProps {
    documentItem: {
        id: string;
        code: string;
        label: string;
        cdoName?: string;
        documentTemplatePath?: string;
    };
    signerName: string;
    onSigned: () => void;
    onCancel: () => void;
}

export const PartnerSignatureView: React.FC<PartnerSignatureViewProps> = ({
    documentItem,
    signerName,
    onSigned,
    onCancel
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [localSignerName, setLocalSignerName] = useState(signerName);
    const [signatureMode, setSignatureMode] = useState<'draw' | 'type'>('type');
    const [selectedFont, setSelectedFont] = useState("'Dancing Script', cursive");
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasSignature, setHasSignature] = useState(false);
    const [isSigning, setIsSigning] = useState(false);
    const { success, error } = useToast();

    // Update local state if prop changes
    useEffect(() => {
        setLocalSignerName(signerName);
    }, [signerName]);

    const fonts = [
        { name: 'Élégante', value: "'Dancing Script', cursive" },
        { name: 'Classique', value: "'Great Vibes', cursive" },
        { name: 'Manuscrite', value: "'Alex Brush', cursive" },
        { name: 'Moderne', value: "'Satisfy', cursive" }
    ];

    // Initialize canvas on open and transition to draw mode
    useEffect(() => {
        if (signatureMode === 'draw' && canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext('2d');

            // Set internal dimensions to match display dimensions to prevent stretching
            const rect = canvas.getBoundingClientRect();
            canvas.width = rect.width;
            canvas.height = rect.height;

            if (ctx) {
                ctx.fillStyle = 'white';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.strokeStyle = '#1e293b';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            }
            setHasSignature(false);
        }
    }, [signatureMode]);

    const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();

        if ('touches' in e) {
            return {
                x: (e.touches[0].clientX - rect.left),
                y: (e.touches[0].clientY - rect.top)
            };
        }
        return {
            x: (e.clientX - rect.left),
            y: (e.clientY - rect.top)
        };
    };

    const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!ctx) return;

        const { x, y } = getCoordinates(e);
        ctx.beginPath();
        ctx.moveTo(x, y);
        setIsDrawing(true);
    };

    const draw = (e: React.MouseEvent | React.TouchEvent) => {
        if (!isDrawing) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!ctx) return;

        const { x, y } = getCoordinates(e);
        ctx.lineTo(x, y);
        ctx.stroke();
        setHasSignature(true);
    };

    const stopDrawing = () => setIsDrawing(false);

    const clearSignature = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!ctx || !canvas) return;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        setHasSignature(false);
    };

    const handleSign = async () => {
        if (signatureMode === 'draw' && !hasSignature) return;
        if (!documentItem) return;

        // Validation: name is required in 'type' mode, or effectively always valid if we default to prop
        if (signatureMode === 'type' && !localSignerName.trim()) {
            error("Veuillez saisir votre nom pour signer.");
            return;
        }

        setIsSigning(true);
        try {
            let signatureData = '';

            // USE localSignerName instead of signerName prop
            const nameToSign = localSignerName.trim() || signerName;

            if (signatureMode === 'draw') {
                const canvas = canvasRef.current;
                if (!canvas) return;
                signatureData = canvas.toDataURL('image/png');
            } else {
                // Generate signature image from text
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = 400;
                tempCanvas.height = 150;
                const tempCtx = tempCanvas.getContext('2d');
                if (tempCtx) {
                    tempCtx.fillStyle = 'white';
                    tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
                    tempCtx.font = `60px ${selectedFont.replace(/, cursive$/, '')}`;
                    tempCtx.fillStyle = '#1e293b';
                    tempCtx.textAlign = 'center';
                    tempCtx.textBaseline = 'middle';
                    tempCtx.fillText(nameToSign, tempCanvas.width / 2, tempCanvas.height / 2);
                    signatureData = tempCanvas.toDataURL('image/png');
                }
            }

            await apiService.signDocument(documentItem.id, {
                signatureData,
                signerName: nameToSign
            });

            success('Document signé avec succès !');
            onSigned();
            onCancel();
        } catch (err: any) {
            console.error('Signature error:', err);
            error(apiService.getErrorMessage(err) || 'Erreur lors de la signature');
        } finally {
            setIsSigning(false);
        }
    };

    if (!documentItem) return null;

    return (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-slate-900 overflow-y-auto w-full h-full flex flex-col">
            <div className="w-full max-w-[1600px] mx-auto px-4 md:px-6 py-2 md:py-4 flex-1 flex flex-col min-h-0">
                {/* Header */}
                <div className="flex items-center justify-between mb-2 md:mb-4 shrink-0">
                    <Button variant="ghost" size="sm" onClick={onCancel} className="text-slate-500 hover:text-slate-900 dark:hover:text-white -ml-3 font-bold h-8">
                        <ChevronLeft className="mr-1" size={16} /> Retour au dossier
                    </Button>
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-emerald-100 dark:bg-emerald-900/30 rounded-lg hidden sm:flex items-center justify-center text-emerald-600">
                            <PenTool size={16} />
                        </div>
                        <div className="text-right sm:text-left">
                            <h2 className="text-sm md:text-base font-black text-slate-900 dark:text-white leading-none">Signature Électronique</h2>
                            <p className="text-[9px] md:text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">Tiers de confiance réglementaire</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-950 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 md:p-8 flex-1 flex flex-col gap-12 relative overflow-y-auto min-h-0">
                    {/* Decorative Blurs */}
                    <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary-600/5 rounded-full -mr-32 -mt-32 blur-[100px] pointer-events-none" />
                    <div className="absolute top-[800px] left-0 w-[300px] h-[300px] bg-emerald-600/5 rounded-full -ml-32 blur-[80px] pointer-events-none" />

                    {/* PDF Viewer - Full width, tall */}
                    <div className="w-full flex flex-col gap-4 relative z-10 shrink-0">
                        <label className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-slate-400">
                            <Check size={16} className="text-emerald-500" /> Prenez connaissance du document ci-dessous
                        </label>
                        {documentItem.documentTemplatePath ? (
                            <div className="w-full h-[75vh] min-h-[700px] border-2 border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden bg-slate-50 dark:bg-slate-900 shadow-inner">
                                <iframe
                                    src={`http://localhost:3001/api/partner/document/${documentItem.id}/view`}
                                    className="w-full h-full"
                                    title="Document PDF"
                                />
                            </div>
                        ) : (
                            <div className="w-full h-[300px] border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl flex items-center justify-center bg-slate-50 dark:bg-slate-900/50">
                                <p className="text-slate-400 font-bold">Aucun document à afficher</p>
                            </div>
                        )}
                    </div>

                    {/* Signature Controls - Centered Below */}
                    <div className="w-full max-w-4xl mx-auto flex flex-col gap-8 relative z-10 shrink-0">
                        {/* Signature Selection Mode */}
                        <div className="space-y-6">
                            <label className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-slate-400">
                                <Check size={16} className="text-emerald-500" /> Apposez votre signature
                            </label>

                            <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
                                <button
                                    onClick={() => setSignatureMode('type')}
                                    className={`px-6 py-3 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                                        signatureMode === 'type' ? 'bg-white dark:bg-slate-700 text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                                    }`}
                                >
                                    Saisir au clavier
                                </button>
                                <button
                                    onClick={() => setSignatureMode('draw')}
                                    className={`px-6 py-3 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
                                        signatureMode === 'draw' ? 'bg-white dark:bg-slate-700 text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                                    }`}
                                >
                                    Dessiner à la souris
                                </button>
                            </div>

                            {signatureMode === 'type' ? (
                                <div className="space-y-6 animate-fadeIn">
                                    <div>
                                        <input
                                            type="text"
                                            value={localSignerName}
                                            onChange={(e) => setLocalSignerName(e.target.value)}
                                            placeholder="Tapez votre prénom et nom"
                                            className="w-full text-2xl font-black bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl px-6 py-5 outline-none focus:ring-4 focus:ring-primary-500/20 focus:border-primary-500 transition-all placeholder:font-medium placeholder:text-slate-300"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                        {fonts.map((f) => (
                                            <button
                                                key={f.value}
                                                onClick={() => setSelectedFont(f.value)}
                                                className={`p-5 rounded-2xl border-2 transition-all flex flex-col items-center gap-3 ${
                                                    selectedFont === f.value ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/20 shadow-md shadow-primary-500/10' : 'border-slate-100 dark:border-slate-800 hover:border-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                                }`}
                                            >
                                                <span style={{ fontFamily: f.value }} className="text-2xl whitespace-nowrap overflow-hidden text-ellipsis w-full text-center text-slate-800 dark:text-slate-100">
                                                    {localSignerName || 'Sign'}
                                                </span>
                                                <span className="text-[10px] font-black uppercase text-slate-400">{f.name}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className="h-[220px] border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-3xl bg-white dark:bg-slate-950 flex flex-col shadow-inner items-center justify-center relative overflow-hidden group">
                                        <span style={{ fontFamily: selectedFont }} className="text-7xl text-primary-600 drop-shadow-sm select-none break-all text-center px-8 z-10 transition-transform group-hover:scale-105">
                                            {localSignerName || 'Votre Signature'}
                                        </span>
                                        <div className="absolute bottom-8 left-0 right-0 mx-auto w-1/2 border-b-2 border-slate-100 dark:border-slate-800 rounded" />
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4 animate-fadeIn">
                                    <div className="relative border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden bg-white h-[350px] group shadow-inner">
                                        <canvas
                                            ref={canvasRef}
                                            style={{ height: '350px' }}
                                            className="w-full h-full cursor-crosshair touch-none"
                                            onMouseDown={startDrawing}
                                            onMouseMove={draw}
                                            onMouseUp={stopDrawing}
                                            onMouseLeave={stopDrawing}
                                            onTouchStart={startDrawing}
                                            onTouchMove={draw}
                                            onTouchEnd={stopDrawing}
                                        />
                                        {!hasSignature && (
                                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-slate-300 dark:text-slate-600 gap-4">
                                                <PenTool size={48} className="opacity-40" />
                                                <p className="text-xl font-bold">Signez dans ce cadre...</p>
                                            </div>
                                        )}
                                        <div className="absolute bottom-10 left-0 right-0 mx-auto w-1/2 border-b-2 border-slate-100 dark:border-slate-800" />
                                    </div>
                                    <div className="flex justify-end">
                                        <Button variant="ghost" onClick={clearSignature} disabled={!hasSignature} className="text-slate-400 hover:text-rose-500 font-bold">
                                            <RotateCcw size={18} className="mr-2" /> Effacer la zone
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer / Actions */}
                        <div className="mt-8 pt-8 border-t border-slate-100 dark:border-slate-800 shrink-0">
                            <div className="flex flex-col md:flex-row gap-6 justify-between items-center bg-slate-50 dark:bg-slate-900/50 p-6 rounded-3xl border border-slate-100 dark:border-slate-800">
                                {/* Signer Info Summary */}
                                <div className="flex flex-col sm:flex-row items-center gap-6 w-full md:w-auto">
                                    <div className="flex items-center gap-4">
                                        <div className="w-14 h-14 bg-slate-200 dark:bg-slate-700 rounded-full flex items-center justify-center text-slate-500 text-2xl font-black uppercase shrink-0">
                                            {signerName.charAt(0)}
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Certifié par</p>
                                            <p className="text-base font-bold text-slate-900 dark:text-white leading-tight">{signerName}</p>
                                        </div>
                                    </div>
                                    <div className="hidden sm:block w-px h-12 bg-slate-200 dark:bg-slate-700" />
                                    <div className="hidden sm:block">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Approuvé le</p>
                                        <p className="text-base font-bold text-slate-900 dark:text-white leading-tight">{new Date().toLocaleDateString('fr-FR')} à {new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'})}</p>
                                    </div>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
                                    <Button variant="outline" onClick={onCancel} className="h-14 px-8 font-bold rounded-xl" disabled={isSigning}>
                                        Annuler
                                    </Button>
                                    <Button
                                        onClick={handleSign}
                                        disabled={(signatureMode === 'draw' && !hasSignature) || isSigning}
                                        className="h-14 px-10 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-emerald-500/20 rounded-xl"
                                    >
                                        {isSigning ? <><Loader2 size={20} className="mr-2 animate-spin" /> Finalisation...</> : <><Check size={20} className="mr-2" /> Confirmer la signature</>}
                                    </Button>
                                </div>
                            </div>
                            <p className="text-center text-[10px] text-slate-400 font-medium mt-6 px-4">
                                En signant ce document, vous acceptez sa validité juridique pleine et entière, valant engagement contractuel sécurisé via le tiers de confiance ArtiLinK.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
