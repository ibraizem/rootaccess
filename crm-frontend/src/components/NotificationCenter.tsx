import React, { useState, useEffect } from 'react';
import { Bell, X, Check, ExternalLink } from 'lucide-react';
import { Notification } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Link } from 'react-router-dom';

interface NotificationCenterProps {
    notifications: Notification[];
    onMarkAsRead: (id: string) => void;
    onMarkAllAsRead: () => void;
    onRemove: (id: string) => void;
    onClearAll: () => void;
    onClose: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
    notifications,
    onMarkAsRead,
    onMarkAllAsRead,
    onRemove,
    onClearAll,
    onClose
}) => {
    return (
        <div className="absolute right-0 mt-2 w-80 md:w-96 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden flex flex-col max-h-[500px] animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
                <div className="flex items-center gap-2">
                    <Bell size={18} className="text-primary-600 dark:text-primary-400" />
                    <h3 className="font-semibold text-slate-900 dark:text-white">Notifications</h3>
                    {notifications.filter(n => !n.read).length > 0 && (
                        <span className="bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                            {notifications.filter(n => !n.read).length} nouvelles
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1">
                    {notifications.length > 0 && (
                        <button
                            onClick={onClearAll}
                            className="text-[10px] font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 px-2 py-1 rounded transition-colors uppercase tracking-wider mr-2"
                        >
                            Tout effacer
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    >
                        <X size={16} className="text-slate-500" />
                    </button>
                </div>
            </div>

            <div className="overflow-y-auto flex-1 h-full font-inter">
                {notifications.length === 0 ? (
                    <div className="p-8 text-center">
                        <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-3">
                            <Bell size={24} className="text-slate-400" />
                        </div>
                        <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Aucune notification pour le moment.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {notifications.map((notification) => (
                            <div
                                key={notification.id}
                                className={`p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group relative ${!notification.read ? 'bg-primary-50/30 dark:bg-primary-900/10' : ''}`}
                            >
                                {!notification.read && (
                                    <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-8 bg-primary-600 dark:bg-primary-500 rounded-full"></div>
                                )}
                                <div className="flex gap-3">
                                    <div className={`mt-1 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${notification.type === 'success' ? 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400' :
                                        notification.type === 'warning' ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' :
                                            notification.type === 'error' ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' :
                                                'bg-primary-100 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
                                        }`}>
                                        {notification.type === 'success' ? <Check size={14} /> : <Bell size={14} />}
                                    </div>
                                    <div className="flex-1 min-w-0 pr-6">
                                        <div className="flex justify-between items-start mb-1">
                                            <p className={`text-sm font-semibold truncate ${!notification.read ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}>
                                                {notification.title}
                                            </p>
                                            <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap ml-2 font-medium">
                                                {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true, locale: fr })}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed font-medium">
                                            {notification.message}
                                        </p>
                                        {notification.link && (
                                            <Link
                                                to={notification.link === '/agenda' ? '/appointments' : notification.link}
                                                onClick={onClose}
                                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-primary-600 dark:text-primary-400 hover:underline active:scale-95 transition-transform"
                                            >
                                                Voir les détails <ExternalLink size={10} />
                                            </Link>
                                        )}
                                    </div>
                                </div>
                                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                                    {!notification.read && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); onMarkAsRead(notification.id); }}
                                            className="p-1.5 bg-white dark:bg-slate-700 shadow-sm border border-slate-200 dark:border-slate-600 rounded-lg text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/30 transition-all"
                                            title="Marquer comme lu"
                                        >
                                            <Check size={12} />
                                        </button>
                                    )}
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onRemove(notification.id); }}
                                        className="p-1.5 bg-white dark:bg-slate-700 shadow-sm border border-slate-200 dark:border-slate-600 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-all"
                                        title="Supprimer"
                                    >
                                        <X size={12} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {notifications.length > 0 && notifications.some(n => !n.read) && (
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                    <button
                        onClick={onMarkAllAsRead}
                        className="w-full py-2 px-4 shadow-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/10 rounded-lg transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                    >
                        <Check size={14} />
                        MARQUER TOUT COMME LU
                    </button>
                </div>
            )}
        </div>
    );
};
