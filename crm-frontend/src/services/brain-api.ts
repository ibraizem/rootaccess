// Client API Brain — endpoints `/api/brain/:workspaceId/*` côté CRM NestJS.
//
// Phase 1.A : briefing auto (audit data CRM + clustering personas + insights LLM).
// Phase 1.B : campaign plan generation (sera ajouté dans une PR séparée).

import axios from 'axios';

// Types miroir de `crm-backend/src/brain/brain.types.ts`.
// Ne pas importer directement le fichier backend pour ne pas tirer Prisma
// côté frontend — on duplique consciemment les interfaces.

export interface BrainBriefing {
  version: number;
  generatedAt: string;
  workspaceId: string;
  leadsTotal: number;
  leadsByStatus: Record<string, number>;
  campaignsTotal: number;
  campaignsActive: number;
  tasksTotal: number;
  tasksCompleted: number;
  channels: {
    email: { sent: number; opened: number; replied: number; openRate: number; replyRate: number };
    sms:   { sent: number; replied: number; replyRate: number };
    call:  { attempted: number; connected: number; connectRate: number; avgDurationSeconds: number };
  };
  topEmailTemplates: Array<{
    id: string;
    name: string;
    openRate: number;
    replyRate: number;
    conversions: number;
  }>;
  icpProfile: {
    topSectors: Array<{ naf: string; label?: string; count: number; conversionRate: number }>;
    topSizes:   Array<{ bucket: string; count: number; conversionRate: number }>;
    topRegions: Array<{ department: string; count: number; conversionRate: number }>;
    avgScoreWon: number | null;
    avgTimeToCloseDays: number | null;
  };
  personas: Array<{
    name: string;
    clusterSize: number;
    typicalAttributes: {
      naf?: string;
      sizeBucket?: string;
      region?: string;
      avgIntent?: number;
    };
    representativeLeadIds: string[];
  }>;
  insights: {
    whatWorks: string[];
    whatDoesntWork: string[];
    recommendations: string[];
  };
}

const host = globalThis.location?.hostname || 'localhost';
const CRM_API_URL =
  (import.meta as any).env?.VITE_CRM_API_URL ||
  globalThis.location?.origin ||
  `http://${host}:3002`;

const client = axios.create({
  baseURL: CRM_API_URL,
  timeout: 60000, // refresh peut prendre ~30s (embed + LLM)
  withCredentials: true,
});

// ─── Phase 1.B — CampaignPlan ──────────────────────────────────────────

export type CampaignChannel = 'EMAIL' | 'SMS' | 'CALL';
export type CampaignPlanSection =
  | 'icp'
  | 'personas'
  | 'channels'
  | 'sequence'
  | 'templates'
  | 'volume';

export interface CampaignPlan {
  icpRefined: {
    sectors: string[];
    sizes: string[];
    regions: string[];
    additionalCriteria: string[];
  };
  personas: Array<{
    name: string;
    description: string;
    painPoints: string[];
    valueProps: string[];
    briefingPersonaRef?: string;
  }>;
  channels: CampaignChannel[];
  sequence: Array<{
    order: number;
    offsetDays: number;
    channel: CampaignChannel;
    templateRef: string;
    condition?: string | null;
    notes?: string | null;
  }>;
  templates: {
    email: Array<{
      id: string;
      name: string;
      subject?: string | null;
      body: string;
      tags?: string[];
    }>;
    sms: Array<{
      id: string;
      name: string;
      subject?: string | null;
      body: string;
      tags?: string[];
    }>;
    callScript?: string;
  };
  volume: {
    target: number;
    deadline: string;
    weeklyPace: number;
  };
  estimatedBudget: {
    llmCostEur: number;
    apiCostEur: number;
    smsCostEur: number;
    totalEur: number;
  };
}

