import { useState, useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import apiService from '../services/api';

export interface ChatRoom {
    id: string;
    name: string;
    leadId?: string | null;
    workspaceId: string;
    createdAt: string;
    lead?: { id: string; contactName: string; company: string } | null;
    participants?: { id: string; name: string | null; image: string | null }[];
    messages?: ChatMessage[];
}

export interface ChatMessage {
    id: string;
    content: string;
    roomId: string;
    senderId: string;
    createdAt: string;
    sender: { id: string; name: string | null; image: string | null };
}

const SOCKET_URL = globalThis.location?.origin || 'http://localhost:3002';

export const useInternalChat = () => {
    const socketRef = useRef<Socket | null>(null);
    const [rooms, setRooms] = useState<ChatRoom[]>([]);
    const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
    const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
    const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
    const [isConnected, setIsConnected] = useState(false);
    const [typingUsers, setTypingUsers] = useState<Record<string, { userId: string; userName: string }[]>>({});
    const activeRoomIdRef = useRef<string | null>(null);

    // Sync ref for use inside socket callbacks
    useEffect(() => {
        activeRoomIdRef.current = activeRoomId;
    }, [activeRoomId]);

    // Connect on mount
    useEffect(() => {
        const socket = io(SOCKET_URL + '/chat', {
            withCredentials: true,
            transports: ['websocket', 'polling'],
        });

        socketRef.current = socket;

        socket.on('connect', () => {
            setIsConnected(true);
        });

        socket.on('disconnect', () => {
            setIsConnected(false);
        });

        socket.on('message-received', (message: ChatMessage) => {
            setMessages(prev => ({
                ...prev,
                [message.roomId]: [...(prev[message.roomId] ?? []), message],
            }));
            // Incrémenter unread si la room n'est pas active
            if (activeRoomIdRef.current !== message.roomId) {
                setUnreadCounts(prev => ({
                    ...prev,
                    [message.roomId]: (prev[message.roomId] ?? 0) + 1,
                }));
            }
        });

        socket.on('user-typing', (data: { userId: string; userName: string; isTyping: boolean; roomId: string }) => {
            setTypingUsers(prev => {
                const current = prev[data.roomId] ?? [];
                if (data.isTyping) {
                    const exists = current.some(u => u.userId === data.userId);
                    return exists ? prev : { ...prev, [data.roomId]: [...current, { userId: data.userId, userName: data.userName }] };
                } else {
                    return { ...prev, [data.roomId]: current.filter(u => u.userId !== data.userId) };
                }
            });
        });

        return () => {
            if (socket.connected) {
                socket.disconnect();
            } else {
                socket.close();
            }
        };
    }, []);

    const fetchRooms = useCallback(async () => {
        try {
            const data = await apiService.getChatRooms();
            setRooms(data);
        } catch (err) {
            console.error('fetchRooms error:', err);
        }
    }, []);

    const fetchHistory = useCallback(async (roomId: string) => {
        try {
            const data = await apiService.getChatMessages(roomId);
            setMessages(prev => ({ ...prev, [roomId]: data }));
        } catch (err) {
            console.error('fetchHistory error:', err);
        }
    }, []);

    const joinRoom = useCallback((roomId: string) => {
        socketRef.current?.emit('join-room', roomId);
    }, []);

    const selectRoom = useCallback(async (roomId: string) => {
        setActiveRoomId(roomId);
        setUnreadCounts(prev => ({ ...prev, [roomId]: 0 }));
        joinRoom(roomId);
        if (!messages[roomId]) {
            await fetchHistory(roomId);
        }
    }, [joinRoom, fetchHistory, messages]);

    const sendMessage = useCallback((roomId: string, content: string) => {
        if (!content.trim()) return;
        socketRef.current?.emit('send-message', { roomId, content });
    }, []);

    const sendTyping = useCallback((roomId: string, isTyping: boolean) => {
        socketRef.current?.emit('typing', { roomId, isTyping });
    }, []);

    const createRoom = useCallback(async (data: { name: string; leadId?: string }) => {
        const room = await apiService.createChatRoom(data);
        setRooms(prev => [room, ...prev]);
        return room;
    }, []);

    const archiveRoom = useCallback(async (roomId: string) => {
        try {
            const room = rooms.find(r => r.id === roomId);
            await apiService.archiveChatRoom(roomId);

            // Créer une notification dans le centre de notifications
            await apiService.createNotification({
                title: 'Conversation archivée',
                message: `La conversation "${room?.name || 'Inconnue'}" a été archivée avec succès.`,
                type: 'success'
            });

            setRooms(prev => prev.filter(r => r.id !== roomId));
            if (activeRoomId === roomId) setActiveRoomId(null);
        } catch (err) {
            console.error('archiveRoom error:', err);
        }
    }, [activeRoomId, rooms]);

    const renameRoom = useCallback(async (roomId: string, name: string) => {
        try {
            const updatedRoom = await apiService.updateChatRoom(roomId, { name });
            setRooms(prev => prev.map(r => r.id === roomId ? { ...r, name: updatedRoom.name } : r));
            return updatedRoom;
        } catch (err) {
            console.error('renameRoom error:', err);
        }
    }, []);

    const addParticipant = useCallback(async (roomId: string, userId: string) => {
        try {
            const updatedRoom = await apiService.addChatParticipant(roomId, userId);
            setRooms(prev => prev.map(r => r.id === roomId ? { ...r, participants: updatedRoom.participants } : r));
            return updatedRoom;
        } catch (err) {
            console.error('addParticipant error:', err);
        }
    }, []);

    const removeParticipant = useCallback(async (roomId: string, userId: string) => {
        try {
            const updatedRoom = await apiService.removeChatParticipant(roomId, userId);
            setRooms(prev => prev.map(r => r.id === roomId ? { ...r, participants: updatedRoom.participants } : r));
            return updatedRoom;
        } catch (err) {
            console.error('removeParticipant error:', err);
        }
    }, []);

    const totalUnread: number = Object.values(unreadCounts).reduce((a: number, b: number) => a + b, 0);

    return {
        rooms,
        activeRoomId,
        messages,
        unreadCounts,
        totalUnread,
        isConnected,
        typingUsers,
        fetchRooms,
        selectRoom,
        sendMessage,
        sendTyping,
        createRoom,
        joinRoom,
        archiveRoom,
        renameRoom,
        addParticipant,
        removeParticipant,
    };
};
