import React, { useEffect, useState } from 'react';
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import { UserCheck, UserX, User, Loader2 } from 'lucide-react';

type MsgType = 'KNOCK' | 'ADMIT' | 'REJECT';

interface KnockMsg {
    type: MsgType;
    identity: string;
    name: string;
}

interface KnockRequest {
    identity: string;
    name: string;
}

interface KnockHandlerProps {
    isHost: boolean;
    onRejected?: () => void;
}

/**
 * Gère la salle d'attente style Google Meet via LiveKit DataTrack.
 * - Non-hôte : affiche un écran "En attente d'admission" et envoie un KNOCK.
 * - Hôte : affiche des notifications Admettre / Refuser.
 */
export const KnockHandler: React.FC<KnockHandlerProps> = ({ isHost, onRejected }) => {
    const room = useRoomContext();
    const [knockRequests, setKnockRequests] = useState<KnockRequest[]>([]);
    const [isWaiting, setIsWaiting] = useState(!isHost);

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const publish = (msg: KnockMsg) => {
        room.localParticipant.publishData(encoder.encode(JSON.stringify(msg)), { reliable: true });
    };

    // Non-hôte : envoyer le KNOCK dès connexion
    useEffect(() => {
        if (isHost) return;
        const timeout = setTimeout(() => {
            publish({
                type: 'KNOCK',
                identity: room.localParticipant.identity,
                name: room.localParticipant.name || room.localParticipant.identity,
            });
        }, 800); // petite attente pour être sûr d'être connecté
        return () => clearTimeout(timeout);
    }, [isHost]);

    // Écouter les messages DataTrack
    useEffect(() => {
        const handleData = (payload: Uint8Array) => {
            try {
                const msg: KnockMsg = JSON.parse(decoder.decode(payload));

                if (msg.type === 'KNOCK' && isHost) {
                    setKnockRequests(prev =>
                        prev.find(r => r.identity === msg.identity)
                            ? prev
                            : [...prev, { identity: msg.identity, name: msg.name }]
                    );
                }

                if (msg.type === 'ADMIT' && !isHost && msg.identity === room.localParticipant.identity) {
                    setIsWaiting(false);
                }

                if (msg.type === 'REJECT' && !isHost && msg.identity === room.localParticipant.identity) {
                    onRejected?.();
                    room.disconnect();
                }
            } catch { /* ignore */ }
        };

        room.on(RoomEvent.DataReceived, handleData);
        return () => { room.off(RoomEvent.DataReceived, handleData); };
    }, [isHost, room]);

    const admit = (identity: string, name: string) => {
        publish({ type: 'ADMIT', identity, name });
        setKnockRequests(prev => prev.filter(r => r.identity !== identity));
    };

    const reject = (identity: string, name: string) => {
        publish({ type: 'REJECT', identity, name });
        setKnockRequests(prev => prev.filter(r => r.identity !== identity));
    };

    // ── Écran d'attente (non-hôte) ────────────────────────────────────────────
    if (!isHost && isWaiting) {
        return (
            <div className="absolute inset-0 z-30 bg-black/75 backdrop-blur-md flex items-center justify-center">
                <div className="bg-[#0d0d14] rounded-3xl border border-white/[0.07] p-10 max-w-sm w-full text-center shadow-2xl animate-fadeInScale">
                    <div className="w-16 h-16 rounded-full bg-blue-500/15 border border-blue-500/20 flex items-center justify-center mx-auto mb-5">
                        <User size={30} className="text-blue-400" />
                    </div>
                    <h2 className="text-white text-sm font-bold mb-2">
                        En attente d'admission
                    </h2>
                    <p className="text-slate-400 text-sm leading-relaxed">
                        L'hôte va vous admettre dans la réunion dans quelques instants.
                    </p>
                    <div className="flex justify-center items-center gap-1.5 mt-6">
                        <Loader2 size={16} className="text-blue-400 animate-spin" />
                        <span className="text-blue-400/70 text-xs font-medium">En attente…</span>
                    </div>
                </div>
            </div>
        );
    }

    // ── Notifications de demande (hôte) ───────────────────────────────────────
    if (isHost && knockRequests.length > 0) {
        return (
            <div className="absolute top-24 right-5 z-50 flex flex-col gap-3 max-w-[280px] w-full pointer-events-auto">
                {knockRequests.map(req => (
                    <div
                        key={req.identity}
                        className="bg-[#0d0d14] border border-white/[0.08] rounded-2xl p-4 shadow-2xl shadow-black/60 animate-slideIn"
                    >
                        <div className="flex items-center gap-3 mb-3.5">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-pink-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                                {req.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-white text-sm font-semibold truncate">{req.name}</p>
                                <p className="text-slate-500 text-xs">souhaite rejoindre</p>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => reject(req.identity, req.name)}
                                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-red-500/12 hover:bg-red-500/20 text-red-400 text-sm font-medium transition-colors border border-red-500/15"
                            >
                                <UserX size={14} />
                                Refuser
                            </button>
                            <button
                                onClick={() => admit(req.identity, req.name)}
                                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-green-500/12 hover:bg-green-500/20 text-green-400 text-sm font-medium transition-colors border border-green-500/15"
                            >
                                <UserCheck size={14} />
                                Admettre
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    return null;
};
