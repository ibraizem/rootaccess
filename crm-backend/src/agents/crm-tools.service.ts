// Outils CRM pour les agents (campagnes, Brain, contexte workspace).

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CampaignPlanService } from '../brain/campaign-plan.service';
import { CampaignExecutorService } from '../brain/campaign-executor.service';
import type { BrainBriefing } from '../brain/brain.types';

@Injectable()
export class CrmToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly campaigns: CampaignsService,
    private readonly campaignPlan: CampaignPlanService,
    private readonly campaignExecutor: CampaignExecutorService,
  ) {}

  async getWorkspaceContext(workspaceId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, briefing: true },
    });
    if (!workspace) throw new NotFoundException('Workspace introuvable');
    return {
      id: workspace.id,
      name: workspace.name,
      briefing: (workspace.briefing as unknown as BrainBriefing | null) ?? null,
    };
  }

  async getCampaignContext(campaignId: string, workspaceId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, workspaceId },
      include: {
        _count: { select: { leads: true } },
        process: { select: { id: true, name: true } },
      },
    });
    if (!campaign) throw new NotFoundException('Campagne CRM introuvable');
    return campaign;
  }

  async getBrainCampaignContext(brainCampaignId: string, workspaceId: string) {
    const brain = await this.prisma.brainCampaign.findFirst({
      where: { id: brainCampaignId, workspaceId },
    });
    if (!brain) throw new NotFoundException('BrainCampaign introuvable');
    return brain;
  }

  createCampaign(data: Parameters<CampaignsService['createCampaign']>[0]) {
    return this.campaigns.createCampaign(data);
  }

  validateBrainPlan(brainCampaignId: string) {
    return this.campaignPlan.validate(brainCampaignId);
  }

  executeBrainPlan(brainCampaignId: string) {
    return this.campaignExecutor.execute(brainCampaignId);
  }

  async attachLeadsToCampaign(campaignId: string, leadIds: string[]) {
    if (!leadIds.length) return { count: 0 };
    const result = await this.prisma.campaignLead.createMany({
      data: leadIds.map((leadId) => ({ campaignId, leadId })),
      skipDuplicates: true,
    });
    return { count: result.count };
  }
}
