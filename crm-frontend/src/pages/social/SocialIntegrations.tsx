import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  Share2,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Wifi,
  WifiOff,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { socialApi, SocialProfile, SocialProvider } from '../../services/social-api';
import { useToast } from '../../components/ui/Toast';
import clsx from 'clsx';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmModal } from '../../components/ui/ConfirmModal';

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.03 } },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

const PROVIDER_COLORS: Record<string, string> = {
  instagram: 'from-pink-500 to-purple-600',
  x: 'from-slate-800 to-slate-700',
  linkedin: 'from-blue-600 to-blue-800',
  'linkedin-page': 'from-blue-600 to-blue-800',
  facebook: 'from-blue-500 to-blue-700',
  youtube: 'from-red-500 to-red-700',
  tiktok: 'from-slate-900 to-pink-600',
  pinterest: 'from-red-500 to-red-600',
  threads: 'from-slate-900 to-slate-800',
  bluesky: 'from-sky-400 to-blue-500',
  discord: 'from-indigo-500 to-indigo-700',
  slack: 'from-green-500 to-green-600',
  telegram: 'from-blue-400 to-blue-600',
  medium: 'from-slate-800 to-slate-700',
  wordpress: 'from-blue-700 to-blue-900',
  reddit: 'from-orange-500 to-orange-700',
  dribbble: 'from-pink-500 to-purple-600',
  kick: 'from-green-400 to-green-600',
  twitch: 'from-purple-500 to-purple-700',
  mastodon: 'from-blue-500 to-purple-600',
  lemmy: 'from-orange-500 to-red-600',
  farcaster: 'from-violet-500 to-purple-700',
  nostr: 'from-orange-400 to-orange-600',
  vk: 'from-blue-500 to-blue-700',
  devto: 'from-slate-800 to-slate-900',
  hashnode: 'from-blue-500 to-blue-700',
  listmonk: 'from-red-500 to-red-600',
  moltbook: 'from-amber-500 to-orange-600',
  whop: 'from-slate-800 to-indigo-700',
  skool: 'from-yellow-400 to-yellow-600',
  mewe: 'from-teal-500 to-teal-700',
  gmb: 'from-blue-400 to-green-500',
  'instagram-standalone': 'from-pink-500 to-purple-600',
};

const PROVIDER_DESCRIPTIONS: Record<string, string> = {
  instagram: 'Posts, Stories, Reels',
  x: 'Tweets, Threads',
  linkedin: 'Posts, Pages, Articles',
  'linkedin-page': 'Company Page Posts',
  facebook: 'Pages, Groups',
  youtube: 'Vidéos, Shorts',
  tiktok: 'Vidéos courtes',
  pinterest: 'Pins, Boards',
  threads: 'Posts',
  bluesky: 'Posts',
  discord: 'Messages, Channels',
  slack: 'Messages, Canaux',
  telegram: 'Messages, Channels',
  medium: 'Articles',
  wordpress: 'Articles, Blog',
  reddit: 'Posts, Communautés',
  dribbble: 'Designs',
  kick: 'Live Streaming',
  twitch: 'Live Streaming',
  mastodon: 'Posts (Fediverse)',
  lemmy: 'Communautés (Fediverse)',
  farcaster: 'Posts (Web3)',
  nostr: 'Posts (Decentralized)',
  vk: 'Posts, Communautés',
  devto: 'Articles Tech',
  hashnode: 'Articles Tech',
  listmonk: 'Email Newsletters',
  moltbook: 'Posts (Web3)',
  whop: 'Communauté',
  skool: 'Communauté',
  mewe: 'Posts, Groupes',
  gmb: 'Google Business Posts',
  'instagram-standalone': 'Instagram Direct',
};

function ProviderIcon({ identifier, name, size = 40 }: { identifier: string; name?: string; size?: number }) {
  const [imgError, setImgError] = useState(false);
  const color = PROVIDER_COLORS[identifier] || 'from-blue-500 to-indigo-600';
  const letter = (name || identifier)[0]?.toUpperCase() || '?';

  if (imgError) {
    return (
      <div
        className={clsx('rounded-xl bg-gradient-to-br flex items-center justify-center text-white font-bold', color)}
        style={{ width: size, height: size, fontSize: size * 0.4 }}
      >
        {letter}
      </div>
    );
  }

  return (
    <img
      src={`/icons/platforms/${identifier}.png`}
      alt={name || identifier}
      className="rounded-xl object-cover"
      style={{ width: size, height: size }}
      onError={() => setImgError(true)}
    />
  );
}

function SkeletonCard({ variant }: { variant: 'connected' | 'available' }) {
  return (
    <div className={clsx(
      'animate-pulse rounded-xl border border-slate-200/50 dark:border-slate-700/30',
      variant === 'connected' ? 'flex items-center gap-3 p-3' : 'p-4'
    )}>
      <div className="rounded-xl bg-slate-200 dark:bg-slate-700" style={{ width: 40, height: 40 }} />
      <div className="flex-1 space-y-2">
        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-2/3" />
        <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-1/2" />
      </div>
      {variant === 'available' && (
        <div className="h-8 bg-slate-200 dark:bg-slate-700 rounded-lg w-full mt-3" />
      )}
    </div>
  );
}

