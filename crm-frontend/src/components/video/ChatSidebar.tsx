import React, { useState, useEffect } from 'react';
import { useChat } from '@livekit/components-react';
import { Send, X, MessageSquare } from 'lucide-react';
import { cn } from '../../lib/utils';
import { format } from 'date-fns';

interface ChatSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({ isOpen, onClose }) => {
  const { send, chatMessages, isSending } = useChat();
  const [message, setMessage] = useState('');
  const scrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages, isOpen]);

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || isSending) return;
    
    await send(message);
    setMessage('');
  };

  if (!isOpen) return null;

  return (
    <div className="relative h-full w-[360px] flex flex-col z-[250] bg-white border-l border-slate-200 shadow-xl transition-all duration-500 animate-in slide-in-from-right overflow-hidden">
      {/* Header Pro & Clair */}
      <div className="flex items-center justify-between px-6 h-12 border-b border-slate-100 bg-slate-50/50 shrink-0">
        <div className="flex items-center gap-3">
            <MessageSquare size={14} className="text-slate-400" />
            <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest italic">Messages</h3>
        </div>
        <button onClick={onClose} className="p-1.5 hover:bg-slate-200/50 rounded-lg transition-all text-slate-400 hover:text-slate-600">
            <X size={16} />
        </button>
      </div>

      {/* Liste des messages */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4 bg-white" ref={scrollRef}>
        {chatMessages.map((msg, idx) => {
            const isSelf = msg.from?.isLocal;
            return (
                <div key={msg.id || idx} className={cn("flex flex-col", isSelf ? "items-end" : "items-start")}>
                    <div className="flex items-baseline gap-2 mb-1 px-1">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">
                           {msg.from?.name || (isSelf ? 'Moi' : 'Collaborateur')}
                        </span>
                        <span className="text-[8px] text-slate-300 font-bold">{format(new Date(msg.timestamp), 'HH:mm')}</span>
                    </div>
                    <div className={cn(
                        "rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm transition-all",
                        isSelf 
                            ? "bg-blue-600 text-white rounded-tr-none" 
                            : "bg-slate-100 text-slate-700 rounded-tl-none border border-slate-200/50"
                    )}>
                        {msg.message}
                    </div>
                </div>
            );
        })}
        {chatMessages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center py-20 opacity-20">
                <MessageSquare size={32} className="mb-4 text-slate-400" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Aucun message</p>
            </div>
        )}
      </div>

      {/* Input de message */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/30">
        <form onSubmit={onSend} className="relative flex gap-2">
            <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Votre message..."
                className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all shadow-sm"
            />
            <button 
                type="submit"
                disabled={!message.trim() || isSending}
                className="w-10 h-10 bg-blue-600 text-white rounded-xl flex items-center justify-center hover:bg-blue-700 disabled:opacity-30 transition-all shadow-sm active:scale-95 shrink-0"
            >
                <Send size={16} />
            </button>
        </form>
      </div>
    </div>
  );
};
