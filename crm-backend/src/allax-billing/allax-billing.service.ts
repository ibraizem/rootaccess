// AllaxBillingService — subscriptions + crédits data PAYG
//
// Architecture :
//   - 1 abonnement Stripe avec line_items multiples (CRM Base + add-ons)
//   - Crédits data PAYG (top-up via Stripe Checkout one-shot)
//   - Un seul workspace = 1 user (V1)
//
// Sources de mise à jour de l'usage :
//   - `trackLeadConsumption(workspaceId, n)` ← webhook allax-ingest
//   - `trackResearchSession(workspaceId)` ← webhook research session

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from '../saas-billing/stripe.service';
import Stripe from 'stripe';
import {
  AllaxPlanCode,
  AllaxAddonCode,
  AllaxUsageSnapshot,
  ALLAX_PLANS,
  ALLAX_ADDONS,
  ALLAX_CREDIT_PACKS,
  computeUsageSnapshot,
} from './allax-billing.types';

@Injectable()
export class AllaxBillingService {
  private readonly logger = new Logger(AllaxBillingService.name);
  private readonly stripe: Stripe | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly stripeService: StripeService,
  ) {
    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = secretKey
      ? new Stripe(secretKey, { apiVersion: '2026-02-25.clover' as any })
      : null;
  }

  // ── Plan + addons info ────────────────────────────────────────────

  async getCurrentPlan(workspaceId: string) {
    const sub = await this.prisma.saasSubscription.findUnique({
      where: { workspaceId },
    });
    const code: AllaxPlanCode = (sub?.allaxPlan ?? 'NONE') as AllaxPlanCode;
    const addons = this.parseAddons(sub?.allaxAddons);
    const totalCredits = sub?.totalDataCredits ?? 0;
    const usedCredits = sub?.usedDataCredits ?? 0;

    const isYearly = sub?.stripePriceId === this.config.get<string>('STRIPE_PRICE_CRM_BASE_YEARLY');
    const interval = isYearly ? 'yearly' : 'monthly';

    return {
      plan: code,
      info: ALLAX_PLANS[code],
      addons,
      addonInfos: addons.map(a => ALLAX_ADDONS[a]),
      credits: { total: totalCredits, used: usedCredits, remaining: Math.max(0, totalCredits - usedCredits) },
      stripeSubscriptionId: sub?.stripeSubscriptionId ?? null,
      currentPeriodStart: sub?.currentPeriodStart ?? null,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
      interval,
    };
  }

  async listAddons() {
    return Object.values(ALLAX_ADDONS);
  }

  async listCreditPacks() {
    return ALLAX_CREDIT_PACKS;
  }

  // ── Checkout — abonnement CRM Base (+ add-ons) ───────────────────

  async createSubscriptionCheckout(
    workspaceId: string,
    plan: 'CRM_BASE',
    email: string,
    name?: string,
    withTrial = false,
    addons: AllaxAddonCode[] = [],
    interval: 'monthly' | 'yearly' = 'monthly',
  ): Promise<{ url: string; sessionId: string }> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');

    const isYearly = interval === 'yearly';
    const basePriceKey = isYearly ? 'STRIPE_PRICE_CRM_BASE_YEARLY' : 'STRIPE_PRICE_CRM_BASE';
    const basePriceId = this.config.get<string>(basePriceKey);
    if (!basePriceId) {
      throw new BadRequestException(`${basePriceKey} manquant dans .env`);
    }

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      { price: basePriceId, quantity: 1 },
    ];

    for (const addon of addons) {
      const info = ALLAX_ADDONS[addon];
      const stripePriceKey = isYearly ? `${info.stripePriceKey}_YEARLY` : info.stripePriceKey;
      const priceId = this.config.get<string>(stripePriceKey);
      if (priceId) {
        lineItems.push({ price: priceId, quantity: 1 });
      } else {
        this.logger.warn(`Price ID manquant pour add-on ${addon} (${stripePriceKey})`);
      }
    }

    const customerId = await this.stripeService.getOrCreateCustomer(workspaceId, email, name);
    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:3002');

    let trialDays = withTrial ? 14 : 0;
    if (trialDays > 0) {
      const previousSub = await this.prisma.saasSubscription.findUnique({
        where: { workspaceId },
      });
      if (previousSub?.stripeSubscriptionId || previousSub?.cancelledAt) {
        this.logger.log(`Workspace ${workspaceId} a déjà eu un sub Stripe — trial désactivé.`);
        trialDays = 0;
      }
    }

    const session = await this.stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: lineItems,
      success_url: `${frontendUrl}/#/allax/billing?stripe=success&plan=${plan}`,
      cancel_url: `${frontendUrl}/#/allax/billing?stripe=cancel`,
      metadata: { workspaceId, plan, addons: JSON.stringify(addons), interval },
      subscription_data: {
        metadata: { workspaceId, plan, addons: JSON.stringify(addons), interval },
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
      },
    });

    return { url: session.url!, sessionId: session.id };
  }

  // ── Add-ons ───────────────────────────────────────────────────────

  async addAddon(workspaceId: string, addon: AllaxAddonCode): Promise<void> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeSubscriptionId) {
      throw new BadRequestException('Pas de subscription Stripe active.');
    }

    const currentAddons = this.parseAddons(sub.allaxAddons);
    if (currentAddons.includes(addon)) return; // déjà actif

    const info = ALLAX_ADDONS[addon];
    const priceId = this.config.get<string>(info.stripePriceKey);
    if (!priceId) throw new BadRequestException(`Price ID manquant pour ${addon}`);

    await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
      items: [{ price: priceId, quantity: 1 }],
      proration_behavior: 'create_prorations',
    });

    const newAddons = [...currentAddons, addon];
    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { allaxAddons: JSON.stringify(newAddons) },
    });

    this.logger.log(`Add-on ${addon} activé pour ${workspaceId}`);
  }

  async removeAddon(workspaceId: string, addon: AllaxAddonCode): Promise<void> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeSubscriptionId) {
      throw new BadRequestException('Pas de subscription Stripe active.');
    }

    const currentAddons = this.parseAddons(sub.allaxAddons);
    if (!currentAddons.includes(addon)) return; // pas actif

    // Récupérer la subscription Stripe pour trouver l'item ID de l'add-on
    const stripeSub = await this.stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
    const info = ALLAX_ADDONS[addon];
    const targetPriceId = this.config.get<string>(info.stripePriceKey);
    const itemToRemove = stripeSub.items.data.find(i => i.price?.id === targetPriceId);

    if (itemToRemove) {
      await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
        items: [{ id: itemToRemove.id, deleted: true }],
        proration_behavior: 'create_prorations',
      });
    }

    const newAddons = currentAddons.filter(a => a !== addon);
    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { allaxAddons: JSON.stringify(newAddons) },
    });

    this.logger.log(`Add-on ${addon} désactivé pour ${workspaceId}`);
  }

  // ── Crédits data (top-up) ────────────────────────────────────────

  async purchaseCredits(
    workspaceId: string,
    packIndex: number,
    email: string,
  ): Promise<{ url: string; sessionId: string }> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const pack = ALLAX_CREDIT_PACKS[packIndex];
    if (!pack) throw new BadRequestException('Pack invalide');

    const customerId = await this.stripeService.getOrCreateCustomer(workspaceId, email);
    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:3002');

    const session = await this.stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'payment',
      line_items: [{
        price_data: {
          currency: 'eur',
          product_data: {
            name: `Crédits ${pack.label}`,
            description: `${pack.credits.toLocaleString('fr')} crédits (${pack.perCreditEur}€/crédit)`,
          },
          unit_amount: Math.round(pack.priceEur * 100),
        },
        quantity: 1,
      }],
      success_url: `${frontendUrl}/#/allax/billing?stripe=credits-success`,
      cancel_url: `${frontendUrl}/#/allax/billing?stripe=credits-cancel`,
      metadata: {
        workspaceId,
        type: 'data_credits',
        credits: String(pack.credits),
        dataTier: pack.dataTier,
      },
    });

    return { url: session.url!, sessionId: session.id };
  }

  async getCreditBalance(workspaceId: string) {
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    const total = sub?.totalDataCredits ?? 0;
    const used = sub?.usedDataCredits ?? 0;
    return { total, used, remaining: Math.max(0, total - used) };
  }

  // ── Usage tracking ───────────────────────────────────────────────

  /// Track la consommation de N contacts Lead.
  async trackLeadConsumption(workspaceId: string, count: number): Promise<void> {
    if (count <= 0) return;
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub) return;

    // 1) Incrémenter le compteur période (pour stats)
    const record = await this.getOrCreateCurrentPeriodRecord(workspaceId);
    if (record) {
      await this.prisma.allaxUsageRecord.update({
        where: { id: record.id },
        data: { leadContacts: { increment: count } },
      });
    }

    // 2) Déduire des crédits (tout est PAYG, pas de forfait inclus)
    if (sub.usedDataCredits < sub.totalDataCredits) {
      const toDeduct = Math.min(count, sub.totalDataCredits - sub.usedDataCredits);
      await this.prisma.saasSubscription.update({
        where: { workspaceId },
        data: { usedDataCredits: { increment: toDeduct } },
      });
    }
  }

  async trackResearchSession(workspaceId: string): Promise<void> {
    const record = await this.getOrCreateCurrentPeriodRecord(workspaceId);
    if (!record) return;
    await this.prisma.allaxUsageRecord.update({
      where: { id: record.id },
      data: { researchSessions: { increment: 1 } },
    });
  }

  // ── Usage snapshot ────────────────────────────────────────────────

  async getUsageSnapshot(workspaceId: string): Promise<AllaxUsageSnapshot | null> {
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub || sub.allaxPlan === 'NONE') return null;

    const addons = this.parseAddons(sub.allaxAddons);
    const record = await this.getOrCreateCurrentPeriodRecord(workspaceId);
    if (!record) return null;

    return computeUsageSnapshot(
      workspaceId,
      record.plan as AllaxPlanCode,
      addons,
      sub.totalDataCredits,
      sub.usedDataCredits,
      record.periodStart,
      record.periodEnd,
      {
        standardLeads: record.leadContacts,
        maxLeads: 0,
      },
    );
  }

  // ── Cancel / Resume ──────────────────────────────────────────────

  async cancelSubscription(workspaceId: string): Promise<void> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeSubscriptionId) throw new BadRequestException('NO_ACTIVE_SUBSCRIPTION');

    await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { cancelAtPeriodEnd: true },
    });
  }

  async resumeSubscription(workspaceId: string): Promise<void> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeSubscriptionId) throw new BadRequestException('NO_ACTIVE_SUBSCRIPTION');

    await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
      cancel_at_period_end: false,
    });
    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { cancelAtPeriodEnd: false },
    });
  }

  // ── Switch plan (CRM_BASE ↔ NONE, rare) ─────────────────────────

  async switchPlan(workspaceId: string, newPlan: 'CRM_BASE'): Promise<void> {
    if (!this.stripe) throw new BadRequestException('STRIPE_NOT_CONFIGURED');
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub?.stripeSubscriptionId) {
      throw new BadRequestException('Pas de subscription Stripe active.');
    }

    const newPriceId = this.config.get<string>('STRIPE_PRICE_CRM_BASE');
    if (!newPriceId) throw new BadRequestException('STRIPE_PRICE_CRM_BASE manquant');

    const stripeSub = await this.stripe.subscriptions.retrieve(sub.stripeSubscriptionId);
    const baseItem = stripeSub.items.data.find(i => i.price?.id === sub.stripePriceId);
    if (!baseItem) throw new BadRequestException('Item base introuvable');

    await this.stripe.subscriptions.update(sub.stripeSubscriptionId, {
      items: [{ id: baseItem.id, price: newPriceId }],
      proration_behavior: 'create_prorations',
    });

    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { allaxPlan: newPlan, stripePriceId: newPriceId },
    });
  }

  // ── Usage reporting ──────────────────────────────────────────────

  /// Marque le record d'usage comme reporté (pour éviter les re-check).
  /// Le modèle PAYG déduit les crédits en temps réel via trackLeadConsumption,
  /// pas besoin de pousser des invoice_items en fin de cycle.
  async reportOverageToStripe(workspaceId: string): Promise<void> {
    const record = await this.getOrCreateCurrentPeriodRecord(workspaceId);
    if (!record || record.overageReportedAt) return;

    await this.prisma.allaxUsageRecord.update({
      where: { id: record.id },
      data: { overageEur: 0, overageReportedAt: new Date() },
    });
  }

  // ── Webhook events ───────────────────────────────────────────────

  async handleSubscriptionEvent(event: Stripe.Event): Promise<void> {
    const type = event.type;

    if (type === 'customer.subscription.created' || type === 'customer.subscription.updated') {
      const sub = event.data.object as Stripe.Subscription;
      const wsId = (sub.metadata?.workspaceId as string) || null;
      const plan = (sub.metadata?.plan as AllaxPlanCode) || null;
      if (!wsId || !plan) {
        this.logger.warn(`Subscription event sans metadata : ${sub.id}`);
        return;
      }

      const addonsRaw = sub.metadata?.addons as string | undefined;
      const addons = addonsRaw ? JSON.parse(addonsRaw) : [];
      const priceId = sub.items.data[0]?.price?.id ?? null;
      const subAny = sub as any;
      const periodStart = subAny.current_period_start
        ? new Date(subAny.current_period_start * 1000) : null;
      const periodEnd = subAny.current_period_end
        ? new Date(subAny.current_period_end * 1000) : null;

      await this.prisma.saasSubscription.upsert({
        where: { workspaceId: wsId },
        update: {
          allaxPlan: plan,
          allaxAddons: JSON.stringify(addons),
          stripeSubscriptionId: sub.id,
          stripePriceId: priceId,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
          status: sub.status === 'active' ? 'ACTIVE' : 'SUSPENDED',
        },
        create: {
          workspaceId: wsId,
          allaxPlan: plan,
          allaxAddons: JSON.stringify(addons),
          stripeSubscriptionId: sub.id,
          stripePriceId: priceId,
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
          status: sub.status === 'active' ? 'ACTIVE' : 'SUSPENDED',
        },
      });
      this.logger.log(`Sub ${type}: ws=${wsId} plan=${plan} addons=${addons.join(',')} status=${sub.status}`);

      if (periodStart && periodEnd) {
        await this.rotateUsageRecord(wsId, plan, periodStart, periodEnd);
      }
    } else if (type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription;
      const wsId = (sub.metadata?.workspaceId as string) || null;
      if (!wsId) return;
      await this.prisma.saasSubscription.update({
        where: { workspaceId: wsId },
        data: {
          allaxPlan: 'NONE',
          allaxAddons: '[]',
          stripeSubscriptionId: null,
          stripePriceId: null,
          cancelAtPeriodEnd: false,
          cancelledAt: new Date(),
          status: 'CANCELLED' as any,
        },
      });
      this.logger.log(`Sub deleted: ws=${wsId}`);
    } else if (type === 'checkout.session.completed') {
      // Paiement one-shot (crédits data)
      const session = event.data.object as Stripe.Checkout.Session;
      const wsId = session.metadata?.workspaceId as string | undefined;
      const type_ = session.metadata?.type as string | undefined;
      if (wsId && type_ === 'data_credits') {
        const credits = parseInt(session.metadata?.credits ?? '0', 10);
        if (credits > 0) {
          await this.prisma.saasSubscription.update({
            where: { workspaceId: wsId },
            data: { totalDataCredits: { increment: credits } },
          });
          this.logger.log(`Crédits ajoutés: ws=${wsId} +${credits}`);
        }
      }
    } else if (type === 'invoice.upcoming') {
      const invoice = event.data.object as Stripe.Invoice;
      let wsId = (invoice.metadata?.workspaceId as string) || null;
      const subscriptionId =
        typeof (invoice as any).subscription === 'string'
          ? ((invoice as any).subscription as string)
          : ((invoice as any).subscription?.id as string | undefined);
      if (!wsId && subscriptionId && this.stripe) {
        try {
          const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
          wsId = (sub.metadata?.workspaceId as string) || null;
        } catch (e) {
          this.logger.warn(`Stripe sub retrieve KO pour ${subscriptionId}`);
        }
      }
      if (wsId) {
        try {
          await this.reportOverageToStripe(wsId);
        } catch (e: any) {
          this.logger.warn(`Overage report KO pour ${wsId}: ${e.message}`);
        }
      }
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private parseAddons(raw: string | null | undefined): AllaxAddonCode[] {
    if (!raw || raw === '[]') return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  private async getOrCreateCurrentPeriodRecord(workspaceId: string) {
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub || sub.allaxPlan === 'NONE' || !sub.currentPeriodStart || !sub.currentPeriodEnd) {
      return null;
    }
    return this.prisma.allaxUsageRecord.upsert({
      where: {
        workspaceId_periodStart: {
          workspaceId,
          periodStart: sub.currentPeriodStart,
        },
      },
      update: {},
      create: {
        subscriptionId: sub.id,
        workspaceId,
        plan: sub.allaxPlan,
        periodStart: sub.currentPeriodStart,
        periodEnd: sub.currentPeriodEnd,
        leadContacts: 0,
        researchSessions: 0,
      },
    });
  }

  private async rotateUsageRecord(
    workspaceId: string,
    plan: AllaxPlanCode,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<void> {
    const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
    if (!sub) return;

    // Reset credits used au début du nouveau cycle
    await this.prisma.saasSubscription.update({
      where: { workspaceId },
      data: { usedDataCredits: 0 },
    });

    await this.prisma.allaxUsageRecord.upsert({
      where: {
        workspaceId_periodStart: { workspaceId, periodStart },
      },
      update: { periodEnd },
      create: {
        subscriptionId: sub.id,
        workspaceId,
        plan,
        periodStart,
        periodEnd,
        leadContacts: 0,
        researchSessions: 0,
      },
    });
  }
}
