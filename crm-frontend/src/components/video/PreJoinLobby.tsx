import React, { useEffect, useRef, useState } from 'react';
import {
    Mic, MicOff, Video, VideoOff, Users, Copy, Check,
    Calendar, ArrowLeft, Shield, ChevronDown
} from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { AllaxLogo } from '../ui/AllaxLogo';

interface PreJoinLobbyProps {
    appointment: any;
    currentUser: any;
    onJoin: (options: { audio: boolean; video: boolean }) => void;
    onCancel: () => void;
}

export const PreJoinLobby: React.FC<PreJoinLobbyProps> = ({
    appointment,
    currentUser,
    onJoin,
    onCancel,
}) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [micEnabled, setMicEnabled] = useState(true);
    const [cameraEnabled, setCameraEnabled] = useState(true);
    const [copied, setCopied] = useState(false);
    const [cameraError, setCameraError] = useState(false);
    const [deviceLabel, setDeviceLabel] = useState('');

    // Démarrer la prévisualisation locale
    useEffect(() => {
        let active = true;
        const startPreview = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                if (!active) { stream.getTracks().forEach(t => t.stop()); return; }
                streamRef.current = stream;
                if (videoRef.current) videoRef.current.srcObject = stream;
                const videoTrack = stream.getVideoTracks()[0];
                if (videoTrack) setDeviceLabel(videoTrack.label);
            } catch {
                setCameraError(true);
            }
        };
        startPreview();
        return () => {
            active = false;
            streamRef.current?.getTracks().forEach(t => t.stop());
        };
    }, []);

    useEffect(() => {
        const updateTracks = async () => {
            if (cameraEnabled) {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: micEnabled });
                    streamRef.current?.getTracks().forEach(t => t.stop());
                    streamRef.current = stream;
                    if (videoRef.current) videoRef.current.srcObject = stream;
                } catch (e) {
                    setCameraError(true);
                }
            } else {
                streamRef.current?.getVideoTracks().forEach(t => { t.enabled = false; t.stop(); });
            }
        };
        updateTracks();
    }, [cameraEnabled]);

    useEffect(() => {
        streamRef.current?.getAudioTracks().forEach(t => { t.enabled = micEnabled; });
    }, [micEnabled]);

    const handleCopyLink = async () => {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
    };

    const dateStr = appointment?.startTime
        ? format(new Date(appointment.startTime), "EEEE d MMMM 'à' HH:mm", { locale: fr })
        : '';

    const isHost = currentUser?.id === appointment?.agentId;

    const expectedParticipants = [
        appointment?.agent
            ? { name: appointment.agent.name || appointment.agent.email, role: 'Hôte', id: appointment.agentId }
            : null,
        appointment?.lead
            ? { name: appointment.lead.contactName || appointment.lead.company, role: 'Invité', id: appointment.leadId }
            : null,
    ].filter(Boolean) as { name: string; role: string; id: string }[];

    return (
        <div className="fixed inset-0 z-[200] bg-white flex flex-col overflow-hidden font-sans text-slate-900">
            {/* Top bar */}
            <div className="relative z-30 flex items-center justify-between px-10 py-0 border-b border-slate-200 bg-white/80 backdrop-blur-md">
                <div className="flex items-center gap-6">
                    <div className="hidden md:flex items-center gap-3">
                        <AllaxLogo variant="auto" className="scale-[0.85] origin-left" />
                        <div className="border-l border-slate-200 pl-4 h-8 flex flex-col justify-center">
                            <h1 className="text-[13px] font-black text-slate-900 uppercase tracking-widest leading-none">SALLE D'ATTENTE</h1>
                            <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mt-1">PRÉPARATION</p>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-6">
                    <div className="relative group flex items-center gap-3 bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 cursor-help">
                        <Shield size={14} className="text-blue-600" />
                        <span className="text-slate-500 text-[10px] font-black uppercase tracking-widest">Contrôle d'identité actif</span>

                        {/* Legend / Tooltip */}
                        <div className="absolute top-full left-0 mt-3 w-64 p-4 bg-white border border-slate-200 shadow-2xl rounded-2xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 pointer-events-none z-50">
                            <div className="flex items-center gap-2 mb-2">
                                <Shield size={12} className="text-blue-600" />
                                <p className="text-[9px] text-blue-600 font-black uppercase tracking-[0.2em]">Protocole Sécurisé</p>
                            </div>
                            <p className="text-[10px] text-slate-500 leading-relaxed font-bold uppercase tracking-wide">
                                Vérification d'identité en temps réel pour garantir l'intégrité et la confidentialité de l'entretien.
                            </p>
                        </div>
                    </div>
                    <div className="w-px h-8 bg-slate-200" />
                    <button
                        onClick={onCancel}
                        className="flex items-center gap-2 text-slate-400 hover:text-red-600 transition-all text-[10px] font-black uppercase tracking-widest group"
                    >
                        Quitter
                        <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                    </button>
                </div>
            </div>

            {/* Main content */}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-8 lg:p-12 overflow-hidden bg-slate-50/50">
                <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-[1.2fr_440px] gap-16 items-center pt-2 pb-2">

                    {/* Left — Prévisualisation caméra */}
                    <div className="flex flex-col gap-10">
                        {/* Video preview - Ultra Clean Design */}
                        <div className="relative aspect-video bg-white rounded-[3rem] overflow-hidden border border-slate-200 shadow-2xl shadow-slate-200/40 group transition-all duration-500">
                            {cameraEnabled && !cameraError ? (
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    muted
                                    playsInline
                                    className="w-full h-full object-cover transition-all duration-700"
                                    style={{ transform: 'scaleX(-1)' }}
                                />
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-6 bg-slate-50">
                                    <div className="w-28 h-28 rounded-[2rem] bg-white border border-slate-200 flex items-center justify-center shadow-sm">
                                        <span className="text-5xl font-black text-slate-200">
                                            {(currentUser?.name || 'U').charAt(0).toUpperCase()}
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">{cameraError ? 'Caméra non disponible' : 'Flux vidéo suspendu'}</span>
                                </div>
                            )}

                            {/* Nom utilisateur en badge ArtiLinK Style */}
                            <div className="absolute bottom-6 left-6 flex items-center gap-3">
                                <div className="px-4 py-2.5 bg-white/90 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl flex items-center gap-3">
                                    <span className="text-[11px] font-black text-slate-900 tracking-tight uppercase leading-none">{currentUser?.name || 'Inconnu'}</span>
                                    {isHost && (
                                        <span className="text-[8px] bg-blue-600 text-white font-black px-2 py-0.5 rounded-lg uppercase tracking-widest leading-none">Hôte</span>
                                    )}
                                </div>
                            </div>

                            {/* Flux vidéo */}
                        </div>

                        {/* Contrôles prévisualisation - Modern Design */}
                        <div className="flex justify-center gap-6">
                            <ControlBtn
                                active={micEnabled}
                                onClick={() => setMicEnabled(v => !v)}
                                icon={micEnabled ? <Mic size={24} /> : <MicOff size={24} />}
                                label={micEnabled ? 'Micro Actif' : 'Micro Muet'}
                            />
                            <ControlBtn
                                active={cameraEnabled}
                                onClick={() => setCameraEnabled(v => !v)}
                                icon={cameraEnabled ? <Video size={24} /> : <VideoOff size={24} />}
                                label={cameraEnabled ? 'Vidéo On' : 'Vidéo Off'}
                            />
                        </div>
                    </div>

                    {/* Right — Infos réunion + actions */}
                    <div className="flex flex-col h-full gap-8 bg-white p-10 rounded-[2.5rem] border border-slate-200 shadow-2xl shadow-slate-200/30">
                        {/* Titre + date */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className="w-1.5 h-8 bg-blue-600 rounded-full" />
                                <h1 className="text-xl font-black text-slate-950 leading-tight tracking-tight uppercase">
                                    Configuration <br /><span className="text-blue-600">de l'entretien</span>
                                </h1>
                            </div>

                            <div className="p-5 bg-slate-50 border border-slate-100 rounded-2xl">
                                <p className="text-[9px] text-slate-400 font-black uppercase tracking-[0.2em] mb-2">Dossier / Objet</p>
                                <p className="text-[13px] font-black text-slate-900 mb-4 leading-relaxed uppercase">{appointment?.title || 'Analyse de conformité partenaire'}</p>
                                {dateStr && (
                                    <div className="flex items-center gap-3 text-blue-600 text-[10px] font-black uppercase tracking-widest bg-white w-fit px-3 py-1.5 rounded-lg border border-blue-100 shadow-sm">
                                        <Calendar size={14} />
                                        {dateStr}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Participants attendus Premium */}
                        <div className="space-y-4 flex-1">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em]">Participants</p>
                                <Users size={14} className="text-slate-300" />
                            </div>
                            <div className="space-y-4 pt-2">
                                {expectedParticipants.map((p, i) => (
                                    <div key={i} className="flex items-center gap-4 group">
                                        <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-blue-600 text-sm font-black shrink-0 transition-all group-hover:bg-blue-600 group-hover:text-white group-hover:shadow-lg group-hover:shadow-blue-200">
                                            {p.name.charAt(0).toUpperCase()}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-slate-900 text-[11px] font-black uppercase tracking-tight truncate">{p.name}</p>
                                            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">{p.role}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Boutons d'action Final */}
                        <div className="flex flex-col gap-4 pt-6 border-t border-slate-100">
                            <button
                                onClick={() => {
                                    streamRef.current?.getTracks().forEach(t => t.stop());
                                    onJoin({ audio: micEnabled, video: cameraEnabled });
                                }}
                                className="w-full h-10 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-black text-[11px] uppercase tracking-[0.2em] transition-all shadow-xl shadow-blue-500/20 active:scale-95 flex items-center justify-center gap-3"
                            >
                                Rejoindre la session
                            </button>
                            <div className="text-center px-4">
                                <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                                    En vous connectant, vous acceptez le protocole de sécurité et de confidentialité Allax CRM
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ControlBtn: React.FC<{ active: boolean; onClick: () => void; icon: React.ReactNode; label: string }> = ({
    active, onClick, icon, label
}) => (
    <button
        onClick={onClick}
        className={cn(
            "flex items-center gap-4 px-5 py-3 rounded-2xl transition-all duration-300 border group min-w-[200px]",
            active
                ? "bg-blue-600 text-white border-blue-700 shadow-xl shadow-blue-500/30 hover:bg-blue-700 hover:shadow-2xl"
                : "bg-red-50 text-red-600 border-red-100 hover:bg-red-100 shadow-sm shadow-red-100"
        )}
    >
        <div className={cn(
            "w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-500",
            active
                ? "bg-white text-blue-600"
                : "bg-white text-red-600"
        )}>
            {icon}
        </div>
        <div className="flex flex-col items-start translate-y-[-1px]">
            <span className={cn(
                "text-[9px] font-black uppercase tracking-[0.2em] leading-none mb-1.5",
                active ? "text-blue-100" : "text-red-400"
            )}>{active ? 'Activé' : 'Désactivé'}</span>
            <span className="text-[10px] font-black uppercase tracking-widest leading-none">{label.split(' ')[0]}</span>
        </div>
    </button>
);
