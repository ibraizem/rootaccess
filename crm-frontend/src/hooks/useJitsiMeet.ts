import { useEffect, useRef, useState, useCallback } from 'react';

declare global {
    interface Window {
        JitsiMeetExternalAPI: any;
    }
}

export interface JitsiParticipant {
    participantId: string;
    displayName: string;
    avatarUrl?: string;
}

export interface JitsiMeetConfig {
    roomName: string;
    jwt?: string;
    domain?: string;
    parentNode: HTMLElement;
    userInfo?: {
        displayName: string;
        email?: string;
        avatarUrl?: string;
    };
    configOverwrite?: Record<string, any>;
    interfaceConfigOverwrite?: Record<string, any>;
    onReady?: () => void;
    onParticipantJoined?: (participant: JitsiParticipant) => void;
    onParticipantLeft?: (participant: JitsiParticipant) => void;
    onVideoConferenceJoined?: (data: any) => void;
    onVideoConferenceLeft?: () => void;
    onAudioMuteStatusChanged?: (muted: boolean) => void;
    onVideoMuteStatusChanged?: (muted: boolean) => void;
    onRecordingStatusChanged?: (on: boolean) => void;
}

export interface JitsiMeetState {
    isReady: boolean;
    isAudioMuted: boolean;
    isVideoMuted: boolean;
    isRecording: boolean;
    participants: JitsiParticipant[];
    error: string | null;
}

export interface JitsiMeetActions {
    toggleAudio: () => void;
    toggleVideo: () => void;
    startRecording: () => void;
    stopRecording: () => void;
    hangup: () => void;
    getParticipantsCount: () => number;
}

const JITSI_SCRIPT_URL = 'https://localhost:8443/external_api.js';

export function useJitsiMeet(config: JitsiMeetConfig | null): JitsiMeetState & JitsiMeetActions {
    const apiRef = useRef<any>(null);
    const [state, setState] = useState<JitsiMeetState>({
        isReady: false,
        isAudioMuted: true,
        isVideoMuted: true,
        isRecording: false,
        participants: [],
        error: null,
    });

    // Load Jitsi External API script
    useEffect(() => {
        if (!config) return;

        const loadScript = () => {
            return new Promise<void>((resolve, reject) => {
                // Check if already loaded
                if (window.JitsiMeetExternalAPI) {
                    resolve();
                    return;
                }

                const script = document.createElement('script');
                script.src = JITSI_SCRIPT_URL;
                script.async = true;
                script.onload = () => resolve();
                script.onerror = (err) => reject(new Error('Failed to load Jitsi External API'));
                document.body.appendChild(script);
            });
        };

        loadScript()
            .then(() => {
                initializeJitsi();
            })
            .catch((err) => {
                setState((prev) => ({ ...prev, error: err.message }));
            });

        return () => {
            if (apiRef.current) {
                apiRef.current.dispose();
                apiRef.current = null;
            }
        };
    }, [config?.roomName, config?.jwt]);

    const initializeJitsi = useCallback(() => {
        if (!config || !config.parentNode || !window.JitsiMeetExternalAPI) return;

        try {
            const domain = config.domain || 'localhost:8443';

            const options = {
                roomName: config.roomName,
                jwt: config.jwt,
                parentNode: config.parentNode,
                width: '100%',
                height: '100%',
                userInfo: config.userInfo,
                configOverwrite: {
                    startWithAudioMuted: true,
                    startWithVideoMuted: true,
                    prejoinPageEnabled: false,
                    disableDeepLinking: true,
                    enableWelcomePage: false,
                    enableClosePage: false,
                    disableInviteFunctions: true,
                    hideConferenceSubject: true,
                    hideConferenceTimer: true,
                    disableProfile: true,
                    ...config.configOverwrite,
                },
                interfaceConfigOverwrite: {
                    SHOW_JITSI_WATERMARK: false,
                    SHOW_WATERMARK_FOR_GUESTS: false,
                    SHOW_BRAND_WATERMARK: false,
                    SHOW_POWERED_BY: false,
                    DEFAULT_BACKGROUND: '#000000',
                    DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
                    DISABLE_PRESENCE_STATUS: true,
                    DISABLE_RINGING: true,
                    FILM_STRIP_MAX_HEIGHT: 0,
                    HIDE_INVITE_MORE_HEADER: true,
                    MOBILE_APP_PROMO: false,
                    RECENT_LIST_ENABLED: false,
                    SETTINGS_SECTIONS: [],
                    SHOW_PROMOTIONAL_CLOSE_PAGE: false,
                    TOOLBAR_ALWAYS_VISIBLE: false,
                    TOOLBAR_BUTTONS: [], // Hide all toolbar - we use our own
                    VIDEO_LAYOUT_FIT: 'both',
                    ...config.interfaceConfigOverwrite,
                },
            };

            const api = new window.JitsiMeetExternalAPI(domain, options);
            apiRef.current = api;

            // Event listeners
            api.addListener('videoConferenceJoined', (data: any) => {
                setState((prev) => ({ ...prev, isReady: true }));
                config.onVideoConferenceJoined?.(data);
                config.onReady?.();
            });

            api.addListener('videoConferenceLeft', () => {
                setState((prev) => ({ ...prev, isReady: false }));
                config.onVideoConferenceLeft?.();
            });

            api.addListener('participantJoined', (participant: any) => {
                const p: JitsiParticipant = {
                    participantId: participant.id,
                    displayName: participant.displayName,
                };
                setState((prev) => ({
                    ...prev,
                    participants: [...prev.participants, p],
                }));
                config.onParticipantJoined?.(p);
            });

            api.addListener('participantLeft', (participant: any) => {
                setState((prev) => ({
                    ...prev,
                    participants: prev.participants.filter((p) => p.participantId !== participant.id),
                }));
                config.onParticipantLeft?.({ participantId: participant.id, displayName: '' });
            });

            api.addListener('audioMuteStatusChanged', ({ muted }: { muted: boolean }) => {
                setState((prev) => ({ ...prev, isAudioMuted: muted }));
                config.onAudioMuteStatusChanged?.(muted);
            });

            api.addListener('videoMuteStatusChanged', ({ muted }: { muted: boolean }) => {
                setState((prev) => ({ ...prev, isVideoMuted: muted }));
                config.onVideoMuteStatusChanged?.(muted);
            });

            api.addListener('recordingStatusChanged', ({ on }: { on: boolean }) => {
                setState((prev) => ({ ...prev, isRecording: on }));
                config.onRecordingStatusChanged?.(on);
            });
        } catch (err: any) {
            setState((prev) => ({ ...prev, error: err.message || 'Failed to initialize Jitsi' }));
        }
    }, [config]);

    // Actions
    const toggleAudio = useCallback(() => {
        apiRef.current?.executeCommand('toggleAudio');
    }, []);

    const toggleVideo = useCallback(() => {
        apiRef.current?.executeCommand('toggleVideo');
    }, []);

    const startRecording = useCallback(() => {
        apiRef.current?.executeCommand('startRecording', { mode: 'file' });
    }, []);

    const stopRecording = useCallback(() => {
        apiRef.current?.executeCommand('stopRecording', { mode: 'file' });
    }, []);

    const hangup = useCallback(() => {
        apiRef.current?.executeCommand('hangup');
    }, []);

    const getParticipantsCount = useCallback(() => {
        return apiRef.current?.getNumberOfParticipants() ?? 0;
    }, []);

    return {
        ...state,
        toggleAudio,
        toggleVideo,
        startRecording,
        stopRecording,
        hangup,
        getParticipantsCount,
    };
}

export default useJitsiMeet;
