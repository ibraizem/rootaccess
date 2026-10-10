import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ProcessResolutionResult {
  process: {
    id: string;
    customStatuses?: any;
    triggerStatus: string;
    checklistTemplates?: any[];
    cdoId?: string;
  };
  cdoId: string;
}

/**
 * Service centralisé pour la résolution du Process associé à un Lead.
 * Source unique de vérité pour la logique de détermination du Process.
 * 
 * Priorité de résolution:
 * 1. Lead → CDO → Processes[0]
 * 2. Lead → Campaign → Process (direct)
 * 3. Lead → Campaign → CDO → Processes[0]
 * 4. Lead → Campaign → Order → Process
 */
@Injectable()
export class ProcessResolutionService {
  constructor(private prisma: PrismaService) { }

  /**
   * Résout le Process et CDO associés à un Lead.
   * Retourne null si aucun Process ne peut être résolu.
   */
  async resolveForLead(leadId: string): Promise<ProcessResolutionResult | null> {
    const fullLead = await (this.prisma as any).lead.findUnique({
      where: { id: leadId },
      include: {
        campaigns: {
          include: {
            campaign: {
              include: {
                process: {
                  select: {
                    id: true,
                    customStatuses: true,
                    triggerStatus: true,
                    checklistTemplates: true,
                    cdoId: true,
                  },
                },
                order: {
                  include: {
                    process: {
                      select: {
                        id: true,
                        customStatuses: true,
                        triggerStatus: true,
                        checklistTemplates: true,
                        cdoId: true,
                      },
                    },
                  },
                },
                cdo: {
                  include: {
                    processes: {
                      where: { isActive: true },
                      select: {
                        id: true,
                        customStatuses: true,
                        triggerStatus: true,
                        checklistTemplates: true,
                        cdoId: true,
                      },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
        cdo: {
          include: {
            processes: {
              where: { isActive: true },
              select: {
                id: true,
                customStatuses: true,
                triggerStatus: true,
                checklistTemplates: true,
                cdoId: true,
              },
              take: 1,
            },
          },
        },
      },
    });

    if (!fullLead) {
      return null;
    }

    let cdoId = fullLead.cdoId;
    let process = null;

    // Priorité 1: Lead → Process (direct)
    if (fullLead.processId) {
      if (fullLead.cdo?.processes?.find(p => p.id === fullLead.processId)) {
        process = fullLead.cdo.processes.find(p => p.id === fullLead.processId);
        cdoId = fullLead.cdoId;
      }
    }

    // Priorité 2: Lead → CDO → Processes[0]
    if (!process && fullLead.cdo?.processes?.length > 0) {
      cdoId = fullLead.cdo.id;
      process = fullLead.cdo.processes[0];
    }

    // Priorité 2: Lead → Campaign → Process (direct)
    if (!process && fullLead.campaigns?.length > 0) {
      const firstCampaign = fullLead.campaigns[0].campaign;
      if (firstCampaign.process) {
        process = firstCampaign.process;
        if (firstCampaign.cdoId) {
          cdoId = firstCampaign.cdoId;
        }
      }
    }

    // Priorité 3: Lead → Campaign → CDO → Processes[0]
    if (!process && fullLead.campaigns?.length > 0) {
      const firstCampaign = fullLead.campaigns[0].campaign;
      if (firstCampaign.cdo?.processes?.length > 0) {
        cdoId = firstCampaign.cdo.id;
        process = firstCampaign.cdo.processes[0];
      }
    }

    // Priorité 4: Lead → Campaign → Order → Process
    if (!process && fullLead.campaigns?.length > 0) {
      const firstCampaign = fullLead.campaigns[0].campaign;
      if (firstCampaign.order?.process) {
        process = firstCampaign.order.process;
        if (firstCampaign.order.cdoId) {
          cdoId = firstCampaign.order.cdoId;
        }
      }
    }

    // Fallback: Si process trouvé mais cdoId manquant, utiliser cdoId du process
    if (process && !cdoId && process.cdoId) {
      cdoId = process.cdoId;
    }

    if (!process || !cdoId) {
      return null;
    }

    return {
      process,
      cdoId,
    };
  }

  /**
   * Récupère les statuts personnalisés du Process associé à un Lead.
   * Retourne les statuts par défaut si aucun Process ne peut être résolu.
   */
  async getLeadStatuses(leadId: string): Promise<string[]> {
    const resolution = await this.resolveForLead(leadId);

    if (resolution?.process?.customStatuses && Array.isArray(resolution.process.customStatuses)) {
      return resolution.process.customStatuses;
    }

    // ArtiLinK : Pas de processus personnalisé = pas de production (pas de statuts)
    return [];
  }

  /**
   * Récupère le statut de déclenchement (trigger) du Process associé à un Lead.
   * Retourne null par défaut si aucun Process ne peut être résolu.
   */
  async getTriggerStatus(leadId: string): Promise<string | null> {
    const resolution = await this.resolveForLead(leadId);
    return resolution?.process?.triggerStatus || null;
  }

  /**
   * Récupère les templates de checklist du Process associé à un Lead.
   * Retourne un tableau vide si aucun Process ne peut être résolu.
   */
  async getChecklistTemplates(leadId: string): Promise<any[]> {
    const resolution = await this.resolveForLead(leadId);
    return resolution?.process?.checklistTemplates || [];
  }
}
