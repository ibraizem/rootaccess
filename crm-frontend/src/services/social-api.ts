import axios, { AxiosInstance } from 'axios';

const host = globalThis.location?.hostname || 'localhost';
const SOCIAL_API_URL =
  (import.meta as any).env?.VITE_SOCIAL_API_URL ||
  `http://${host}:3001/api/social`;

const socialClient: AxiosInstance = axios.create({
  baseURL: SOCIAL_API_URL,
  timeout: 60_000,
  withCredentials: true,
});

export interface SocialProfile {
  id: string;
  provider: string;
  name: string;
  username?: string;
  avatar?: string;
  active: boolean;
  createdAt: string;
  editor?: string;
  refreshNeeded?: boolean;
  picture?: string;
}

export interface SocialProvider {
  name: string;
  identifier: string;
  toolTip?: string;
  editor: string;
  isExternal: boolean;
  isWeb3: boolean;
  isChromeExtension?: boolean;
  customFields?: Array<{
    key: string;
    label: string;
    defaultValue?: string;
    validation?: string;
    type: 'text' | 'password';
  }>;
}

export interface SocialPost {
  id: string;
  content: string;
  media: string[];
  platforms: string[];
  scheduledAt?: string;
  status: 'draft' | 'scheduled' | 'published' | 'failed';
  createdAt: string;
  publishedAt?: string;
  stats?: {
    likes?: number;
    comments?: number;
    shares?: number;
    impressions?: number;
  };
}

export interface MediaItem {
  id: string;
  url: string;
  thumbnail?: string;
  type: 'image' | 'video' | 'gif';
  name: string;
  size: number;
  createdAt: string;
}

export interface AnalyticsSummary {
  totalPosts: number;
  publishedPosts: number;
  scheduledPosts: number;
  totalEngagement: number;
  followersGrowth: number;
  impressions: number;
  byPlatform: Array<{
    platform: string;
    posts: number;
    engagement: number;
    followers: number;
  }>;
}

// Client-side persistent storage for Plugs to align with UI expectations cleanly
const getLocalPlugs = (): any[] => {
  try {
    const raw = localStorage.getItem('social_plugs');
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to parse local plugs', e);
  }
  // Default fallback plugs for premium visual aesthetics
  return [
    {
      id: 'plug-1',
      name: 'Syndication Blog/RSS',
      description: 'Publie automatiquement vos articles de blog sur vos réseaux sociaux.',
      active: true,
      trigger: 'Nouvel article RSS',
      platform: 'linkedin, x',
    },
    {
      id: 'plug-2',
      name: 'Newsletter Auto-Post',
      description: 'Partage les campagnes email Resend/Mailchimp dès leur envoi.',
      active: false,
      trigger: 'Email envoyé',
      platform: 'linkedin',
    }
  ];
};

const saveLocalPlugs = (plugs: any[]) => {
  localStorage.setItem('social_plugs', JSON.stringify(plugs));
};

