// Brain controller — endpoints `/api/brain/:workspaceId/*`.
//
// Phase 1.A (briefing auto) :
//  - POST .../briefing/refresh  → recalcule, persiste, retourne le snapshot
//  - GET  .../briefing          → lit le snapshot actuel
//
// Phase 1.B (CampaignPlan) à venir dans une PR séparée.

import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { BriefingService } from './briefing.service';
import { CampaignPlanService, type CampaignPlanSection } from './campaign-plan.service';
import { CampaignExecutorService } from './campaign-executor.service';
import { CampaignTrackingService } from './campaign-tracking.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CampaignPlan } from './brain.types';

const VALID_SECTIONS: CampaignPlanSection[] = [
  'icp',
  'personas',
  'channels',
  'sequence',
  'templates',
  'volume',
];

@Controller('brain')
@UseGuards(AuthGuard)
export class BrainController {
  constructor(
    private readonly briefing: BriefingService,
    private readonly campaignPlan: CampaignPlanService,
    private readonly executor: CampaignExecutorService,
    private readonly tracking: CampaignTrackingService,
    private readonly prisma: PrismaService,
  ) {}

  /// Vérifie que le user appelant appartient bien au workspace.
  /// Évite les escalades horizontales (user A lit/écrit le brain de user B).
  private async assertAccess(workspaceId: string, userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { workspaceId: true },
    });
    if (!user || user.workspaceId !== workspaceId) {
      throw new ForbiddenException('Accès workspace refusé');
    }
  }

  @Post(':workspaceId/briefing/refresh')
  async refreshBriefing(
    @Param('workspaceId') workspaceId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    return this.briefing.refresh(workspaceId, req);
  }

  @Get(':workspaceId/briefing')
  async getBriefing(
    @Param('workspaceId') workspaceId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    return { briefing: await this.briefing.get(workspaceId) };
  }

  // ─── Phase 1.B — CampaignPlan ────────────────────────────────────────

  /// Crée un brouillon + génère le plan initial (call LLM ~5-15s).
  @Post(':workspaceId/campaign/draft')
  async createCampaignDraft(
    @Param('workspaceId') workspaceId: string,
    @Body() body: { name?: string; goal: string },
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    if (!body?.goal || body.goal.trim().length < 10) {
      throw new BadRequestException(
        'Le goal doit faire au moins 10 caractères pour un plan utile.',
      );
    }
    const name = body.name?.trim() || body.goal.slice(0, 60);
    return this.campaignPlan.createDraft(
      workspaceId,
      req.user.id,
      name,
      body.goal,
      req,
    );
  }

  @Get(':workspaceId/campaigns')
  async listCampaigns(
    @Param('workspaceId') workspaceId: string,
    @Query('status') status: string | undefined,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    return this.campaignPlan.list(workspaceId, status);
  }

  @Get(':workspaceId/campaign/:campaignId')
  async getCampaign(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return c;
  }

  @Patch(':workspaceId/campaign/:campaignId')
  async updateCampaign(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Body() body: { name?: string; goal?: string; plan?: CampaignPlan },
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return this.campaignPlan.update(campaignId, body);
  }

  @Post(':workspaceId/campaign/:campaignId/regenerate-section')
  async regenerateSection(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Body() body: { section: CampaignPlanSection },
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    if (!VALID_SECTIONS.includes(body.section)) {
      throw new BadRequestException(
        `Section invalide : ${body.section}. Valeurs acceptées : ${VALID_SECTIONS.join(', ')}`,
      );
    }
    return this.campaignPlan.regenerateSection(campaignId, body.section, req);
  }

  @Post(':workspaceId/campaign/:campaignId/validate')
  async validateCampaign(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return this.campaignPlan.validate(campaignId);
  }

  /// Phase 2 — Exécute un BrainCampaign VALIDATED : crée le Campaign Prisma
  /// classique, lie les leads matching ICP, programme les Tasks pour chaque
  /// step de la séquence × chaque lead. Retourne le Campaign créé.
  @Post(':workspaceId/campaign/:campaignId/execute')
  async executeCampaign(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return this.executor.execute(campaignId);
  }

  /// Phase 3 — Dashboard live KPI + anomaly detection.
  /// Calcule à la demande (pas de cache, 100% donnée dérivée des tables Task /
  /// Communication / EmailEvent / Lead).
  @Get(':workspaceId/campaign/:campaignId/dashboard')
  async getDashboard(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return this.tracking.getDashboard(campaignId);
  }

  /// Phase 3 — Suggère un re-plan via LLM en analysant le dashboard actuel.
  /// L'user voit le diagnostic + actions ordonnées, peut appliquer chaque
  /// via le wizard d'édition.
  @Post(':workspaceId/campaign/:campaignId/replan-suggestion')
  async suggestReplan(
    @Param('workspaceId') workspaceId: string,
    @Param('campaignId') campaignId: string,
    @Req() req: any,
  ) {
    await this.assertAccess(workspaceId, req.user.id);
    const c = await this.campaignPlan.get(campaignId);
    if (c.workspaceId !== workspaceId) {
      throw new NotFoundException('Campagne brouillon introuvable dans ce workspace');
    }
    return this.tracking.suggestReplan(campaignId, req);
  }
}
