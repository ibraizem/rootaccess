import React, { useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Textarea } from './ui/Textarea';
import { Card } from './ui/Card';
import {
  UserPlus,
  Mail,
  Building2,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  X
} from 'lucide-react';
import api from '../services/api';
import { Lead } from '../services/api';

interface PartnerInvitationModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead;
  onSuccess: () => void;
}

export const PartnerInvitationModal: React.FC<PartnerInvitationModalProps> = ({
  isOpen,
  onClose,
  lead,
  onSuccess
}) => {
  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const extractValidEmail = (leadData: Lead): string => {
    if (!leadData) return '';

    // Essayer de trouver un email valide dans customFields d'abord
    if (leadData.customFields) {
      if (typeof leadData.customFields === 'object') {
        const potentialEmailFields = ['email', 'Email', 'e-mail', 'E-mail', 'mail', 'Mail', 'Courriel', 'courriel'];
        for (const field of potentialEmailFields) {
          if (leadData.customFields[field] && validateEmail(String(leadData.customFields[field]))) {
            return String(leadData.customFields[field]).trim();
          }
        }

        // Chercher n'importe quelle valeur qui ressemble à un email
        for (const key in leadData.customFields) {
          const val = String(leadData.customFields[key]);
          if (validateEmail(val)) {
            return val.trim();
          }
        }
      }
    }

    // Sinon utiliser l'email principal s'il est valide
    if (leadData.email && validateEmail(leadData.email)) {
      return leadData.email.trim();
    }

    return '';
  };

  const [formData, setFormData] = useState({
    email: extractValidEmail(lead),
    name: lead?.contactName || '',
    message: `Bonjour,\n\nNous souhaiterions vous associer au dossier "${lead?.company || 'n/a'}" en tant que partenaire spécialisé.\n\nCordialement,`
  });

  // Pre-fill form when lead changes or modal opens
  React.useEffect(() => {
    if (isOpen && lead) {
      setFormData({
        email: extractValidEmail(lead),
        name: lead.contactName || '',
        message: `Bonjour,\n\nNous souhaiterions vous associer au dossier "${lead.company}" en tant que partenaire spécialisé.\n\nCordialement,`
      });
    }
  }, [isOpen, lead]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!formData.email.trim()) {
      setError("L'adresse email est requise");
      return;
    }

    if (!validateEmail(formData.email)) {
      setError("L'adresse email n'est pas valide");
      return;
    }



    setIsSubmitting(true);

    try {
      await api.invitePartner(lead.id, formData.email, formData.name);

      await api.createNotification({
        title: "Partenaire Invité",
        message: `Une invitation a été envoyée à ${formData.email} pour collaborer sur le dossier ${lead.contactName}.`,
        type: "success",
        link: `/leads`
      });

      setSuccess(true);
      onSuccess();

      // Reset form after success
      setTimeout(() => {
        setFormData({
          email: '',
          name: '',
          message: `Bonjour,\n\nNous souhaiterions vous associer au dossier "${lead.company}" en tant que partenaire spécialisé.\n\nCordialement,`
        });
        setSuccess(false);
        onClose();
      }, 2000);
    } catch (err: any) {
      console.error('Partner invitation error:', err);
      setError(err?.response?.data?.message || "Erreur lors de l'envoi de l'invitation");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSuccess(false);
    setError(null);
    setFormData({
      email: '',
      name: '',
      message: `Bonjour,\n\nNous souhaiterions vous associer au dossier "${lead.company}" en tant que partenaire spécialisé.\n\nCordialement,`
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Inviter un Partenaire"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Header Info */}
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-primary-50 dark:bg-primary-900/20 rounded-full flex items-center justify-center text-primary-600">
                <UserPlus size={32} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{lead.contactName}</h3>
                <p className="text-xs text-slate-500 font-medium">{lead.company}</p>
                <p className="text-xs text-slate-400 font-medium">Email Lead: {extractValidEmail(lead) || lead.email}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Success State */}
        {success && (
          <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900/50 rounded-xl p-4 flex items-center gap-3">
            <CheckCircle2 size={24} className="text-emerald-600" />
            <div>
              <h4 className="font-bold text-emerald-800 dark:text-emerald-400">Invitation envoyée avec succès !</h4>
              <p className="text-sm text-emerald-600 dark:text-emerald-300">
                Un email d'invitation a été envoyé à {formData.email}
              </p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/50 rounded-xl p-4 flex items-center gap-3">
            <AlertCircle size={24} className="text-rose-600" />
            <div className="flex-1">
              <h4 className="font-bold text-rose-800 dark:text-rose-400">Erreur</h4>
              <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700"
            >
              <X size={20} />
            </button>
          </div>
        )}

        {/* Form */}
        {!success && (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  <Mail size={12} className="inline mr-2 text-primary-600" />
                  Email du Partenaire
                </label>
                <Input
                  type="email"
                  placeholder="contact@partenaire.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 focus:ring-primary-600"
                  required
                />
                <p className="text-[10px] text-slate-500 mt-1 font-medium">
                  L'email qui recevra l'invitation (par défaut celui du lead)
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  <Building2 size={12} className="inline mr-2 text-primary-600" />
                  Nom du Partenaire
                </label>
                <Input
                  type="text"
                  placeholder="Nom de l'entreprise ou du contact"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 focus:ring-primary-600"
                />
                <p className="text-[10px] text-slate-500 mt-1 font-medium">
                  Nom affiché dans l'invitation
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                Message d'invitation
              </label>
              <Textarea
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                placeholder="Personnalisez votre message d'invitation..."
                className="bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 min-h-[120px] focus:ring-primary-600"
              />
              <p className="text-[10px] text-slate-500 mt-1 font-medium">
                Ce message sera inclus dans l'email envoyé au partenaire
              </p>
            </div>

            {/* Benefits Card */}
            <Card className="border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-primary-100 dark:bg-primary-900/30 rounded-2xl flex items-center justify-center text-primary-600 shrink-0">
                  <ShieldCheck size={24} />
                </div>
                <div className="flex-1">
                  <h4 className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white">Avantages pour le partenaire</h4>
                  <ul className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 space-y-1 font-bold">
                    <li>• Accès sécurisé au dossier client</li>
                    <li>• Espace dédié pour les documents</li>
                    <li>• Suivi des validations en temps réel</li>
                    <li>• Signature électronique intégrée</li>
                  </ul>
                </div>
              </div>
            </Card>

            {/* Actions */}
            <div className="flex justify-between items-center pt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                <ShieldCheck size={14} className="text-primary-600" />
                <span>Invitation Sécurisée</span>
              </div>
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting || success}
                  className="gap-1.5 shadow-lg shadow-primary-600/20"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={12} className="animate-spin" />
                      Envoi...
                    </>
                  ) : (
                    <>
                      <UserPlus size={12} />
                      Inviter
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};