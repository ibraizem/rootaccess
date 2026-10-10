import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Campaign, Lead, CampaignStatus, CampaignType } from "@prisma/client";
import { Cron, CronExpression } from "@nestjs/schedule";
import { ResendService } from "../mail/resend.service";
import { NotificationsService } from "../notifications/notifications.service";

@Injectable()
export class CampaignsService {
  constructor(
    private prisma: PrismaService,
    private resendService: ResendService,
    private notificationsService: NotificationsService,
  ) { }

  private applySegmentationRules(
    leads: Lead[],
    segmentationRules: any,
  ): Lead[] {
    if (!segmentationRules) {
      return leads;
    }

    return leads.filter((lead) => {
      for (const ruleKey in segmentationRules) {
        if (segmentationRules.hasOwnProperty(ruleKey)) {
          const ruleValue = segmentationRules[ruleKey];
          const leadValue = (lead as any)[ruleKey];

          // Simple equality check for now. Can be extended for more complex rules (e.g., ranges, regex)
          if (leadValue != ruleValue) {
            return false;
          }
        }
      }
      return true;
    });
  }

  async getAllCampaigns(includeArchived: boolean = false, processId?: string, workspaceId?: string, search?: string, userRole?: string): Promise<Campaign[]> {
    const where: any = {};

    // RBAC logic: if not SUPER_ADMIN, workspaceId is MANDATORY
    // if SUPER_ADMIN, workspaceId is OPTIONAL (allows global view)
    if (userRole !== 'SUPER_ADMIN') {
      where.workspaceId = workspaceId;
    } else if (workspaceId && workspaceId !== 'all') {
      where.workspaceId = workspaceId;
    }
    if (!includeArchived) {
      where.status = {
        not: 'ARCHIVED'
      };
    }
    if (processId) {
      where.processId = processId;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } }
      ];
    }

    const campaigns = await (this.prisma as any).campaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { leads: true, resultUnits: true },
        },
        process: {
          select: {
            id: true,
            name: true,
            stage1Name: true,
            stage2Name: true,
            stage1Statuses: true,
            stage2Statuses: true,
            productionSteps: true,
            triggerStatus: true,
            step2TriggerStatus: true,
            customStatuses: true
          }
        },
        cdo: {
          select: {
            id: true,
            name: true,
            processes: {
              where: { isActive: true },
              select: {
                id: true,
                name: true,
                stage1Name: true,
                stage2Name: true,
                stage1Statuses: true,
                stage2Statuses: true,
                productionSteps: true,
                triggerStatus: true,
                step2TriggerStatus: true,
                customStatuses: true
              }
            }
          }
        }
      },
    });

    // Récupération groupée des statistiques UR pour éviter le sur-chargement mémoire (N+1 JS-side)
    const urStats = await this.prisma.resultUnit.groupBy({
      by: ['campaignId', 'status'],
      where: { campaignId: { in: campaigns.map(c => c.id) } },
      _count: true
    });

    const statsMap = urStats.reduce((acc, curr) => {
      if (!acc[curr.campaignId]) acc[curr.campaignId] = {};
      acc[curr.campaignId][curr.status] = curr._count;
      return acc;
    }, {} as Record<string, Record<string, number>>);

    return campaigns.map((campaign: any) => {
      const cStats = statsMap[campaign.id] || {};
      return {
        ...campaign,
        conversionRate: 0,
        urStats: {
          total: campaign._count.resultUnits,
          draft: cStats['DRAFT'] || 0,
          inProgress: cStats['IN_PROGRESS'] || 0,
          submitted: cStats['SUBMITTED'] || 0,
          validated: cStats['VALIDATED'] || 0,
          rejected: cStats['REJECTED'] || 0,
        }
      };
    });
  }

  async getCampaignById(id: string, workspaceId?: string): Promise<Campaign | null> {
    const where: any = { id };
    if (workspaceId) {
      where.workspaceId = workspaceId;
    }
    return (this.prisma as any).campaign.findFirst({
      where,
      include: {
        leads: {
          include: {
            lead: true
          }
        },
        _count: {
          select: { leads: true },
        },
      },
    });
  }

  async createCampaign(data: any): Promise<Campaign> {
    return (this.prisma as any).campaign.create({
      data: {
        name: data.name,
        description: data.description,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
        status: (data.status as CampaignStatus) || CampaignStatus.DRAFT, // Default to DRAFT if not provided
        type: (data.type as CampaignType) || CampaignType.EMAIL,
        orderId: data.orderId || null,
        processId: data.processId || null,
        cdoId: data.cdoId || null,
        workspaceId: data.workspaceId,
        segmentationRules: data.segmentationRules || undefined,
        scheduleConfig: data.scheduleConfig || undefined,
        columnMapping: data.columnMapping || undefined,
        triggerStatus: data.triggerStatus || undefined,
        step2TriggerStatus: data.step2TriggerStatus || undefined,
        stage1Statuses: data.stage1Statuses || undefined,
        stage2Statuses: data.stage2Statuses || undefined,
      },
      include: {
        leads: {
          include: {
            lead: true
          }
        }
      },
    });
  }

  async updateCampaign(id: string, data: any): Promise<Campaign> {
    const updateData: any = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined)
      updateData.description = data.description;
    if (data.startDate !== undefined)
      updateData.startDate = data.startDate ? new Date(data.startDate) : null;
    if (data.endDate !== undefined)
      updateData.endDate = data.endDate ? new Date(data.endDate) : null;
    if (data.status !== undefined)
      updateData.status = data.status as CampaignStatus; // Update status if provided
    if (data.type !== undefined)
      updateData.type = data.type as CampaignType; // Update type if provided
    if (data.segmentationRules !== undefined)
      updateData.segmentationRules = data.segmentationRules;
    if (data.scheduleConfig !== undefined)
      updateData.scheduleConfig = data.scheduleConfig;
    if (data.orderId !== undefined)
      updateData.orderId = data.orderId;
    if (data.workspaceId !== undefined)
      updateData.workspaceId = data.workspaceId;
    if (data.processId !== undefined)
      updateData.processId = data.processId;
    if (data.cdoId !== undefined)
      updateData.cdoId = data.cdoId;
    if (data.columnMapping !== undefined)
      updateData.columnMapping = data.columnMapping;
    if (data.triggerStatus !== undefined)
      updateData.triggerStatus = data.triggerStatus;
    if (data.step2TriggerStatus !== undefined)
      updateData.step2TriggerStatus = data.step2TriggerStatus;
    if (data.stage1Statuses !== undefined)
      updateData.stage1Statuses = data.stage1Statuses;
    if (data.stage2Statuses !== undefined)
      updateData.stage2Statuses = data.stage2Statuses;

    return (this.prisma as any).campaign.update({
      where: { id },
      data: updateData,
      include: {
        leads: {
          include: {
            lead: true
          }
        }
      },
    });
  }

  async deleteCampaign(id: string, userRole?: string): Promise<Campaign> {
    try {
      // Get the campaign with URs to check
      const campaign = await (this.prisma as any).campaign.findUnique({
        where: { id },
        include: {
          leads: true,
          resultUnits: {
            select: { id: true, status: true }
          }
        }
      });

      if (!campaign) {
        return { id, name: 'Already Deleted' } as Campaign;
      }

      // Check for validated URs - only non-validated URs can be deleted without SUPER_ADMIN force
      const resultUnits = campaign.resultUnits || [];
      const stats = {
        total: resultUnits.length,
        draft: resultUnits.filter((ur: any) => ur.status === 'DRAFT').length,
        inProgress: resultUnits.filter((ur: any) => ur.status === 'IN_PROGRESS').length,
        submitted: resultUnits.filter((ur: any) => ur.status === 'SUBMITTED').length,
        validated: resultUnits.filter((ur: any) => ur.status === 'VALIDATED').length,
        rejected: resultUnits.filter((ur: any) => ur.status === 'REJECTED').length,
      };

      if (stats.validated > 0 && userRole !== 'SUPER_ADMIN') {
        throw new BadRequestException(
          `Cette campagne contient ${stats.validated} unité(s) de résultat validée(s). La suppression est impossible car des données industrielles ont déjà été certifiées. Veuillez archiver la campagne.`
        );
      }

      if (userRole === 'SUPER_ADMIN') {
        console.log(`[SUPER_ADMIN] Force deleting campaign ${id} with ${resultUnits.length} URs`);
      }

      // 1. Collect lead IDs before deleting the campaign
      const leadIds = campaign.leads.map((cl: any) => cl.leadId);

      // 2. Clear relations that block deletion (DomainEvents on ResultUnits & Communications on Tasks)
      const resultIds = resultUnits.map((ur: any) => ur.id);
      if (resultIds.length > 0) {
        await (this.prisma as any).domainEvent.deleteMany({
          where: {
            aggregateType: 'ResultUnit',
            aggregateId: { in: resultIds }
          }
        });
      }

      const campaignTasks = await (this.prisma as any).task.findMany({
        where: { campaignId: id },
        select: { id: true }
      });
      const taskIds = campaignTasks.map((t: any) => t.id);
      if (taskIds.length > 0) {
        await (this.prisma as any).communication.deleteMany({
          where: { taskId: { in: taskIds } }
        });
      }

      // 3. Delete the Campaign
      const deletedCampaign = await (this.prisma as any).campaign.delete({
        where: { id },
      });

      // 3. Cleanup orphan leads
      // Only delete leads that are no longer associated with ANY campaign
      if (leadIds.length > 0) {
        const orphanLeads = await (this.prisma as any).lead.findMany({
          where: {
            id: { in: leadIds },
            campaigns: { none: {} }
          },
          select: { id: true }
        });

        if (orphanLeads.length > 0) {
          const orphanIds = orphanLeads.map((l: any) => l.id);
          console.log(`Deleting ${orphanIds.length} orphan leads and their dependencies.`);

          // Manual cleanup of relations that don't have Cascade in Prisma schema
          // to avoid "An error occurred with the database" (Foreign Key violations)
          await (this.prisma as any).emailEvent.deleteMany({
            where: { leadId: { in: orphanIds } }
          });
          
          await (this.prisma as any).meetingSession.deleteMany({
            where: { leadId: { in: orphanIds } }
          });

          await (this.prisma as any).chatRoom.deleteMany({
            where: { leadId: { in: orphanIds } }
          });

          await (this.prisma as any).lead.deleteMany({
            where: { id: { in: orphanIds } }
          });
        }
      }

      return deletedCampaign;
    } catch (error: any) {
      console.error(`Error deleting campaign ${id}:`, error);
      if (error.code === 'P2025') {
        return { id, name: 'Already Deleted' } as Campaign;
      }
      throw error;
    }
  }

  async archiveCampaign(id: string): Promise<Campaign> {
    const campaign = await (this.prisma as any).campaign.findUnique({
      where: { id },
      include: {
        resultUnits: {
          select: { id: true, status: true }
        }
      }
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    // Update campaign status to ARCHIVED
    const archivedCampaign = await (this.prisma as any).campaign.update({
      where: { id },
      data: { status: CampaignStatus.ARCHIVED },
    });

    const resultUnits = campaign.resultUnits || [];
    const stats = {
      total: resultUnits.length,
      draft: resultUnits.filter((ur: any) => ur.status === 'DRAFT').length,
      inProgress: resultUnits.filter((ur: any) => ur.status === 'IN_PROGRESS').length,
      submitted: resultUnits.filter((ur: any) => ur.status === 'SUBMITTED').length,
      validated: resultUnits.filter((ur: any) => ur.status === 'VALIDATED').length,
    };

    return {
      ...archivedCampaign,
      urStats: stats,
    };
  }

  async cloneCampaign(id: string): Promise<Campaign> {
    const originalCampaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        leads: {
          include: {
            lead: true
          }
        }
      },
    });

    if (!originalCampaign) {
      throw new Error("Original campaign not found for cloning.");
    }

    const newCampaign = await this.prisma.campaign.create({
      data: {
        name: `Copy of ${originalCampaign.name}`,
        description: originalCampaign.description,
        startDate: originalCampaign.startDate,
        endDate: originalCampaign.endDate,
        status: CampaignStatus.DRAFT,
        segmentationRules: originalCampaign.segmentationRules as any,
        scheduleConfig: originalCampaign.scheduleConfig as any,
        workspaceId: originalCampaign.workspaceId,
      },
    });

    if (originalCampaign.leads && originalCampaign.leads.length > 0) {
      // Create associations for existing leads
      await this.prisma.campaignLead.createMany({
        data: originalCampaign.leads.map((cl: any) => ({
          campaignId: newCampaign.id,
          leadId: cl.leadId,
        })),
      });
    }

    return newCampaign;
  }

  async getCampaignStats(id: string) {
    const campaign = await (this.prisma as any).campaign.findUnique({
      where: { id },
      include: {
        leads: {
          include: {
            lead: true
          }
        },
        _count: {
          select: { leads: true },
        },
      },
    });

    if (!campaign) return null;

    const totalLeads = campaign._count.leads;
    const qualifiedLeads = campaign.leads.filter((cl: any) =>
      (['QUALIFIED', 'WON'] as string[]).includes(cl.lead.status),
    ).length;
    const conversionRate =
      totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0;
    const totalValue = campaign.leads.reduce(
      (sum: number, cl: any) => sum + (cl.lead.value || 0),
      0,
    );

    // Ajout des statistiques UR
    const resultUnits = await (this.prisma as any).resultUnit.findMany({
      where: { campaignId: id },
      select: { status: true }
    });

    const urStats = {
      total: resultUnits.length,
      draft: resultUnits.filter((ur: any) => ur.status === 'DRAFT').length,
      inProgress: resultUnits.filter((ur: any) => ur.status === 'IN_PROGRESS').length,
      submitted: resultUnits.filter((ur: any) => ur.status === 'SUBMITTED').length,
      validated: resultUnits.filter((ur: any) => ur.status === 'VALIDATED').length,
      rejected: resultUnits.filter((ur: any) => ur.status === 'REJECTED').length,
    };

    return {
      ...campaign,
      stats: {
        totalLeads,
        qualifiedLeads,
        conversionRate: Math.round(conversionRate * 10) / 10,
        totalValue,
        urStats,
      },
    };
  }

  async sendCampaign(id: string) {
    const campaign = await this.getCampaignById(id);
    if (!campaign) throw new Error("Campaign not found");

    let campaignLeads = (campaign as any).leads || [];
    let leadsToSend = campaignLeads.map((cl: any) => cl.lead);

    // Apply segmentation rules if they exist
    if (campaign.segmentationRules) {
      leadsToSend = this.applySegmentationRules(
        leadsToSend,
        campaign.segmentationRules,
      );
    }

    const batch = leadsToSend
      .filter((lead: any) => lead.email)
      .map((lead: any) => ({
        to: lead.email,
        subject: campaign.name,
        html: `
                    <h1>Bonjour ${lead.contactName || "Client"},</h1>
                    <p>Nous avons une offre spéciale pour vous dans le cadre de notre campagne <strong>${campaign.name}</strong>.</p>
                    <p>${campaign.description || ""}</p>
                    <br/>
                    <p>Cordialement,<br/>L'équipe DevLink</p>
                `,
      }));

    if (batch.length > 0) {
      const response = await this.resendService.sendBatchEmails(batch);

      if (response?.data) {
        const leadsWithEmails = leadsToSend.filter((l: any) => l.email);
        const eventsToCreate = response.data
          .map((result: any, i: number) => {
            const lead = leadsWithEmails[i];
            if (!result.id || !lead) return null;
            return {
              type: "email.sent",
              emailId: result.id,
              leadId: lead.id,
              campaignId: campaign.id,
              payload: result as any, // Cast to any for Prisma JSON compatibility
            };
          })
          .filter((e: any) => e !== null);

        // Tracking vectorisé SOTA (O(1) query)
        if (eventsToCreate.length > 0) {
          await (this.prisma as any).emailEvent.createMany({
            data: eventsToCreate,
          });
        }
      }
    }

    return { success: true, sent: batch.length, total: leadsToSend.length };
  }

  async sendTestCampaign(id: string, testEmail: string) {
    const campaign = await this.getCampaignById(id);
    if (!campaign) throw new Error("Campaign not found");

    const testBatch = [
      {
        to: testEmail,
        subject: `[TEST] ${campaign.name}`,
        html: `
                    <h1>Bonjour Test User,</h1>
                    <p>Ceci est un email de test pour la campagne <strong>${campaign.name}</strong>.</p>
                    <p>${campaign.description || ""}</p>
                    <br/>
                    <p>Cordialement,<br/>L'équipe DevLink</p>
                `,
      },
    ];

    const response = await this.resendService.sendBatchEmails(testBatch);

    // Optionally record test send events as well
    if (response && response.data && response.data.length > 0) {
      await (this.prisma as any).emailEvent.create({
        data: {
          type: "email.sent.test", // Custom type for test emails
          emailId: response.data[0].id,
          campaignId: campaign.id,
          payload: response.data[0],
        },
      });
    }

    return { success: true, sentTo: testEmail };
  }

  async getCampaignEvents(campaignId: string) {
    return (this.prisma as any).emailEvent.findMany({
      where: { campaignId },
      orderBy: { createdAt: "desc" },
      include: { lead: true }, // Include lead details for context
    });
  }

  // Advanced Scheduling - Simplified in-memory simulation
  private scheduledJobs: Map<string, NodeJS.Timeout | null> = new Map(); // Store timeouts for cancellation

  async scheduleCampaign(campaignId: string) {
    const campaign = await this.getCampaignById(campaignId);
    if (!campaign || !campaign.scheduleConfig) {
      console.log(
        `Campaign ${campaignId} has no schedule config or not found.`,
      );
      return;
    }

    const config = campaign.scheduleConfig as any; // Cast to any for dynamic properties

    // Clear any existing schedule for this campaign
    if (
      this.scheduledJobs.has(campaignId) &&
      this.scheduledJobs.get(campaignId)
    ) {
      clearTimeout(this.scheduledJobs.get(campaignId) as NodeJS.Timeout);
      this.scheduledJobs.delete(campaignId);
      console.log(`Cleared existing schedule for campaign ${campaignId}`);
    }

    switch (config.type) {
      case "once":
        const delayMs = config.delayMs || 0;
        console.log(
          `Scheduling campaign ${campaignId} to send once in ${delayMs}ms`,
        );
        this.scheduledJobs.set(
          campaignId,
          setTimeout(async () => {
            console.log(`Executing one-time send for campaign ${campaignId}`);
            // In a real app, this would trigger the sendCampaign method
            // For now, we just log
            await this.sendCampaign(campaignId); // This would actually send
            this.prisma.campaign
              .update({
                where: { id: campaignId },
                data: { status: CampaignStatus.COMPLETED },
              })
              .then(() =>
                console.log(
                  `Campaign ${campaignId} status updated to COMPLETED`,
                ),
              );
            this.scheduledJobs.delete(campaignId);
          }, delayMs),
        );
        break;
      case "recurring":
        const intervalMs = config.intervalMs || 60000; // Default to 1 minute
        console.log(
          `Scheduling campaign ${campaignId} to send recurring every ${intervalMs}ms`,
        );
        // Use setInterval for recurring, but for simplicity with current architecture,
        // we'll just schedule the first one and then a real scheduler would re-schedule
        this.scheduledJobs.set(
          campaignId,
          setTimeout(async () => {
            console.log(
              `Executing first recurring send for campaign ${campaignId}`,
            );
            await this.sendCampaign(campaignId);
            // A real scheduler would ensure subsequent sends
          }, intervalMs),
        );
        break;
      default:
        console.log(
          `Unsupported scheduleConfig type for campaign ${campaignId}: ${config.type}`,
        );
        break;
    }
  }

  async exportCampaignLeadsToCsv(campaignId: string): Promise<string> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        leads: {
          include: {
            lead: true
          }
        }
      },
    });

    if (!campaign) {
      throw new Error("Campaign not found.");
    }

    if (!campaign.leads || campaign.leads.length === 0) {
      return "No leads found for this campaign.";
    }

    const headers = [
      "id",
      "contactName",
      "company",
      "email",
      "value",
      "status",
      "source",
      "createdAt",
      "updatedAt",
    ];
    const rows = campaign.leads.map((cl: any) => cl.lead).map((lead: any) =>
      headers
        .map((header) => {
          const value = lead[header];
          if (value instanceof Date) {
            return value.toISOString();
          }
          // Handle commas and quotes in CSV
          if (
            typeof value === "string" &&
            (value.includes(",") || value.includes('"'))
          ) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        })
        .join(","),
    );

    return [headers.join(","), ...rows].join("\n");
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkEndingCampaigns() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const endingSoon = await this.prisma.campaign.findMany({
      where: {
        status: CampaignStatus.ACTIVE,
        endDate: {
          lte: tomorrow,
          gte: new Date(),
        },
      },
    });

    if (endingSoon.length === 0) return;

    const admins = await this.prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
      select: { id: true }
    });

    if (admins.length === 0) return;

    // Notifications parallélisées
    const notificationPromises = endingSoon.flatMap(campaign =>
      admins.map(admin =>
        this.notificationsService.notifyUser(admin.id, 'campEnd', {
          title: 'Campagne se termine bientôt',
          message: `La campagne "${campaign.name}" se termine le ${campaign.endDate?.toLocaleDateString()}.`,
          linkLabel: 'Voir la campagne',
          linkUrl: `/campaigns`
        })
      )
    );

    await Promise.allSettled(notificationPromises);
  }
}