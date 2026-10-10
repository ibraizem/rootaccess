import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    LiveKitRoom,
    RoomAudioRenderer,
    useTracks,
    ParticipantTile,
    GridLayout,
    FocusLayout
} from '@livekit/components-react';
import '@livekit/components-styles';
import { Track } from 'livekit-client';
import { Shield, ArrowLeft, Loader2, Clock, Pin, PinOff, ArrowLeftRight, Maximize2, Minimize2 } from 'lucide-react';
import api from '@/services/api';
import { authService } from '@/services/auth';
import { CustomControlBar } from '@/components/video/CustomControlBar';
import { ChatSidebar } from '@/components/video/ChatSidebar';
import { ParticipantsSidebar } from '@/components/video/ParticipantsSidebar';
import { SettingsSidebar } from '@/components/video/SettingsSidebar';

import { KnockHandler } from '@/components/video/KnockHandler';
import { PreJoinLobby } from '@/components/video/PreJoinLobby';
import { cn } from '@/lib/utils';
import { differenceInSeconds, format } from 'date-fns';
import { MeetingSidebar } from '@/components/video/MeetingSidebar';
import { AllaxLogo } from '@/components/ui/AllaxLogo';

type Phase = 'loading' | 'lobby' | 'meeting' | 'error';

export const VideoMeeting: React.FC = () => {
    const { appointmentId } = useParams<{ appointmentId: string }>();
    const navigate = useNavigate();

    const [phase, setPhase] = useState<Phase>('loading');
    const [token, setToken] = useState<string>('');
    const [connectOptions, setConnectOptions] = useState<{ audio: boolean; video: boolean }>({ audio: true, video: true });
    const [appointment, setAppointment] = useState<any>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);

    const [isChatOpen, setIsChatOpen] = useState(false);
    const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isExpertOpen, setIsExpertOpen] = useState(false);

    // Settings State
    const [quality, setQuality] = useState<any>(1);
    const [mirrorVideo, setMirrorVideo] = useState(true);
    const [showStats, setShowStats] = useState(false);
    const [echoCancellation, setEchoCancellation] = useState(true);
    const [noiseSuppression, setNoiseSuppression] = useState(true);

    const [lead, setLead] = useState<any>(null);
    const [showControls, setShowControls] = useState(true);
    const [elapsedTime, setElapsedTime] = useState('00:00:00');
    const controlsTimeoutRef = useRef<NodeJS.Timeout>(null);

    // ── Chargement initial ─────────────────────────────────────────────────────
    useEffect(() => {
        if (!appointmentId) return;
        const isFlash = appointmentId.startsWith('flash-');
        const realId = isFlash ? appointmentId.replace('flash-', '') : appointmentId;

        const init = async () => {
            try {
                const [user] = await Promise.all([authService.getCurrentUser()]);
                setCurrentUser(user);

                let apptData: any = null;
                let tokenData: { token: string };

                if (isFlash) {
                    const flashMeets = await api.getFlashMeets();
                    apptData = flashMeets.find((f: any) => f.id === realId);
                    if (!apptData) { setPhase('error'); return; }
                    apptData = { ...apptData, agentId: apptData.organizerId };
                    tokenData = await api.getFlashMeetJoinToken(realId);
                } else {
                    const appts = await api.getAppointments();
                    apptData = appts.find((a: any) => a.id === realId);
                    if (!apptData) { setPhase('error'); return; }
                    tokenData = await api.getAppointmentJoinToken(realId);
                }

                setAppointment(apptData);
                setToken(tokenData.token);
                setPhase('lobby');

                if (isFlash) {
                    try {
                        const leadsRes = await api.getLeads();
                        const foundLead = leadsRes.data.find((l: any) => l.customFields?.flashMeetId === realId || l.id === apptData.leadId);
                        if (foundLead) setLead(foundLead);
                    } catch (e) { console.error(e); }
                } else if (apptData.leadId) {
                    try {
                        const leadData = await api.getLead(apptData.leadId);
                        setLead(leadData);
                    } catch (e) { console.error(e); }
                }
            } catch (err) {
                setPhase('error');
            }
        };
        init();
    }, [appointmentId]);

    // ── Timer ─────────────────────────────────────────────────────────────────
    useEffect(() => {
        if (phase !== 'meeting' || !appointment) return;
        const interval = setInterval(() => {
            const diff = differenceInSeconds(new Date(), new Date(appointment.startTime));
            if (diff > 0) {
                const h = Math.floor(diff / 3600);
                const m = Math.floor((diff % 3600) / 60);
                const s = diff % 60;
                setElapsedTime(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`);
            } else {
                setElapsedTime('00:00:00');
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [phase, appointment]);

    const handleUpdateLead = async (data: any) => {
        if (!lead?.id) return;
        try {
            await api.updateLead(lead.id, data);
            const updated = await api.getLead(lead.id);
            setLead(updated);
        } catch (error) { throw error; }
    };

    const handleMouseMove = useCallback(() => {
        setShowControls(true);
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = setTimeout(() => {
            if (!isChatOpen && !isParticipantsOpen && !isExpertOpen && !isSettingsOpen) setShowControls(false);
        }, 4000);
    }, [isChatOpen, isParticipantsOpen, isExpertOpen]);

    useEffect(() => {
        if (phase !== 'meeting') return;
        window.addEventListener('mousemove', handleMouseMove);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        };
    }, [phase, handleMouseMove]);

    if (phase === 'loading') return (
        <div className="fixed inset-0 z-[200] bg-white flex flex-col items-center justify-center gap-4">
            <Loader2 className="animate-spin text-blue-600 w-10 h-10" />
            <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest animate-pulse">Initialisation de la session...</p>
        </div>
    );

    if (phase === 'error') return (
        <div className="fixed inset-0 z-[200] bg-white flex items-center justify-center p-6 text-center">
            <div className="max-w-md p-10 bg-white rounded-3xl border border-slate-200 shadow-2xl">
                <Shield className="text-rose-500 w-14 h-14 mx-auto mb-4" />
                <h2 className="text-slate-900 font-bold text-xl">Session Introuvable</h2>
                <p className="text-slate-500 text-sm mt-2">Le lien de réunion est invalide ou a expiré.</p>
                <button onClick={() => navigate('/appointments')} className="mt-8 px-8 py-3 bg-blue-600 text-white rounded-xl font-bold shadow-lg shadow-blue-600/20 active:scale-95 transition-all">Retour au tableau de bord</button>
            </div>
        </div>
    );

    if (phase === 'lobby') return <PreJoinLobby appointment={appointment} currentUser={currentUser} onJoin={(opts) => { setConnectOptions(opts); setPhase('meeting'); }} onCancel={() => navigate('/appointments')} />;

    const isHost = currentUser?.id === appointment?.agentId;

    return (
        <div className="h-screen w-screen bg-slate-50 text-slate-900 flex flex-col overflow-hidden font-sans select-none" onMouseMove={handleMouseMove}>
            <LiveKitRoom
                key={phase}
                video={connectOptions.video}
                audio={connectOptions.audio}
                token={token}
                serverUrl={import.meta.env.VITE_LIVEKIT_URL || 'ws://localhost:7880'}
                connect={phase === 'meeting'}
                onDisconnected={() => navigate('/appointments')}
                className="flex-1 flex flex-col overflow-hidden"
            >
                {/* 1. TOP HEADER - Professionnel & Clair */}
                <header className={cn(
                    "h-12 shrink-0 px-4 flex items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur-md z-50 transition-all duration-500 shadow-sm",
                    !showControls && !isChatOpen && !isParticipantsOpen && !isExpertOpen ? "-translate-y-full opacity-0" : "translate-y-0 opacity-100"
                )}>
                    <div className="flex items-center gap-4">
                        <AllaxLogo variant="light" className="scale-[0.75] origin-left -ml-2" />
                        <div className="h-4 w-px bg-slate-200" />
                        <div className="flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.3)]" />
                            <h2 className="text-[10px] font-bold text-slate-700 uppercase tracking-widest italic truncate max-w-[200px]">
                                {appointment?.title || 'Réunion de travail'}
                            </h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-4">
                            <div className="text-right">
                                <p className="text-[10px] font-bold text-slate-900 tracking-wider uppercase leading-none mb-1">{format(new Date(), 'HH:mm')}</p>
                                <p className="text-[8px] text-slate-400 font-bold uppercase tracking-tight">{format(new Date(), 'dd MMM yyyy')}</p>
                            </div>
                            <div className="h-6 w-px bg-slate-200" />
                            <div className="flex flex-col items-end">
                                <p className="text-[8px] text-slate-400 font-bold uppercase tracking-tight mb-0.5">Session par</p>
                                <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest leading-none">{currentUser?.name || 'Utilisateur'}</p>
                            </div>
                        </div>
                    </div>
                </header>

                {/* 2. MAIN AREA */}
                <div className="flex-1 flex overflow-hidden relative bg-slate-100/50">
                    {/* LEFT DRAWER */}
                    {isParticipantsOpen && (
                        <aside className="w-72 bg-white border-r border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-left duration-300 shadow-xl z-40">
                            <ParticipantsSidebar isOpen={isParticipantsOpen} onClose={() => setIsParticipantsOpen(false)} hostIdentity={appointment?.agentId} />
                        </aside>
                    )}

                    {/* CENTRAL VIDEO ZONE */}
                    <main className="flex-1 relative p-2 flex flex-col min-w-0">
                        <div className="flex-1 w-full h-full rounded-2xl overflow-hidden border border-slate-200 bg-[#0f172a] shadow-inner relative">
                            <CustomVideoGrid mirror={mirrorVideo} showStats={showStats} />
                        </div>

                        {/* OVERLAYS */}
                        <KnockHandler isHost={isHost} onRejected={() => navigate('/appointments')} />

                        {/* FLOATING CONTROLS (Bottom) */}
                        <div className={cn(
                            "absolute bottom-8 left-1/2 -translate-x-1/2 z-[100] w-max max-w-[calc(100%-2rem)] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                            showControls || isChatOpen || isParticipantsOpen || isExpertOpen || isSettingsOpen ? "translate-y-0 opacity-100" : "translate-y-32 opacity-0"
                        )}>
                            <CustomControlBar
                                onLeave={() => navigate('/appointments')}
                                isChatOpen={isChatOpen}
                                onToggleChat={() => { setIsChatOpen(v => !v); setIsParticipantsOpen(false); setIsExpertOpen(false); setIsSettingsOpen(false); }}
                                isParticipantsOpen={isParticipantsOpen}
                                onToggleParticipants={() => { setIsParticipantsOpen(v => !v); setIsChatOpen(false); setIsExpertOpen(false); setIsSettingsOpen(false); }}
                                isExpertOpen={isExpertOpen}
                                onToggleExpert={() => { setIsExpertOpen(v => !v); setIsChatOpen(false); setIsParticipantsOpen(false); setIsSettingsOpen(false); }}
                                isSettingsOpen={isSettingsOpen}
                                onToggleSettings={() => { setIsSettingsOpen(v => !v); setIsChatOpen(false); setIsParticipantsOpen(false); setIsExpertOpen(false); }}
                                isCompact={isChatOpen || isParticipantsOpen || isExpertOpen || isSettingsOpen}
                            />
                        </div>
                    </main>

                    {/* RIGHT DRAWER */}
                    {(isChatOpen || isExpertOpen || isSettingsOpen) && (
                        <aside className="w-80 lg:w-[400px] bg-white border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-300 shadow-xl z-40">
                            {isChatOpen && <ChatSidebar isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />}
                            {isExpertOpen && <MeetingSidebar isOpen={isExpertOpen} onClose={() => setIsExpertOpen(false)} lead={lead} onUpdateLead={handleUpdateLead} />}
                            {isSettingsOpen && (
                                <SettingsSidebar
                                    isOpen={isSettingsOpen}
                                    onClose={() => setIsSettingsOpen(false)}
                                    settings={{ quality, mirrorVideo, showStats, echoCancellation, noiseSuppression }}
                                    onSettingsChange={(key, val) => {
                                        if (key === 'quality') setQuality(val);
                                        if (key === 'mirrorVideo') setMirrorVideo(val);
                                        if (key === 'showStats') setShowStats(val);
                                        if (key === 'echoCancellation') setEchoCancellation(val);
                                        if (key === 'noiseSuppression') setNoiseSuppression(val);
                                    }}
                                />
                            )}
                        </aside>
                    )}

                    <style>{`
                        .mirror-local video {
                            transform: scaleX(-1);
                        }
                    `}</style>
                </div>

                <RoomAudioRenderer />
            </LiveKitRoom>
        </div>
    );
};

function CustomVideoGrid({ mirror, showStats }: { mirror: boolean; showStats: boolean }) {
    const tracks = useTracks(
        [
            { source: Track.Source.Camera, withPlaceholder: true },
            { source: Track.Source.ScreenShare, withPlaceholder: false },
        ]
    );

    return (
        <div className="w-full h-full p-2 relative bg-[#0f172a]">
            <GridLayout tracks={tracks} className="w-full h-full gap-2">
                <ParticipantTile
                    className={cn(
                        "rounded-2xl overflow-hidden border border-white/5 bg-slate-900 shadow-xl",
                        mirror && "mirror-local-check"
                    )}
                />
            </GridLayout>
            {showStats && (
                <div className="absolute bottom-4 right-4 bg-white/10 backdrop-blur-xl p-3 rounded-2xl border border-white/10 text-[9px] font-bold uppercase tracking-widest text-white/50 z-50">
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <div className="w-1 h-1 rounded-full bg-blue-500 animate-pulse" />
                            <span>Transmission Stable</span>
                        </div>
                        <p className="text-white/80">Flux actifs : {tracks.length}</p>
                    </div>
                </div>
            )}
            <style>{`
                .mirror-local-check[data-lk-local="true"] video {
                    transform: scaleX(-1);
                }
            `}</style>
        </div>
    );
}

export default VideoMeeting;
