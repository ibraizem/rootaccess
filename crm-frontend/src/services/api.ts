import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { cleanWorkspaceId } from '../lib/utils';
import {
  CampaignType,
  CampaignStatus,
  LeadStatus,
  TemplateStatus,
  TaskType,
  TaskStatus,
  SLAStatus,
  ProcessType,
  Lead,
  User,
  Campaign,
  Process,
  Cdo,
  TaskEvent,
  TaskChecklistItem,
} from '../types';

export { CampaignType, ProcessType };
export type {
  CampaignStatus,
  LeadStatus,
  TemplateStatus,
  TaskType,
  TaskStatus,
  SLAStatus,
  Lead,
  User,
  Campaign,
  Process,
  Cdo
};

const host = globalThis.location?.hostname || 'localhost';
const API_BASE_URL =
  (import.meta as any).env?.VITE_API_URL || `http://${host}:3001/api`;

// Types de base pour les réponses API
export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Les types de base (CampaignType, CampaignStatus, etc.) sont maintenant importés de ../types

export enum ResultUnitStatus {
  DRAFT = 'DRAFT',
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  VALIDATED = 'VALIDATED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

export interface ResultUnit {
  id: string;
  cdoId: string;
  leadId: string;
  campaignId: string;
  processId: string;
  status: ResultUnitStatus;
  slaDuration?: number;
  startedAt?: string;
  completedAt?: string;
  validatedAt?: string;
  validatedBy?: string;
  billable: boolean;
  frozenAt?: string;
  createdAt: string;
  updatedAt: string;
  lead?: Lead;
  checklistItems?: ResultUnitChecklistItem[];
  events?: ResultUnitEvent[];
  resultUnitTasks?: { taskId: string; task: Task }[];
}

export interface ResultUnitChecklistItem {
  id: string;
  resultUnitId: string;
  checklistItemId: string;
  code: string;
  label: string;
  required: boolean;
  isValid?: boolean;
  // Document fields
  documentPath?: string;
  documentName?: string;
  documentType?: string;
  documentUploadedAt?: string;
  validUntil?: string; // Date d'expiration (issue de l'OCR ou saisie)
  requiresSignature?: boolean;
  isSigned?: boolean;
  signedAt?: string;
  signedByName?: string;
  externalSignatureId?: string; // Utilisé pour stocker le chemin de la Preuve eIDAS
}

export interface ResultUnitEvent {
  id: string;
  resultUnitId: string;
  type: string;
  actorId: string;
  actorRole: string;
  payload: any;
  createdAt: string;
}

export interface BillingPeriod {
  id: string;
  startDate: string;
  endDate: string;
  lines?: BillingLine[];
}

export interface BillingLine {
  id: string;
  billingPeriodId: string;
  resultUnitId: string;
  amount: number;
}



// Types
export interface BillingStats {
  period: {
    month: number;
    year: number;
  };
  totalValidated: {
    count: number;
    amount: number;
  };
  facturable: {
    count: number;
    amount: number;
  };
}

export interface InvoiceTemplate {
  id: string;
  name: string;
  companyName: string;
  address: string;
  siret: string;
  vatNumber: string;
  logoUrl?: string;
  footerText?: string;
  isDefault: boolean;
  workspaceId: string;
}

export interface InviteUserRequest {
  email: string;
  firstName: string;
  lastName: string;
  company?: string;
  role: 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'SUPER_ADMIN' | 'PARTNER';
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  role?: 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'SUPER_ADMIN' | 'PARTNER';
  company?: string;
  phone?: string;
  managerId?: string | null;
  adminId?: string | null;
  sectors?: { zipCodes: string[]; departments: string[] };
}

export interface Communication {
  id: string;
  type: 'CALL' | 'SMS' | 'EMAIL';
  direction: 'INBOUND' | 'OUTBOUND';
  status: string;
  duration?: number;
  content?: string;
  metadata?: any;
  createdAt: string;
  leadId?: string;
  lead?: Lead;
  taskId?: string;
  task?: any;
  userId?: string;
  user?: User;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: string;
  title: string;
  description?: string;
  metadata?: any;
  createdAt: string;
  createdBy?: string;
  lead?: Lead;
}

export interface GoogleCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  phone: string | null;
  website: string | null;
  rating: number;
  reviewCount: number;
  mapsUrl: string;
  photoUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  confidence: number;
}

export interface UpdateLeadResponse {
  lead: Lead;
  urCreated?: {
    urId: string;
    cdoId: string;
  };
}


export interface Order {
  client: string;
  id: string;
  name: string;
  cdoId: string;
  cdo?: Cdo;
  processId: string;
  process?: Process;
  targetUR: number;
  producedUR: number;
  startDate: string | Date;
  endDate: string | Date;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
  workspaceId: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  agentAssignments?: any; // Array of { agentId: string, regions: string[] }
}

export interface SubcontractingContract {
  id: string;
  name: string;
  clientWorkspaceId: string;
  clientWorkspace: { id: string; name: string };
  startDate: string;
  endDate: string;
  userQuota: number;
  pricePerUR: number;
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED';
  createdAt: string;
  updatedAt: string;
  assignments: {
    id: string;
    userId: string;
    user: { id: string; name: string; email: string; role: string };
    expiresAt: string;
  }[];
  stats?: {
    producedUR: number;
    completedAppointments: number;
    totalBilling: number;
  };
}

export interface CreateSubcontractingContractDto {
  name: string;
  clientWorkspaceId: string;
  startDate: string;
  endDate: string;
  userQuota?: number;
  pricePerUR?: number;
}

export interface EmailEvent {
  id: string;
  type: string; // 'email.sent', 'email.delivered', 'email.opened', 'email.clicked', etc.
  emailId: string;
  payload?: any;
  createdAt: string;
  leadId?: string;
  campaignId?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  htmlContent?: string;
  textContent?: string;
  brandConfig?: {
    companyName?: string;
    logoUrl?: string;
    primaryColor?: string;
  };
  createdAt: string;
  updatedAt: string;
  status: TemplateStatus;
}

export interface View {
  id: string;
  name: string;
  configuration: any;
  isPublic: boolean;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  type: TaskType;
  status: TaskStatus;
  dueAt: string | Date;
  startedAt?: string | Date;
  completedAt?: string | Date;
  validatedAt?: string | Date;
  leadId?: string;
  lead?: Lead;
  userId: string;
  processId?: string;
  process?: Process;
  createdAt: string | Date;
  updatedAt: string | Date;
  events?: TaskEvent[];
  checklist?: TaskChecklistItem[];
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  link?: string;
  createdAt: string;
  userId: string;
}

