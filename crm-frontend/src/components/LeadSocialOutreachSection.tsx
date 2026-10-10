import React, { useState } from 'react';
import { Send, Linkedin, Twitter, Bot, Loader2 } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { useToast } from './ui/Toast';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import type { Lead } from '../types';
import type { LeadExtractData } from '../services/ra-api';

interface LeadSocialOutreachSectionProps {
  lead: Lead;
  onUpdate?: () => void;
  fetchActivities?: () => void;
}

export const LeadSocialOutreachSection: React.FC<LeadSocialOutreachSectionProps> = ({
  lead,
  onUpdate,
  fetchActivities,
}) => {
  const { success, error: toastError } = useToast();
  const { user } = useAuth();
  const [selectedContact, setSelectedContact] = useState<any>(null);
  const [selectedChannel, setSelectedChannel] = useState<'linkedin' | 'twitter'>('linkedin');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  // Extract decision makers and general social links
  const allaxData = lead.allaxData as LeadExtractData | null;
  const decisionMakers = allaxData?.contacts.filter((c: any) => {
    if (!c.role) return false;
    const r = c.role.toLowerCase();
    return /(ceo|cto|cfo|coo|cmo|founder|fondateur|directeur|director|head|chief|vp|président|gérant|managing|partner)/i.test(r);
  }) || [];

  const generalSocialLinks = allaxData?.signals?.social_links || [];
  const linkedinGeneral = generalSocialLinks.find(link => link.includes('linkedin'));
  const twitterGeneral = generalSocialLinks.find(link => link.includes('twitter') || link.includes('x.com'));

  const handleSendMessage = async () => {
    if (!message.trim()) return;
    setSending(true);
    try {
      const contactName = selectedContact ? selectedContact.name : lead.contactName;
      const channelLabel = selectedChannel === 'linkedin' ? 'LinkedIn' : 'Twitter / X';

      const logContent = `[OUTREACH SOCIAL - ${channelLabel.toUpperCase()}] Message envoyé à ${contactName} :\n\n${message}`;
      await api.addLeadNote(lead.id, logContent);

      success(`Message enregistré dans l'historique du lead.`);
      setMessage('');
      if (fetchActivities) fetchActivities();
      if (onUpdate) onUpdate();
    } catch (err: any) {
      toastError('Erreur lors de la sauvegarde du message.');
    } finally {
      setSending(false);
    }
  };

  const hasSocialOptions = decisionMakers.length > 0 || linkedinGeneral || twitterGeneral;

  if (!hasSocialOptions) {
    return (
      <Card className="p-6 border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 backdrop-blur-md">
        <div className="flex flex-col items-center justify-center text-center p-6 space-y-3">
          <Bot size={40} className="text-slate-400 dark:text-slate-600" />
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-800 dark:text-white">Aucun canal social détecté</h3>
          <p className="text-xs text-slate-500 max-w-sm">
            Allax Leads n'a pas trouvé de profils LinkedIn ou Twitter associés à cette entreprise. Veuillez utiliser l'onglet "Allax" pour relancer une extraction profonde (Max/V2).
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Target Selector */}
      <Card className="p-4 border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 backdrop-blur-md">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
          <Bot size={14} className="text-primary-500" /> Choisir la cible et le canal
        </h3>
        
        <div className="space-y-3">
          {/* Channel Selectors */}
          <div className="flex gap-2">
            <button
              onClick={() => setSelectedChannel('linkedin')}
              className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                selectedChannel === 'linkedin'
                  ? 'bg-blue-600/10 border-blue-600 text-blue-600'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Linkedin size={14} /> LinkedIn
            </button>
            <button
              onClick={() => setSelectedChannel('twitter')}
              className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                selectedChannel === 'twitter'
                  ? 'bg-slate-900/10 border-slate-900 dark:bg-white/10 dark:border-white text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Twitter size={14} /> Twitter / X
            </button>
          </div>

          {/* Decision Makers List */}
          {decisionMakers.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Décideurs identifiés :</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {decisionMakers.map((c: any, idx: number) => {
                  const hasLink = selectedChannel === 'linkedin' ? !!c.linkedin : true; // assume true or show caution
                  return (
                    <button
                      key={idx}
                      onClick={() => setSelectedContact(c)}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        selectedContact?.name === c.name
                          ? 'border-primary-500 bg-primary-500/5'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/20'
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</span>
                      <span className="text-[10px] text-slate-500 truncate">{c.role}</span>
                    </button>
                  );
                })}
                {/* General/Company fallback */}
                <button
                  onClick={() => setSelectedContact(null)}
                  className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                    selectedContact === null
                      ? 'border-primary-500 bg-primary-500/5'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/20'
                  }`}
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">Profil Général</span>
                  <span className="text-[10px] text-slate-500 truncate">Page entreprise ou contact par défaut</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex items-center gap-2">
              <Bot size={14} className="text-primary-500" />
              Aucun décideur spécifique trouvé. Utilisation du profil de contact principal.
            </div>
          )}
        </div>
      </Card>

      {/* Message Outbound */}
      <Card className="p-4 border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 backdrop-blur-md space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
            Message Outbound
          </h3>
        </div>

        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Rédigez votre message de prospection ici ou utilisez le bouton ci-dessus..."
          className="w-full min-h-[160px] p-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none resize-y text-slate-900 dark:text-white"
        />

        <div className="flex justify-between items-center pt-2">
          <p className="text-[10px] text-slate-400">
            Destinataire : <strong className="text-slate-700 dark:text-slate-300">{selectedContact ? selectedContact.name : lead.contactName}</strong>
          </p>
          <Button
            onClick={handleSendMessage}
            disabled={!message.trim() || sending}
            className="bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs uppercase tracking-widest flex items-center gap-1.5"
          >
            {sending ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Send size={12} />
            )}
            Envoyer
          </Button>
        </div>
      </Card>
    </div>
  );
};
