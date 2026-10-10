import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  Image, Upload, Trash2, Loader2, Grid3X3, List, Video, Search, X,
  CheckSquare, Square, Eye, FileImage,
} from 'lucide-react';
import { socialApi, MediaItem } from '../../services/social-api';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { cn } from '../../lib/utils';

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
  violet: { border: 'border-l-violet-500', iconBg: 'bg-violet-50 dark:bg-violet-950', iconText: 'text-violet-500' },
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: keyof typeof ACCENT_MAP;
}> = ({ label, value, sub, icon, accent = 'blue' }) => {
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

export const SocialMedia: React.FC = () => {
  const { success, error: toastError } = useToast();
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [dragOver, setDragOver] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { loadMedia(); }, []);

  const loadMedia = async () => {
    setLoading(true);
    try { setMedia(await socialApi.getMedia()); }
    catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await socialApi.uploadMedia(file);
      }
      success(`${files.length} fichier(s) uploadé(s)`);
      loadMedia();
    } catch (e) {
      toastError("Erreur lors de l'upload");
    } finally { setUploading(false); }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Supprimer "${name}" ?`)) return;
    try {
      await socialApi.deleteMedia(id);
      setMedia(prev => prev.filter(m => m.id !== id));
      setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
      success('Fichier supprimé');
    } catch (e) {
      toastError('Erreur lors de la suppression');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Supprimer ${selectedIds.size} fichier(s) ?`)) return;
    try {
      for (const id of selectedIds) {
        await socialApi.deleteMedia(id);
      }
      setMedia(prev => prev.filter(m => !selectedIds.has(m.id)));
      success(`${selectedIds.size} fichier(s) supprimé(s)`);
      setSelectedIds(new Set());
    } catch (e) {
      toastError('Erreur lors de la suppression');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map(m => m.id)));
    }
  };

  const filtered = useMemo(() => {
    let items = media;
    if (typeFilter !== 'all') items = items.filter(m => m.type === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter(m => m.name.toLowerCase().includes(q));
    }
    return items;
  }, [media, typeFilter, search]);

  const formatSize = (bytes: number) => {
    if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${bytes} B`;
  };

  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

  const imageCount = media.filter(m => m.type === 'image').length;
  const videoCount = media.filter(m => m.type === 'video').length;

  return (
    <div className="space-y-4 pb-12 relative">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Image size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Médiathèque
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Gérez vos images et vidéos
              </p>
            </div>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            {selectedIds.size > 0 && (
              <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                <Trash2 size={13} className="mr-1" /> Supprimer ({selectedIds.size})
              </Button>
            )}
            <div className="flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  "p-1.5 rounded-md transition-all",
                  viewMode === 'grid'
                    ? "bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                )}
              >
                <Grid3X3 size={14} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  "p-1.5 rounded-md transition-all",
                  viewMode === 'list'
                    ? "bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-sm"
                    : "text-slate-400 hover:text-slate-600"
                )}
              >
                <List size={14} />
              </button>
            </div>
            <label className="flex items-center gap-2 px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-all shadow-lg shadow-primary-500/20 font-medium text-xs cursor-pointer">
              {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
              Upload
              <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" onChange={e => handleUpload(e.target.files)} className="hidden" />
            </label>
          </div>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {/* ── KPIs ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3">
          <KpiCard label="Total" value={media.length} icon={<FileImage size={14} />} accent="blue" />
          <KpiCard label="Images" value={imageCount} icon={<Image size={14} />} accent="green" />
          <KpiCard label="Vidéos" value={videoCount} icon={<Video size={14} />} accent="violet" />
        </div>

        {/* ── Filtres ────────────────────────────────────────────────────── */}
        <Card>
          <div className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher un fichier..."
              />
            </div>
            <div className="flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              {(['all', 'image', 'video'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={cn(
                    "px-3 py-1.5 rounded-md text-[10px] font-black uppercase transition-all",
                    typeFilter === t
                      ? "bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-sm"
                      : "text-slate-400 hover:text-slate-600"
                  )}
                >
                  {t === 'all' ? 'Tous' : t === 'image' ? 'Images' : 'Vidéos'}
                </button>
              ))}
            </div>
            {filtered.length > 0 && (
              <button
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
              >
                {selectedIds.size === filtered.length ? <CheckSquare size={14} /> : <Square size={14} />}
                {selectedIds.size === filtered.length ? 'Tout désélectionner' : 'Tout sélectionner'}
              </button>
            )}
          </div>
        </Card>

        {/* ── Drop zone ──────────────────────────────────────────────────── */}
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
          className={cn(
            "border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer",
            dragOver
              ? "border-primary-500 bg-primary-50 dark:bg-primary-900/10"
              : "border-slate-200 dark:border-slate-700 hover:border-primary-300 dark:hover:border-primary-700"
          )}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={24} className={cn("mx-auto mb-2", dragOver ? "text-primary-500" : "text-slate-400")} />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {uploading ? 'Upload en cours...' : 'Glissez-déposez vos fichiers ici ou cliquez pour parcourir'}
          </p>
        </div>

        {/* ── Contenu ────────────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-primary-500" />
          </div>
        ) : filtered.length === 0 ? (
          <Card className="text-center py-16">
            <Image size={48} className="mx-auto text-slate-300 dark:text-slate-600 mb-4" />
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {search || typeFilter !== 'all' ? 'Aucun résultat' : 'Aucun média'}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
              {search || typeFilter !== 'all' ? 'Essayez avec d\'autres filtres' : 'Glissez-déposez des fichiers ou cliquez sur Upload'}
            </p>
          </Card>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filtered.map(m => (
              <div
                key={m.id}
                className={cn(
                  "group relative aspect-square bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden border-2 transition-all cursor-pointer",
                  selectedIds.has(m.id)
                    ? "border-primary-500 ring-2 ring-primary-500/20"
                    : "border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                )}
                onClick={() => toggleSelect(m.id)}
              >
                {m.type === 'image' ? (
                  <img src={m.thumbnail || m.url} alt={m.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <Video size={32} className="text-slate-400" />
                  </div>
                )}
                {/* Selection checkbox */}
                <div className={cn(
                  "absolute top-2 left-2 w-5 h-5 rounded-md flex items-center justify-center transition-all",
                  selectedIds.has(m.id)
                    ? "bg-primary-500 text-white"
                    : "bg-white/80 dark:bg-slate-900/80 text-slate-400 opacity-0 group-hover:opacity-100"
                )}>
                  {selectedIds.has(m.id) ? <CheckSquare size={12} /> : <Square size={12} />}
                </div>
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-3 flex flex-col justify-end">
                  <p className="text-xs text-white font-medium truncate">{m.name}</p>
                  <p className="text-[10px] text-white/60">{formatSize(m.size)}</p>
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); setPreviewItem(m); }}
                      className="p-1.5 bg-white/20 text-white rounded-lg hover:bg-white/30 transition-colors"
                    >
                      <Eye size={12} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(m.id, m.name); }}
                      className="p-1.5 bg-red-500/80 text-white rounded-lg hover:bg-red-600 transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Card noPadding className="overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200/60 dark:border-slate-700/50">
                  <th className="w-10 px-4 py-3">
                    <button onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-600">
                      {selectedIds.size === filtered.length && filtered.length > 0
                        ? <CheckSquare size={14} className="text-primary-500" />
                        : <Square size={14} />}
                    </button>
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Fichier</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Taille</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Date</th>
                  <th className="text-right px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.map(m => (
                  <tr
                    key={m.id}
                    className={cn(
                      "border-b border-slate-100 dark:border-slate-800/50 transition-colors cursor-pointer",
                      selectedIds.has(m.id)
                        ? "bg-primary-50 dark:bg-primary-900/10"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/30"
                    )}
                    onClick={() => toggleSelect(m.id)}
                  >
                    <td className="px-4 py-3">
                      {selectedIds.has(m.id)
                        ? <CheckSquare size={14} className="text-primary-500" />
                        : <Square size={14} className="text-slate-300" />}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {m.type === 'image' ? (
                          <img src={m.thumbnail || m.url} alt={m.name} className="w-10 h-10 rounded-lg object-cover" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                            <Video size={18} className="text-slate-400" />
                          </div>
                        )}
                        <span className="text-sm font-medium text-slate-900 dark:text-white truncate max-w-[200px]">{m.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 capitalize">{m.type}</td>
                    <td className="px-4 py-3 text-slate-500">{formatSize(m.size)}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(m.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={(e) => { e.stopPropagation(); setPreviewItem(m); }}
                          className="p-1.5 text-slate-400 hover:text-primary-500 transition-colors rounded-lg hover:bg-primary-500/10"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDelete(m.id, m.name); }}
                          className="p-1.5 text-slate-400 hover:text-red-500 transition-colors rounded-lg hover:bg-red-500/10"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>

      {/* ── Preview Modal ──────────────────────────────────────────────── */}
      {previewItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-8" onClick={() => setPreviewItem(null)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative max-w-4xl max-h-[80vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-3 min-w-0">
                <FileImage size={16} className="text-primary-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{previewItem.name}</p>
                  <p className="text-[10px] text-slate-400">{formatSize(previewItem.size)} · {formatDate(previewItem.createdAt)}</p>
                </div>
              </div>
              <button onClick={() => setPreviewItem(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[60vh] overflow-auto">
              {previewItem.type === 'image' ? (
                <img src={previewItem.url} alt={previewItem.name} className="max-w-full max-h-[60vh] object-contain rounded-lg" />
              ) : (
                <video src={previewItem.url} controls className="max-w-full max-h-[60vh] rounded-lg" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocialMedia;
