import { Cdo, ResultUnit, ResultUnitStatus, Lead, Process } from '../../../services/api';

export type { Cdo, ResultUnit, Lead, Process };
export { ResultUnitStatus };

// Types pour la gestion centralisée des CDOs

export interface CdoManagementState {
  cdos: Cdo[];
  selectedCdoId: string | null;
  selectedCdo: Cdo | null;
  resultUnits: ResultUnit[];
  loading: {
    cdos: boolean;
    cdoDetails: boolean;
    resultUnits: boolean;
    actions: boolean;
  };
  error: string | null;
}

export interface CdoManagementActions {
  // Sélection et navigation
  selectCdo: (cdoId: string) => void;
  clearSelection: () => void;

  // Gestion des CDOs
  createCdo: (data: CreateCdoRequest) => Promise<void>;
  updateCdo: (cdoId: string, data: UpdateCdoRequest) => Promise<void>;
  deleteCdo: (cdoId: string) => Promise<void>;

  // Gestion des URs
  toggleChecklistItem: (unitId: string, itemId: string, status: boolean) => Promise<void>;
  syncChecklist: (unitId: string) => Promise<void>;
  submitUR: (unitId: string) => Promise<void>;
  validateUR: (unitId: string) => Promise<void>;
  rejectUR: (unitId: string, reason: string) => Promise<void>;
  deleteUR: (unitId: string, reason: string) => Promise<void>;

  // Actions sur les leads
  viewLead: (ur: ResultUnit) => void;
  updateLead: (leadId: string, data: UpdateLeadRequest) => Promise<void>;

  // Gestion des partenaires
  invitePartner: (leadId: string, email: string) => Promise<void>;

  // Rafraîchissement des données
  refreshData: () => Promise<void>;
  refreshResultUnits: () => Promise<void>;
}

export interface CreateCdoRequest {
  name: string;
  process: {
    id?: string;
    name: string;
    unitPriceHT: number;
    triggerStatus: string;
    step2TriggerStatus: string;
    stage1Statuses: string[];
    stage2Statuses: string[];
    checklist: ChecklistItem[];
  };
}

export interface UpdateCdoRequest {
  name?: string;
  process?: {
    id?: string;
    name?: string;
    unitPriceHT?: number;
    triggerStatus?: string;
    step2TriggerStatus?: string;
    stage1Statuses?: string[];
    stage2Statuses?: string[];
    checklist?: ChecklistItem[];
  };
}

export interface UpdateLeadRequest {
  contactName?: string;
  company?: string;
  email?: string;
  value?: number;
  status?: string;
  source?: string;
  campaignId?: string;
  customFields?: Record<string, any>;
}

export interface ChecklistItem {
  code: string;
  label: string;
  required: boolean;
}

export interface CdoWithProcess extends Cdo {
  process?: Process & {
    unitPriceHT?: number;
    triggerStatus?: string;
    step2TriggerStatus?: string;
    stage1Statuses?: string[];
    stage2Statuses?: string[];
    customStatuses?: string[];
    checklistTemplates?: Array<{
      items?: ChecklistItem[];
    }>;
  };
}

export interface ResultUnitWithLead extends ResultUnit {
  lead?: Lead;
}

export interface CdoStats {
  totalLeads: number;
  totalProcesses: number;
  totalOrders: number;
  totalURs: number;
  validatedURs: number;
  inProgressURs: number;
  draftURs: number;
  averageProcessingTime: number;
  slaComplianceRate: number;
}

export interface URStatusSummary {
  [ResultUnitStatus.DRAFT]: number;
  [ResultUnitStatus.IN_PROGRESS]: number;
  [ResultUnitStatus.SUBMITTED]: number;
  [ResultUnitStatus.VALIDATED]: number;
  [ResultUnitStatus.REJECTED]: number;
  [ResultUnitStatus.CANCELLED]: number;
}

export interface ChecklistSummary {
  totalItems: number;
  validatedItems: number;
  uploadedItems: number;
  completionRate: number;
  items: Array<{
    id: string;
    code: string;
    label: string;
    required: boolean;
    isValid: boolean;
    documentName?: string;
    documentUploadedAt?: string;
  }>;
}

// Types pour les événements et logs
export interface CdoEvent {
  id: string;
  type: 'CDO_CREATED' | 'CDO_UPDATED' | 'CDO_DELETED' | 'UR_CREATED' | 'UR_STATUS_CHANGED' | 'CHECKLIST_UPDATED';
  actorId: string;
  actorName: string;
  timestamp: string;
  details: Record<string, any>;
}

// Types pour la validation
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface CdoValidationRules {
  name: {
    required: boolean;
    minLength: number;
    maxLength: number;
    pattern: RegExp;
  };
  process: {
    unitPriceHT: {
      min: number;
      max: number;
    };
    triggerStatus: {
      required: boolean;
      allowedValues: string[];
    };
    checklist: {
      minItems: number;
      maxItems: number;
      requiredItems: string[];
    };
  };
}

// Types pour la pagination et le filtrage
export interface ResultUnitsFilter {
  status?: ResultUnitStatus[];
  leadName?: string;
  company?: string;
  dateRange?: {
    start?: string;
    end?: string;
  };
  sortBy?: 'createdAt' | 'status' | 'leadName' | 'company';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface PaginatedResultUnits {
  data: ResultUnit[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  filters: ResultUnitsFilter;
}

// Types pour les permissions et rôles
export interface CdoPermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManageURs: boolean;
  canValidateURs: boolean;
  canInvitePartners: boolean;
  canExportData: boolean;
}

export interface UserRole {
  id: string;
  name: string;
  permissions: CdoPermissions;
  isManager: boolean;
  isAdmin: boolean;
}

// Types pour les notifications
export interface CdoNotification {
  id: string;
  type: 'UR_READY_FOR_VALIDATION' | 'UR_REJECTED' | 'PARTNER_INVITED' | 'CHECKLIST_COMPLETED';
  title: string;
  message: string;
  data: Record<string, any>;
  timestamp: string;
  read: boolean;
  userId?: string;
}

// Types pour les exports et rapports
export interface CdoReport {
  id: string;
  name: string;
  type: 'UR_SUMMARY' | 'CHECKLIST_ANALYSIS' | 'PROCESS_PERFORMANCE';
  data: any;
  generatedAt: string;
  format: 'PDF' | 'CSV' | 'EXCEL';
  filters: ResultUnitsFilter;
}

// Types pour la configuration avancée
export interface CdoConfiguration {
  id: string;
  settings: {
    autoSyncChecklist: boolean;
    requirePartnerValidation: boolean;
    enableNotifications: boolean;
    slaTargetHours: number;
    maxConcurrentURs: number;
    defaultStatuses: {
      draft: string;
      inProgress: string;
      submitted: string;
      validated: string;
      rejected: string;
    };
  };
  integrations: {
    crm: {
      enabled: boolean;
      endpoint?: string;
      apiKey?: string;
    };
    email: {
      enabled: boolean;
      templateId?: string;
      notifications: boolean;
    };
    storage: {
      enabled: boolean;
      provider: 'local' | 'aws' | 'gcp' | 'azure';
      bucket?: string;
    };
  };
}