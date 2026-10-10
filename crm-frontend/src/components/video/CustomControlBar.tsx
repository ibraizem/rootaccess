import React from 'react';
import { useLocalParticipant, useRoomContext, useParticipants } from '@livekit/components-react';
import { Mic, MicOff, Video, VideoOff, MonitorUp, MessageSquare, Users, Brain, Hand, Settings, X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface CustomControlBarProps {
    onToggleChat: () => void;
    isChatOpen: boolean;
    onToggleParticipants: () => void;
    isParticipantsOpen: boolean;
    onToggleExpert: () => void;
    isExpertOpen: boolean;
    onToggleSettings: () => void;
    isSettingsOpen: boolean;
    isCompact?: boolean;
    onLeave?: () => void;
    className?: string;
}

export const CustomControlBar: React.FC<CustomControlBarProps> = ({
    onToggleChat,
    isChatOpen,
    onToggleParticipants,
    isParticipantsOpen,
    onToggleExpert,
    isExpertOpen,
    onToggleSettings,
    isSettingsOpen,
    isCompact,
    onLeave,
    className
}) => {
    const room = useRoomContext();
    const { localParticipant } = useLocalParticipant();
    const participants = useParticipants();

    const [isMuted, setIsMuted] = React.useState(false);
    const [isVideoOff, setIsVideoOff] = React.useState(false);
    const [isScreenSharing, setIsScreenSharing] = React.useState(false);
    const [isHandRaised, setIsHandRaised] = React.useState(false);

    const [micNotif, setMicNotif] = React.useState<{ msg: string; enabled: boolean } | null>(null);
    const micNotifTimeout = React.useRef<NodeJS.Timeout | null>(null);

    React.useEffect(() => {
        return () => { if (micNotifTimeout.current) clearTimeout(micNotifTimeout.current); };
    }, []);

    React.useEffect(() => {
        if (localParticipant) {
            setIsMuted(!localParticipant.isMicrophoneEnabled);
            setIsVideoOff(!localParticipant.isCameraEnabled);
            setIsScreenSharing(localParticipant.isScreenShareEnabled);
        }
    }, [
        localParticipant,
        localParticipant?.isMicrophoneEnabled,
        localParticipant?.isCameraEnabled,
        localParticipant?.isScreenShareEnabled,
    ]);

    const showMicNotif = (enabled: boolean) => {
        if (micNotifTimeout.current) clearTimeout(micNotifTimeout.current);
        setMicNotif({ msg: enabled ? 'Micro activé' : 'Micro désactivé', enabled });
        micNotifTimeout.current = setTimeout(() => setMicNotif(null), 2500);
    };

    const toggleMic = async () => {
        if (!localParticipant) return;
        const current = localParticipant.isMicrophoneEnabled;
        await localParticipant.setMicrophoneEnabled(!current);
        setIsMuted(current);
        showMicNotif(!current);
    };

    const toggleCam = async () => {
        if (!localParticipant) return;
        const nextState = !localParticipant.isCameraEnabled;
        try {
            await localParticipant.setCameraEnabled(nextState);
            setIsVideoOff(!nextState);
        } catch (e) {
            console.error("Failed to toggle camera", e);
        }
    };

    const toggleScreenShare = async () => {
        if (!localParticipant) return;
        const nextState = !localParticipant.isScreenShareEnabled;
        try {
            await localParticipant.setScreenShareEnabled(nextState);
            setIsScreenSharing(nextState);
        } catch (e) {
            console.error("Failed to toggle screen share", e);
        }
    };

    return (
        <>
            {/* Notification Micro */}
            {micNotif && (
                <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[300] flex items-center gap-3 px-5 py-2.5 bg-white border border-slate-200 text-slate-900 rounded-2xl shadow-2xl shadow-black/10 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center",
                        micNotif.enabled ? "bg-green-50 text-green-600" : "bg-rose-50 text-rose-600"
                    )}>
                        {micNotif.enabled ? <Mic size={14} /> : <MicOff size={14} />}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-widest">{micNotif.msg}</span>
                </div>
            )}

            <div className={cn(
                "flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl transition-all duration-500",
                className
            )}>
                <Btn
                    onClick={toggleMic}
                    danger={isMuted}
                    tooltip={isMuted ? 'Activer le micro' : 'Couper le micro'}
                    isCompact={isCompact}
                    label="Micro"
                >
                    {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
                </Btn>

                <Btn
                    onClick={toggleCam}
                    danger={isVideoOff}
                    tooltip={isVideoOff ? 'Activer la caméra' : 'Couper la caméra'}
                    isCompact={isCompact}
                    label="Caméra"
                >
                    {isVideoOff ? <VideoOff size={18} /> : <Video size={18} />}
                </Btn>

                <Btn
                    onClick={toggleScreenShare}
                    accent={isScreenSharing}
                    tooltip={isScreenSharing ? "Arrêter le partage" : "Partager l'écran"}
                    isCompact={isCompact}
                    label="Partage"
                >
                    <MonitorUp size={18} />
                </Btn>

                <Btn
                    onClick={onToggleExpert}
                    accent={isExpertOpen}
                    tooltip="Smart Note"
                    isSpecial
                    label="Smart Note"
                    hasBadge
                    isCompact={isCompact}
                >
                    <Brain size={18} />
                </Btn>

                <Btn
                    onClick={() => setIsHandRaised(!isHandRaised)}
                    accent={isHandRaised}
                    tooltip="Lever la main"
                    isCompact={isCompact}
                    label="Main"
                >
                    <Hand size={18} />
                </Btn>

                <Btn
                    onClick={onToggleChat}
                    accent={isChatOpen}
                    tooltip="Discussion"
                    isCompact={isCompact}
                    label="Chat"
                >
                    <MessageSquare size={18} />
                </Btn>

                <Btn
                    onClick={onToggleParticipants}
                    accent={isParticipantsOpen}
                    tooltip="Participants"
                    badge={participants.length > 1 ? participants.length : undefined}
                    isCompact={isCompact}
                    label="Equipe"
                >
                    <Users size={18} />
                </Btn>

                <Btn
                    onClick={onToggleSettings}
                    accent={isSettingsOpen}
                    tooltip="Paramètres"
                    isCompact={isCompact}
                    label="Réglages"
                >
                    <Settings size={18} />
                </Btn>

                <div className="w-px h-8 bg-slate-200 mx-1" />

                <button
                    onClick={() => {
                        room.disconnect();
                        onLeave?.();
                    }}
                    className={cn(
                        "rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold uppercase tracking-widest text-[9px] transition-all duration-300 shadow-lg shadow-rose-600/10 active:scale-95",
                        isCompact ? "w-10 h-10 flex items-center justify-center p-0" : "px-5 py-2.5"
                    )}
                >
                    {isCompact ? <X size={18} /> : "Quitter"}
                </button>
            </div>
        </>
    );
};

