/**
 * Shared TypeScript types for ProcessBlueprint configuration
 * These types define the structure of the JSON config field
 */

// Blueprint Tools - must match Prisma enum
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

// Billing Frequency - must match Prisma enum
export enum BillingFrequency {
    WEEKLY = 'WEEKLY',
    MONTHLY = 'MONTHLY',
    ON_DEMAND = 'ON_DEMAND',
}

// Allowed roles for production steps
export type BlueprintRole = 'AGENT' | 'MANAGER' | 'VALIDATOR' | 'ADMIN' | 'PARTNER';

// Checklist item in a production step
export interface ChecklistItemConfig {
    code: string;
    label: string;
    required: boolean;
    requiresSignature?: boolean;
}

// Production step configuration
export interface ProductionStepConfig {
    name: string;
    allowedRoles: BlueprintRole[];
    enabledTools: BlueprintTool[];
    checklist: ChecklistItemConfig[];
    isUrCreationTrigger?: boolean;
}

// Lead status transition rule
export interface TransitionTrigger {
    fromStatus: string;
    toStatus: string;
    action: string;
}

// Economics configuration
export interface EconomicsConfig {
    unitValue: number;
    currency: string;
    billingFrequency: BillingFrequency;
}

// Lead flow configuration
export interface LeadFlowConfig {
    statuses: string[];
    transitionTriggers: TransitionTrigger[];
    productionTriggerStatus: string;
}

// Production flow configuration
export interface ProductionFlowConfig {
    steps: ProductionStepConfig[];
}

// Validation configuration
export interface ValidationConfig {
    slaDeadlineHours: number;
    urCreationTriggerStatus: string;
    checklist?: ChecklistItemConfig[];
}

// Main CDO Configuration structure stored in ProcessBlueprint.config
export interface CdoConfig {
    economics: EconomicsConfig;
    leadFlow: LeadFlowConfig;
    productionFlow: ProductionFlowConfig;
    validation: ValidationConfig;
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
