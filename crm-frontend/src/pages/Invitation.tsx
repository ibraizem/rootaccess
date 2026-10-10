import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import api from '../services/api';
import { cn } from '../lib/utils';

export const InvitationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [info, setInfo] = useState<{
    id: string;
    title: string;
    dateFormatted: string;
    status: string;
    contactName?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [responded, setResponded] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Lien d\'invitation invalide (token manquant).');
      setLoading(false);
      return;
    }
    api
      .getInvitationByToken(token)
      .then((data) => {
        setInfo(data);
        if (data.status !== 'PENDING') {
          setResponded(data.status === 'CONFIRMED');
        }
      })
      .catch(() => setError('Invitation introuvable ou déjà utilisée.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleRespond = async (accept: boolean) => {
    if (!token || submitting) return;
    setSubmitting(true);
    try {
      await api.respondToInvitation(token, accept);
      setResponded(accept);
    } catch {
      setError('Impossible d\'enregistrer votre réponse.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Chargement de l'invitation...</p>
        </div>
      </div>
    );
  }

  if (error || !info) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <XCircle className="h-14 w-14 text-red-500 mx-auto mb-4" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Invitation invalide</h1>
          <p className="text-slate-600 dark:text-slate-400">{error || 'Lien expiré ou déjà utilisé.'}</p>
        </div>
      </div>
    );
  }

  if (responded !== null) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <CheckCircle2 className={cn('h-14 w-14 mx-auto mb-4', responded ? 'text-green-500' : 'text-slate-400')} />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
            {responded ? 'Invitation acceptée' : 'Invitation refusée'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {responded
              ? 'Vous avez confirmé votre présence. À bientôt !'
              : 'Vous avez décliné cette invitation.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="bg-blue-600 px-6 py-4 text-center">
          <div className="inline-block px-4 py-2 bg-white/20 rounded-lg font-bold text-white text-sm uppercase tracking-wider">
            DevLink – Invitation
          </div>
        </div>
        <div className="p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-xl">
              <Calendar className="h-8 w-8 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">{info.title}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">{info.dateFormatted}</p>
            </div>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mb-8">
            Merci de confirmer votre présence en cliquant sur l’un des boutons ci-dessous (comme sur Google Meet).
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => handleRespond(true)}
              disabled={submitting}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white font-bold transition-colors"
            >
              {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
              Accepter
            </button>
            <button
              onClick={() => handleRespond(false)}
              disabled={submitting}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-800 dark:text-slate-200 font-bold transition-colors"
            >
              <XCircle className="h-5 w-5" />
              Refuser
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
