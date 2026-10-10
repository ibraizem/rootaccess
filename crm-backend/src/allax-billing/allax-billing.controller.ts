// AllaxBillingController — endpoints /api/allax-billing/*
//
// Routes :
//   GET    /plans              — plan de base (CRM Base)
//   GET    /addons             — add-ons disponibles
//   GET    /credit-packs       — packs de crédits
//   GET    /plan               — plan actuel + addons + crédits
//   GET    /usage              — snapshot usage
//   GET    /credits            — solde crédits
//   POST   /checkout           — abonnement (CRM Base + add-ons)
//   POST   /checkout-credits   — achat crédits (one-shot)
//   POST   /addon/add          — activer un add-on
//   POST   /addon/remove       — désactiver un add-on
//   POST   /cancel             — annuler (fin de cycle)
//   POST   /resume             — réactiver
//   POST   /switch             — switch plan (CRM_BASE only)

import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AllaxBillingService } from './allax-billing.service';
import { ALLAX_PLANS, ALLAX_ADDONS, AllaxAddonCode } from './allax-billing.types';

@Controller('allax-billing')
@UseGuards(AuthGuard)
export class AllaxBillingController {
  constructor(
    private readonly billing: AllaxBillingService,
    private readonly prisma: PrismaService,
  ) {}

  private async getWorkspaceId(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { workspaceId: true },
    });
    if (!user?.workspaceId) throw new ForbiddenException('User sans workspace');
    return user.workspaceId;
  }

  // ── Catalogue ─────────────────────────────────────────────────────

  @Get('plans')
  listPlans() {
    return Object.values(ALLAX_PLANS);
  }

  @Get('addons')
  listAddons() {
    return this.billing.listAddons();
  }

  @Get('credit-packs')
  listCreditPacks() {
    return this.billing.listCreditPacks();
  }

  // ── État courant ──────────────────────────────────────────────────

  @Get('plan')
  async getCurrentPlan(@Req() req: any) {
    const workspaceId = await this.getWorkspaceId(req.user.id);
    return this.billing.getCurrentPlan(workspaceId);
  }

  @Get('usage')
  async getUsage(@Req() req: any) {
    const workspaceId = await this.getWorkspaceId(req.user.id);
    return this.billing.getUsageSnapshot(workspaceId);
  }

  @Get('credits')
  async getCredits(@Req() req: any) {
    const workspaceId = await this.getWorkspaceId(req.user.id);
    return this.billing.getCreditBalance(workspaceId);
  }

  // ── Checkout ──────────────────────────────────────────────────────

  @Post('checkout')
  async createCheckout(
    @Req() req: any,
    @Body() body: { plan: 'CRM_BASE'; addons?: string[]; withTrial?: boolean; interval?: 'monthly' | 'yearly' },
  ) {
    if (body.plan !== 'CRM_BASE') {
      throw new BadRequestException('plan doit être CRM_BASE');
    }
    const addons = (body.addons ?? []).filter(a =>
      Object.keys(ALLAX_ADDONS).includes(a),
    ) as AllaxAddonCode[];
    const workspaceId = await this.getWorkspaceId(req.user.id);
    return this.billing.createSubscriptionCheckout(
      workspaceId,
      'CRM_BASE',
      req.user.email,
      req.user.name,
      body.withTrial === true,
      addons,
      body.interval ?? 'monthly',
    );
  }

  @Post('checkout-credits')
  async createCreditsCheckout(
    @Req() req: any,
    @Body() body: { packIndex: number },
  ) {
    if (body.packIndex === undefined || body.packIndex < 0) {
      throw new BadRequestException('packIndex invalide');
    }
    const workspaceId = await this.getWorkspaceId(req.user.id);
    return this.billing.purchaseCredits(workspaceId, body.packIndex, req.user.email);
  }

  // ── Add-ons ───────────────────────────────────────────────────────

  @Post('addon/add')
  async addAddon(
    @Req() req: any,
    @Body() body: { addon: AllaxAddonCode },
  ) {
    if (!body.addon || !Object.keys(ALLAX_ADDONS).includes(body.addon)) {
      throw new BadRequestException('addon invalide');
    }
    const workspaceId = await this.getWorkspaceId(req.user.id);
    await this.billing.addAddon(workspaceId, body.addon);
    return { ok: true };
  }

  @Post('addon/remove')
  async removeAddon(
    @Req() req: any,
    @Body() body: { addon: AllaxAddonCode },
  ) {
    if (!body.addon || !Object.keys(ALLAX_ADDONS).includes(body.addon)) {
      throw new BadRequestException('addon invalide');
    }
    const workspaceId = await this.getWorkspaceId(req.user.id);
    await this.billing.removeAddon(workspaceId, body.addon);
    return { ok: true };
  }

  // ── Cancel / Resume ──────────────────────────────────────────────

  @Post('cancel')
  async cancel(@Req() req: any) {
    const workspaceId = await this.getWorkspaceId(req.user.id);
    await this.billing.cancelSubscription(workspaceId);
    return { ok: true };
  }

  @Post('resume')
  async resume(@Req() req: any) {
    const workspaceId = await this.getWorkspaceId(req.user.id);
    await this.billing.resumeSubscription(workspaceId);
    return { ok: true };
  }

  @Post('switch')
  async switchPlan(@Req() req: any, @Body() body: { plan: 'CRM_BASE' }) {
    if (body.plan !== 'CRM_BASE') {
      throw new BadRequestException('plan doit être CRM_BASE');
    }
    const workspaceId = await this.getWorkspaceId(req.user.id);
    await this.billing.switchPlan(workspaceId, 'CRM_BASE');
    return { ok: true };
  }
}
