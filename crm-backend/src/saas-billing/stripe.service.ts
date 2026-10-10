import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
    private stripe: Stripe;

    constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
        if (!secretKey) {
            // Mode dégradé : Stripe non configuré, les appels lèveront une erreur explicite
            this.stripe = null as any;
        } else {
            this.stripe = new Stripe(secretKey, { apiVersion: '2026-02-25.clover' as any });
        }
    }

    /** Exposes the raw Stripe client for consumers that need direct access (e.g. one-shot payment checkout). Throws if Stripe is not configured. */
    get client(): Stripe {
        this.ensureStripeConfigured();
        return this.stripe;
    }

    private ensureStripeConfigured(): void {
        if (!this.stripe) {
            throw new BadRequestException('STRIPE_NOT_CONFIGURED');
        }
    }

    // ==================== CUSTOMER ====================

    /** Crée ou récupère le customer Stripe associé au workspace */
    async getOrCreateCustomer(workspaceId: string, email: string, name?: string): Promise<string> {
        this.ensureStripeConfigured();

        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (sub?.stripeCustomerId) {
            return sub.stripeCustomerId;
        }

        const customer = await this.stripe.customers.create({
            email,
            name: name || undefined,
            metadata: { workspaceId },
        });

        // Persister le customerId
        if (sub) {
            await this.prisma.saasSubscription.update({
                where: { workspaceId },
                data: { stripeCustomerId: customer.id },
            });
        }

        return customer.id;
    }

    // ==================== CHECKOUT SESSION (Setup Mode) ====================

    /** Crée une session Checkout Stripe en mode "setup" pour enregistrer la carte sans paiement immédiat */
    async createSetupCheckoutSession(
        workspaceId: string,
        email: string,
        name?: string,
    ): Promise<{ sessionId: string; url: string }> {
        this.ensureStripeConfigured();

        const customerId = await this.getOrCreateCustomer(workspaceId, email, name);
        const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');

        const session = await this.stripe.checkout.sessions.create({
            customer: customerId,
            mode: 'setup',
            payment_method_types: ['card'],
            success_url: `${frontendUrl}/#/settings?tab=usage&stripe=success`,
            cancel_url: `${frontendUrl}/#/settings?tab=usage&stripe=cancel`,
            metadata: { workspaceId },
        });

        return { sessionId: session.id, url: session.url! };
    }

    // ==================== CUSTOMER PORTAL ====================

    /** Crée une session vers le portail client Stripe pour gérer la carte */
    async createPortalSession(workspaceId: string): Promise<{ url: string }> {
        this.ensureStripeConfigured();

        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (!sub?.stripeCustomerId) {
            throw new BadRequestException('NO_STRIPE_CUSTOMER');
        }

        const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');

        const session = await this.stripe.billingPortal.sessions.create({
            customer: sub.stripeCustomerId,
            return_url: `${frontendUrl}/#/settings?tab=usage`,
        });

        return { url: session.url };
    }

    // ==================== PAYMENT INTENT (Paiement facture) ====================

    /** Crée un PaymentIntent pour payer une facture SaaS spécifique */
    async createPaymentIntent(
        workspaceId: string,
        invoiceId: string,
        email: string,
    ): Promise<{ clientSecret: string; paymentIntentId: string }> {
        this.ensureStripeConfigured();

        const invoice = await this.prisma.saasInvoice.findUnique({ where: { id: invoiceId } });
        if (!invoice) throw new BadRequestException('INVOICE_NOT_FOUND');
        if (invoice.status === 'PAID') throw new BadRequestException('INVOICE_ALREADY_PAID');

        const customerId = await this.getOrCreateCustomer(workspaceId, email);

        // Montant en centimes
        const amountCents = Math.round(invoice.totalAmount * 100);

        const paymentIntent = await this.stripe.paymentIntents.create({
            amount: amountCents,
            currency: 'eur',
            customer: customerId,
            metadata: {
                workspaceId,
                invoiceId,
                invoiceNumber: invoice.number,
            },
            description: `Facture SaaS ${invoice.number}`,
            automatic_payment_methods: { enabled: true },
        });

        return {
            clientSecret: paymentIntent.client_secret!,
            paymentIntentId: paymentIntent.id,
        };
    }

    // ==================== CARD INFO ====================

    /** Récupère les infos de la carte par défaut du customer */
    async getCardInfo(workspaceId: string): Promise<{
        hasCard: boolean;
        brand?: string;
        last4?: string;
        expMonth?: number;
        expYear?: number;
    }> {
        this.ensureStripeConfigured();

        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (!sub?.stripeCustomerId) {
            return { hasCard: false };
        }

        const paymentMethods = await this.stripe.paymentMethods.list({
            customer: sub.stripeCustomerId,
            type: 'card',
            limit: 1,
        });

        if (paymentMethods.data.length === 0) {
            return { hasCard: false };
        }

        const card = paymentMethods.data[0].card!;
        return {
            hasCard: true,
            brand: card.brand,
            last4: card.last4,
            expMonth: card.exp_month,
            expYear: card.exp_year,
        };
    }

    // ==================== WEBHOOK PROCESSING ====================

    /** Traite les événements Stripe webhook */
    async handleWebhookEvent(rawBody: Buffer, signature: string): Promise<{ received: boolean }> {
        this.ensureStripeConfigured();

        const webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
        if (!webhookSecret) {
            throw new BadRequestException('STRIPE_WEBHOOK_SECRET_NOT_CONFIGURED');
        }

        let event: Stripe.Event;
        try {
            event = this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
        } catch (err: any) {
            throw new BadRequestException(`Webhook signature verification failed: ${err.message}`);
        }

        switch (event.type) {
            case 'checkout.session.completed': {
                const session = event.data.object as Stripe.Checkout.Session;
                if (session.mode === 'setup' && session.metadata?.workspaceId) {
                    // Carte enregistrée avec succès — mettre à jour le paymentMethod
                    await this.prisma.saasSubscription.update({
                        where: { workspaceId: session.metadata.workspaceId },
                        data: { paymentMethod: 'CARD' },
                    });
                }
                // mode='subscription' (plans Allax) : routé via
                // `AllaxBillingService.handleSubscriptionEvent` côté
                // `StripeWebhookController` qui dispatche aux 2 handlers.
                break;
            }

            // Events subscriptions Allax — délégués au AllaxBillingService
            // (qui filtre via metadata.workspaceId). Pas de no-op ici, la
            // double-call est gérée côté StripeWebhookController.
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                break;

            case 'payment_intent.succeeded': {
                const pi = event.data.object as Stripe.PaymentIntent;
                const invoiceId = pi.metadata?.invoiceId;
                if (invoiceId) {
                    // Enregistrer le paiement automatiquement
                    const invoice = await this.prisma.saasInvoice.findUnique({ where: { id: invoiceId } });
                    if (invoice && invoice.status !== 'PAID') {
                        await this.prisma.$transaction(async (tx) => {
                            await tx.saasPayment.create({
                                data: {
                                    invoiceId,
                                    amount: pi.amount / 100,
                                    method: 'CARD',
                                    reference: pi.id,
                                    paidAt: new Date(),
                                },
                            });
                            await tx.saasInvoice.update({
                                where: { id: invoiceId },
                                data: { status: 'PAID', paidAt: new Date() },
                            });
                        });
                    }
                }
                break;
            }

            case 'payment_method.attached': {
                // Carte attachée à un customer — on peut logger
                break;
            }

            default:
                // Événements non gérés — silently ignored
                break;
        }

        return { received: true };
    }
}
