import React, { useEffect, useState, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import apiService from '../services/api';
import { Loader2, Upload, CheckCircle2, AlertCircle, FileText, Save, LogOut, PenTool, Trash2, Eye, ShieldCheck, Zap, Building2, ShieldAlert, Activity, Camera, Play, Video, Clock } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { PartnerSignatureView } from '../components/partner/PartnerSignatureView';
import { AllaxLogo } from '../components/ui/AllaxLogo';

export const PartnerPage = () => {
    const { signOut } = useAuth();
    const { success, error: toastError } = useToast();
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [dossier, setDossier] = useState<{ 
        lead: any; 
        cdoName: string; 
        checklist: any[]; 
        isIdentityVerified?: boolean; 
        identityVerifiedAt?: string; 
        urssafData?: any;
        recordings?: any[];
    } | null>(null);
    const [signatureItem, setSignatureItem] = useState<any | null>(null);
    const [isIdentityVerified, setIsIdentityVerified] = useState(false);
    
    // URSSAF State
    const [urssafData, setUrssafData] = useState<any>(null);
    const [verifyingUrssaf, setVerifyingUrssaf] = useState(false);
    
    // Camera state
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Cleanup camera on unmount
    useEffect(() => {
        return () => {
            stopCamera();
        };
    }, []);

    useEffect(() => {
        if (isCameraActive && mediaStream && videoRef.current) {
            videoRef.current.srcObject = mediaStream;
            videoRef.current.play().catch(e => console.error("Video play error:", e));
        }
    }, [isCameraActive, mediaStream]);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
            setMediaStream(stream);
            setIsCameraActive(true);
        } catch (err) {
            console.error("Caméra non accessible :", err);
            toastError("Impossible d'accéder à la caméra. Vérifiez les permissions de votre navigateur.");
        }
    };

    const stopCamera = () => {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            setMediaStream(null);
        }
        setIsCameraActive(false);
    };

    const captureSelfie = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (video.videoWidth === 0 || video.videoHeight === 0) {
                toastError("Erreur : Flux vidéo non détecté.");
                return;
            }
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                // Ensure image is drawn matching CSS transform scaleX(-1) if needed, or just standard
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (blob) {
                        const file = new File([blob], 'selfie.jpg', { type: 'image/jpeg' });
                        const date = new Date().toLocaleString('fr-FR');
                        console.log(`[STORAGE DB] Selfie capturé et horodaté le ${date}, taille: ${(blob.size / 1024).toFixed(2)} KB`);
                        success(`Selfie sécurisé capturé et horodaté le ${date}. Analyse en cours...`);
                        
                        apiService.uploadPartnerSelfie(file).then((res) => {
                            setIsIdentityVerified(true);
                            stopCamera();
                            success("Selfie horodaté et stocké en toute sécurité.");
                            loadDossier();
                        }).catch((err) => {
                            toastError("Erreur lors de l'envoi du selfie.");
                        });
                    }
                }, 'image/jpeg', 0.9);
            }
        } else {
            toastError("Erreur : La caméra n'est pas prête.");
        }
    };

    // Form state
    const [formData, setFormData] = useState({
        contactName: '',
        company: '',
        phone: '',
        siret: '',
        urssafSecurityCode: '',
        address: ''
    });

    useEffect(() => {
        loadDossier();
    }, []);

    const loadDossier = async () => {
        try {
            const data = await apiService.getPartnerDossier();
            setDossier(data);
            setIsIdentityVerified(!!data.isIdentityVerified);
            setUrssafData(data.urssafData || null);
            setFormData({
                contactName: data.lead.contactName || '',
                company: data.lead.company || '',
                phone: data.lead.phone || '',
                siret: data.lead.siret || '',
                urssafSecurityCode: data.lead.urssafSecurityCode || '',
                address: data.lead.address || ''
            });
        } catch (error) {
            console.error('Error loading dossier', error);
            toastError("Impossible de charger votre dossier.");
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        try {
            console.log('Tentative de déconnexion...');
            const result = await signOut();
            console.log('Déconnexion réussie:', result);
            // Redirection manuelle vers la page de login
            window.location.href = '/#/signin';
        } catch (error) {
            console.error('Erreur lors de la déconnexion:', error);
            toastError("Erreur lors de la déconnexion");
            // Forcer la déconnexion en cas d'erreur
            window.location.href = '/#/signin';
        }
    };

    const handleUpdateInfo = async () => {
        setSubmitting(true);
        try {
            await apiService.updatePartnerInfo(formData);
            success("Informations mises à jour avec succès.");
        } catch (error) {
            console.error('Update error', error);
            toastError("Erreur lors de la mise à jour.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerifyUrssaf = async () => {
        if (!formData.urssafSecurityCode || formData.urssafSecurityCode.length < 5) {
            toastError("Veuillez saisir un code URSSAF valide (au moins 5 caractères).");
            return;
        }
        setVerifyingUrssaf(true);
        try {
            const data = await apiService.verifyUrssafCode(formData.urssafSecurityCode);
            setUrssafData(data);
            success("Code URSSAF vérifié avec succès. Données mises à jour.");
        } catch (error: any) {
            console.error('URSSAF verify error', error);
            const msg = error?.response?.data?.message || "Erreur lors de la vérification du code URSSAF.";
            toastError(msg);
        } finally {
            setVerifyingUrssaf(false);
        }
    };

    const handleFileUpload = async (itemCode: string, file: File) => {
        try {
            await apiService.uploadPartnerDocument(itemCode, file);
            success("Document envoyé avec succès.");
            loadDossier(); // Reload to see the checkmark
        } catch (error) {
            console.error('Upload error', error);
            toastError("Erreur lors de l'envoi du document.");
        }
    };

    const handleDeleteDocument = async (itemCode: string) => {
        if (!window.confirm("Êtes-vous sûr de vouloir supprimer ce document ?")) return;

        try {
            await apiService.deletePartnerDocument(itemCode);
            success("Document supprimé avec succès.");
            loadDossier();
        } catch (error) {
            console.error('Delete error', error);
            toastError("Erreur lors de la suppression du document.");
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
                <Loader2 className="animate-spin text-primary-600" size={48} />
            </div>
        );
    }

    if (!dossier) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
                <div className="text-center p-8 bg-white dark:bg-slate-800 rounded-2xl shadow-xl max-w-md">
                    <AlertCircle className="mx-auto text-rose-500 mb-4" size={48} />
                    <h1 className="text-sm font-bold mb-2">Dossier indisponible</h1>
                    <p className="text-slate-500 mb-6">Aucun dossier actif n'a été trouvé pour votre compte.</p>
                    <Button onClick={handleLogout} variant="outline">Se déconnecter</Button>
                </div>
            </div>
        );
    }

    const totalDocs = dossier.checklist.length;
    const completedDocs = dossier.checklist.filter(item => item.documentName || (item.requiresSignature && item.isSigned)).length;
    const missingDocs = dossier.checklist.filter(item => !(item.documentName || (item.requiresSignature && item.isSigned)));
    const allDocsUploaded = totalDocs > 0 && completedDocs === totalDocs;
    const isFullyComplete = allDocsUploaded && isIdentityVerified;

    return (
        <div className="min-h-screen bg-white font-sans text-slate-900 selection:bg-blue-600/10 transition-colors duration-300">
            <header className="bg-white border-b border-slate-200 sticky top-0 z-[50]">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <AllaxLogo variant="auto" className="scale-[0.85] origin-left" />
                        <div className="border-l border-slate-200 pl-4 h-8 flex flex-col justify-center">
                            <h1 className="text-[13px] font-black text-slate-900 uppercase tracking-widest leading-none">Espace Partenaire</h1>
                            <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mt-1">Votre Coffre-fort numérique</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="text-right hidden sm:block">
                            <p className="text-[11px] font-black text-slate-900 uppercase tracking-widest">{dossier.lead.company}</p>
                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">{dossier.lead.email}</p>
                        </div>
                        <div className="h-8 w-px bg-slate-200" />
                        <button 
                            onClick={handleLogout} 
                            className="flex items-center gap-2 text-slate-400 hover:text-red-600 transition-all group"
                            title="Se déconnecter"
                        >
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all">Quitter</span>
                            <LogOut size={18} />
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-6 py-10 space-y-12">
                {signatureItem ? (
                    <PartnerSignatureView
                        documentItem={signatureItem}
                        signerName={formData.contactName}
                        onSigned={() => {
                            setSignatureItem(null);
                            loadDossier();
                        }}
                        onCancel={() => setSignatureItem(null)}
                    />
                ) : (
                    <>
                        {/* Stepper Progression */}
                        <div className="grid grid-cols-4 gap-4 mb-12">
                            {[
                                { step: 1, label: 'Dossier initial', complete: true },
                                { step: 2, label: 'Documents & Signatures', complete: completedDocs > 0, active: !allDocsUploaded },
                                { step: 3, label: 'Vérification Identité', complete: isIdentityVerified, active: allDocsUploaded && !isIdentityVerified },
                                { step: 4, label: 'Validation Finale', complete: isFullyComplete, active: isFullyComplete }
                            ].map((s, i) => (
                                <div key={i} className="relative">
                                    <div className={cn(
                                        "h-1.5 rounded-full transition-all duration-700",
                                        s.complete ? "bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.3)]" : (s.active ? "bg-blue-200 animate-pulse" : "bg-slate-100")
                                    )} />
                                    <div className="mt-4 flex flex-col">
                                        <span className={cn(
                                            "text-[9px] font-black uppercase tracking-[0.2em] mb-1 transition-colors",
                                            s.complete || s.active ? "text-blue-600" : "text-slate-400"
                                        )}>
                                            Étape {s.step}
                                        </span>
                                        <span className={cn(
                                            "text-[11px] font-black uppercase tracking-tight",
                                            s.active ? "text-slate-900" : (s.complete ? "text-slate-600" : "text-slate-300")
                                        )}>
                                            {s.label}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Welcome Line (Ultra Professional) */}
                        <div className="mb-12">
                            <h2 className="text-4xl font-black text-slate-950 leading-tight tracking-tight uppercase">
                                Bonjour, <span className="text-blue-600">{dossier.lead.contactName.split(' ')[0]}</span>.
                            </h2>
                            <p className="text-slate-500 font-bold mt-2 text-sm max-w-2xl">
                                Bienvenue sur votre espace d'agréage sécurisé. Veuillez compléter les pièces justificatives ci-dessous pour finaliser votre dossier.
                            </p>
                        </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* Left Column: Personal Info (Smaller) */}
                    <div className="lg:col-span-4 space-y-8">
                        {/* Vérification d'Identité */}
                        <div className="bg-white rounded-3xl p-8 border border-slate-200 transition-all hover:border-blue-200 group">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-8 flex items-center gap-2">
                                <ShieldCheck size={14} className="text-blue-600" /> Sécurité
                            </h3>
                            <div className="space-y-6 text-center">
                                <div className={cn(
                                    "mx-auto w-24 h-24 rounded-3xl flex items-center justify-center transition-all duration-500",
                                    isIdentityVerified ? "bg-emerald-50 text-emerald-600 border border-emerald-100" : "bg-blue-50 text-blue-600 border border-blue-100"
                                )}>
                                    {isIdentityVerified ? <CheckCircle2 size={40} /> : <Camera size={40} />}
                                </div>
                                <div className="space-y-2">
                                    <p className="text-sm font-black text-slate-900 uppercase tracking-tight">
                                        {isIdentityVerified ? "Identité validée" : "Vérification d'Identité"}
                                    </p>
                                    <p className="text-[11px] text-slate-500 font-bold leading-relaxed">
                                        {isIdentityVerified 
                                            ? "Votre selfie a été validé avec succès."
                                            : "Veuillez prendre un selfie clair pour valider votre dossier contre la fraude."}
                                    </p>
                                </div>
                                
                                <div className="pt-4">
                                    {isIdentityVerified ? (
                                        <button 
                                            onClick={() => window.open('http://localhost:3001/api/partner/selfie', '_blank')}
                                            className="w-full flex items-center justify-center gap-3 text-[10px] font-black uppercase tracking-widest h-14 rounded-2xl transition-all bg-slate-900 text-white hover:bg-slate-800"
                                        >
                                            <Eye size={16} /> Voir ma photo
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={startCamera}
                                            className="w-full flex items-center justify-center gap-3 text-[10px] font-black uppercase tracking-widest h-14 rounded-2xl transition-all bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/20 active:scale-95"
                                        >
                                            <Camera size={16} /> Ouvrir la caméra
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Attestation URSSAF */}
                        <div className="bg-white rounded-3xl p-8 border border-slate-200">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-8 flex items-center gap-2">
                                <Activity size={14} className="text-blue-600" /> Données Publiques
                            </h3>
                            <div className="space-y-6">
                                <div>
                                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Code de Sécurité Vigilance URSSAF</label>
                                    <div className="flex gap-2">
                                        <input
                                            className="font-mono w-full text-xs font-black bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600 uppercase transition-all"
                                            value={formData.urssafSecurityCode}
                                            onChange={(e) => setFormData({ ...formData, urssafSecurityCode: e.target.value })}
                                            placeholder="XXXX-XXXX-XXXX"
                                        />
                                        <button
                                            onClick={handleVerifyUrssaf}
                                            disabled={verifyingUrssaf || !formData.urssafSecurityCode}
                                            className="shrink-0 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-100 disabled:text-slate-400 text-white h-[46px] px-6 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-lg shadow-blue-500/10"
                                        >
                                            {verifyingUrssaf ? <Loader2 className="animate-spin" size={16} /> : <Zap size={16} />}
                                        </button>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-bold mt-3 leading-relaxed">Le code permet la synchronisation automatique de votre attestation de vigilance.</p>
                                </div>

                                {urssafData && (
                                    <motion.div 
                                        initial={{ opacity: 0, scale: 0.95 }} 
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="p-5 rounded-2xl border border-blue-100 bg-blue-50/50 space-y-4"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20">
                                                <Building2 size={18} />
                                            </div>
                                            <div>
                                                <h4 className="text-[11px] font-black uppercase text-slate-900 tracking-tight">
                                                    {urssafData.companyName || 'Entité Validée'}
                                                </h4>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className={cn(
                                                        "text-[9px] font-black uppercase px-2 py-0.5 rounded-md",
                                                        urssafData.status === 'À JOUR' ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                                                    )}>
                                                        {urssafData.status}
                                                    </span>
                                                    <span className="text-[9px] font-bold text-slate-400">SIRET: {urssafData.siret}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </div>
                        </div>

                        {/* Mes Informations */}
                        <div className="bg-white rounded-3xl p-8 border border-slate-200">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-8 flex items-center gap-2">
                                <FileText size={14} /> Profil & Coordonnées
                            </h3>
                            <div className="space-y-5">
                                {[
                                    { label: 'Nom complet', value: formData.contactName, key: 'contactName' },
                                    { label: 'Société', value: formData.company, key: 'company' },
                                    { label: 'Téléphone', value: formData.phone, key: 'phone', type: 'tel' },
                                    { label: 'SIRET', value: formData.siret, key: 'siret' },
                                ].map((field) => (
                                    <div key={field.key}>
                                        <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">{field.label}</label>
                                        <input
                                            type={field.type || 'text'}
                                            className="w-full text-xs font-black bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-sans"
                                            value={field.value}
                                            onChange={(e) => setFormData({ ...formData, [field.key]: e.target.value })}
                                        />
                                    </div>
                                ))}
                                <div>
                                    <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Adresse</label>
                                    <textarea
                                        className="w-full text-xs font-black bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600 transition-all font-sans resize-none h-24"
                                        value={formData.address}
                                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                    />
                                </div>
                                <button
                                    className="w-full h-14 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all mt-4 flex items-center justify-center gap-3"
                                    onClick={handleUpdateInfo}
                                    disabled={submitting}
                                >
                                    {submitting ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                                    Confirmer les modifications
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Documents (Table Style) */}
                    <div className="lg:col-span-8">
                        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
                            <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
                                    <ShieldCheck size={14} className="text-blue-600" /> Dossier de Conformité
                                </h3>
                                <div className="text-[9px] font-black bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full uppercase tracking-widest">
                                    {completedDocs} / {totalDocs} Finalisés
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50/50">
                                            <th className="px-8 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Document / Intitulé</th>
                                            <th className="px-8 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 text-center">Statut</th>
                                            <th className="px-8 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {dossier.checklist.map((item) => {
                                            const isDone = item.documentName || (item.requiresSignature && item.isSigned);
                                            return (
                                                <tr key={item.id} className="group hover:bg-slate-50/30 transition-colors">
                                                    <td className="px-8 py-6">
                                                        <div className="flex items-center gap-4">
                                                            <div className={cn(
                                                                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-all",
                                                                isDone ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100 group-hover:bg-white"
                                                            )}>
                                                                {item.requiresSignature ? <PenTool size={18} /> : <FileText size={18} />}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <p className="text-[11px] font-black text-slate-900 uppercase tracking-tight truncate">{item.label}</p>
                                                                <p className="text-[9px] font-bold text-slate-400 mt-0.5 uppercase tracking-wide">
                                                                    {item.required ? 'Obligatoire' : 'Facultatif'} • {item.requiresSignature ? 'À signer' : 'À importer'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-6 text-center">
                                                        <span className={cn(
                                                            "px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest inline-block shrink-0",
                                                            isDone ? "bg-emerald-50 text-emerald-600 border border-emerald-100" : "bg-amber-50 text-amber-600 border border-amber-100"
                                                        )}>
                                                            {isDone ? 'Complet' : 'À traiter'}
                                                        </span>
                                                    </td>
                                                    <td className="px-8 py-6 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            {isDone && (
                                                                <button
                                                                    onClick={() => {
                                                                        const url = item.documentName
                                                                            ? `http://localhost:3001/api/partner/document/${item.code}/view-uploaded`
                                                                            : `http://localhost:3001/api/partner/document/${item.id}/view`;
                                                                        window.open(url, '_blank');
                                                                    }}
                                                                    className="h-12 w-12 flex items-center justify-center rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all border border-transparent hover:border-blue-100"
                                                                >
                                                                    <Eye size={16} />
                                                                </button>
                                                            )}
                                                            
                                                            {item.requiresSignature && !item.isSigned ? (
                                                                <button
                                                                    onClick={() => setSignatureItem({
                                                                        id: item.id,
                                                                        code: item.code,
                                                                        label: item.label,
                                                                        cdoName: dossier.cdoName,
                                                                        documentTemplatePath: item.documentTemplatePath
                                                                    })}
                                                                    className="h-12 px-6 bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-500/10 flex items-center gap-2"
                                                                >
                                                                    <PenTool size={14} /> Signer
                                                                </button>
                                                            ) : !item.requiresSignature && (
                                                                <>
                                                                    <input
                                                                        type="file"
                                                                        id={`file-${item.code}`}
                                                                        className="hidden"
                                                                        onChange={(e) => {
                                                                            const file = e.target.files?.[0];
                                                                            if (file) handleFileUpload(item.code, file);
                                                                        }}
                                                                        accept=".pdf,.jpg,.jpeg,.png"
                                                                    />
                                                                    <label
                                                                        htmlFor={`file-${item.code}`}
                                                                        className="cursor-pointer h-12 px-6 bg-slate-900 text-white hover:bg-slate-800 text-[9px] font-black uppercase tracking-widest rounded-xl flex items-center gap-2 shadow-lg transition-all active:scale-95"
                                                                    >
                                                                        <Upload size={14} /> {item.documentName ? 'Remplacer' : 'Importer'}
                                                                    </label>
                                                                </>
                                                            )}
                                                            
                                                            {item.documentName && (
                                                                <button
                                                                    onClick={() => handleDeleteDocument(item.code)}
                                                                    className="h-12 w-12 flex items-center justify-center rounded-xl text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all border border-transparent hover:border-red-100"
                                                                >
                                                                    <Trash2 size={16} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                {dossier.checklist.length === 0 && (
                                    <div className="p-20 text-center">
                                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Aucun document requis</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer Message */}
                        <div className="text-center">
                            <p className="text-xs text-slate-400 italic">
                                Une fois tous les documents importés, votre dossier sera automatiquement notifié à notre équipe pour validation.
                            </p>
                        </div>

                        {/* Vidéos de Formation & Entretiens */}
                        {dossier.recordings && dossier.recordings.length > 0 && (
                            <div className="bg-white rounded-3xl p-8 border border-slate-200 mt-8">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-8 flex items-center gap-2">
                                    <Video size={14} className="text-blue-600" /> Ressources & Sessions
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {dossier.recordings.map((rec, idx) => (
                                        <div key={idx} className="group p-5 rounded-2xl border border-slate-100 hover:border-blue-200 transition-all bg-slate-50/50 hover:bg-white">
                                            <div className="flex items-start gap-4">
                                                <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-300 shadow-sm">
                                                    <Play size={20} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <h4 className="text-[11px] font-black text-slate-900 uppercase mb-1 truncate leading-tight">
                                                        {rec.title || 'Session Vidéo'}
                                                    </h4>
                                                    <div className="flex items-center gap-3 text-[9px] text-slate-400 font-bold uppercase tracking-wide">
                                                        <span className="flex items-center gap-1"><Clock size={10} /> {new Date(rec.createdAt).toLocaleDateString('fr-FR')}</span>
                                                        <span>•</span>
                                                        <span>{rec.duration ? `${Math.round(rec.duration / 60)} min` : 'N/A'}</span>
                                                    </div>
                                                    <button 
                                                        className="text-[10px] font-black uppercase tracking-widest text-blue-600 mt-4 flex items-center gap-2 hover:gap-3 transition-all"
                                                        onClick={() => window.open(rec.recordingUrl, '_blank')}
                                                    >
                                                        Regarder <Play size={10} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* MODAL CAMERA FULL SCREEN */}
                {isCameraActive && (
                    <div className="fixed inset-0 z-[60] bg-white/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8 animate-fadeIn">
                        <div className="w-full max-w-5xl bg-white rounded-[2.5rem] border border-slate-200 shadow-2xl overflow-hidden flex flex-col md:flex-row h-[85vh] md:h-auto min-h-[500px]">
                            {/* Video Area */}
                            <div className="relative flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
                                <video 
                                    ref={videoRef} 
                                    autoPlay 
                                    playsInline 
                                    muted 
                                    className="w-full h-full object-cover transform -scale-x-100"
                                />
                                <canvas ref={canvasRef} className="hidden" />
                                
                                {/* Face guide overlay */}
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-50">
                                    <div className="w-[60%] h-[70%] md:w-[300px] md:h-[400px] border-4 border-dashed border-white/60 rounded-[10rem] shadow-[0_0_0_9999px_rgba(15,23,42,0.7)]" />
                                </div>

                                {/* Corner brackets */}
                                <div className="absolute top-10 left-10 w-12 h-12 border-t-4 border-l-4 border-blue-500 rounded-tl-2xl shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                                <div className="absolute top-10 right-10 w-12 h-12 border-t-4 border-r-4 border-blue-500 rounded-tr-2xl shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                                <div className="absolute bottom-10 left-10 w-12 h-12 border-b-4 border-l-4 border-blue-500 rounded-bl-2xl shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                                <div className="absolute bottom-10 right-10 w-12 h-12 border-b-4 border-r-4 border-blue-500 rounded-br-2xl shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                            </div>

                            {/* Controls Sidebar */}
                            <div className="w-full md:w-96 bg-white p-10 flex flex-col justify-between shrink-0 border-t md:border-t-0 md:border-l border-slate-100">
                                <div className="space-y-6">
                                    <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600">
                                        <Camera size={24} />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight leading-tight mb-3">Vérification<br/>d'Identité</h2>
                                        <p className="text-slate-500 font-bold text-xs leading-relaxed">
                                            Placez votre visage au centre du guide en pointillé. Assurez-vous d'être dans un endroit bien éclairé pour que l'analyse anti-fraude soit optimale.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-4 mt-12">
                                    <button 
                                        onClick={captureSelfie} 
                                        className="h-16 w-full bg-blue-600 hover:bg-blue-700 font-black uppercase tracking-widest text-[10px] text-white shadow-xl shadow-blue-500/20 gap-3 rounded-2xl flex items-center justify-center transition-all active:scale-95"
                                    >
                                        <Camera size={20} /> Capturer maintenant
                                    </button>
                                    <button 
                                        onClick={stopCamera} 
                                        className="h-16 w-full text-[10px] uppercase tracking-widest font-black rounded-2xl border border-slate-200 text-slate-400 hover:bg-slate-50 transition-all"
                                    >
                                        Annuler
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                    </>
                )}
            </main>
        </div>
    );
};
