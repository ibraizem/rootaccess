import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, CheckCircle2, Clock, Heart, Eye, Share2, ArrowUpRight,
  Plus, RefreshCw, Users, MessageCircle, Layout,
} from 'lucide-react';
import { socialApi, SocialPost, SocialProfile, AnalyticsSummary } from '../../services/social-api';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

const providerColors: Record<string, string> = {
  instagram: 'from-pink-500 to-purple-600', x: 'from-slate-800 to-slate-700',
  twitter: 'from-sky-500 to-blue-600', linkedin: 'from-blue-600 to-blue-800',
  facebook: 'from-blue-500 to-blue-700', youtube: 'from-red-500 to-red-700',
  tiktok: 'from-slate-900 to-pink-600', pinterest: 'from-red-500 to-red-600',
  threads: 'from-slate-900 to-slate-800', bluesky: 'from-sky-400 to-blue-500',
  discord: 'from-indigo-500 to-indigo-700', telegram: 'from-blue-400 to-blue-600',
};

const getProviderColor = (provider: string) => providerColors[provider] || 'from-blue-500 to-indigo-600';

import { cn } from '../../lib/utils';
import { SocialAnalytics } from './SocialAnalytics';
import { DashboardKPI } from '../../components/dashboard/DashboardKPI';

export const SocialDashboard: React.FC<{ isTab?: boolean }> = ({ isTab }) => {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [recentPosts, setRecentPosts] = useState<SocialPost[]>([]);
  const [profiles, setProfiles] = useState<SocialProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'OVERVIEW' | 'ANALYTICS'>('OVERVIEW');

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [a, p, postsRes] = await Promise.all([
        socialApi.getAnalytics(), socialApi.getProfiles(), socialApi.getPosts({ limit: 5 })
      ]);
      setAnalytics(a); setProfiles(p); setRecentPosts(postsRes.posts);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const formatNumber = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return n.toString();
  };

  const statsCards = [
    { label: 'Posts publiés', value: analytics?.publishedPosts ?? 0, icon: CheckCircle2, change: '+12%', color: 'green' as const },
    { label: 'Programmés', value: analytics?.scheduledPosts ?? 0, icon: Clock, change: '+5%', color: 'blue' as const },
    { label: 'Engagements', value: analytics?.totalEngagement ?? 0, icon: Heart, change: '+8%', color: 'red' as const },
    { label: 'Impressions', value: analytics?.impressions ?? 0, icon: Eye, change: undefined, color: 'purple' as const },
  ];

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      {!isTab ? (
        <PageHeader
          left={
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-primary-500" />
              <div>
                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                  Allax Social Media
                </h1>
                <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                  Gérez vos publications sur tous vos réseaux sociaux
                </p>
              </div>
            </div>
          }
          right={
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={loadData}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </Button>
              <Button variant="primary" size="sm" onClick={() => navigate('/social/new')}>
                <Plus size={14} className="mr-1" /> Nouveau post
              </Button>
            </div>
          }
        />
      ) : null}

      {/* Sub-tabs for Overview / Analytics */}
      <div className="border-b border-slate-200 dark:border-slate-800 -mx-4 px-4 mb-3">
        <div className="flex gap-4">
          <button
            onClick={() => setSubTab('OVERVIEW')}
            className={cn(
              "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
              subTab === 'OVERVIEW'
                ? "border-primary-500 text-primary-600 dark:text-primary-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            <Layout size={14} />
            Vue d'ensemble
          </button>
          <button
            onClick={() => setSubTab('ANALYTICS')}
            className={cn(
              "py-2 px-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
              subTab === 'ANALYTICS'
                ? "border-primary-500 text-primary-600 dark:text-primary-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            <BarChart3 size={14} />
            Analytiques
          </button>
        </div>
      </div>

      {subTab === 'ANALYTICS' ? (
        <SocialAnalytics isTab />
      ) : (
        <div className={isTab ? "w-full mt-2 relative z-10 space-y-4" : "max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4"}>
          <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {statsCards.map((card, idx) => (
          <DashboardKPI
            key={card.label}
            index={idx}
            title={card.label}
            value={loading ? '...' : card.value}
            subValue={card.change ? `${card.change} VS MOIS DERNIER` : undefined}
            icon={card.icon}
            color={card.color}
          />
        ))}
      </div>

      <div className="w-full">
        <motion.div variants={item} className="space-y-4">
          <Card noPadding className="overflow-hidden flex flex-col border-slate-200/60 dark:border-slate-800/60 shadow-lg shadow-slate-200/20 dark:shadow-none">
            <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-sm">
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <div className="p-1 bg-primary-500 rounded-md text-white shadow-lg shadow-primary-500/20">
                  <Share2 size={12} />
                </div>
                Posts récents
              </h3>
              <button
                onClick={() => navigate('/social/calendar')}
                className="text-[9px] font-black text-primary-500 uppercase tracking-widest hover:text-primary-600 transition-colors"
              >
                Voir tout
              </button>
            </div>
            <div className="p-3 space-y-2">
              {recentPosts.map((post) => (
                <div key={post.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/30">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2">{post.content}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${post.status === 'published' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : post.status === 'scheduled' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20'}`}>{post.status}</span>
                      {post.platforms.map((p) => <span key={p} className={`px-2 py-0.5 rounded-md text-[9px] font-bold bg-gradient-to-r ${getProviderColor(p)} text-white`}>{p}</span>)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>
      </div>
      </motion.div>
      </div>
      )}
    </div>
  );
};

export default SocialDashboard;
