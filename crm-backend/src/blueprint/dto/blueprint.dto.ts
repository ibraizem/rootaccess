import { z } from 'zod';

// Local enum definitions (must match Prisma schema)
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

export enum ProcessType {
    RECRUITMENT = 'RECRUITMENT',
    PROSPECTION = 'PROSPECTION',
}

// Zod schema for checklist item config
const checklistItemConfigSchema = z.object({
    code: z.string().min(1),
    label: z.string().min(1),
    required: z.boolean(),
    requiresSignature: z.boolean().optional(),
});

// Zod schema for production step config
const productionStepConfigSchema = z.object({
    name: z.string().min(1),
    allowedRoles: z.array(z.enum(['AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'PARTNER'])),
    enabledTools: z.array(z.nativeEnum(BlueprintTool)),
    checklist: z.array(checklistItemConfigSchema),
    isUrCreationTrigger: z.boolean().optional(),
    customStatuses: z.array(z.string()).optional(),
});

// Zod schema for transition trigger
const transitionTriggerSchema = z.object({
    fromStatus: z.string().min(1),
    toStatus: z.string().min(1),
    action: z.string().min(1),
});

// Main CdoConfig Zod schema
export const cdoConfigSchema = z.object({
    economics: z.object({
        unitValue: z.number().min(0),
        currency: z.string().min(1).max(3),
        billingFrequency: z.nativeEnum(BillingFrequency),
    }),
    leadFlow: z.object({
        statuses: z.array(z.string().min(1)).min(1),
        transitionTriggers: z.array(transitionTriggerSchema),
        productionTriggerStatus: z.string().min(1),
    }),
    productionFlow: z.object({
        steps: z.array(productionStepConfigSchema).min(1),
    }),
    validation: z.object({
        slaDeadlineHours: z.number().min(1),
        urCreationTriggerStatus: z.string().min(1),
        checklist: z.array(checklistItemConfigSchema).optional(),
    }),
});

// Create Blueprint DTO with Zod validation
export const createBlueprintSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    isPublic: z.boolean().optional(),
    type: z.nativeEnum(ProcessType).optional(),
    config: cdoConfigSchema,
});

export type CreateBlueprintDto = z.infer<typeof createBlueprintSchema>;

// Update Blueprint DTO (all fields optional)
export const updateBlueprintSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional().nullable(),
    isPublic: z.boolean().optional(),
    type: z.nativeEnum(ProcessType).optional(),
    config: cdoConfigSchema.optional(),
});

export type UpdateBlueprintDto = z.infer<typeof updateBlueprintSchema>;

// Clone Blueprint DTO
export const cloneBlueprintSchema = z.object({
    newName: z.string().min(1).max(100).optional(),
});

export type CloneBlueprintDto = z.infer<typeof cloneBlueprintSchema>;

// Export config type for frontend
export type CdoConfig = z.infer<typeof cdoConfigSchema>;
