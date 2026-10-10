import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, X, Send, Plus, Wifi, WifiOff, ChevronLeft, Users, Archive, Settings, UserPlus, UserMinus, Edit2, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useInternalChat, ChatRoom, ChatMessage } from '../../hooks/useInternalChat';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../ui/Toast';
import { ConfirmModal } from '../ui/ConfirmModal';
import apiService from '@/services/api';

// Génère une couleur d'avatar à partir d'une chaîne (Design System : nuances de bleu)
const avatarColor = (str: string) => {
    const colors = ['bg-blue-400', 'bg-blue-500', 'bg-blue-600', 'bg-blue-700', 'bg-blue-800'];
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
};

const initials = (name: string) =>
    name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const formatTime = (date: string) =>
    new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const ChatBubble: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
    const { user } = useAuth();
    const { success, error: toastError } = useToast();
    const {
        rooms, activeRoomId, messages, unreadCounts, totalUnread,
        isConnected, typingUsers, fetchRooms, selectRoom, sendMessage, sendTyping, createRoom, archiveRoom,
        renameRoom, addParticipant, removeParticipant
    } = useInternalChat();
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [availableUsers, setAvailableUsers] = useState<any[]>([]);
    const [editingRoomName, setEditingRoomName] = useState(false);
    const [tempRoomName, setTempRoomName] = useState('');

    const [inputValue, setInputValue] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [newRoomName, setNewRoomName] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

    useEffect(() => {
        if (isOpen) fetchRooms();
    }, [isOpen, fetchRooms]);

    // Auto-scroll to bottom on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, activeRoomId]);

    const activeRoom = rooms.find(r => r.id === activeRoomId);
    const activeMessages: ChatMessage[] = activeRoomId ? (messages[activeRoomId] ?? []) : [];
    const activeTyping = activeRoomId ? (typingUsers[activeRoomId] ?? []).filter(u => u.userId !== user?.id) : [];

    const handleSend = useCallback(() => {
        if (!activeRoomId || !inputValue.trim()) return;
        sendMessage(activeRoomId, inputValue.trim());
        setInputValue('');
        sendTyping(activeRoomId, false);
    }, [activeRoomId, inputValue, sendMessage, sendTyping]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputValue(e.target.value);
        if (activeRoomId) {
            sendTyping(activeRoomId, true);
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => sendTyping(activeRoomId, false), 2000);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleCreateRoom = async () => {
        if (!newRoomName.trim()) return;
        const room = await createRoom({ name: newRoomName.trim() });
        setNewRoomName('');
        setIsCreating(false);
        selectRoom(room.id);
    };

    return (
        <motion.div
            drag
            dragMomentum={false}
            className="fixed bottom-6 right-6 z-[9998] flex flex-col items-end gap-3 touch-none"
        >
            {/* Chat Panel */}
            {isOpen && (
                <div className="w-80 sm:w-85 max-h-[70vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden animate-fadeInScale cursor-default h-auto min-h-[300px]">
                    {/* Header */}
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
                        <div className="flex items-center gap-2">
                            {activeRoomId ? (
                                <button
                                    onClick={() => selectRoom(null as any)}
                                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                            ) : null}
                            <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                    {activeRoom ? activeRoom.name : 'Chat interne'}
                                </p>
                                <div className="flex items-center gap-1">
                                    {isConnected
                                        ? <Wifi size={9} className="text-green-500" />
                                        : <WifiOff size={9} className="text-rose-400" />}
                                    <span className="text-[9px] text-slate-400">
                                        {isConnected ? 'Connecté' : 'Déconnecté'}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            {activeRoomId && (
                                <button
                                    onClick={() => {
                                        setIsSettingsOpen(!isSettingsOpen);
                                        if (!isSettingsOpen) {
                                            setTempRoomName(activeRoom?.name || '');
                                            const fetchUsers = async () => {
                                                const users = await apiService.getUsers();
                                                setAvailableUsers(users);
                                            };
                                            fetchUsers();
                                        }
                                    }}
                                    className={cn(
                                        "p-1.5 rounded-lg transition-colors",
                                        isSettingsOpen
                                            ? "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400"
                                            : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500"
                                    )}
                                >
                                    <Settings size={16} />
                                </button>
                            )}
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-white"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="flex flex-1 min-h-0">
                        {/* Rooms List (always visible if no active room, or as narrow sidebar) */}
                        {!activeRoomId ? (
                            <div className="flex-1 overflow-y-auto">
                                {rooms.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-full text-center p-6">
                                        <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mb-3">
                                            <Users size={20} className="text-slate-300" />
                                        </div>
                                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Aucune conversation</p>
                                        <p className="text-[10px] text-slate-400 mt-1">Les rooms sont créées automatiquement à l'ouverture d'un dossier</p>
                                    </div>
                                ) : (
                                    <div className="p-2 space-y-1">
                                        {rooms.map(room => {
                                            const lastMsg = room.messages?.[0];
                                            const unread = unreadCounts[room.id] ?? 0;
                                            return (
                                                <button
                                                    key={room.id}
                                                    onClick={() => selectRoom(room.id)}
                                                    className={cn(
                                                        'w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all hover:bg-slate-50 dark:hover:bg-slate-800 group',
                                                        unread > 0 && 'bg-primary-50/50 dark:bg-primary-900/10'
                                                    )}
                                                >
                                                    <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0', avatarColor(room.name))}>
                                                        {initials(room.lead?.contactName ?? room.name)}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between">
                                                            <p className={cn('text-xs font-semibold truncate', unread > 0 ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-700 dark:text-slate-300')}>
                                                                {room.lead?.contactName ?? room.name}
                                                            </p>
                                                            {lastMsg && (
                                                                <span className="text-[9px] text-slate-400 shrink-0 ml-1">{formatTime(lastMsg.createdAt)}</span>
                                                            )}
                                                        </div>
                                                        {lastMsg && (
                                                            <p className="text-[10px] text-slate-400 truncate">{lastMsg.content}</p>
                                                        )}
                                                    </div>
                                                    {unread > 0 ? (
                                                        <span className="w-5 h-5 bg-primary-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">
                                                            {unread > 9 ? '9+' : unread}
                                                        </span>
                                                    ) : isAdmin ? (
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setConfirmArchiveId(room.id);
                                                            }}
                                                            className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                                            title="Archiver"
                                                        >
                                                            <Archive size={14} />
                                                        </button>
                                                    ) : null}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Create room (admin) */}
                                {isAdmin && (
                                    <div className="p-2 border-t border-slate-100 dark:border-slate-800">
                                        {isCreating ? (
                                            <div className="flex gap-2 p-2">
                                                <input
                                                    autoFocus
                                                    type="text"
                                                    value={newRoomName}
                                                    onChange={(e) => setNewRoomName(e.target.value)}
                                                    onKeyDown={(e) => { if (e.key === 'Enter') handleCreateRoom(); if (e.key === 'Escape') setIsCreating(false); }}
                                                    placeholder="Nom de la conversation..."
                                                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-primary-500"
                                                />
                                                <button
                                                    onClick={handleCreateRoom}
                                                    className="px-3 py-1.5 bg-primary-500 hover:bg-primary-600 text-white text-xs rounded-lg font-bold transition-colors"
                                                >
                                                    OK
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                onClick={() => setIsCreating(true)}
                                                className="w-full flex items-center justify-center gap-2 py-2 text-xs text-slate-400 hover:text-primary-500 transition-colors"
                                            >
                                                <Plus size={13} />
                                                Nouvelle conversation
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* Messages View */
                            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                                <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[400px]">
                                    {activeMessages.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center h-full text-center">
                                            <p className="text-xs text-slate-400">Aucun message. Commencez la conversation !</p>
                                        </div>
                                    ) : (
                                        activeMessages.map(msg => {
                                            const isSelf = msg.senderId === user?.id;
                                            return (
                                                <div key={msg.id} className={cn('flex flex-col', isSelf ? 'items-end' : 'items-start')}>
                                                    {!isSelf && (
                                                        <div className="flex items-baseline gap-1.5 mb-0.5 px-1">
                                                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{msg.sender.name ?? 'Inconnu'}</span>
                                                            <span className="text-[9px] text-slate-400">{formatTime(msg.createdAt)}</span>
                                                        </div>
                                                    )}
                                                    <div className={cn(
                                                        'max-w-[80%] px-3 py-2 rounded-2xl text-xs',
                                                        isSelf
                                                            ? 'bg-primary-600 text-white rounded-tr-none'
                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-none'
                                                    )}>
                                                        {msg.content}
                                                    </div>
                                                    {isSelf && (
                                                        <span className="text-[9px] text-slate-400 mt-0.5 px-1">{formatTime(msg.createdAt)}</span>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                    {/* Typing indicator */}
                                    {activeTyping.length > 0 && (
                                        <div className="flex items-start">
                                            <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl rounded-tl-none px-3 py-2">
                                                <div className="flex gap-1 items-center h-3">
                                                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>

                                {/* Settings Overlay */}
                                {isSettingsOpen && (
                                    <div className="absolute inset-x-0 top-[49px] bottom-0 bg-white dark:bg-slate-900 z-10 flex flex-col animate-slideInRight">
                                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                            {/* Rename Section */}
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Nom de la room</label>
                                                {editingRoomName ? (
                                                    <div className="flex gap-2">
                                                        <input
                                                            autoFocus
                                                            type="text"
                                                            value={tempRoomName}
                                                            onChange={(e) => setTempRoomName(e.target.value)}
                                                            className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
                                                        />
                                                        <button
                                                            onClick={async () => {
                                                                if (activeRoomId) {
                                                                    await renameRoom(activeRoomId, tempRoomName);
                                                                    setEditingRoomName(false);
                                                                    success('Room renommée');
                                                                }
                                                            }}
                                                            className="p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                                                        >
                                                            <Check size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{activeRoom?.name}</span>
                                                        <button onClick={() => setEditingRoomName(true)} className="p-1 text-slate-400 hover:text-blue-500 dark:text-slate-500 dark:hover:text-blue-400 transition-colors">
                                                            <Edit2 size={12} />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Participants Section */}
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Participants</label>
                                                <div className="space-y-1">
                                                    {activeRoom?.participants?.map(p => (
                                                        <div key={p.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 group transition-colors">
                                                            <div className="flex items-center gap-2">
                                                                <div className={cn("w-6 h-6 rounded-lg flex items-center justify-center text-[10px] text-white font-bold", avatarColor(p.name || ''))}>
                                                                    {initials(p.name || '??')}
                                                                </div>
                                                                <span className="text-xs text-slate-600 dark:text-slate-400">{p.name || 'Inconnu'}</span>
                                                            </div>
                                                            {p.id !== user?.id && (
                                                                <button
                                                                    onClick={() => removeParticipant(activeRoomId!, p.id)}
                                                                    className="p-1 text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                                                                >
                                                                    <UserMinus size={12} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Invite Section */}
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Inviter</label>
                                                <div className="space-y-1 max-h-40 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
                                                    {availableUsers
                                                        .filter(u => !activeRoom?.participants?.some(p => p.id === u.id))
                                                        .map(u => (
                                                            <button
                                                                key={u.id}
                                                                onClick={() => addParticipant(activeRoomId!, u.id)}
                                                                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors group"
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    <div className={cn("w-6 h-6 rounded-lg flex items-center justify-center text-[10px] text-white font-bold", avatarColor(u.name || ''))}>
                                                                        {initials(u.name || '??')}
                                                                    </div>
                                                                    <span className="text-xs text-slate-600 dark:text-slate-400">{u.name}</span>
                                                                </div>
                                                                <UserPlus size={12} className="text-slate-300 dark:text-slate-600 group-hover:text-blue-500 dark:group-hover:text-blue-400" />
                                                            </button>
                                                        ))}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex justify-center bg-white dark:bg-slate-900">
                                            <button
                                                onClick={() => setIsSettingsOpen(false)}
                                                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                                            >
                                                Fermer les réglages
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Input */}
                                <div className="p-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
                                    <div className="flex gap-2 items-center">
                                        <input
                                            type="text"
                                            value={inputValue}
                                            onChange={handleInputChange}
                                            onKeyDown={handleKeyDown}
                                            placeholder="Écrivez un message..."
                                            className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-primary-500 transition-colors"
                                        />
                                        <button
                                            onClick={handleSend}
                                            disabled={!inputValue.trim()}
                                            className={cn(
                                                'w-8 h-8 rounded-xl flex items-center justify-center transition-all',
                                                inputValue.trim()
                                                    ? 'bg-primary-600 hover:bg-primary-700 text-white shadow-sm'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-300 cursor-not-allowed'
                                            )}
                                        >
                                            <Send size={13} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Floating Bubble */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    'w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-200 relative cursor-grab active:cursor-grabbing',
                    isOpen
                        ? 'bg-slate-700 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700'
                        : 'bg-primary-600 hover:bg-primary-700'
                )}
            >
                {isOpen ? (
                    <X size={22} className="text-white" />
                ) : (
                    <MessageCircle size={22} className="text-white" />
                )}
                {!isOpen && totalUnread > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                        {totalUnread > 9 ? '9+' : totalUnread}
                    </span>
                )}
                {/* Connection indicator */}
                <span className={cn(
                    'absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900',
                    isConnected ? 'bg-green-400' : 'bg-slate-400'
                )} />
            </button>

            {/* Modal de confirmation d'archivage */}
            <ConfirmModal
                isOpen={!!confirmArchiveId}
                onClose={() => setConfirmArchiveId(null)}
                onConfirm={async () => {
                    if (confirmArchiveId) {
                        await archiveRoom(confirmArchiveId);
                        setConfirmArchiveId(null);
                        success('Conversation archivée');
                    }
                }}
                title="Archiver la conversation"
                message="Êtes-vous sûr de vouloir archiver cette conversation ? Elle ne sera plus visible dans la liste active."
                confirmText="Archiver"
                variant="warning"
            />
        </motion.div>
    );
};
