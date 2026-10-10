import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3, TrendingUp, Users, Heart, Eye, Share2,
  ArrowUpRight, ArrowDownRight, RefreshCw,
} from 'lucide-react';
import { socialApi, AnalyticsSummary } from '../../services/social-api';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { DashboardKPI } from '../../components/dashboard/DashboardKPI';
import { Card } from '../../components/ui/Card';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.04 } } };
const item = { hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } };

const providerColors: Record<string, string> = {
  instagram: 'from-pink-500 to-purple-600', x: 'from-slate-800 to-slate-700',
  linkedin: 'from-blue-600 to-blue-800', facebook: 'from-blue-500 to-blue-700',
  youtube: 'from-red-500 to-red-700', tiktok: 'from-slate-900 to-pink-600',
};

export const SocialAnalytics: React.FC<{ isTab?: boolean }> = ({ isTab }) => {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('');

  useEffect(() => { loadAnalytics(); }, []);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const data = await socialApi.getAnalytics(selectedPlatform ? { platform: selectedPlatform } : undefined);
      setAnalytics(data);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  const formatNumber = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return n.toString();
  };

  const kpiCards = analytics ? [
    { label: 'Posts publiés', value: analytics.publishedPosts, icon: BarChart3, change: '+12%', color: 'green' as const },
    { label: 'Engagement total', value: analytics.totalEngagement, icon: Heart, change: '+8%', color: 'red' as const },
    { label: 'Impressions', value: analytics.impressions, icon: Eye, change: '+23%', color: 'purple' as const },
    { label: 'Croissance followers', value: analytics.followersGrowth, icon: TrendingUp, change: '+5%', color: 'blue' as const },
  ] : [];

  return (
    <div className="space-y-4 pb-12 relative">
      {/* Glow decorative element */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-500/10 blur-[120px] rounded-full -mr-64 -mt-32 pointer-events-none" />

      {!isTab ? (
        <PageHeader
          left={
            <div className="flex items-center gap-2">
              <TrendingUp size={16} className="text-primary-500" />
              <div>
                <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                  Analytiques
                </h1>
                <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                  Performances de vos publications sur tous les réseaux
                </p>
              </div>
            </div>
          }
          right={
            <Button variant="ghost" size="sm" onClick={loadAnalytics}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </Button>
          }
        />
      ) : null}

      <div className={isTab ? "w-full mt-2 relative z-10 space-y-4" : "max-w-7xl mx-auto px-4 w-full mt-6 relative z-10 space-y-4"}>
        <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpiCards.map((kpi, idx) => (
          <DashboardKPI
            key={kpi.label}
            index={idx}
            title={kpi.label}
            value={loading ? '...' : formatNumber(kpi.value)}
            subValue={kpi.change ? `${kpi.change} VS MOIS DERNIER` : undefined}
            icon={kpi.icon}
            color={kpi.color}
          />
        ))}
      </div>

      {/* Platform breakdown */}
      <motion.div variants={item}>
        <Card noPadding className="overflow-hidden flex flex-col border-slate-200/60 dark:border-slate-800/60 shadow-lg shadow-slate-200/20 dark:shadow-none">
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-sm">
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <div className="p-1 bg-primary-500 rounded-md text-white shadow-lg shadow-primary-500/20">
                <Share2 size={12} />
              </div>
              Par plateforme
            </h3>
          </div>
          <div className="p-4 space-y-4">
            {analytics?.byPlatform.map(p => (
              <div key={p.platform} className="flex items-center gap-4">
                <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${providerColors[p.platform] || 'from-blue-500 to-indigo-600'} flex items-center justify-center text-white text-xs font-bold`}>
                  {p.platform[0].toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-slate-900 dark:text-white capitalize">{p.platform}</span>
                    <span className="text-xs text-slate-500">{formatNumber(p.posts)} posts</span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${providerColors[p.platform] || 'from-blue-500 to-indigo-600'}`}
                      style={{ width: `${Math.min(100, (p.engagement / (analytics?.totalEngagement || 1)) * 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-xs text-slate-500">
                    <span>{formatNumber(p.engagement)} engagements</span>
                    <span>{formatNumber(p.followers)} followers</span>
                  </div>
                </div>
              </div>
            ))}
            {(!analytics?.byPlatform || analytics.byPlatform.length === 0) && (
              <p className="text-sm text-slate-400 text-center py-8">Aucune donnée disponible</p>
            )}
          </div>
        </Card>
      </motion.div>
      </motion.div>
      </div>
    </div>
  );
};

export default SocialAnalytics;
