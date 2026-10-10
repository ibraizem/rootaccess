import {
    Controller,
    Get,
    Post,
    Body,
    Query,
    Req,
    UseGuards,
    Headers,
    Inject,
    forwardRef,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { StripeService } from './stripe.service';
import { AllaxBillingService } from '../allax-billing/allax-billing.service';
import { BuyerLotFulfillmentService } from '../buyer/buyer-lot-fulfillment.service';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/guards/roles.decorator';

/**
 * Controller Stripe — Accessible aux ADMIN et SUPER_ADMIN.
 * Gère l'ajout de carte, le portail client, les infos de carte et les paiements Stripe.
 */
@Controller('saas-billing/stripe')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
export class StripeController {
    constructor(private readonly stripeService: StripeService) { }

    /** Crée une session Checkout Stripe (mode setup) pour enregistrer une carte */
    @Post('checkout-session')
    async createCheckoutSession(
        @Req() req: any,
        @Body() data: { email: string; name?: string },
        @Query('workspaceId') workspaceId?: string,
    ) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.stripeService.createSetupCheckoutSession(wid, data.email, data.name);
    }

    /** Récupère les informations de la carte enregistrée */
    @Get('card-info')
    async getCardInfo(@Req() req: any, @Query('workspaceId') workspaceId?: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.stripeService.getCardInfo(wid);
    }

    /** Crée une session portail client Stripe pour modifier la carte */
    @Post('portal-session')
    async createPortalSession(@Req() req: any, @Query('workspaceId') workspaceId?: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.stripeService.createPortalSession(wid);
    }

    /** Crée un PaymentIntent pour payer une facture spécifique */
    @Post('pay-invoice')
    async payInvoice(
        @Req() req: any,
        @Body() data: { invoiceId: string; email: string },
        @Query('workspaceId') workspaceId?: string,
    ) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.stripeService.createPaymentIntent(wid, data.invoiceId, data.email);
    }
}

/**
 * Controller Webhook Stripe — Pas d'auth, vérifié via signature Stripe.
 *
 * Dispatch en cascade aux 2 handlers :
 *   1. `StripeService.handleWebhookEvent` — legacy (CDO invoices,
 *      checkout setup, payment_intent.succeeded)
 *   2. `AllaxBillingService.handleSubscriptionEvent` — subscriptions
 *      Allax (Suite/Research) via `customer.subscription.*`
 *
 * Chaque handler filtre lui-même les events qui le concernent. Idempotent.
 */
@Controller('webhooks/stripe')
export class StripeWebhookController {
    constructor(
        private readonly stripeService: StripeService,
        private readonly allaxBilling: AllaxBillingService,
        private readonly config: ConfigService,
        @Inject(forwardRef(() => BuyerLotFulfillmentService))
        private readonly buyerFulfillment: BuyerLotFulfillmentService,
    ) { }

    @Post()
    async handleWebhook(
        @Req() req: RawBodyRequest<Request>,
        @Headers('stripe-signature') signature: string,
    ) {
        const rawBody = req.rawBody;
        if (!rawBody) {
            return { received: false, error: 'Raw body not available' };
        }

        // Handler 1 : legacy stripe service
        await this.stripeService.handleWebhookEvent(rawBody, signature);

        // Handler 2 : Allax billing — re-parse event localement.
        // Légèrement redondant en CPU (constructEvent ~µs) mais évite de
        // refactorer en profondeur StripeService. Acceptable.
        const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
        const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
        if (secret && secretKey) {
            try {
                const stripe = new (await import('stripe')).default(secretKey, {
                    apiVersion: '2026-02-25.clover' as any,
                });
                const event = stripe.webhooks.constructEvent(rawBody, signature, secret);
                await this.allaxBilling.handleSubscriptionEvent(event);

                // Handler 3 : Buyer Portal — fulfillment d'un lot acheté.
                // Réutilise l'event déjà construit ci-dessus. Idempotent
                // (BuyerLotFulfillmentService.fulfill no-op si déjà PAID).
                if (event.type === 'checkout.session.completed') {
                    const session = event.data.object as any;
                    const buyerLotId = session?.metadata?.buyerLotId;
                    if (buyerLotId) {
                        await this.buyerFulfillment.fulfill(buyerLotId);
                    }
                }
            } catch (e: any) {
                // Log mais ne casse pas le webhook (Stripe re-livrera si 500).
                console.warn(`[AllaxBilling webhook] ${e.message}`);
            }
        }

        return { received: true };
    }
}