export const SocialIntegrations: React.FC = () => {
  const { t } = useTranslation();
  const { success: toastSuccess, error: toastError } = useToast();
  const [profiles, setProfiles] = useState<SocialProfile[]>([]);
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<{ id: string; name: string; provider: string } | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [profilesData, providersData] = await Promise.allSettled([
        socialApi.getProfiles(),
        socialApi.getProviders(),
      ]);
      if (profilesData.status === 'fulfilled') {
        setProfiles(profilesData.value);
      } else {
        console.error('Failed to load profiles:', profilesData.reason);
      }
      if (providersData.status === 'fulfilled') {
        setProviders(providersData.value);
      } else {
        console.error('Failed to load providers:', providersData.reason);
      }
    } catch (e) {
      console.error('Failed to load integrations data:', e);
      toastError(t('socialIntegrations.loadError', 'Erreur de chargement des intégrations'));
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = useCallback(async (provider: string) => {
    setConnecting(provider);
    try {
      const url = await socialApi.connectProfile(provider);
      const popup = window.open(url, '_blank', 'width=600,height=700');
      if (!popup) {
        toastError(t('socialIntegrations.popupBlocked', 'Pop-up bloqué. Autorisez les pop-ups pour ce site et réessayez.'));
        setConnecting(null);
        return;
      }
      const pollTimer = setInterval(() => {
        try {
          if (popup.closed) {
            clearInterval(pollTimer);
            setConnecting(null);
            loadData();
          }
        } catch {
          clearInterval(pollTimer);
        }
      }, 1000);
    } catch (e) {
      toastError(t('socialIntegrations.connectError', 'Erreur de connexion à {{provider}}', { provider }));
      setConnecting(null);
    }
  }, [t]);

  const handleDisconnect = useCallback(async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    try {
      await socialApi.disconnectProfile(disconnectTarget.id);
      setProfiles(prev => prev.filter(p => p.id !== disconnectTarget.id));
      toastSuccess(t('socialIntegrations.disconnected', '{{name}} déconnecté', { name: disconnectTarget.name }));
      setDisconnectTarget(null);
    } catch (e) {
      toastError(t('socialIntegrations.disconnectError', 'Erreur lors de la déconnexion'));
    } finally {
      setDisconnecting(false);
    }
  }, [disconnectTarget, t]);

  const connectedMap = useMemo(() => {
    const map = new Map<string, SocialProfile>();
    for (const p of profiles) map.set(p.provider, p);
    return map;
  }, [profiles]);

  const visibleProviders = useMemo(() => {
    return providers.filter(p => !p.isWeb3 && !p.isChromeExtension);
  }, [providers]);

  const connectedCount = profiles.length;

  return (
    <div className="space-y-4 pb-12">
      <PageHeader
        left={
          <div className="flex items-center gap-2">
            <Share2 size={16} className="text-primary-500" />
            <div>
              <h1 className="text-sm font-bold text-primary-600 dark:text-primary-400 leading-tight">
                {t('socialIntegrations.title', 'Intégrations')}
              </h1>
              <p className="text-[10px] text-primary-600 dark:text-primary-400 font-medium">
                {t('socialIntegrations.subtitle', 'Connectez vos réseaux sociaux pour publier et analyser vos performances')}
              </p>
            </div>
          </div>
        }
        right={
          <Button variant="ghost" size="sm" onClick={loadData}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </Button>
        }
      />

      <div className="max-w-7xl mx-auto px-4 w-full mt-4 space-y-4">
        <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">

          {/* Connected Accounts */}
          <motion.div variants={item}>
            <Card noPadding className="overflow-hidden flex flex-col border-slate-200/60 dark:border-slate-800/60 shadow-lg shadow-slate-200/20 dark:shadow-none">
              <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-sm">
                <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <div className="p-1 bg-primary-500 rounded-md text-white shadow-lg shadow-primary-500/20">
                    <Share2 size={12} />
                  </div>
                  {t('socialIntegrations.connectedTitle', 'Comptes connectés')} ({connectedCount})
                </h3>
              </div>
              <div className="p-4">
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[1, 2, 3].map(i => <SkeletonCard key={i} variant="connected" />)}
                  </div>
                ) : profiles.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 mb-3">
                      <WifiOff size={24} className="text-slate-400" />
                    </div>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {t('socialIntegrations.emptyConnected', 'Aucun compte connecté')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-500">
                      {t('socialIntegrations.emptyConnectedHint', 'Connectez un réseau social ci-dessous pour commencer')}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {profiles.map((profile) => {
                      const providerMeta = providers.find(p => p.identifier === profile.provider);
                      return (
                        <motion.div
                          key={profile.id}
                          layout
                          className={clsx(
                            'flex items-center gap-3 p-3 rounded-xl border transition-all',
                            profile.active
                              ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/50 dark:border-slate-700/30'
                              : 'bg-amber-50/50 dark:bg-amber-900/10 border-amber-200/50 dark:border-amber-800/30'
                          )}
                        >
                          <div className="relative shrink-0">
                            <ProviderIcon identifier={profile.provider} name={profile.name} size={40} />
                            {profile.avatar && profile.avatar !== '/no-picture.jpg' && (
                              <img
                                src={profile.avatar}
                                alt=""
                                className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-slate-800 object-cover"
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{profile.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize flex items-center gap-1">
                              {providerMeta?.name || profile.provider}
                              {profile.username && <span className="truncate">• @{profile.username}</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {profile.refreshNeeded ? (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400" title={t('socialIntegrations.tokenExpiring', 'Le token expire bientôt')}>
                                <Clock size={12} />
                              </span>
                            ) : profile.active ? (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400" title={t('socialIntegrations.active', 'Actif')}>
                                <Wifi size={12} />
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-red-500" title={t('socialIntegrations.inactive', 'Inactif')}>
                                <WifiOff size={12} />
                              </span>
                            )}
                            <button
                              onClick={() => setDisconnectTarget({ id: profile.id, name: profile.name, provider: profile.provider })}
                              className="p-1.5 text-slate-400 hover:text-red-500 transition-colors rounded-lg hover:bg-red-500/10"
                              title={t('socialIntegrations.disconnect', 'Déconnecter')}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          </motion.div>

          {/* Available Providers */}
          <motion.div variants={item}>
            <Card noPadding className="overflow-hidden flex flex-col border-slate-200/60 dark:border-slate-800/60 shadow-lg shadow-slate-200/20 dark:shadow-none">
              <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-sm">
                <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <div className="p-1 bg-primary-500 rounded-md text-white shadow-lg shadow-primary-500/20">
                    <Plus size={12} />
                  </div>
                  {t('socialIntegrations.availableTitle', 'Plateformes disponibles')}
                </h3>
                <span className="text-[10px] text-slate-500 font-medium">{visibleProviders.length} {t('socialIntegrations.platforms', 'plateformes')}</span>
              </div>
              <div className="p-4">
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <SkeletonCard key={i} variant="available" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {visibleProviders.map((provider) => {
                      const isConnected = connectedMap.has(provider.identifier);
                      const connectedProfile = connectedMap.get(provider.identifier);
                      const color = PROVIDER_COLORS[provider.identifier] || 'from-blue-500 to-indigo-600';
                      const description = PROVIDER_DESCRIPTIONS[provider.identifier] || provider.toolTip || '';

                      return (
                        <div
                          key={provider.identifier}
                          className={clsx(
                            'relative p-4 rounded-xl border transition-all group',
                            isConnected
                              ? 'bg-emerald-500/5 border-emerald-500/20'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/50 dark:border-slate-700/30 hover:border-blue-500/30 hover:shadow-md'
                          )}
                        >
                          {isConnected && (
                            <div className="absolute top-3 right-3">
                              <CheckCircle2 size={16} className="text-emerald-500" />
                            </div>
                          )}
                          <ProviderIcon identifier={provider.identifier} name={provider.name} size={40} />
                          <div className="mt-3">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-0.5">{provider.name}</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 line-clamp-1">{description}</p>
                          </div>
                          {provider.isExternal && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-blue-500 mb-2">
                              <ArrowUpRight size={10} />
                              {t('socialIntegrations.external', 'Externe')}
                            </span>
                          )}
                          <button
                            onClick={() => {
                              if (isConnected && connectedProfile) {
                                setDisconnectTarget({ id: connectedProfile.id, name: connectedProfile.name, provider: provider.identifier });
                              } else {
                                handleConnect(provider.identifier);
                              }
                            }}
                            disabled={connecting === provider.identifier}
                            className={clsx(
                              'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all border',
                              isConnected
                                ? 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20'
                                : 'bg-blue-600 text-white border-transparent hover:bg-blue-700 shadow-lg shadow-blue-500/20'
                            )}
                          >
                            {connecting === provider.identifier ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : isConnected ? (
                              <><Trash2 size={14} /> {t('socialIntegrations.disconnectBtn', 'Déconnecter')}</>
                            ) : (
                              <><Plus size={14} /> {t('socialIntegrations.connectBtn', 'Connecter')}</>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          </motion.div>
        </motion.div>
      </div>

      {/* Disconnect Confirmation Modal */}
      <ConfirmModal
        isOpen={!!disconnectTarget}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={handleDisconnect}
        title={t('socialIntegrations.disconnectModalTitle', 'Déconnecter ce compte ?')}
        message={
          disconnectTarget
            ? t('socialIntegrations.disconnectModalMessage', 'Voulez-vous vraiment déconnecter {{name}} ? Les posts planifiés sur ce compte ne seront plus publiés.', { name: disconnectTarget.name })
            : ''
        }
        confirmText={t('socialIntegrations.disconnectConfirm', 'Déconnecter')}
        cancelText={t('socialIntegrations.cancel', 'Annuler')}
        variant="danger"
        isLoading={disconnecting}
      />
    </div>
  );
};

export default SocialIntegrations;