interface BtnProps {
    onClick: () => void;
    children: React.ReactNode;
    danger?: boolean;
    accent?: boolean;
    isSpecial?: boolean;
    tooltip: string;
    badge?: number;
    hasBadge?: boolean;
    label: string;
    isCompact?: boolean;
}

const Btn: React.FC<BtnProps> = ({ onClick, children, danger, accent, isSpecial, tooltip, badge, hasBadge, label, isCompact }) => (
    <button
        onClick={onClick}
        title={tooltip}
        className={cn(
            "group relative flex items-center justify-center transition-all duration-300 border shadow-sm rounded-xl h-10",
            isCompact ? "w-10 p-0" : "px-4 gap-2",
            danger
                ? "bg-rose-600 text-white border-rose-500"
                : accent
                    ? "bg-blue-600 text-white border-blue-500"
                    : isSpecial
                        ? "bg-blue-50 text-blue-600 border-blue-100"
                        : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
        )}
    >
        <div className="relative flex items-center justify-center shrink-0">
            {children}
            {badge !== undefined && (
                <span className="absolute -top-2 -right-2 min-w-[14px] h-[14px] bg-blue-600 text-white text-[7px] font-bold rounded-full flex items-center justify-center px-1 border border-white shadow-sm">
                    {badge > 9 ? '9+' : badge}
                </span>
            )}
            {hasBadge && (
                <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full flex items-center justify-center border-2 border-slate-50 animate-pulse">
                    <div className="w-0.5 h-0.5 bg-white rounded-full" />
                </div>
            )}
        </div>
        {!isCompact && (
            <span className={cn(
                "text-[9px] font-bold uppercase tracking-widest transition-all whitespace-nowrap hidden lg:inline-block",
                (danger || accent) ? "text-white" : "text-slate-500 group-hover:text-slate-900"
            )}>
                {label}
            </span>
        )}
    </button>
);
