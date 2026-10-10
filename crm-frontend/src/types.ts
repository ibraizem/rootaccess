
export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'WON' | 'LOST' | 'REJECTED' | 'HORS_CIBLE';
export type TemplateStatus = 'ACTIVE' | 'ARCHIVED' | 'DRAFT';

export enum CampaignType {
  EMAIL = "EMAIL",
  CALL = "CALL",
  SMS = "SMS",
  WHATSAPP = "WHATSAPP",
  LINKEDIN = "LINKEDIN",
}

export enum ProcessType {
  RECRUITMENT = "RECRUITMENT",
  PROSPECTION = "PROSPECTION",
  UR = "UR",
}

// Définition des types globaux

export type UserRole = 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'SUPER_ADMIN' | 'PARTNER';

// Role helpers
export const isSuperAdmin = (user?: { role?: UserRole } | null): boolean => user?.role === 'SUPER_ADMIN';
export const isAdmin = (user?: { role?: UserRole } | null): boolean => user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
export const isValidator = (user?: { role?: UserRole } | null): boolean => user?.role === 'ADMIN' || user?.role === 'VALIDATOR' || user?.role === 'SUPER_ADMIN';
export const isManager = (user?: { role?: UserRole } | null): boolean => user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'SUPER_ADMIN';

export interface User {
  id: string;
  email?: string;
  name?: string;
  emailVerified?: boolean;
  image?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  role?: UserRole;
  avatar?: string;
  performance?: number; // 0-100
  tasks?: Task[];
  workspace?: { id: string; name: string };
  company?: string;
  phone?: string;
}

export interface Lead {
  id: string;
  contactName: string;
  company: string;
  email: string;
  phone?: string;
  siren?: string;
  siret?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  department?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  reviewCount?: number;
  gmbUrl?: string;
  isExcluded: boolean;
  status: LeadStatus;
  source?: string;
  campaignId?: string;
  processId?: string;
  workspaceId?: string;
  createdBy?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  score?: number;
  value?: number;
  customFields?: Record<string, any>;
  frozenAt?: string | Date;
  solvencyStatus?: string;
  artisanStatus?: string;
  isRge?: any;
  campaign?: Campaign;
  tasks?: Task[];
  resultUnits?: any[];
  appointments?: any[];
  enrichedData?: any;
  enrichmentStatus?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  assignedToId?: string;
  cdoId?: string;
  cdo?: Process;
  trainingTrainerId?: string;
  trainingDate?: string | Date;
  trainingDuration?: string;
  trainingStatus?: string;

  // Colonnes SQL dédiées (Sirene/Google/RGE)
  manager?: string;
  activite?: string;
  siteWeb?: string;
  territoire?: string;
  codeNafApe?: string;
  dateCreationSirene?: string;
  categorieEntreprise?: string;
  gerant?: string;
  noteGoogle?: string;
  nombreAvis?: string;
  lienGoogleMaps?: string;
  statutRge?: string;
  typeQualification?: string;
  qualiteArtisanale?: string;
  conventionsCollectives?: string;

  // ── Champs Allax Lead (enrichis par le webhook RA → CRM) ──────────
  // Cf. crm-backend/prisma/schema.prisma::Lead (allax* columns) +
  // crm-backend/src/leads/allax-ingest.controller.ts. Présents uniquement
  // pour les leads créés via Allax Lead Discover/Extract/Bulk.
  /** Domaine normalisé (clé d'upsert depuis le webhook RA). */
  allaxDomain?: string | null;
  /** Référence vers le job RA d'origine (bulk) ou null (extract single). */
  allaxJobId?: string | null;
  /** Horodatage de la dernière extraction RA. */
  allaxExtractedAt?: string | Date | null;
  /** Score d'intent global 0..1 résolu par le LLM. */
  allaxIntentScore?: number | null;
  /** Match industrie vs ICP (0..1). */
  allaxIndustryFit?: number | null;
  /** Match taille vs ICP (0..1). */
  allaxSizeFit?: number | null;
  /** Signal binaire de recherche active de talents. */
  allaxIsHiring?: boolean | null;
  /** Tags structurés : hiring, funding, expanding, replatforming, partnership, media_buzz, acquisition, other. */
  allaxSignals?: string[];
  /** Payload complet LeadExtractData RA pour onglets Drawer (signals_evidence, decision_makers enrichis LinkedIn, google_maps, contacts secondaires, value_proposition). */
  allaxData?: any;
}

export interface Campaign {
  urStats: any;
  _count: any;
  orderId: any;
  cdoId: any;
  id: string;
  name?: string;
  description?: string;
  startDate?: string | Date;
  endDate?: string | Date;
  createdAt: string | Date;
  updatedAt: string | Date;
  leads?: Lead[];
  status?: CampaignStatus; // Updated to reflect backend enum
  type?: CampaignType; // Updated to use CampaignType enum
  leadsTargeted?: number; // Keep for now, derived stat
  conversionRate?: number; // Keep for now, derived stat
  segmentationRules?: any; // New field
  scheduleConfig?: any; // New field
  processId?: string;
  process?: Process;
  triggerStatus?: string;
  step2TriggerStatus?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  loading?: boolean;
  error?: string | null;
}

export interface NavigationItem {
  label: string;
  path: string;
  icon: React.ElementType;
}

export type TaskType = 'CALL' | 'SMS' | 'EMAIL' | 'WHATSAPP' | 'LINKEDIN' | 'MEETING' | 'OTHER';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'VALIDATED' | 'REJECTED' | 'CANCELLED' | 'OVERDUE';
export type SLAStatus = 'OK' | 'KO' | 'PENDING';
export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'CANCELLED';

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
  slaRecords?: SLARecord[];
}