export interface Workspace {
  id: string;
  name: string;
  logo?: string;
  language: string;
  timezone: string;
  passwordExpirationEnabled: boolean;
  passwordExpirationDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettings {
  id: string;
  newLeadsEmail: boolean;
  newLeadsPush: boolean;
  campEndEmail: boolean;
  campEndPush: boolean;
  weeklyRepEmail: boolean;
  weeklyRepPush: boolean;
  teamActEmail: boolean;
  teamActPush: boolean;
  userId: string;
}

export interface ImportSettings {
  id: string;
  detectHeaders: boolean;
  duplicateHandle: string;
  defaultEncoding: string;
}

export interface ApiKey {
  id: string;
  key: string;
  name?: string;
  lastUsed?: string;
  createdAt: string;
}

export interface CreateViewRequest {
  name: string;
  configuration: any;
  isPublic?: boolean;
}

export interface UpdateViewRequest extends Partial<CreateViewRequest> { }

export interface CampaignStats {
  totalLeads: number;
  qualifiedLeads: number;
  conversionRate: number;
  totalValue: number;
  urStats: {
    total: number;
    draft: number;
    inProgress: number;
    submitted: number;
    validated: number;
    rejected: number;
  };
}

export interface CampaignDetails extends Campaign {
  stats: CampaignStats;
  events: EmailEvent[];
}

export interface DashboardStats {
  totalLeads: number;
  opportunities: number;
  activeCampaigns: number;
  estimatedRevenue: number;
  pendingReplies: number;
  conversionRate: number;
  emailStats: {
    sent: number;
    opened: number;
    clicked: number;
    openRate: number;
    clickRate: number;
  };
  channelBreakdown: {
    type: CampaignType;
    count: number;
  }[];
  taskStats: {
    call: number;
    sms: number;
    email: number;
    whatsapp: number;
    linkedin: number;
    meeting: number;
    other: number;
  };
  upcomingTasksCount: number;
  industrialMetrics: {
    urInProgress: number;
    urHorsSla: number;
    urValidees: number;
    agentLoad: {
      userId: string;
      count: number;
    }[];
  };
  globalType?: string;
  // Cockpit fields
  healthBandeau?: CockpitStats['healthBandeau'];
  productionByOrder?: CockpitStats['productionByOrder'];
  funnel?: CockpitStats['funnel'];
  capacity?: CockpitStats['capacity'];
  teamStatus?: CockpitStats['teamStatus'];
}



export interface CockpitStats {
  globalType?: string;
  healthBandeau: {
    realizedPercent: number;
    urCommandees: number;
    urValidees: number;
    urInProgress: number;
    urFacturees: number;
    caNet: number;
    caBrutPotentiel: number;
  };
  productionByOrder: {
    id: string;
    name: string;
    targetUR: number;
    validUR: number;
    inProgressUR: number;
    realizedPercent: number;
    caNet: number;
    caRestant: number;
    hasSlaRisk: boolean;
    type?: string;
  }[];
  funnel: {
    data: Record<string, number>;
    ratios: {
      rdvOkRate: number;
      rdvKoRate: number;
    };
  };
  capacity: {
    totalHours: number;
    avgHoursPerAgent: number;
    urPerHour: number;
    activeAgents: number;
    inactiveAgents: number;
    slaGlobalRiskPercent: number;
  };
  teamStatus: {
    id: string;
    name: string;
    role: string;
    isOnline: boolean;
  }[];
}


// Types pour les requêtes
export interface CreateLeadRequest {
  contactName: string;
  company: string;
  email?: string;
  phone?: string;
  siren?: string;
  siret?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  department?: string;
  status?: LeadStatus;
  source?: string;
  campaignId?: string;
  workspaceId?: string;
  customFields?: any;
}

export interface UpdateLeadRequest extends Partial<CreateLeadRequest> { }

export interface CreateCampaignRequest {
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  status?: CampaignStatus; // Allow setting status on creation
  segmentationRules?: any;
  scheduleConfig?: any;
  type?: string;
  cdoId?: string;
  orderId?: string;
  processId?: string;
  workspaceId?: string;
  columnMapping?: Record<string, string>;
  triggerStatus?: string;
  step2TriggerStatus?: string;
}

export interface CreateEmailTemplateRequest {
  name: string;
  subject: string;
  htmlContent?: string;
  textContent?: string;
  brandConfig?: {
    companyName?: string;
    logoUrl?: string;
    primaryColor?: string;
  };
  status?: TemplateStatus;
}

export interface UpdateEmailTemplateRequest extends Partial<CreateEmailTemplateRequest> { }

class ApiService {
  getPappersConfig(workspaceId: string) {
    throw new Error('Method not implemented.');
  }
  upsertPappersConfig(workspaceId: string, apiKey: any) {
    throw new Error('Method not implemented.');
  }
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
      withCredentials: true, // Important pour les cookies Better-Auth
    });

    // Intercepteur pour les requêtes
    this.client.interceptors.request.use(
      (config) => {
        // Nettoyer workspaceId dans le localStorage pour le header
        let workspaceId = localStorage.getItem('workspaceId');
        if (workspaceId) {
          const cleanedWs = cleanWorkspaceId(workspaceId);
          config.headers['x-workspace-id'] = cleanedWs;
        }
        
        // Nettoyer workspaceId dans les params de requête
        if (config.params && config.params.workspaceId !== undefined && config.params.workspaceId !== null) {
          const originalWsId = config.params.workspaceId;
          const cleaned = cleanWorkspaceId(originalWsId);
          if (cleaned === null || cleaned === undefined || cleaned === '') {
            delete config.params.workspaceId;
          } else {
            config.params.workspaceId = cleaned;
          }
          // Log pour débogage
          if (originalWsId !== config.params.workspaceId) {
            console.log(`[CLEANED] workspaceId: "${originalWsId}" -> "${config.params.workspaceId}"`);
          }
        }
        
        console.log(`🚀 API Request: ${config.method?.toUpperCase()} ${config.url} `);
        return config;
      },
      (error) => {
        console.error('❌ Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Intercepteur pour les réponses
    this.client.interceptors.response.use(
      (response: AxiosResponse) => {
        console.log(`✅ API Response: ${response.status} ${response.config.url} `);
        return response;
      },
      (error) => {
        if (error.response) {
          console.error('❌ Response Error:', error.response.status, error.response.data);
        } else {
          console.error('❌ Network/Request Error:', error.message);
        }

        const message = (error.response?.data as any)?.message;

        // Gestion des erreurs communes
        if (error.response?.status === 401) {
          // Rediriger vers login si non authentifié
          window.location.href = '/signin';
        }
        // Politique mot de passe expiré
        if (message === 'PASSWORD_EXPIRED') {
          localStorage.setItem('passwordExpired', 'true');
          window.location.href = '/update-password';
        }
        // Gestion centralisée de certains codes métiers
        if (message === 'RESULT_UNIT_IMMUTABLE') {
          // L'UR est déjà validée et ne peut plus être modifiée
          alert('Cette UR est déjà validée et ne peut plus être modifiée.');
        }
        if (message === 'SIGNUP_DISABLED') {
          alert("L'inscription publique est désactivée. Contactez un administrateur.");
        }

        return Promise.reject(error);
      }
    );
  }

  // === LEADS ===

  async getLeads(params?: {
    campaignId?: string;
    processId?: string | null;
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortDir?: string;
    statuses?: string[];
    status?: string | string[];
    filters?: string;
  }): Promise<PaginatedResponse<Lead>> {
    const response = await this.client.get<PaginatedResponse<Lead>>('/leads', { params });
    return response.data;
  }

  async getLeadFilterOptions(params: {
    columnKey: string;
    campaignId?: string;
    processId?: string | null;
    status?: string;
    filters?: string;
    search?: string;
  }): Promise<{ value: string; count: number }[]> {
    const response = await this.client.get<{ value: string; count: number }[]>('/leads/filter-options', { params });
    return response.data;
  }

  async createLead(leadData: CreateLeadRequest): Promise<Lead> {
    const response = await this.client.post<Lead>('/leads', leadData);
    return response.data;
  }

  async getLead(id: string): Promise<Lead> {
    const response = await this.client.get<Lead>(`/leads/${id}`);
    return response.data;
  }

  async updateLead(id: string, leadData: UpdateLeadRequest): Promise<UpdateLeadResponse> {
    const response = await this.client.put<UpdateLeadResponse>(`/leads/${id}`, leadData);
    return response.data;
  }

  // Lead validation and conversion actions
  async validateLead(id: string): Promise<UpdateLeadResponse> {
    return this.updateLead(id, { status: 'QUALIFIED' });
  }

  async rejectLead(id: string, reason?: string): Promise<UpdateLeadResponse> {
    return this.updateLead(id, { status: 'REJECTED' });
  }

  async convertLeadToClient(id: string): Promise<UpdateLeadResponse> {
    return this.updateLead(id, { status: 'WON' });
  }

  async convertLeadToUR(id: string, cdoId?: string, processId?: string): Promise<any> {
    // First get lead details to extract campaign info
    const leadResponse = await this.client.get(`/leads/${id}`);
    const lead = leadResponse.data;

    const response = await this.client.post('/result-units', {
      leadId: id,
      cdoId: cdoId || lead.cdoId,
      campaignId: lead.campaignId,
      processId: processId || lead.processId
    });
    return response.data;
  }

  async blockLead(id: string, reason?: string): Promise<UpdateLeadResponse> {
    return this.updateLead(id, { status: 'LOST' });
  }

  async monitorLead(id: string): Promise<UpdateLeadResponse> {
    return this.updateLead(id, { status: 'CONTACTED' });
  }

  async deleteLead(id: string): Promise<Lead> {
    const response = await this.client.delete<Lead>(`/leads/${id}`);
    return response.data;
  }

  async deleteLeadsBulk(ids: string[]): Promise<{ count: number }> {
    const response = await this.client.delete<{ count: number }>('/leads/bulk', { data: { ids } });
    return response.data;
  }

  async excludeLeadsBulk(ids: string[], user?: any): Promise<any> {
    const response = await this.client.post('/leads/bulk-exclude', { ids });
    return response.data;
  }

  async updateLeadsStatusBulk(ids: string[], status: string): Promise<{ count: number }> {
    const response = await this.client.post<{ count: number }>('/leads/bulk-status', { ids, status });
    return response.data;
  }




  async getUpcomingAppointments(): Promise<any[]> {
    const response = await this.client.get<any[]>('/appointments/upcoming');
    return response.data;
  }

  async getAppointments(): Promise<any[]> {
    const response = await this.client.get<any[]>('/appointments');
    return response.data;
  }

  async createAppointment(data: any): Promise<any> {
    const response = await this.client.post<any>('/appointments', data);
    return response.data;
  }

  async getAvailableSlots(date: string, duration: number, agentId?: string): Promise<string[]> {
    const response = await this.client.get<string[]>('/appointments/slots', {
      params: { date, duration, agentId }
    });
    return response.data;
  }

  // === ENRICHMENT ===

  async enrichLeadLocal(id: string): Promise<{ success: boolean; lead?: Lead; message?: string }> {
    const response = await this.client.post<{ success: boolean; lead?: Lead; message?: string }>(`/leads/${id}/enrich-local`);
    return response.data;
  }

  async enrichLeadWithGoogle(id: string): Promise<{ success: boolean; candidates: GoogleCandidate[]; message?: string; lead?: Lead }> {
    const response = await this.client.post<{ success: boolean; candidates: GoogleCandidate[]; message?: string; lead?: Lead }>(`/leads/${id}/enrich-google`);
    return response.data;
  }

  async enrichLeadFull(id: string): Promise<{ success: boolean; message?: string }> {
    const response = await this.client.post<{ success: boolean; message?: string }>(`/leads/${id}/enrich-full`);
    return response.data;
  }

  async applyGoogleCandidate(leadId: string, placeId: string): Promise<{ success: boolean; lead: Lead; message?: string }> {
    const response = await this.client.post<{ success: boolean; lead: Lead; message?: string }>(`/leads/${leadId}/apply-google`, { placeId });
    return response.data;
  }

  async createLeadFromGoogleCandidate(referenceLeadId: string, placeId: string): Promise<{ success: boolean; lead?: Lead; message?: string }> {
    const response = await this.client.post<{ success: boolean; lead?: Lead; message?: string }>(`/leads/${referenceLeadId}/create-from-google`, { placeId });
    return response.data;
  }

  async cancelAppointment(id: string): Promise<any> {
    const response = await this.client.post<any>(`/appointments/${id}/cancel`);
    return response.data;
  }

  async resendAppointmentInvitation(id: string, newEmail?: string): Promise<any> {
    const response = await this.client.post<any>(`/appointments/${id}/resend-invitation`, { newEmail });
    return response.data;
  }

  async completeAppointment(id: string): Promise<any> {
    const response = await this.client.post<any>(`/appointments/${id}/complete`);
    return response.data;
  }

  // === FLASH MEETS ===

  async createFlashMeet(data: {
    title: string;
    description?: string;
    startTime: string;
    duration: number;
    participantIds: string[];
  }): Promise<any> {
    const response = await this.client.post<any>('/flash-meets', data);
    return response.data;
  }

  async getFlashMeets(): Promise<any[]> {
    const response = await this.client.get<any[]>('/flash-meets');
    return response.data;
  }

  async getFlashMeetJoinToken(flashMeetId: string): Promise<{ token: string }> {
    const response = await this.client.get<{ token: string }>(`/flash-meets/${flashMeetId}/token`);
    return response.data;
  }

  async startFlashMeetRecording(flashMeetId: string): Promise<any> {
    const response = await this.client.post<any>(`/flash-meets/${flashMeetId}/record`);
    return response.data;
  }

  /** Réassigner le RDV à un autre membre (admin uniquement). */
  async reassignAppointment(id: string, agentId: string): Promise<any> {
    const response = await this.client.patch<any>(`/appointments/${id}/reassign`, { agentId });
    return response.data;
  }

  /** Invitation (public, sans auth) : infos pour la page accepter/refuser. */
  async getInvitationByToken(token: string): Promise<{ id: string; title: string; dateFormatted: string; status: string; contactName?: string }> {
    const response = await this.client.get<any>(`/public/appointments/invitation/${encodeURIComponent(token)}`);
    return response.data;
  }

  /** Invitation (public) : accepter ou refuser le RDV. */
  async respondToInvitation(token: string, accept: boolean): Promise<{ success: boolean; accepted: boolean }> {
    const response = await this.client.post<any>('/public/appointments/invitation/respond', { token, accept });
    return response.data;
  }

  // === LIVEKIT ===

  /** Obtient un token LiveKit pour rejoindre le meeting d'un rendez-vous (endpoint sécurisé). */
  async getAppointmentJoinToken(appointmentId: string): Promise<{ token: string }> {
    const response = await this.client.get<{ token: string }>(`/appointments/${appointmentId}/token`);
    return response.data;
  }

  // Deprecated Jitsi methods kept for reference or removal
  async getJitsiToken(roomName: string): Promise<{ token: string; meetingUrl: string; baseUrl: string }> {
    console.warn('getJitsiToken is deprecated');
    return { token: '', meetingUrl: '', baseUrl: '' };
  }


  async getHotLeads(limit: number = 10): Promise<Lead[]> {
    const response = await this.client.get<Lead[]>('/leads/hot', { params: { limit } });
    return response.data;
  }

  async getLeadActivities(leadId: string, limit: number = 20): Promise<LeadActivity[]> {
    const response = await this.client.get<LeadActivity[]>(`/leads/${leadId}/activities`, { params: { limit } });
    return response.data;
  }

  async addLeadActivity(leadId: string, data: { type: string, title: string, description?: string, metadata?: any }): Promise<LeadActivity> {
    const response = await this.client.post<LeadActivity>(`/leads/${leadId}/activities`, data);
    return response.data;
  }

  async addLeadNote(leadId: string, content: string): Promise<LeadActivity> {
    const response = await this.client.post<LeadActivity>(`/leads/${leadId}/note`, { content });
    return response.data;
  }

  async recalculateLeadScore(leadId: string): Promise<{ score: number }> {
    const response = await this.client.post<{ score: number }>(`/leads/${leadId}/recalculate-score`);
    return response.data;
  }

  async sendLeadEmail(leadId: string, data: { subject: string, content: string, templateId?: string }) {
    const response = await this.client.post(`/leads/${leadId}/send-email`, data);
    return response.data;
  }

  async sendLeadSms(leadId: string, data: { message: string }) {
    const response = await this.client.post(`/leads/${leadId}/send-sms`, data);
    return response.data;
  }

  async enrichLead(leadId: string): Promise<{
    leadId: string;
    data: any;
    sources: any[];
  }> {
    const response = await this.client.post('/ai/enrich', { leadId });
    return response.data;
  }


  async exportComplianceCertificate(data: {
    recruiterName: string;
    complianceRate: number;
    totalDossiers: number;
    workRisk: number;
  }): Promise<Blob> {
    const response = await this.client.post('/compliance/export/certificate', data, {
      responseType: 'blob',
    });
    return response.data;
  }

  // === CAMPAIGNS ===

  async getCampaigns(params?: { cdoId?: string; processId?: string | null; includeArchived?: boolean; workspaceId?: string }): Promise<Campaign[]> {
    const response = await this.client.get<Campaign[]>('/campaigns', { params });
    return response.data;
  }

  async getCampaignById(id: string): Promise<Campaign> {
    const response = await this.client.get<Campaign>(`/campaigns/${id}`);
    return response.data;
  }

  async createCampaign(campaignData: CreateCampaignRequest): Promise<Campaign> {
    const response = await this.client.post<Campaign>('/campaigns', campaignData);
    return response.data;
  }

  async updateCampaign(id: string, campaignData: Partial<CreateCampaignRequest>): Promise<Campaign> {
    const response = await this.client.put<Campaign>(`/campaigns/${id}`, campaignData);
    return response.data;
  }

  async deleteCampaign(id: string): Promise<Campaign> {
    const response = await this.client.delete<Campaign>(`/campaigns/${id}`);
    return response.data;
  }

  async archiveCampaign(id: string): Promise<Campaign & { urStats?: { total: number; draft: number; inProgress: number; submitted: number; validated: number } }> {
    const response = await this.client.post<Campaign>(`/campaigns/${id}/archive`);
    return response.data;
  }

  async getCampaignStats(id: string): Promise<CampaignDetails> { // Return CampaignDetails for comprehensive stats
    const response = await this.client.get<CampaignDetails>(`/campaigns/${id}/stats`);
    return response.data;
  }

  // --- Communications Omnicanal ---
  async getCommunications(params?: { skip?: number, take?: number, leadId?: string, taskId?: string, userId?: string, type?: string }): Promise<{ data: Communication[], total: number }> {
    const response = await this.client.get<{ data: Communication[], total: number }>('/communications', { params });
    return response.data;
  }

  async sendTestCampaign(id: string, email: string): Promise<{ success: boolean; sentTo: string }> {
    const response = await this.client.post<{ success: boolean; sentTo: string }>(`/campaigns/${id}/send-test`, { email });
    return response.data;
  }

  async getCampaignEvents(campaignId: string): Promise<EmailEvent[]> {
    const response = await this.client.get<EmailEvent[]>(`/campaigns/${campaignId}/events`);
    return response.data;
  }

  async exportCampaignLeadsToCsv(id: string): Promise<string> {
    const response = await this.client.get<string>(`/campaigns/${id}/export/csv`, { responseType: 'text' });
    return response.data;
  }

  // === VIEWS ===

  async getViews(): Promise<View[]> {
    const response = await this.client.get<View[]>('/views');
    return response.data;
  }

  async createView(viewData: CreateViewRequest): Promise<View> {
    const response = await this.client.post<View>('/views', {
      ...viewData,
      configuration: JSON.stringify(viewData.configuration)
    });
    return response.data;
  }

  async updateView(id: string, viewData: UpdateViewRequest): Promise<View> {
    const response = await this.client.patch<View>(`/views/${id}`, {
      ...viewData,
      configuration: viewData.configuration ? JSON.stringify(viewData.configuration) : undefined
    });
    return response.data;
  }

  async deleteView(id: string): Promise<View> {
    const response = await this.client.delete<View>(`/views/${id}`);
    return response.data;
  }

  // === TASKS ===

  async getTasks(params?: { status?: string; leadId?: string; processId?: string | null }): Promise<Task[]> {
    const response = await this.client.get<Task[]>('/tasks', { params });
    return response.data;
  }

  async getTaskById(id: string): Promise<Task> {
    const response = await this.client.get<Task>(`/tasks/${id}`);
    return response.data;
  }

  async getUpcomingTasks(limit: number = 5, workspaceId?: string): Promise<Task[]> {
    const response = await this.client.get<Task[]>('/tasks/upcoming', { params: { limit, workspaceId } });
    return response.data;
  }

  async createTask(taskData: any): Promise<Task> {
    const response = await this.client.post<Task>('/tasks', taskData);
    return response.data;
  }

  async createTasksBulk(data: {
    title: string;
    description?: string;
    type: string;
    dueAt: string | Date;
    leadIds: string[];
  }) {
    const response = await this.client.post('/tasks/bulk', data);
    return response.data;
  }

  async updateTask(id: string, taskData: any): Promise<Task> {
    const response = await this.client.patch<Task>(`/tasks/${id}`, taskData);
    return response.data;
  }

  async deleteTask(id: string): Promise<Task> {
    const response = await this.client.delete<Task>(`/tasks/${id}`);
    return response.data;
  }

  // Admin-only task validation
  async validateTask(id: string): Promise<Task> {
    const response = await this.client.patch<Task>(`/tasks/${id}/validate`);
    return response.data;
  }

  async rejectTask(id: string, reason?: string): Promise<Task> {
    const response = await this.client.patch<Task>(`/tasks/${id}/reject`, { reason });
    return response.data;
  }

  async getTaskEvents(taskId: string): Promise<any[]> {
    const response = await this.client.get<any[]>(`/tasks/${taskId}/events`);
    return response.data;
  }

  async invitePartner(leadId: string, email: string, name?: string) {
    const response = await this.client.post(`/partner/invite`, { leadId, email, name });
    return response.data;
  }

  // === PROCESSES ===

  async getProcesses(workspaceId?: string): Promise<Process[]> {
    const params = workspaceId ? { workspaceId } : {};
    const response = await this.client.get<Process[]>('/processes', { params });
    return response.data;
  }

  async createProcess(data: Partial<Process>): Promise<Process> {
    const response = await this.client.post<Process>('/processes', data);
    return response.data;
  }

  // === COMPLIANCE ===

  async getTaskChecklist(taskId: string): Promise<any[]> {
    const response = await this.client.get<any[]>(`/compliance/checklist/${taskId}`);
    return response.data;
  }

  async toggleChecklistItem(itemId: string, isValid: boolean): Promise<any> {
    const response = await this.client.patch<any>(`/compliance/checklist/${itemId}`, { isValid });
    return response.data;
  }

  // === PDF GENERATION ===

  async downloadInvoicePdf(invoiceId: string): Promise<void> {
    const response = await this.client.get(`/pdf/invoice/${invoiceId}`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `facture-${invoiceId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  async downloadResultUnitPdf(urId: string): Promise<void> {
    const response = await this.client.get(`/pdf/ur/${urId}`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `rapport-ur-${urId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  // === NOTIFICATIONS ===

  async getNotifications(): Promise<Notification[]> {
    const response = await this.client.get<Notification[]>('/notifications');
    return response.data;
  }

  async getUnreadNotifications(): Promise<Notification[]> {
    const response = await this.client.get<Notification[]>('/notifications/unread');
    return response.data;
  }

  async markNotificationAsRead(id: string): Promise<Notification> {
    const response = await this.client.patch<Notification>(`/notifications/${id}/read`);
    return response.data;
  }

  async markAllNotificationsAsRead(): Promise<{ count: number }> {
    const response = await this.client.post<{ count: number }>('/notifications/read-all');
    return response.data;
  }

  async createNotification(data: { title: string; message: string; type?: string; link?: string }): Promise<Notification> {
    const response = await this.client.post<Notification>('/notifications/custom', data);
    return response.data;
  }

  async deleteNotification(id: string): Promise<void> {
    await this.client.delete(`/notifications/${id}`);
  }

  async clearAllNotifications(): Promise<void> {
    await this.client.delete('/notifications/clear-all');
  }

  // === EMAIL TEMPLATES ===
  async getEmailTemplates(): Promise<EmailTemplate[]> {
    const response = await this.client.get<EmailTemplate[]>('/email-templates');
    return response.data;
  }

  async getEmailTemplateById(id: string): Promise<EmailTemplate> {
    const response = await this.client.get<EmailTemplate>(`/email-templates/${id}`);
    return response.data;
  }

  async createEmailTemplate(templateData: CreateEmailTemplateRequest): Promise<EmailTemplate> {
    const response = await this.client.post<EmailTemplate>('/email-templates', templateData);
    return response.data;
  }

  async updateEmailTemplate(id: string, templateData: UpdateEmailTemplateRequest): Promise<EmailTemplate> {
    const response = await this.client.put<EmailTemplate>(`/email-templates/${id}`, templateData);
    return response.data;
  }

  async deleteEmailTemplate(id: string): Promise<EmailTemplate> {
    const response = await this.client.delete<EmailTemplate>(`/email-templates/${id}`);
    return response.data;
  }

  // === DASHBOARD STATS ===

  async getDashboardStats(period: string = '30d', type?: string): Promise<DashboardStats> {
    const params = new URLSearchParams();
    params.append('period', period);
    if (type && type !== 'ALL') {
      params.append('type', type);
    }
    const response = await this.client.get<DashboardStats>(`/stats/dashboard?${params.toString()}`);
    return response.data;
  }

  async getLeadsTimeline(period: string = 'year', workspaceId?: string) {
    const response = await this.client.get(`/stats/leads-timeline`, { params: { period, workspaceId } });
    return response.data;
  }

  async getTopCampaigns(limit = 4, workspaceId?: string) {
    const response = await this.client.get(`/stats/top-campaigns`, { params: { limit, workspaceId } });
    return response.data;
  }

  async exportCampaignReports(type?: string) {
    const params = new URLSearchParams();
    if (type && type !== 'ALL') {
      params.append('type', type);
    }
    const response = await this.client.get(`/stats/export?${params.toString()}`, {
      responseType: 'blob'
    });
    return response.data;
  }

  async getRecentLeads(limit = 5, workspaceId?: string) {
    const response = await this.client.get(`/stats/recent-leads`, { params: { limit, workspaceId } });
    return response.data;
  }

  async getCockpitStats(period: string = '30d', workspaceId?: string): Promise<CockpitStats> {
    const response = await this.client.get<CockpitStats>('/stats/cockpit', {
      params: { period, workspaceId }
    });
    return response.data;
  }

  async getAnalyticsStats(period: string = '30d', workspaceId?: string): Promise<any> {
    const response = await this.client.get<any>('/stats/analytics', {
      params: { period, workspaceId }
    });
    return response.data;
  }



  // === USERS / TEAM ===

  async getUsers(workspaceId?: string) {
    const response = await this.client.get<User[]>('/users', { params: { workspaceId } });
    return response.data;
  }

  async getWorkspaces() {
    const response = await this.client.get<Workspace[]>('/users/workspaces');
    return response.data;
  }

  async inviteUser(data: InviteUserRequest) {
    const response = await this.client.post<User>('/users/invite', data);
    return response.data;
  }

  async updateUser(id: string, data: UpdateUserRequest) {
    const response = await this.client.put<User>(`/users/${id}`, data);
    return response.data;
  }

  async resetUserPassword(id: string): Promise<{ tempPassword: string }> {
    const response = await this.client.post<{ tempPassword: string }>(`/users/${id}/reset-password`);
    return response.data;
  }

  async deleteUser(id: string) {
    const response = await this.client.delete<User>(`/users/${id}`);
    return response.data;
  }

  async assignUser(userId: string, targetWorkspaceId: string, durationDays: number): Promise<any> {
    const response = await this.client.post(`/users/${userId}/assign`, { targetWorkspaceId, durationDays });
    return response.data;
  }

  // Subcontracting
  async getSubcontractingContracts(): Promise<SubcontractingContract[]> {
    const response = await this.client.get('/subcontracting/contracts');
    return response.data;
  }

  async createSubcontractingContract(dto: CreateSubcontractingContractDto): Promise<SubcontractingContract> {
    const response = await this.client.post('/subcontracting/contracts', dto);
    return response.data;
  }

  async updateSubcontractingContractStatus(id: string, status: string): Promise<any> {
    const response = await this.client.put(`/subcontracting/contracts/${id}/status`, { status });
    return response.data;
  }

  async deleteSubcontractingContract(id: string): Promise<any> {
    const response = await this.client.delete(`/subcontracting/contracts/${id}`);
    return response.data;
  }

  async assignUserToContract(contractId: string, userId: string, expiresAt: string): Promise<any> {
    const response = await this.client.post(`/subcontracting/contracts/${contractId}/assign/${userId}`, { expiresAt });
    return response.data;
  }

  async deleteSubcontractingAssignment(id: string): Promise<any> {
    const response = await this.client.delete(`/subcontracting/assignments/${id}`);
    return response.data;
  }

  // === BILLING ===

  async getInvoices(workspaceId: string): Promise<any[]> {
    const response = await this.client.get<any[]>('/billing/invoices', { params: { workspaceId } });
    return response.data;
  }

  async generateInvoice(workspaceId: string, month: number, year: number, templateId?: string): Promise<any> {
    const response = await this.client.post<any>('/billing/generate', { workspaceId, month, year, templateId });
    return response.data;
  }

  async getBillingStats(workspaceId: string, month: number, year: number): Promise<BillingStats> {
    const response = await this.client.get<BillingStats>('/billing/stats', {
      params: { workspaceId, month, year }
    });
    return response.data;
  }

  async exportInvoicesExcel(workspaceId: string, month: number, year: number): Promise<void> {
    const response = await this.client.get('/billing/export/excel', {
      params: { workspaceId, month, year },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `factures-${month}-${year}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  async exportInvoicesPdf(workspaceId: string, month: number, year: number): Promise<void> {
    const response = await this.client.get('/billing/export/pdf', {
      params: { workspaceId, month, year },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `factures-${month}-${year}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  async exportInvoicesWord(workspaceId: string, month: number, year: number): Promise<void> {
    const response = await this.client.get('/billing/export/word', {
      params: { workspaceId, month, year },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `factures-${month}-${year}.doc`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  // === INVOICE TEMPLATES ===

  async getInvoiceTemplates(workspaceId: string): Promise<InvoiceTemplate[]> {
    const response = await this.client.get<InvoiceTemplate[]>('/billing/templates', { params: { workspaceId } });
    return response.data;
  }

  async createInvoiceTemplate(data: Partial<InvoiceTemplate>): Promise<InvoiceTemplate> {
    const response = await this.client.post<InvoiceTemplate>('/billing/templates', data);
    return response.data;
  }

  async updateInvoiceTemplate(id: string, data: Partial<InvoiceTemplate>): Promise<InvoiceTemplate> {
    const response = await this.client.put<InvoiceTemplate>(`/billing/templates/${id}`, data);
    return response.data;
  }

  async deleteInvoiceTemplate(id: string): Promise<void> {
    await this.client.delete(`/billing/templates/${id}`);
  }

  async setDefaultTemplate(id: string, workspaceId: string): Promise<void> {
    await this.client.post(`/billing/templates/${id}/set-default`, { workspaceId });
  }

  // === DATA IMPORT ===
  async parseFileHeaders(file: File) {
    const formData = new FormData();
    formData.append('file', file);

    const response = await this.client.post<{ headers: string[], sampleRows: any[], rowCount: number }>('/import/parse', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data;
  }

  async importLeads(file: File, campaignId?: string, mapping?: Record<string, string>, processId?: string, workspaceId?: string) {
    const formData = new FormData();
    formData.append('file', file);
    if (campaignId) {
      formData.append('campaignId', campaignId);
    }
    if (mapping) {
      formData.append('mapping', JSON.stringify(mapping));
    }
    if (processId) {
      formData.append('processId', processId);
    }
    formData.append('workspaceId', workspaceId || '');

    const response = await this.client.post('/import/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      timeout: 120000 // 2 minutes pour l'import de gros fichiers
    });
    return response.data;
  }

  async subscribeToPush(subscription: any) {
    const response = await this.client.post('/notifications/subscribe', subscription);
    return response.data;
  }

  // === SETTINGS ===
  async getWorkspace(): Promise<Workspace> {
    const response = await this.client.get<Workspace>('/settings/workspace');
    return response.data;
  }

  async updateWorkspace(data: Partial<Workspace>): Promise<Workspace> {
    const response = await this.client.put<Workspace>('/settings/workspace', data);
    return response.data;
  }

  async getNotificationSettings(): Promise<NotificationSettings> {
    const response = await this.client.get<NotificationSettings>('/settings/notifications');
    return response.data;
  }

  async updateNotificationSettings(data: Partial<NotificationSettings>): Promise<NotificationSettings> {
    const response = await this.client.put<NotificationSettings>('/settings/notifications', data);
    return response.data;
  }

  async getImportSettings(): Promise<ImportSettings> {
    const response = await this.client.get<ImportSettings>('/settings/import');
    return response.data;
  }

  async updateImportSettings(data: Partial<ImportSettings>): Promise<ImportSettings> {
    const response = await this.client.put<ImportSettings>('/settings/import', data);
    return response.data;
  }

  async getApiKeys(): Promise<ApiKey[]> {
    const response = await this.client.get<ApiKey[]>('/settings/keys');
    return response.data;
  }

  async generateApiKey(name?: string): Promise<ApiKey> {
    const response = await this.client.post<ApiKey>('/settings/keys', { name });
    return response.data;
  }

  async deleteApiKey(id: string): Promise<void> {
    await this.client.delete(`/settings/${id}/keys`);
  }

  // === CDO & INDUSTRIAL PROCESSES ===

  async getCdos(params?: { workspaceId?: string; processId?: string | null }): Promise<Cdo[]> {
    const response = await this.client.get<Cdo[]>('/cdo', { params });
    return response.data;
  }

  async getCdoById(id: string): Promise<Cdo> {
    const response = await this.client.get<Cdo>(`/cdo/${id}`);
    return response.data;
  }

  async createCdo(data: any): Promise<Cdo> {
    const response = await this.client.post<Cdo>('/cdo', data);
    return response.data;
  }

  async updateCdo(id: string, data: any): Promise<Cdo> {
    const response = await this.client.patch<Cdo>(`/cdo/${id}`, data);
    return response.data;
  }

  async deleteCdo(id: string): Promise<void> {
    await this.client.delete(`/cdo/${id}`);
  }

  async uploadCdoTemplate(file: File): Promise<{ path: string; originalName: string }> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.client.post('/cdo/upload-template', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  }

  // === RESULT UNITS ===

  async getResultUnits(params?: { cdoId?: string; status?: string; search?: string; page?: number; limit?: number; processId?: string | null }): Promise<PaginatedResponse<ResultUnit>> {
    const response = await this.client.get<PaginatedResponse<ResultUnit>>('/result-units', { params });
    return response.data;
  }

  async exportResultUnits(params?: { cdoId?: string; status?: string; search?: string }): Promise<void> {
    const response = await this.client.get('/result-units/export', {
      params,
      responseType: 'blob'
    });

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Export_Dossiers_${new Date().toISOString().split('T')[0]}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async getResultUnitById(id: string): Promise<ResultUnit> {
    const response = await this.client.get<ResultUnit>(`/result-units/${id}`);
    return response.data;
  }

  async getResultUnitEvents(id: string): Promise<any[]> {
    const response = await this.client.get<any[]>(`/result-units/${id}/events`);
    return response.data;
  }

  async createResultUnit(data: {
    cdoId: string;
    leadId: string;
    campaignId: string;
    processId: string;
    checklistTemplateId?: string;
  }): Promise<ResultUnit> {
    const response = await this.client.post<ResultUnit>('/result-units', data);
    return response.data;
  }

  async submitResultUnit(id: string): Promise<{ success: boolean }> {
    const response = await this.client.post<{ success: boolean }>(`/result-units/${id}/submit`);
    return response.data;
  }

  async validateResultUnit(id: string): Promise<{ success: boolean }> {
    const response = await this.client.post<{ success: boolean }>(`/result-units/${id}/validate`);
    return response.data;
  }

  async rejectResultUnit(id: string, reason: string): Promise<{ success: boolean }> {
    const response = await this.client.post<{ success: boolean }>(`/result-units/${id}/reject`, { reason });
    return response.data;
  }

  async linkTasksToResultUnit(id: string, taskIds: string[]): Promise<{ linked: number }> {
    const response = await this.client.post<{ linked: number }>(`/result-units/${id}/link-tasks`, { taskIds });
    return response.data;
  }

  async toggleResultUnitChecklistItem(itemId: string, isValid: boolean): Promise<any> {
    const response = await this.client.patch(`/result-units/checklist-items/${itemId}/toggle`, { isValid });
    return response.data;
  }

  async syncResultUnitChecklist(id: string): Promise<ResultUnit> {
    const response = await this.client.post<ResultUnit>(`/result-units/${id}/sync-checklist`);
    return response.data;
  }

  async syncResultUnitPrice(id: string): Promise<{ success: boolean; message: string; oldPrice: number; newPrice: number }> {
    const response = await this.client.post<{ success: boolean; message: string; oldPrice: number; newPrice: number }>(`/result-units/${id}/sync-price`);
    return response.data;
  }

  async uploadChecklistDocument(itemId: string, file: File): Promise<ResultUnitChecklistItem> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.client.post<ResultUnitChecklistItem>(
      `/result-units/checklist-items/${itemId}/upload`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
  }

  async downloadChecklistDocument(itemId: string): Promise<void> {
    const response = await this.client.get(`/result-units/checklist-items/${itemId}/download`, {
      responseType: 'blob',
    });

    // Extract filename from Content-Disposition header or use default
    const contentDisposition = response.headers['content-disposition'];
    let filename = 'document';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="(.+)"/);
      if (match) {
        filename = decodeURIComponent(match[1]);
      }
    }

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  async getChecklistDocumentBlob(itemId: string): Promise<Blob> {
    try {
      const response = await this.client.get(`/result-units/checklist-items/${itemId}/download`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error: any) {
      if (error.response?.data instanceof Blob && error.response.data.type === 'application/json') {
        const text = await error.response.data.text();
        const json = JSON.parse(text);
        console.error('❌ Detailed Blob Error:', json);
        error.message = json.message || error.message;
      }
      throw error;
    }
  }

  async getEidasProofBlobAdmin(itemId: string): Promise<Blob> {
    const response = await this.client.get(`/partner/document/${itemId}/eidas-proof`, {
      responseType: 'blob',
    });
    return response.data;
  }

  async deleteChecklistDocument(itemId: string): Promise<ResultUnitChecklistItem> {
    const response = await this.client.delete<ResultUnitChecklistItem>(
      `/result-units/checklist-items/${itemId}/document`
    );
    return response.data;
  }

  async deleteResultUnit(id: string, reason: string): Promise<{ success: boolean }> {
    const response = await this.client.delete<{ success: boolean }>(`/result-units/${id}`, { data: { reason } });
    return response.data;
  }


  // === UTILITAIRE ===

  isAxiosError(error: any): error is import('axios').AxiosError {
    return axios.isAxiosError(error);
  }

  getErrorMessage(error: any): string {
    if (this.isAxiosError(error)) {
      return (error.response?.data as any)?.message || error.message || 'Erreur réseau';
    }
    return error?.message || 'Erreur inconnue';
  }

  // === ORDERS ===

  async getOrders(): Promise<Order[]> {
    const response = await this.client.get<Order[]>('/orders');
    return response.data;
  }

  async getOrderById(id: string): Promise<Order> {
    const response = await this.client.get<Order>(`/orders/${id}`);
    return response.data;
  }

  async createOrder(data: Partial<Order>): Promise<Order> {
    const response = await this.client.post<Order>('/orders', data);
    return response.data;
  }

  async updateOrder(id: string, data: Partial<Order>): Promise<Order> {
    const response = await this.client.patch<Order>(`/orders/${id}`, data);
    return response.data;
  }

  async deleteOrder(id: string): Promise<void> {
    await this.client.delete(`/orders/${id}`);
  }

  async getOrderURStats(id: string): Promise<{
    validated: number;
    inProgress: number;
    rejected: number;
    total: number;
  }> {
    const response = await this.client.get<{
      validated: number;
      inProgress: number;
      rejected: number;
      total: number;
    }>(`/orders/${id}/ur-stats`);
    return response.data;
  }

  async bulkImportLeads(data: { campaignId: string; leads: any[]; mapping: Record<string, string> }): Promise<{ count: number }> {
    const response = await this.client.post<{ count: number }>('/leads/bulk-import', data);
    return response.data;
  }

  async bulkAssignLeads(data: { leadIds?: string[]; campaignId?: string; assignedToId: string | null }): Promise<{ count: number }> {
    const response = await this.client.post<{ count: number }>('/leads/bulk-assign', data);
    return response.data;
  }

  async downloadResultUnitReport(id: string) {
    const response = await this.client.get(`/result-units/${id}/report`, {
      responseType: 'blob',
    });

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Bail_Production_${id.slice(-6).toUpperCase()}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // === PARTNER PORTAL ===

  async getPartnerDossier(): Promise<{ lead: any; cdoName: string; checklist: any[]; isIdentityVerified?: boolean; identityVerifiedAt?: string; urssafData?: any }> {
    const response = await this.client.get('/partner/me');
    return response.data;
  }

  async updatePartnerInfo(data: any): Promise<any> {
    const response = await this.client.put('/partner/me', data);
    return response.data;
  }

  async uploadPartnerDocument(itemCode: string, file: File): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.client.post(`/partner/upload/${itemCode}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  }

  async deletePartnerDocument(itemCode: string): Promise<any> {
    const response = await this.client.delete(`/partner/document/${itemCode}`);
    return response.data;
  }

  async uploadPartnerSelfie(file: File): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.client.post<any>('/partner/selfie', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async getPartnerSelfieBlobAdmin(leadId: string): Promise<Blob> {
    const response = await this.client.get(`/partner/${leadId}/selfie`, { responseType: 'blob' });
    return response.data;
  }

  async verifyUrssafCode(code: string): Promise<any> {
    const response = await this.client.post('/partner/verify-urssaf', { code });
    return response.data;
  }

  // === SIGNATURE ÉLECTRONIQUE ===

  async getSignableDocuments(): Promise<any[]> {
    const response = await this.client.get('/partner/signable-documents');
    return response.data;
  }

  async getSignedDocuments(): Promise<any[]> {
    const response = await this.client.get('/partner/signed-documents');
    return response.data;
  }

  async getDocumentForSigning(itemId: string): Promise<any> {
    const response = await this.client.get(`/partner/document/${itemId}`);
    return response.data;
  }

  async signDocument(itemId: string, data: { signatureData: string; signerName: string }): Promise<any> {
    const response = await this.client.post(`/partner/sign/${itemId}`, data);
    return response.data;
  }

  // === SIGNATURE PROVIDERS (Admin) ===

  async getSignatureProviders(): Promise<any[]> {
    const response = await this.client.get('/settings/signature/providers');
    return response.data;
  }

  // Placeholder for old signature methods removed to avoid duplicates
  // Use the new signature provider methods at the end of the file.

  // === AI / COPILOT ===

  async aiSummarize(text: string): Promise<{ summary: string }> {
    const response = await this.client.post<{ summary: string }>('/ai/summarize', { text });
    return response.data;
  }

  async aiSentiment(text: string): Promise<{ sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' }> {
    const response = await this.client.post<{ sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' }>('/ai/sentiment', { text });
    return response.data;
  }

  async aiSuggest(context: string, type: 'email_reply' | 'next_steps' | 'call_script'): Promise<{ suggestion: string; model: string; duration: number }> {
    const response = await this.client.post<{ suggestion: string; model: string; duration: number }>('/ai/suggest', { context, type });
    return response.data;
  }

  async aiSearch(query: string): Promise<{
    intent: 'SEARCH' | 'ACTION' | 'RAG';
    aiResponse: string | null;
    results: {
      leads: Lead[];
      tasks: Task[];
      campaigns: Campaign[];
      web?: any[];
    };
  }> {
    const response = await this.client.post('/ai/search', { query });
    return response.data;
  }


  // === BLUEPRINTS (Process Configuration Templates) ===

  async getBlueprints(params?: { publicOnly?: boolean; mine?: boolean }): Promise<any[]> {
    const queryParams: Record<string, string> = {};
    if (params?.publicOnly) queryParams.publicOnly = 'true';
    if (params?.mine) queryParams.mine = 'true';
    const response = await this.client.get<any[]>('/blueprints', { params: queryParams });
    return response.data;
  }

  async getBlueprintById(id: string): Promise<any> {
    const response = await this.client.get<any>(`/blueprints/${id}`);
    return response.data;
  }

  async createBlueprint(data: {
    name: string;
    description?: string;
    isPublic?: boolean;
    type?: string;
    config: any;
  }): Promise<any> {
    const response = await this.client.post<any>('/blueprints', data);
    return response.data;
  }

  async updateBlueprint(id: string, data: {
    name?: string;
    description?: string | null;
    isPublic?: boolean;
    type?: string;
    config?: any;
  }): Promise<any> {
    const response = await this.client.put<any>(`/blueprints/${id}`, data);
    return response.data;
  }

  async deleteBlueprint(id: string): Promise<void> {
    await this.client.delete(`/blueprints/${id}`);
  }

  async cloneBlueprint(id: string, newName?: string): Promise<any> {
    const response = await this.client.post<any>(`/blueprints/${id}/clone`, { newName });
    return response.data;
  }

  // ==================== SAAS BILLING ====================

  async getSaasDashboard(workspaceId: string): Promise<any> {
    const response = await this.client.get('/saas-billing/dashboard', { params: { workspaceId } });
    return response.data;
  }

  async getSaasSubscription(workspaceId: string): Promise<any> {
    const response = await this.client.get('/saas-billing/subscription', { params: { workspaceId } });
    return response.data;
  }

  async updateSaasSubscription(workspaceId: string, data: Record<string, any>): Promise<any> {
    const response = await this.client.patch('/saas-billing/subscription', data, { params: { workspaceId } });
    return response.data;
  }

  async getSaasWorkflows(workspaceId: string): Promise<any> {
    const response = await this.client.get('/saas-billing/workflows', { params: { workspaceId } });
    return response.data;
  }

  async getSaasSubscriptions(params?: { page?: number; limit?: number }): Promise<any> {
    const response = await this.client.get('/saas-billing/admin/subscriptions', { params });
    return response.data;
  }

  async getSaasInvoices(workspaceId: string, page = 1, limit = 20): Promise<any> {
    const response = await this.client.get('/saas-billing/invoices', { params: { workspaceId, page, limit } });
    return response.data;
  }

  async getSaasInvoice(id: string): Promise<any> {
    const response = await this.client.get(`/saas-billing/invoices/${id}`);
    return response.data;
  }

  async generateSaasInvoice(workspaceId: string, month: number, year: number): Promise<any> {
    const response = await this.client.post('/saas-billing/invoices/generate', { workspaceId, month, year });
    return response.data;
  }

  async cancelSaasInvoice(id: string): Promise<any> {
    const response = await this.client.patch(`/saas-billing/invoices/${id}/cancel`);
    return response.data;
  }

  async recordSaasPayment(data: { invoiceId: string; amount: number; method: string; reference?: string }): Promise<any> {
    const response = await this.client.post('/saas-billing/payments', data);
    return response.data;
  }

  async getAllSaasSubscriptions(page = 1, limit = 50): Promise<any> {
    const response = await this.client.get('/saas-billing/all-subscriptions', { params: { page, limit } });
    return response.data;
  }

  // ==================== STRIPE = { SaaS Billing } ====================

  async createStripeCheckoutSession(data: { email: string; name?: string }, workspaceId: string): Promise<{ url: string }> {
    const response = await this.client.post('/saas-billing/stripe/checkout-session', data, { params: { workspaceId } });
    return response.data;
  }

  async getStripeCardInfo(workspaceId: string): Promise<{
    hasCard: boolean;
    brand?: string;
    last4?: string;
    expMonth?: number;
    expYear?: number;
  }> {
    const response = await this.client.get('/saas-billing/stripe/card-info', { params: { workspaceId } });
    return response.data;
  }

  async createStripePortalSession(workspaceId: string): Promise<{ url: string }> {
    const response = await this.client.post('/saas-billing/stripe/portal-session', {}, { params: { workspaceId } });
    return response.data;
  }

  async paySaasInvoiceStripe(invoiceId: string, email: string, workspaceId: string): Promise<{ clientSecret: string }> {
    const response = await this.client.post('/saas-billing/stripe/pay-invoice', { invoiceId, email }, { params: { workspaceId } });
    return response.data;
  }

  // ============================================================
  // WORKSPACE DOCUMENTS (grilles tarifaires, chartes, règlements)
  // ============================================================

  async getWorkspaceDocuments(): Promise<any[]> {
    const response = await this.client.get('/settings/workspace-documents');
    return response.data;
  }

  async uploadWorkspaceDocument(file: File, meta: { title: string; description?: string; category?: string }): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', meta.title);
    if (meta.description) formData.append('description', meta.description);
    if (meta.category) formData.append('category', meta.category);
    const response = await this.client.post('/settings/workspace-documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async deleteWorkspaceDocument(id: string): Promise<void> {
    await this.client.delete(`/settings/workspace-documents/${id}`);
  }

  getWorkspaceDocumentViewUrl(id: string): string {
    return `${API_BASE_URL}/partner/workspace-documents/${id}/view`;
  }

  // ============================================================
  // CHAT INTERNE
  // ============================================================

  async getChatRooms(): Promise<any[]> {
    const response = await this.client.get('/chat/rooms');
    return response.data;
  }

  async createChatRoom(data: { name: string; leadId?: string }): Promise<any> {
    const response = await this.client.post('/chat/rooms', data);
    return response.data;
  }

  async getChatMessages(roomId: string, cursor?: string): Promise<any[]> {
    const response = await this.client.get(`/chat/rooms/${roomId}/messages`, {
      params: cursor ? { cursor } : undefined,
    });
    return response.data;
  }

  async archiveChatRoom(roomId: string): Promise<any> {
    const response = await this.client.post(`/chat/rooms/${roomId}/archive`);
    return response.data;
  }

  async updateChatRoom(roomId: string, data: { name: string }): Promise<any> {
    const response = await this.client.patch(`/chat/rooms/${roomId}`, data);
    return response.data;
  }

  async addChatParticipant(roomId: string, userId: string): Promise<any> {
    const response = await this.client.post(`/chat/rooms/${roomId}/participants`, { userId });
    return response.data;
  }

  async removeChatParticipant(roomId: string, userId: string): Promise<any> {
    await this.client.delete(`/chat/rooms/${roomId}/participants/${userId}`);
    return;
  }

  // ============================================================
  // INTEGRATIONS (Signatures, Teams, Pappers, Téléphonie, Outlook)
  // ============================================================

  async getSignatureProviderConfigs(workspaceId: string): Promise<any[]> {
    const response = await this.client.get('/settings/signature/providers', { params: { workspaceId } });
    return response.data;
  }

  async configureSignatureProvider(data: any): Promise<any> {
    const response = await this.client.post('/settings/signature/providers', data);
    return response.data;
  }

  async getTeamsWebhook(workspaceId: string): Promise<any> {
    const response = await this.client.get('/notifications/settings/teams-webhook', { params: { workspaceId } });
    return response.data;
  }

  async upsertTeamsWebhook(workspaceId: string, webhookUrl: string): Promise<any> {
    const response = await this.client.post('/notifications/settings/teams-webhook', { webhookUrl }, { params: { workspaceId } });
    return response.data;
  }

  async getTelephonyConfigs(workspaceId: string): Promise<any[]> {
    const response = await this.client.get('/communications/settings/config', { params: { workspaceId } });
    return response.data;
  }

  async upsertTelephonyConfig(workspaceId: string, data: { provider: string; apiKey?: string; apiSecret?: string; isActive?: boolean }): Promise<any> {
    const response = await this.client.post('/communications/settings/config', data, { params: { workspaceId } });
    return response.data;
  }


  async getOutlookConfig(workspaceId: string): Promise<any> {
    const response = await this.client.get('/calendar-sync/settings/outlook-config', { params: { workspaceId } });
    return response.data;
  }

  async upsertOutlookConfig(workspaceId: string, data: any): Promise<any> {
    const response = await this.client.post('/calendar-sync/settings/outlook-config', data, { params: { workspaceId } });
    return response.data;
  }

  async connectOutlookCalendar(workspaceId: string): Promise<{ url: string }> {
    const response = await this.client.get('/calendar-sync/connect/outlook/url', { params: { workspaceId } });
    return response.data;
  }

  // ============================================================
  // WHATSAPP CONFIG
  // ============================================================

  async getWhatsAppConfig(workspaceId: string): Promise<any> {
    const response = await this.client.get('/communications/settings/whatsapp', { params: { workspaceId } });
    return response.data;
  }

  async upsertWhatsAppConfig(workspaceId: string, data: { accessToken: string; phoneNumberId: string; phoneNumber: string; isActive?: boolean }): Promise<any> {
    const response = await this.client.post('/communications/settings/whatsapp', data, { params: { workspaceId } });
    return response.data;
  }

  async deleteWhatsAppConfig(workspaceId: string): Promise<any> {
    const response = await this.client.delete('/communications/settings/whatsapp', { params: { workspaceId } });
    return response.data;
  }

  // ============================================================
  // CALENDLY CONFIG
  // ============================================================

  async getCalendlyConfig(workspaceId: string): Promise<any> {
    const response = await this.client.get('/webhooks/calendly/config', { params: { workspaceId } });
    return response.data;
  }

  async upsertCalendlyConfig(workspaceId: string, webhookSecret: string): Promise<any> {
    const response = await this.client.post('/webhooks/calendly/config', { webhookSecret }, { params: { workspaceId } });
    return response.data;
  }

  async deleteCalendlyConfig(workspaceId: string): Promise<any> {
    const response = await this.client.delete('/webhooks/calendly/config', { params: { workspaceId } });
    return response.data;
  }

  // ============================================================
  // GOOGLE DRIVE OAUTH
  // ============================================================

  async getDriveAuthUrl(): Promise<{ url: string }> {
    const response = await this.client.get('/drive/connect/google/url');
    return response.data;
  }

  async connectDrive(code: string): Promise<any> {
    const response = await this.client.post('/drive/connect/google', { code });
    return response.data;
  }

  async getDriveProviders(): Promise<any[]> {
    const response = await this.client.get('/drive/providers');
    return response.data;
  }

  async disconnectDrive(credentialId: string): Promise<any> {
    const response = await this.client.delete(`/drive/providers/${credentialId}`);
    return response.data;
  }

  // ============================================================
  // GMAIL OAUTH
  // ============================================================

  async getGmailAuthUrl(): Promise<{ url: string }> {
    const response = await this.client.get('/mail/connect/google/url');
    return response.data;
  }

  async connectGmail(code: string): Promise<any> {
    const response = await this.client.post('/mail/connect/google', { code });
    return response.data;
  }

  async getMailProviders(): Promise<any[]> {
    const response = await this.client.get('/mail/providers');
    return response.data;
  }

  async disconnectMail(credentialId: string): Promise<any> {
    const response = await this.client.delete(`/mail/providers/${credentialId}`);
    return response.data;
  }

  async createCustomNotification(data: { title: string; message: string; type?: string; link?: string }): Promise<any> {
    const response = await this.client.post('/notifications/custom', data);
    return response.data;
  }

  // ============================================================
  // BULLCHAT (Baileys WhatsApp Gateway)
  // ============================================================

  async getBullChatStatus(): Promise<{ connected: boolean; wsAddress?: string; phoneNumber?: string; pairingCode?: string; lastError?: string }> {
    const response = await this.client.get('/bullchat/status');
    return response.data;
  }

  async startBullChat(workspaceId: string, phoneNumber?: string): Promise<any> {
    const response = await this.client.post('/bullchat/start', { workspaceId, phoneNumber });
    return response.data;
  }

  async stopBullChat(): Promise<any> {
    const response = await this.client.post('/bullchat/stop');
    return response.data;
  }

  // === MARKET INSIGHTS & SEARCH ===
  async searchCompanies(params: { nafCode?: string; location?: string; radius?: number; createdAfter?: string; limit?: number; sources?: string[]; isRgeOnly?: boolean; query?: string }): Promise<any[]> {
    const response = await this.client.post<any[]>('/prospecting/search', params);
    return response.data;
  }

  async importCompaniesToCampaign(campaignId: string, companies: any[]): Promise<any> {
    const response = await this.client.post('/prospecting/import-to-campaign', { campaignId, companies });
    return response.data;
  }

  async allaxCampaignInject(data: {
    campaignName: string;
    targetUR?: number;
    deadlineMonths?: number;
    cdoId?: string;
    processId?: string;
    leads: any[];
  }): Promise<{ success: boolean; campaignId: string; orderId: string; upsertedCount: number }> {
    const response = await this.client.post('/leads/allax-campaign-inject', data);
    return response.data;
  }

}


// Export singleton
export const apiService = new ApiService();
export default apiService;