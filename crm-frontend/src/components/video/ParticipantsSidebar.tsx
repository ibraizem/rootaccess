import React, { useState } from 'react';
import { useParticipants } from '@livekit/components-react';
import { Mic, MicOff, Video, VideoOff, Copy, Check, X, Crown, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ParticipantsSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    hostIdentity?: string;
}

export const ParticipantsSidebar: React.FC<ParticipantsSidebarProps> = ({
    isOpen,
    onClose,
    hostIdentity,
}) => {
    const participants = useParticipants();
    const [copied, setCopied] = useState(false);

    const handleCopyLink = async () => {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
    };

    if (!isOpen) return null;

    return (
        <div className="relative h-full flex flex-col z-40 bg-white border-l border-slate-200 shadow-xl overflow-hidden">
            {/* Header Pro & Clair */}
            <div className="flex items-center justify-between px-4 h-12 border-b border-slate-100 bg-slate-50/50 shrink-0">
                <div className="flex items-center gap-2.5">
                    <Users size={14} className="text-slate-400" />
                    <h3 className="text-slate-800 font-bold text-[11px] uppercase tracking-widest italic">
                        Participants
                    </h3>
                    <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                        {participants.length}
                    </span>
                </div>
                <button
                    onClick={onClose}
                    className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-lg hover:bg-slate-200/50"
                >
                    <X size={16} />
                </button>
            </div>

            {/* Liste */}
            <div className="flex-1 overflow-y-auto p-2 bg-white">
                {participants.length === 0 ? (
                    <div className="text-center text-slate-400 text-xs mt-10 font-medium">
                        Aucun participant connecté
                    </div>
                ) : (
                    <div className="space-y-1">
                        {participants.map(participant => {
                            const isHost = participant.identity === hostIdentity;
                            const initials = (participant.name || participant.identity || '?')
                                .charAt(0).toUpperCase();

                            return (
                                <div
                                    key={participant.identity}
                                    className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors group border border-transparent hover:border-slate-100"
                                >
                                    {/* Avatar */}
                                    <div className={cn(
                                        "w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0",
                                        isHost
                                            ? "bg-blue-600 shadow-sm shadow-blue-500/10"
                                            : "bg-slate-200 text-slate-600"
                                    )}>
                                        {initials}
                                    </div>

                                    {/* Nom */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-slate-900 text-sm font-bold truncate">
                                                {participant.name || participant.identity}
                                            </span>
                                            {participant.isLocal && (
                                                <span className="text-[9px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-100 font-bold">
                                                    Vous
                                                </span>
                                            )}
                                        </div>
                                        {isHost && (
                                            <div className="flex items-center gap-1 mt-0.5">
                                                <Crown size={10} className="text-amber-500" />
                                                <span className="text-[10px] text-amber-600 font-bold">Hôte</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Statut devices */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {participant.isMicrophoneEnabled
                                            ? <Mic size={13} className="text-slate-400" />
                                            : <MicOff size={13} className="text-rose-500" />
                                        }
                                        {participant.isCameraEnabled
                                            ? <Video size={13} className="text-slate-400" />
                                            : <VideoOff size={13} className="text-rose-500" />
                                        }
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Footer — Invite */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/30">
                <p className="text-slate-400 text-[10px] mb-2 font-bold uppercase tracking-wider">Inviter au meeting</p>
                <button
                    onClick={handleCopyLink}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold transition-all border border-slate-200 shadow-sm"
                >
                    {copied
                        ? <><Check size={14} className="text-green-600" /><span className="text-green-600">Lien copié !</span></>
                        : <><Copy size={14} className="text-slate-400" />Copier le lien d'invitation</>
                    }
                </button>
            </div>
        </div>
    );
};
