import { Cdo, ResultUnit, Lead, Process } from '../services/api';
import { ProductionStepConfig, ProcessType } from '../types';

// Enhanced interfaces for DossiersResultats component
export interface EditingCdoData {
  name: string;
  type?: ProcessType;
  unitPriceHT: number;
  triggerStatus: string;
  step2TriggerStatus: string;
  stage1Statuses: string[];
  stage1Name: string;
  productionSteps: ProductionStepConfig[];
  customStatuses: string[];
  checklistItems: ChecklistItem[];
}

export interface ChecklistItem {
  id?: string;
  code: string;
  label: string;
  required: boolean;
  requiresSignature?: boolean;
  documentTemplatePath?: string;
}

export interface SelectedLeadForDrawer extends Lead {
  // Additional lead properties if needed
}

export interface CdoWithProcess extends Cdo {
  processes?: Array<Process & {
    unitPriceHT?: number;
    triggerStatus?: string;
    step2TriggerStatus?: string;
    stage1Statuses?: string[];
    stage2Statuses?: string[];
    stage1Name?: string;
    stage2Name?: string;
    customStatuses?: string[];
    checklistTemplates?: Array<{
      items?: ChecklistItem[];
    }>;
  }>;
}

// Modal state interfaces
export interface ModalState {
  isLeadDrawerOpen: boolean;
  isFlowDetailsOpen: boolean;
  isEditCdoOpen: boolean;
  isWizardOpen: boolean;
}

// Form validation interfaces
export interface CdoFormErrors {
  name?: string;
  unitPriceHT?: string;
  triggerStatus?: string;
}

// Action handlers interface
export interface DossiersResultatsHandlers {
  handleViewLead: (ur: ResultUnit) => void;
  handleLeadUpdate: () => Promise<void>;
  handleDeleteCdo: (id: string) => void;
  openEditCdo: () => void;
  handleSaveCdo: () => Promise<void>;
}