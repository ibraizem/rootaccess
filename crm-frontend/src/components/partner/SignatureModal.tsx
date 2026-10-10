import React, { useRef, useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PenTool, RotateCcw, Check, AlertCircle, Loader2 } from 'lucide-react';
import { apiService } from '@/services/api';
import { useToast } from '@/components/ui/Toast';

interface SignatureModalProps {
    isOpen: boolean;
    onClose: () => void;
    documentItem: {
        id: string;
        code: string;
        label: string;
        cdoName?: string;
        documentTemplatePath?: string;
    } | null;
    signerName: string;
    onSigned: () => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
    isOpen,
    onClose,
    documentItem,
    signerName,
    onSigned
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
        if (isOpen && signatureMode === 'draw' && canvasRef.current) {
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
    }, [isOpen, signatureMode]);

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
            onClose();
        } catch (err: any) {
            console.error('Signature error:', err);
            error(apiService.getErrorMessage(err) || 'Erreur lors de la signature');
        } finally {
            setIsSigning(false);
        }
    };

    if (!documentItem) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Signature Électronique"
            maxWidth="max-w-4xl"
        >
            <div className="space-y-6 py-4">
                {/* PDF Viewer */}
                {documentItem.documentTemplatePath && (
                    <div className="space-y-2">
                        <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Document à signer
                        </label>
                        <div className="w-full h-[300px] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-900 shadow-inner">
                            <iframe
                                src={`http://localhost:3001/api/partner/document/${documentItem.id}/view`}
                                className="w-full h-full"
                                title="Document PDF"
                            />
                        </div>
                    </div>
                )}

                {/* Signature Selection Mode */}
                <div className="space-y-4">
                    <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
                        <button
                            onClick={() => setSignatureMode('type')}
                            className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${signatureMode === 'type' ? 'bg-white dark:bg-slate-700 text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                                }`}
                        >
                            Saisir le nom
                        </button>
                        <button
                            onClick={() => setSignatureMode('draw')}
                            className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${signatureMode === 'draw' ? 'bg-white dark:bg-slate-700 text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                                }`}
                        >
                            Dessiner
                        </button>
                    </div>

                    {signatureMode === 'type' ? (
                        <div className="space-y-6 animate-fadeIn">
                            <div>
                                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                                    Nom du signataire
                                </label>
                                <input
                                    type="text"
                                    value={localSignerName}
                                    onChange={(e) => setLocalSignerName(e.target.value)}
                                    placeholder="Votre nom complet"
                                    className="w-full text-lg font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-500 transition-all placeholder:font-normal"
                                />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {fonts.map((f) => (
                                    <button
                                        key={f.value}
                                        onClick={() => setSelectedFont(f.value)}
                                        className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${selectedFont === f.value ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/20' : 'border-slate-100 dark:border-slate-800 hover:border-slate-200'
                                            }`}
                                    >
                                        <span style={{ fontFamily: f.value }} className="text-xl whitespace-nowrap overflow-hidden text-ellipsis w-full text-center">
                                            {localSignerName || 'Votre Signature'}
                                        </span>
                                        <span className="text-[10px] font-black uppercase text-slate-400">{f.name}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="p-12 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-3xl bg-white dark:bg-slate-950 flex shadow-inner items-center justify-center">
                                <span style={{ fontFamily: selectedFont }} className="text-6xl text-primary-600 drop-shadow-sm select-none break-all text-center">
                                    {localSignerName || 'Votre Signature'}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4 animate-fadeIn">
                            <div className="relative border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white">
                                <canvas
                                    ref={canvasRef}
                                    style={{ height: '200px' }}
                                    className="w-full cursor-crosshair touch-none"
                                    onMouseDown={startDrawing}
                                    onMouseMove={draw}
                                    onMouseUp={stopDrawing}
                                    onMouseLeave={stopDrawing}
                                    onTouchStart={startDrawing}
                                    onTouchMove={draw}
                                    onTouchEnd={stopDrawing}
                                />
                                {!hasSignature && (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                        <p className="text-slate-300 dark:text-slate-600 text-sm font-medium">Signez ici...</p>
                                    </div>
                                )}
                            </div>
                            <div className="flex justify-end">
                                <Button variant="ghost" size="sm" onClick={clearSignature} disabled={!hasSignature} className="text-slate-400 hover:text-rose-500">
                                    <RotateCcw size={14} className="mr-1" /> Effacer
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Signer Info Summary */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Signataire Certifié</p>
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{signerName}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Date du jour</p>
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{new Date().toLocaleString('fr-FR')}</p>
                    </div>
                </div>

                <div className="flex gap-3 pt-6 border-t border-slate-100 dark:border-slate-800">
                    <Button variant="outline" onClick={onClose} className="flex-1 h-12 font-bold" disabled={isSigning}>Annuler</Button>
                    <Button
                        onClick={handleSign}
                        disabled={(signatureMode === 'draw' && !hasSignature) || isSigning}
                        className="flex-1 h-12 bg-primary-600 hover:bg-primary-700 text-white font-black uppercase tracking-widest text-xs shadow-lg shadow-primary-500/20"
                    >
                        {isSigning ? <><Loader2 size={16} className="mr-2 animate-spin" /> Signature...</> : <><Check size={16} className="mr-2" /> Valider la signature</>}
                    </Button>
                </div>
            </div>
        </Modal>
    );
};