export interface Process {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  description?: string;
  slaTargetMin: number;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
  customStatuses?: string[];
  type: ProcessType;
  
  // ArtiLinK Extensions
  unitPriceHT?: number;
  triggerStatus?: string;
  step2TriggerStatus?: string;
  stage1Name?: string;
  stage1Statuses?: string[];
  stage2Name?: string;
  stage2Statuses?: string[];
  checklistTemplates?: any[];
  productionSteps?: any[];
}

export interface Workspace {
  id: string;
  name: string;
}

export interface Cdo {
  id: string;
  name: string;
  logo?: string;
  workspaceId: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  processes?: Process[];
  orders?: Order[];
  campaigns?: Campaign[];
  workspace?: Workspace;
  _count?: {
    leads: number;
    processes: number;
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
  agentAssignments?: any;
}

export interface TaskEvent {
  id: string;
  taskId: string;
  type: string;
  from?: string;
  to?: string;
  metadata?: any;
  createdAt: string | Date;
}

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  label: string;
  isValid: boolean;
}

export interface SLARecord {
  id: string;
  taskId: string;
  targetMin: number;
  actualMin?: number;
  status: SLAStatus;
  createdAt: string | Date;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  link?: string;
  createdAt: string | Date;
  userId: string;
}

// Types pour les formulaires
export interface CreateLeadForm {
  contactName: string;
  company: string;
  email: string;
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
  customFields?: Record<string, any>;
}

export interface UpdateLeadForm extends Partial<CreateLeadForm> { }

export interface CreateCampaignForm {
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  status?: CampaignStatus;
  segmentationRules?: any;
  scheduleConfig?: any;
}

export interface SignInForm {
  email: string;
  password: string;
}

export interface SignUpForm {
  email: string;
  password: string;
  name?: string;
}

// ==================== ProcessBlueprint Types ====================

export enum BlueprintTool {
  CLICK_TO_CALL = 'CLICK_TO_CALL',
  SMS = 'SMS',
  WHATSAPP = 'WHATSAPP',
  CALENDAR = 'CALENDAR',
  VIDEO_MEETING = 'VIDEO_MEETING',
  ELECTRONIC_SIGNATURE = 'ELECTRONIC_SIGNATURE',
  AI_ANALYSIS = 'AI_ANALYSIS',
  AI_TRANSCRIPT = 'AI_TRANSCRIPT',
  FILE_UPLOAD = 'FILE_UPLOAD',
  IMPORT_EXPORT = 'IMPORT_EXPORT',
}

export enum BillingFrequency {
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  ON_DEMAND = 'ON_DEMAND',
}

export type BlueprintRole = 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'PARTNER';

export interface ChecklistItemConfig {
  code: string;
  label: string;
  required: boolean;
  requiresSignature?: boolean;
}

export interface ProductionStepConfig {
  name: string;
  allowedRoles: BlueprintRole[];
  enabledTools: BlueprintTool[];
  checklist: ChecklistItemConfig[];
  isUrCreationTrigger?: boolean;
  customStatuses?: string[];
}

export interface TransitionTrigger {
  fromStatus: string;
  toStatus: string;
  action: string;
}

export interface EconomicsConfig {
  unitValue: number;
  currency: string;
  billingFrequency: BillingFrequency;
}

export interface LeadFlowConfig {
  name?: string;
  statuses: string[];
  transitionTriggers: TransitionTrigger[];
  productionTriggerStatus: string;
}

export interface ProductionFlowConfig {
  steps: ProductionStepConfig[];
}

export interface ValidationConfig {
  slaDeadlineHours: number;
  urCreationTriggerStatus: string;
  checklist?: ChecklistItemConfig[];
}

export interface CdoConfig {
  economics: EconomicsConfig;
  leadFlow: LeadFlowConfig;
  productionFlow: ProductionFlowConfig;
  validation: ValidationConfig;
}

export interface ProcessBlueprint {
  type: string;
  id: string;
  name: string;
  description?: string;
  isPublic: boolean;
  authorId: string;
  config: CdoConfig;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBlueprintDto {
  name: string;
  description?: string;
  isPublic?: boolean;
  config: CdoConfig;
}

export interface UpdateBlueprintDto {
  name?: string;
  description?: string | null;
  isPublic?: boolean;
  config?: CdoConfig;
}

// Tool metadata for UI display
export const BLUEPRINT_TOOL_META: Record<BlueprintTool, { label: string; icon: string; category: string }> = {
  [BlueprintTool.CLICK_TO_CALL]: { label: 'Click-to-Call', icon: 'Phone', category: 'Communication' },
  [BlueprintTool.SMS]: { label: 'SMS', icon: 'MessageSquare', category: 'Communication' },
  [BlueprintTool.WHATSAPP]: { label: 'WhatsApp', icon: 'MessageCircle', category: 'Communication' },
  [BlueprintTool.CALENDAR]: { label: 'Calendrier', icon: 'Calendar', category: 'Organisation' },
  [BlueprintTool.VIDEO_MEETING]: { label: 'Visioconférence', icon: 'Video', category: 'Organisation' },
  [BlueprintTool.ELECTRONIC_SIGNATURE]: { label: 'Signature Électronique', icon: 'PenTool', category: 'Technologie' },
  [BlueprintTool.AI_ANALYSIS]: { label: 'Analyse IA', icon: 'Brain', category: 'Intelligence' },
  [BlueprintTool.AI_TRANSCRIPT]: { label: 'Transcription IA', icon: 'FileAudio', category: 'Intelligence' },
  [BlueprintTool.FILE_UPLOAD]: { label: 'Upload Fichier', icon: 'Upload', category: 'Technologie' },
  [BlueprintTool.IMPORT_EXPORT]: { label: 'Import/Export', icon: 'FileSpreadsheet', category: 'Technologie' },
};