export const socialApi = {
  async getProviders(): Promise<SocialProvider[]> {
    const r = await socialClient.get<{ social: SocialProvider[] }>('/integrations');
    return r.data?.social || [];
  },

  async getProfiles(): Promise<SocialProfile[]> {
    const r = await socialClient.get<{ integrations: any[] }>('/integrations/list');
    if (!r.data || !r.data.integrations) return [];
    return r.data.integrations.map((p) => ({
      id: p.id,
      provider: p.identifier,
      name: p.name,
      username: p.display,
      avatar: p.picture || '/no-picture.jpg',
      active: !p.disabled,
      createdAt: p.createdAt || new Date().toISOString(),
      editor: p.editor,
      refreshNeeded: p.refreshNeeded,
      picture: p.picture,
    }));
  },

  async connectProfile(provider: string): Promise<string> {
    const r = await socialClient.get<{ url: string }>(`/integrations/social/${provider}`);
    return r.data.url;
  },

  async disconnectProfile(id: string): Promise<void> {
    await socialClient.delete('/integrations', { data: { id } });
  },

  async getPosts(params?: {
    page?: number;
    limit?: number;
    status?: string;
    platform?: string;
  }): Promise<{ posts: SocialPost[]; total: number }> {
    const r = await socialClient.get<any>('/posts', { params });
    const rawPosts = Array.isArray(r.data?.posts) ? r.data.posts : (Array.isArray(r.data) ? r.data : []);
    const total = typeof r.data?.total === 'number' ? r.data.total : rawPosts.length;
    
    return {
      posts: rawPosts.map((p: any) => ({
        id: p.id,
        content: p.content || '',
        media: Array.isArray(p.media) ? p.media : [],
        platforms: Array.isArray(p.platforms) ? p.platforms : [],
        scheduledAt: p.scheduledAt,
        status: p.status || 'draft',
        createdAt: p.createdAt || new Date().toISOString(),
        publishedAt: p.publishedAt,
        stats: p.stats,
      })),
      total,
    };
  },

  async createPost(data: {
    content: string;
    media?: string[];
    platforms: string[];
    scheduledAt?: string;
  }): Promise<SocialPost> {
    const r = await socialClient.post<any>('/posts', data);
    return r.data;
  },

  async updatePost(id: string, data: Partial<SocialPost>): Promise<SocialPost> {
    const r = await socialClient.put<any>(`/posts/${id}`, data);
    return r.data;
  },

  async deletePost(id: string): Promise<void> {
    await socialClient.delete(`/posts/${id}`);
  },

  async publishPost(id: string): Promise<SocialPost> {
    const r = await socialClient.post<any>(`/posts/${id}/publish`);
    return r.data;
  },

  async getMedia(): Promise<MediaItem[]> {
    const r = await socialClient.get<any>('/media');
    const items = Array.isArray(r.data?.media) ? r.data.media : (Array.isArray(r.data) ? r.data : []);
    return items.map((m: any) => ({
      id: m.id,
      url: m.path || m.url,
      thumbnail: m.thumbnail,
      type: m.type || 'image',
      name: m.name || 'file',
      size: m.size || 0,
      createdAt: m.createdAt || new Date().toISOString(),
    }));
  },

  async uploadMedia(file: File): Promise<MediaItem> {
    const fd = new FormData();
    fd.append('file', file);
    const r = await socialClient.post<any>('/media/upload-simple', fd);
    return {
      id: r.data.id,
      url: r.data.path || r.data.url,
      type: r.data.type || 'image',
      name: r.data.name || file.name,
      size: r.data.size || file.size,
      createdAt: r.data.createdAt || new Date().toISOString(),
    };
  },

  async deleteMedia(id: string): Promise<void> {
    await socialClient.delete(`/media/${id}`);
  },

  async getAnalytics(): Promise<AnalyticsSummary> {
    const profiles = await this.getProfiles();
    const platformResults = await Promise.allSettled(
      profiles.map(p => this.getPlatformAnalytics(p.provider).catch(() => null))
    );
    const byPlatform: AnalyticsSummary['byPlatform'] = [];
    let totalPosts = 0, publishedPosts = 0, scheduledPosts = 0;
    let totalEngagement = 0, followersGrowth = 0, impressions = 0;

    for (const r of platformResults) {
      const d = r.status === 'fulfilled' ? r.value : null;
      if (!d) continue;
      const p = d.platform || d.provider || '';
      const platformEntry = {
        platform: p,
        posts: d.publishedPosts ?? d.totalPosts ?? 0,
        engagement: d.engagement ?? d.totalEngagement ?? 0,
        followers: d.followers ?? d.followersGrowth ?? 0,
      };
      byPlatform.push(platformEntry);
      totalPosts += d.totalPosts ?? 0;
      publishedPosts += d.publishedPosts ?? 0;
      scheduledPosts += d.scheduledPosts ?? 0;
      totalEngagement += d.engagement ?? d.totalEngagement ?? 0;
      followersGrowth += d.followers ?? d.followersGrowth ?? 0;
      impressions += d.impressions ?? 0;
    }
    return { totalPosts, publishedPosts, scheduledPosts, totalEngagement, followersGrowth, impressions, byPlatform };
  },

  async getPlatformAnalytics(platform: string): Promise<any> {
    const r = await socialClient.get(`/analytics/${platform}`);
    return r.data;
  },

  async getPlugs(): Promise<any[]> {
    try {
      const profiles = await this.getProfiles();
      const plugRequests = profiles.map(p =>
        socialClient.get<any>(`/integrations/${p.id}/plugs`).then(r => (r.data?.plugs ?? r.data ?? []).map((plug: any) => ({ ...plug, integrationId: p.id, provider: p.provider })))
      );
      const results = await Promise.allSettled(plugRequests);
      const backendPlugs = results.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
      if (backendPlugs.length > 0) return backendPlugs;
    } catch {}
    return getLocalPlugs();
  },

  async createPlug(data: any): Promise<any> {
    const profiles = await this.getProfiles();
    const integrationId = data.integrationId || profiles[0]?.id;
    if (integrationId) {
      try {
        const r = await socialClient.post<any>(`/integrations/${integrationId}/plugs`, data);
        return r.data;
      } catch {}
    }
    const plugs = getLocalPlugs();
    const newPlug = {
      id: `plug-${Math.random().toString(36).substring(2, 9)}`,
      name: data.name || 'Nouvelle règle',
      description: data.description || '',
      active: true,
      trigger: data.trigger || 'Manuel',
      platform: data.platform || '',
    };
    plugs.push(newPlug);
    saveLocalPlugs(plugs);
    return newPlug;
  },

  async updatePlug(id: string, data: Partial<any>): Promise<any> {
    try {
      await socialClient.put<any>(`/integrations/plugs/${id}`, data);
    } catch {
      const plugs = getLocalPlugs();
      const idx = plugs.findIndex(p => p.id === id);
      if (idx !== -1) {
        plugs[idx] = { ...plugs[idx], ...data };
        saveLocalPlugs(plugs);
      }
    }
  },

  async togglePlug(id: string, active: boolean): Promise<void> {
    try {
      await socialClient.put(`/integrations/plugs/${id}/activate`, { status: active });
    } catch {
      const plugs = getLocalPlugs();
      const idx = plugs.findIndex(p => p.id === id);
      if (idx !== -1) {
        plugs[idx].active = active;
        saveLocalPlugs(plugs);
      }
    }
  },

  async deletePlug(id: string): Promise<void> {
    try {
      await socialClient.delete(`/integrations/plugs/${id}`);
    } catch {
      const plugs = getLocalPlugs();
      const filtered = plugs.filter(p => p.id !== id);
      saveLocalPlugs(filtered);
    }
  },

  async getBestTimeToPost(): Promise<Record<string, string[]>> {
    const r = await socialClient.get('/analytics/best-time');
    return r.data;
  },
};

export default socialApi;
