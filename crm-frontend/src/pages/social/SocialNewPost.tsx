import React, { useState, useRef, useCallback } from 'react';
import {
  Send, CalendarClock, Image, X, Loader2, Globe, Upload,
  Instagram, Twitter, Linkedin, Youtube, Facebook,
} from 'lucide-react';
import { socialApi } from '../../services/social-api';
import { useToast } from '../../components/ui/Toast';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/utils';

interface PlatformOption {
  id: string;
  label: string;
  icon: React.FC<{ size?: number; className?: string }>;
  color: string;
  bg: string;
  ring: string;
}

const PLATFORMS: PlatformOption[] = [
  { id: 'instagram', label: 'Instagram', icon: Instagram, color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-50 dark:bg-pink-950/30', ring: 'ring-pink-500/30' },
  { id: 'x', label: 'X (Twitter)', icon: Twitter, color: 'text-slate-800 dark:text-slate-200', bg: 'bg-slate-100 dark:bg-slate-800/50', ring: 'ring-slate-500/30' },
  { id: 'linkedin', label: 'LinkedIn', icon: Linkedin, color: 'text-blue-700 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/30', ring: 'ring-blue-500/30' },
  { id: 'facebook', label: 'Facebook', icon: Facebook, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/30', ring: 'ring-blue-500/30' },
  { id: 'youtube', label: 'YouTube', icon: Youtube, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/30', ring: 'ring-red-500/30' },
];

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  primary: { border: 'border-l-primary-500', iconBg: 'bg-primary-50 dark:bg-primary-950', iconText: 'text-primary-500' },
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: keyof typeof ACCENT_MAP;
}> = ({ label, value, sub, icon, accent = 'primary' }) => {
  const a = ACCENT_MAP[accent];
  return (
    <div className={cn('border-l-4 transition-all rounded-xl', a.border)}>
      <Card noPadding className="border-l-0 rounded-l-none">
        <div className="py-1.5 px-2 flex justify-between items-start gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 truncate">{label}</p>
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">{value}</h3>
            {sub && <p className="text-[9px] text-slate-400 font-medium mt-0.5 leading-tight">{sub}</p>}
          </div>
          <div className={cn('p-1 rounded bg-opacity-50', a.iconBg, a.iconText)}>{icon}</div>
        </div>
      </Card>
    </div>
  );
};

export const SocialNewPost: React.FC = () => {
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const [content, setContent] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const togglePlatform = (id: string) => {
    setSelectedPlatforms(prev =>
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const valid = Array.from(files).filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'));
    setMediaFiles(prev => [...prev, ...valid]);
  };

  const handleMediaAdd = (e: React.ChangeEvent<HTMLInputElement>) => handleFiles(e.target.files);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragOver(false), []);

  const removeMedia = (idx: number) => setMediaFiles(prev => prev.filter((_, i) => i !== idx));

  const handleSubmit = async (publish: boolean) => {
    if (!content.trim()) { toastError('Le contenu ne peut pas être vide'); return; }
    if (selectedPlatforms.length === 0) { toastError('Sélectionnez au moins une plateforme'); return; }
    setSubmitting(true);
    try {
      let mediaUrls: string[] = [];
      if (mediaFiles.length > 0) {
        setUploading(true);
        const uploads = await Promise.all(mediaFiles.map(f => socialApi.uploadMedia(f)));
        mediaUrls = uploads.map(u => u.url);
        setUploading(false);
      }
      await socialApi.createPost({
        content: content.trim(),
        media: mediaUrls,
        platforms: selectedPlatforms,
        scheduledAt: publish ? undefined : (scheduledAt || undefined),
      });
      success(publish ? 'Post publié avec succès !' : 'Post programmé avec succès !');
      navigate('/social');
    } catch {
      toastError("Erreur lors de la création du post");
    } finally { setSubmitting(false); }
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-4 pb-12 relative">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Globe size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Nouvelle publication
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Créez et publiez sur tous vos réseaux depuis un seul endroit
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/social')}>
              Retour
            </Button>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {/* ── KPIs ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3">
          <KpiCard label="Plateformes" value={selectedPlatforms.length} sub={`sur ${PLATFORMS.length} disponibles`} icon={<Globe size={14} />} accent="primary" />
          <KpiCard label="Médias" value={mediaFiles.length} sub="images ou vidéos" icon={<Image size={14} />} accent="blue" />
          <KpiCard label="Statut" value={submitting ? 'Envoi...' : uploading ? 'Upload...' : 'Prêt'} sub={scheduledAt ? `Programmé : ${formatDate(scheduledAt)}` : 'Publication immédiate'} icon={<Send size={14} />} accent="green" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* ── Éditeur ──────────────────────────────────────────────────── */}
          <div className="lg:col-span-2 space-y-4">
            {/* Contenu */}
            <Card>
              <h2 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Contenu</h2>
              <textarea
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder="Quoi de neuf ? Écrivez votre post ici..."
                rows={8}
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/30 resize-none transition-all"
              />
              <div className="flex items-center justify-between mt-3">
                <span className={cn(
                  "text-xs font-medium",
                  content.length > 2000 ? "text-red-500" : "text-slate-400"
                )}>
                  {content.length} / 2000 caractères
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Image size={14} className="mr-1.5" /> Ajouter média
                </Button>
                <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" onChange={handleMediaAdd} className="hidden" />
              </div>
            </Card>

            {/* Zone de drop médias */}
            <Card
              className={cn(
                "border-2 border-dashed transition-all cursor-pointer",
                dragOver ? "border-primary-400 bg-primary-50/50 dark:bg-primary-950/20" : "border-slate-200/60 dark:border-slate-700/50"
              )}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
            >
              {mediaFiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
                    <Upload size={20} className="text-slate-400" />
                  </div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    Glissez vos fichiers ici
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                    images ou vidéos, max 10 Mo chacun
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
                      Médias ({mediaFiles.length})
                    </h3>
                    <span className="text-[10px] text-slate-400">Cliquez pour ajouter</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {mediaFiles.map((file, idx) => (
                      <div
                        key={idx}
                        className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200/60 dark:border-slate-700/50 bg-slate-100 dark:bg-slate-800"
                        onClick={e => e.stopPropagation()}
                      >
                        {file.type.startsWith('image/') ? (
                          <img src={URL.createObjectURL(file)} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="flex items-center justify-center h-full text-[9px] text-slate-400 font-medium px-1 text-center">{file.name}</div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button
                            onClick={(e) => { e.stopPropagation(); removeMedia(idx); }}
                            className="p-1.5 bg-white/90 dark:bg-slate-900/90 rounded-full text-slate-600 dark:text-slate-300 hover:text-red-500 transition-colors"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="absolute bottom-1 right-1 px-1 py-px bg-black/60 rounded text-[8px] text-white font-medium">
                          {(file.size / 1024).toFixed(0)} Ko
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Planification */}
            <Card>
              <h2 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Planification</h2>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/30 flex items-center justify-center">
                  <CalendarClock size={18} className="text-primary-500" />
                </div>
                <div className="flex-1">
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={e => setScheduledAt(e.target.value)}
                    min={new Date().toISOString().slice(0, 16)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 transition-all"
                  />
                </div>
              </div>
              {scheduledAt && (
                <div className="mt-3 px-4 py-2 bg-primary-50 dark:bg-primary-950/20 rounded-lg">
                  <p className="text-xs text-primary-600 dark:text-primary-400 font-medium">
                    Programmé pour le {formatDate(scheduledAt)}
                  </p>
                </div>
              )}
            </Card>
          </div>

          {/* ── Sidebar ──────────────────────────────────────────────────── */}
          <div className="space-y-4">
            {/* Plateformes */}
            <Card>
              <h2 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">
                Plateformes
                {selectedPlatforms.length > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 rounded text-[9px] font-bold">
                    {selectedPlatforms.length}
                  </span>
                )}
              </h2>
              <div className="space-y-2">
                {PLATFORMS.map(p => {
                  const selected = selectedPlatforms.includes(p.id);
                  const Icon = p.icon;
                  return (
                    <button
                      key={p.id}
                      onClick={() => togglePlatform(p.id)}
                      className={cn(
                        "w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left",
                        selected
                          ? cn("ring-2", p.ring, p.bg, p.color, "border-transparent")
                          : "bg-slate-50 dark:bg-slate-800/60 border-slate-200/50 dark:border-slate-700/30 text-slate-600 dark:text-slate-300 hover:border-primary-300 dark:hover:border-primary-700"
                      )}
                    >
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center",
                        selected ? "bg-white/50 dark:bg-black/20" : "bg-slate-100 dark:bg-slate-700/50"
                      )}>
                        <Icon size={16} />
                      </div>
                      <span className="text-sm font-medium flex-1">{p.label}</span>
                      {selected && (
                        <div className="w-5 h-5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                          <div className="w-2.5 h-2.5 rounded-full bg-primary-500" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Aperçu */}
            <Card>
              <h2 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Aperçu</h2>
              {content.trim() ? (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-6">{content}</p>
                  {mediaFiles.length > 0 && (
                    <div className="flex gap-1 mt-2">
                      {mediaFiles.slice(0, 3).map((f, i) => (
                        <div key={i} className="w-12 h-12 rounded-lg bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          {f.type.startsWith('image/') ? (
                            <img src={URL.createObjectURL(f)} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex items-center justify-center h-full text-[8px] text-slate-400">🎬</div>
                          )}
                        </div>
                      ))}
                      {mediaFiles.length > 3 && (
                        <div className="w-12 h-12 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-500">
                          +{mediaFiles.length - 3}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-1 mt-2">
                    {selectedPlatforms.map(id => {
                      const p = PLATFORMS.find(pl => pl.id === id);
                      if (!p) return null;
                      const Icon = p.icon;
                      return <Icon key={id} size={12} className={p.color} />;
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <Globe size={24} className="text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-xs text-slate-400">Commencez à écrire</p>
                  <p className="text-[10px] text-slate-400/60 mt-0.5">l'aperçu apparaîtra ici</p>
                </div>
              )}
            </Card>

            {/* Actions */}
            <div className="space-y-2">
              <Button
                onClick={() => handleSubmit(true)}
                disabled={submitting || uploading || !content.trim() || selectedPlatforms.length === 0}
                variant="primary"
                className="w-full justify-center"
                size="lg"
              >
                {submitting || uploading ? (
                  <Loader2 size={16} className="animate-spin mr-2" />
                ) : (
                  <Send size={16} className="mr-2" />
                )}
                {submitting ? 'Publication...' : uploading ? 'Upload en cours...' : 'Publier maintenant'}
              </Button>
              <Button
                onClick={() => handleSubmit(false)}
                disabled={submitting || uploading || !scheduledAt || !content.trim() || selectedPlatforms.length === 0}
                variant="outline"
                className="w-full justify-center"
                size="lg"
              >
                <CalendarClock size={16} className="mr-2" />
                Programmer
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SocialNewPost;
