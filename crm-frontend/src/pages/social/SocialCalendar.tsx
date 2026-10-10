import React, { useEffect, useState, useMemo } from 'react';
import {
  ChevronLeft, ChevronRight, CalendarDays, Clock, CheckCircle2, AlertCircle, Plus,
  Send, FileText, Instagram, Twitter, Linkedin, Youtube, Facebook, Eye, Trash2, X,
} from 'lucide-react';
import { socialApi, SocialPost } from '../../services/social-api';
import { useToast } from '../../components/ui/Toast';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cn } from '../../lib/utils';

const ACCENT_MAP = {
  blue: { border: 'border-l-blue-500', iconBg: 'bg-blue-50 dark:bg-blue-950', iconText: 'text-blue-500' },
  green: { border: 'border-l-green-500', iconBg: 'bg-green-50 dark:bg-green-950', iconText: 'text-green-500' },
  slate: { border: 'border-l-slate-400', iconBg: 'bg-slate-50 dark:bg-slate-900', iconText: 'text-slate-400' },
  red: { border: 'border-l-red-500', iconBg: 'bg-red-50 dark:bg-red-950', iconText: 'text-red-500' },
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

const statusStyles: Record<string, string> = {
  published: 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  scheduled: 'bg-primary-500/20 text-primary-600 dark:text-primary-400 border-primary-500/30',
  draft: 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/20',
  failed: 'bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30',
};

const statusLabels: Record<string, string> = {
  published: 'Publié',
  scheduled: 'Programmé',
  draft: 'Brouillon',
  failed: 'Échoué',
};

const PLATFORM_ICONS: Record<string, React.FC<{ size?: number; className?: string }>> = {
  instagram: Instagram,
  x: Twitter,
  linkedin: Linkedin,
  facebook: Facebook,
  youtube: Youtube,
};

export const SocialCalendar: React.FC = () => {
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [detailPost, setDetailPost] = useState<SocialPost | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = currentDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  useEffect(() => { loadPosts(); }, [month, year]);

  const loadPosts = async () => {
    setLoading(true);
    try {
      const res = await socialApi.getPosts({ limit: 100 });
      const from = new Date(year, month, 1).toISOString();
      const to = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
      setPosts(res.posts.filter(p => {
        const d = p.scheduledAt || p.publishedAt || p.createdAt;
        return d >= from && d <= to;
      }));
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const getPostsForDay = (day: number) => {
    const dateStr = new Date(year, month, day).toISOString().split('T')[0];
    return posts.filter(p => {
      const d = (p.scheduledAt || p.publishedAt || p.createdAt).split('T')[0];
      return d === dateStr;
    });
  };

  const selectedDayPosts = useMemo(() => {
    if (selectedDay === null) return [];
    return getPostsForDay(selectedDay);
  }, [selectedDay, posts]);

  const publishedCount = posts.filter(p => p.status === 'published').length;
  const scheduledCount = posts.filter(p => p.status === 'scheduled').length;
  const draftCount = posts.filter(p => p.status === 'draft').length;
  const failedCount = posts.filter(p => p.status === 'failed').length;

  const prevMonth = () => { setCurrentDate(new Date(year, month - 1, 1)); setSelectedDay(null); };
  const nextMonth = () => { setCurrentDate(new Date(year, month + 1, 1)); setSelectedDay(null); };

  const handleDelete = async (post: SocialPost) => {
    if (!window.confirm('Supprimer ce post ?')) return;
    try {
      await socialApi.deletePost(post.id);
      setPosts(prev => prev.filter(p => p.id !== post.id));
      setDetailPost(null);
      success('Post supprimé');
    } catch {
      toastError('Erreur lors de la suppression');
    }
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="space-y-4 pb-12 relative">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <CalendarDays size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                Calendrier éditorial
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                Planifiez et visualisez vos publications
              </p>
            </div>
          </div>
        }
        right={
          <Button variant="primary" size="sm" onClick={() => navigate('/social/new')}>
            <Plus size={14} className="mr-1" /> Nouveau post
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        {/* ── KPIs ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-4 gap-3">
          <KpiCard label="Total" value={posts.length} icon={<FileText size={14} />} accent="blue" />
          <KpiCard label="Publiés" value={publishedCount} icon={<CheckCircle2 size={14} />} accent="green" />
          <KpiCard label="Programmés" value={scheduledCount} icon={<Clock size={14} />} accent="slate" />
          <KpiCard label="Échoués" value={failedCount} sub={draftCount > 0 ? `${draftCount} brouillons` : undefined} icon={<AlertCircle size={14} />} accent="red" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* ── Calendrier ──────────────────────────────────────────────── */}
          <div className="lg:col-span-2">
            <Card>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <button onClick={prevMonth} className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ChevronLeft size={18} />
                  </button>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider capitalize min-w-[140px] text-center">{monthLabel}</h2>
                  <button onClick={nextMonth} className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ChevronRight size={18} />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <div className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-emerald-500/60" /> Publié</div>
                  <div className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-primary-500/60" /> Programmé</div>
                  <div className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-slate-400/60" /> Brouillon</div>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-px bg-slate-200/60 dark:bg-slate-700/50 rounded-xl overflow-hidden">
                {['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map(d => (
                  <div key={d} className="bg-slate-50 dark:bg-slate-800/60 px-2 py-1.5 text-center text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{d}</div>
                ))}
                {Array.from({ length: firstDay }).map((_, i) => (
                  <div key={`empty-${i}`} className="bg-white dark:bg-slate-900/40 min-h-[52px] p-1" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dayPosts = getPostsForDay(day);
                  const today = new Date();
                  const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
                  const isSelected = selectedDay === day;
                  return (
                    <div
                      key={day}
                      onClick={() => setSelectedDay(isSelected ? null : day)}
                      className={cn(
                        "bg-white dark:bg-slate-900/40 min-h-[52px] p-1 border-t border-slate-100 dark:border-slate-800/50 cursor-pointer transition-all",
                        isToday && !isSelected && "ring-2 ring-primary-500/40 ring-inset",
                        isSelected && "bg-primary-50 dark:bg-primary-900/10 ring-2 ring-primary-500 ring-inset"
                      )}
                    >
                      <span className={cn(
                        "text-[10px] font-medium",
                        isToday ? "text-primary-600 dark:text-primary-400 font-black" : "text-slate-600 dark:text-slate-400"
                      )}>{day}</span>
                      <div className="mt-0.5 space-y-px">
                        {dayPosts.slice(0, 2).map(post => (
                          <div key={post.id} className={`px-1 py-px rounded text-[8px] font-medium truncate border ${statusStyles[post.status] || statusStyles.draft}`}>
                            {post.content.slice(0, 18)}...
                          </div>
                        ))}
                        {dayPosts.length > 2 && (
                          <div className="text-[8px] text-slate-400 font-medium px-0.5">+{dayPosts.length - 2}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* ── Détail jour sélectionné ────────────────────────────────── */}
          <div className="lg:col-span-1">
            <Card className="h-full">
              {selectedDay === null ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <CalendarDays size={32} className="text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Sélectionnez un jour</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Cliquez sur une case du calendrier</p>
                </div>
              ) : selectedDayPosts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <FileText size={32} className="text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Aucun post</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{selectedDay} {monthLabel}</p>
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate('/social/new')}>
                    <Plus size={12} className="mr-1" /> Créer un post
                  </Button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">
                      {selectedDay} {monthLabel}
                    </h3>
                    <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                      {selectedDayPosts.length} post{selectedDayPosts.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {selectedDayPosts.map(post => (
                      <div
                        key={post.id}
                        onClick={() => setDetailPost(post)}
                        className="p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/50 hover:border-primary-300 dark:hover:border-primary-700 cursor-pointer transition-all group"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-2 flex-1">
                            {post.content.slice(0, 80)}{post.content.length > 80 ? '...' : ''}
                          </p>
                          <span className={`shrink-0 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase border ${statusStyles[post.status] || statusStyles.draft}`}>
                            {statusLabels[post.status] || post.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1">
                            {post.platforms?.slice(0, 3).map(p => {
                              const Icon = PLATFORM_ICONS[p];
                              return Icon ? <Icon key={p} size={10} className="text-slate-400" /> : null;
                            })}
                            {post.platforms?.length > 3 && (
                              <span className="text-[8px] text-slate-400">+{post.platforms.length - 3}</span>
                            )}
                          </div>
                          <span className="text-[9px] text-slate-400">
                            {post.scheduledAt ? formatDate(post.scheduledAt) : formatDate(post.createdAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>

      {/* ── Post Detail Modal ──────────────────────────────────────────── */}
      {detailPost && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-8" onClick={() => setDetailPost(null)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-primary-500" />
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${statusStyles[detailPost.status] || statusStyles.draft}`}>
                  {statusLabels[detailPost.status] || detailPost.status}
                </span>
              </div>
              <button onClick={() => setDetailPost(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{detailPost.content}</p>

              {detailPost.media?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {detailPost.media.map((url, i) => (
                    <img key={i} src={url} alt="" className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Plateformes :</span>
                {detailPost.platforms?.map(p => {
                  const Icon = PLATFORM_ICONS[p];
                  return (
                    <span key={p} className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[10px] font-medium text-slate-600 dark:text-slate-400">
                      {Icon && <Icon size={10} />} {p}
                    </span>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Créé</span>
                  <p className="text-slate-700 dark:text-slate-300">{formatDate(detailPost.createdAt)}</p>
                </div>
                {detailPost.scheduledAt && (
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Programmé</span>
                    <p className="text-slate-700 dark:text-slate-300">{formatDate(detailPost.scheduledAt)}</p>
                  </div>
                )}
                {detailPost.publishedAt && (
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Publié</span>
                    <p className="text-slate-700 dark:text-slate-300">{formatDate(detailPost.publishedAt)}</p>
                  </div>
                )}
              </div>

              {detailPost.stats && (
                <div className="flex gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {detailPost.stats.likes != null && <span className="text-xs text-slate-500">❤️ {detailPost.stats.likes}</span>}
                  {detailPost.stats.comments != null && <span className="text-xs text-slate-500">💬 {detailPost.stats.comments}</span>}
                  {detailPost.stats.shares != null && <span className="text-xs text-slate-500">🔄 {detailPost.stats.shares}</span>}
                  {detailPost.stats.impressions != null && <span className="text-xs text-slate-500">👁️ {detailPost.stats.impressions}</span>}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
              <Button variant="outline" size="sm" onClick={() => handleDelete(detailPost)}>
                <Trash2 size={12} className="mr-1" /> Supprimer
              </Button>
              <Button variant="primary" size="sm" onClick={() => setDetailPost(null)}>
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocialCalendar;
