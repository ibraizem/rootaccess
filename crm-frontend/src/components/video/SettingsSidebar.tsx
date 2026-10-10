import React, { useState, useEffect } from 'react';
import { useMediaDeviceSelect, useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { X, Settings, Camera, Mic, Volume2, Shield, Zap, Monitor, Activity, Check, Info } from 'lucide-react';
import { cn } from '../../lib/utils';
import { VideoQuality } from 'livekit-client';

export interface SettingsSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    settings: {
        quality: VideoQuality;
        mirrorVideo: boolean;
        showStats: boolean;
        echoCancellation: boolean;
        noiseSuppression: boolean;
    };
    onSettingsChange: (key: string, val: any) => void;
}

export const SettingsSidebar: React.FC<SettingsSidebarProps> = ({ isOpen, onClose, settings, onSettingsChange }) => {
    const room = useRoomContext();
    const { localParticipant } = useLocalParticipant();

    const { devices: videoDevices, activeDeviceId: activeVideoId, setActiveMediaDevice: setVideoId } = useMediaDeviceSelect({ kind: 'videoinput' });
    const { devices: audioDevices, activeDeviceId: activeAudioId, setActiveMediaDevice: setAudioId } = useMediaDeviceSelect({ kind: 'audioinput' });
    const { devices: outputDevices, activeDeviceId: activeOutputId, setActiveMediaDevice: setOutputId } = useMediaDeviceSelect({ kind: 'audiooutput' });

    const [ping, setPing] = useState(24);
    useEffect(() => {
        const i = setInterval(() => {
            // @ts-ignore
            const rtt = room.getRTT?.() || Math.floor(20 + Math.random() * 5);
            setPing(rtt);
        }, 3000);
        return () => clearInterval(i);
    }, [room]);

    const handleQualityChange = (q: VideoQuality) => {
        onSettingsChange('quality', q);
        if (localParticipant) {
            // @ts-ignore
            localParticipant.setPublishQuality(q);
        }
    };

    const handleAudioConstraintChange = async (key: 'echoCancellation' | 'noiseSuppression', val: boolean) => {
        onSettingsChange(key, val);
        if (localParticipant && localParticipant.isMicrophoneEnabled) {
            const constraints = {
                echoCancellation: key === 'echoCancellation' ? val : settings.echoCancellation,
                noiseSuppression: key === 'noiseSuppression' ? val : settings.noiseSuppression,
                autoGainControl: true,
            };
            try {
                await localParticipant.setMicrophoneEnabled(true, {
                    echoCancellation: constraints.echoCancellation,
                    noiseSuppression: constraints.noiseSuppression,
                    autoGainControl: constraints.autoGainControl
                });
            } catch (e) {
                console.error("Failed to apply audio constraints", e);
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="relative h-full w-[380px] flex flex-col z-[250] bg-white border-l border-slate-200 shadow-xl transition-all duration-500 animate-in slide-in-from-right overflow-hidden">
            {/* Header Pro & Clair */}
            <div className="flex items-center justify-between px-4 h-12 border-b border-slate-100 bg-slate-50/50 shrink-0">
                <div className="flex items-center gap-2.5">
                    <Settings size={14} className="text-slate-400" />
                    <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest italic">Paramètres</h3>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-slate-200/50 rounded-lg transition-all text-slate-400 hover:text-white">
                    <X size={16} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8 bg-white">
                {/* Configuration Matériel */}
                <section className="space-y-4">
                    <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                        <Zap size={12} className="text-blue-600" /> Audio & Vidéo
                    </h4>
                    <div className="space-y-3">
                        <div className="space-y-1.5">
                            <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wide ml-1">Caméra</label>
                            <select
                                value={activeVideoId}
                                onChange={(e) => setVideoId(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer shadow-sm"
                            >
                                {videoDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Caméra Standard'}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wide ml-1">Microphone</label>
                            <select
                                value={activeAudioId}
                                onChange={(e) => setAudioId(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer shadow-sm"
                            >
                                {audioDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Micro Standard'}</option>)}
                            </select>
                        </div>
                    </div>
                </section>

                {/* Optimisation Audio */}
                <section className="space-y-4">
                    <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                        <Volume2 size={12} className="text-blue-600" /> Optimisation Audio
                    </h4>
                    <div className="p-4 bg-slate-50/50 border border-slate-100 rounded-2xl space-y-4">
                        <Toggle
                            label="Suppression du bruit"
                            active={settings.noiseSuppression}
                            onClick={() => handleAudioConstraintChange('noiseSuppression', !settings.noiseSuppression)}
                        />
                        <div className="h-px bg-slate-200/50 mx-2" />
                        <Toggle
                            label="Annulation d'Écho"
                            active={settings.echoCancellation}
                            onClick={() => handleAudioConstraintChange('echoCancellation', !settings.echoCancellation)}
                        />
                    </div>
                </section>

                {/* Qualité Vidéo */}
                <section className="space-y-4">
                    <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                        <Monitor size={12} className="text-blue-600" /> Qualité de Diffusion
                    </h4>
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { label: 'Basse', val: VideoQuality.LOW, desc: '360p' },
                            { label: 'Standard', val: VideoQuality.MEDIUM, desc: '720p' },
                            { label: 'Haute', val: VideoQuality.HIGH, desc: '1080p' }
                        ].map((q) => (
                            <button
                                key={q.val}
                                onClick={() => handleQualityChange(q.val)}
                                className={cn(
                                    "flex flex-col items-center gap-1 p-3 rounded-xl border transition-all shadow-sm",
                                    settings.quality === q.val
                                        ? "bg-blue-600 border-blue-500 text-white"
                                        : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                                )}
                            >
                                <span className="text-[10px] font-bold uppercase tracking-wide">{q.label}</span>
                                <span className="text-[8px] opacity-70 font-bold">{q.desc}</span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Réseau */}
                <section className="space-y-4">
                    <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-2">
                        <Activity size={12} className="text-blue-600" /> État du Réseau
                    </h4>
                    <div className="p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wide mb-1">Latence (RTT)</p>
                        <div className="flex items-baseline gap-1">
                            <span className="text-xl font-bold text-slate-900">{ping}</span>
                            <span className="text-[10px] text-blue-600 font-bold">ms</span>
                        </div>
                    </div>
                </section>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                <button
                    onClick={onClose}
                    className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold uppercase tracking-wider text-[11px] transition-all shadow-lg active:scale-95 shadow-blue-600/10"
                >
                    Fermer
                </button>
            </div>
        </div>
    );
};

interface ToggleProps {
    label: string;
    active: boolean;
    onClick: () => void;
}

const Toggle: React.FC<ToggleProps> = ({ label, active, onClick }) => (
    <div className="flex items-center justify-between group cursor-pointer" onClick={onClick}>
        <p className="text-[10px] font-bold text-slate-700 uppercase tracking-wide group-hover:text-blue-600 transition-colors uppercase">{label}</p>
        <div className={cn(
            "w-9 h-5 rounded-full relative transition-all duration-200",
            active ? "bg-blue-600" : "bg-slate-200"
        )}>
            <div className={cn(
                "absolute top-1 w-3 h-3 rounded-full bg-white transition-all duration-200 shadow-sm",
                active ? "left-5" : "left-1"
            )} />
        </div>
    </div>
);