export interface BrainCampaign {
  id: string;
  workspaceId: string;
  status: 'DRAFT' | 'VALIDATED' | 'EXECUTING' | 'COMPLETED' | 'ARCHIVED';
  name: string;
  goal: string;
  plan: CampaignPlan;
  briefingSnapshot: BrainBriefing | null;
  estimatedVolume: number | null;
  estimatedBudgetEur: string | null; // Prisma Decimal sérialisé en string
  createdById: string;
  validatedAt: string | null;
  executedCampaignId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const brainApi = {
  /// Lit le snapshot actuel du briefing. Retourne `null` si jamais généré.
  async getBriefing(workspaceId: string): Promise<BrainBriefing | null> {
    const r = await client.get<{ briefing: BrainBriefing | null }>(
      `/api/brain/${workspaceId}/briefing`,
    );
    return r.data.briefing;
  },

  /// Déclenche un refresh complet (stats SQL + embeddings + clustering + LLM).
  /// Bloque ~5-30s selon volume CRM. Retourne le nouveau briefing.
  async refreshBriefing(workspaceId: string): Promise<BrainBriefing> {
    const r = await client.post<BrainBriefing>(
      `/api/brain/${workspaceId}/briefing/refresh`,
    );
    return r.data;
  },

  // ─── CampaignPlan ────────────────────────────────────────────────────

  async createCampaignDraft(
    workspaceId: string,
    goal: string,
    name?: string,
  ): Promise<BrainCampaign> {
    const r = await client.post<BrainCampaign>(
      `/api/brain/${workspaceId}/campaign/draft`,
      { goal, name },
    );
    return r.data;
  },

  async listCampaigns(
    workspaceId: string,
    status?: string,
  ): Promise<BrainCampaign[]> {
    const r = await client.get<BrainCampaign[]>(
      `/api/brain/${workspaceId}/campaigns`,
      { params: status ? { status } : {} },
    );
    return r.data;
  },

  async getCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<BrainCampaign> {
    const r = await client.get<BrainCampaign>(
      `/api/brain/${workspaceId}/campaign/${campaignId}`,
    );
    return r.data;
  },

  async updateCampaign(
    workspaceId: string,
    campaignId: string,
    patch: Partial<{ name: string; goal: string; plan: CampaignPlan }>,
  ): Promise<BrainCampaign> {
    const r = await client.patch<BrainCampaign>(
      `/api/brain/${workspaceId}/campaign/${campaignId}`,
      patch,
    );
    return r.data;
  },

  async regenerateSection(
    workspaceId: string,
    campaignId: string,
    section: CampaignPlanSection,
  ): Promise<BrainCampaign> {
    const r = await client.post<BrainCampaign>(
      `/api/brain/${workspaceId}/campaign/${campaignId}/regenerate-section`,
      { section },
    );
    return r.data;
  },

  async validateCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<BrainCampaign> {
    const r = await client.post<BrainCampaign>(
      `/api/brain/${workspaceId}/campaign/${campaignId}/validate`,
    );
    return r.data;
  },

  /// Phase 2 — Exécute un BrainCampaign VALIDATED. Crée le Campaign Prisma
  /// + CampaignLead + Tasks programmées. Retourne le Campaign Prisma créé.
  async executeCampaign(
    workspaceId: string,
    campaignId: string,
  ): Promise<{ id: string; name: string; type: string; status: string }> {
    const r = await client.post(
      `/api/brain/${workspaceId}/campaign/${campaignId}/execute`,
    );
    return r.data;
  },

  /// Phase 3 — Dashboard live (KPI + anomaly detection).
  async getDashboard(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignDashboard> {
    const r = await client.get<CampaignDashboard>(
      `/api/brain/${workspaceId}/campaign/${campaignId}/dashboard`,
    );
    return r.data;
  },

  /// Phase 3 — Suggère un re-plan via LLM en analysant le dashboard.
  async suggestReplan(
    workspaceId: string,
    campaignId: string,
  ): Promise<ReplanSuggestion> {
    const r = await client.post<ReplanSuggestion>(
      `/api/brain/${workspaceId}/campaign/${campaignId}/replan-suggestion`,
    );
    return r.data;
  },
};

// ─── Phase 3 types ───────────────────────────────────────────────────

export type CampaignAlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface CampaignAlert {
  id: string;
  severity: CampaignAlertSeverity;
  title: string;
  detail: string;
  suggestedAction?: string;
}

export interface CampaignDashboard {
  brainCampaignId: string;
  executedCampaignId: string;
  status: string;
  generatedAt: string;
  tasksTotal: number;
  tasksPending: number;
  tasksInProgress: number;
  tasksCompleted: number;
  tasksOverdue: number;
  completionRate: number;
  channels: {
    email: { sent: number; opened: number; replied: number; openRate: number; replyRate: number };
    sms:   { sent: number; replied: number; replyRate: number };
    call:  { attempted: number; connected: number; connectRate: number };
  };
  funnel: {
    leadsLinked: number;
    leadsByStatus: Record<string, number>;
  };
  timeline: Array<{
    date: string;
    tasksCompleted: number;
    outboundComms: number;
    inboundReplies: number;
  }>;
  benchmarks: {
    emailOpenRateDelta: number | null;
    emailReplyRateDelta: number | null;
    smsReplyRateDelta: number | null;
    callConnectRateDelta: number | null;
  } | null;
  alerts: CampaignAlert[];
}

export interface ReplanSuggestion {
  generatedAt: string;
  brainCampaignId: string;
  diagnosis: string;
  actions: Array<{
    target: 'templates' | 'sequence' | 'icp' | 'volume';
    summary: string;
    rationale: string;
  }>;
}
