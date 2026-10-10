import {
    Controller,
    Get,
    Post,
    Patch,
    Body,
    Query,
    Param,
    UseGuards,
    Request,
    ForbiddenException,
} from '@nestjs/common';
import { SaasBillingService } from './saas-billing.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { SaasPaymentMethod, SaasSubscriptionStatus } from '@prisma/client';

/**
 * Controller SaaS Billing — 100% indépendant du module billing existant.
 * Accessible uniquement au rôle SUPER_ADMIN.
 * Gère la facturation de l'usage de la plateforme DevLink SaaS.
 * Tarification : 100€/mois par workflow actif (1 user ADMIN + illimité partenaires/agents/managers/validateurs).
 */
@Controller('saas-billing')
@UseGuards(AuthGuard, RolesGuard)
@Roles('SUPER_ADMIN', 'ADMIN')
export class SaasBillingController {
    constructor(private readonly saasBilling: SaasBillingService) { }

    // ==================== DASHBOARD ====================

    @Get('dashboard')
    async getDashboard(@Request() req: any, @Query('workspaceId') workspaceId: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        return this.saasBilling.getDashboardStats(wid);
    }

    // ==================== SUBSCRIPTION ====================

    @Get('subscription')
    async getSubscription(@Request() req: any, @Query('workspaceId') workspaceId: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        return this.saasBilling.getOrCreateSubscription(wid);
    }

    @Get('subscription/details')
    async getSubscriptionDetails(@Request() req: any, @Query('workspaceId') workspaceId: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        return this.saasBilling.getSubscription(wid);
    }

    @Patch('subscription')
    async updateSubscription(
        @Request() req: any,
        @Query('workspaceId') workspaceId: string,
        @Body()
        data: {
            status?: SaasSubscriptionStatus;
            pricePerWorkflow?: number;
            paymentMethod?: SaasPaymentMethod;
            stripeCustomerId?: string;
            notes?: string;
        },
    ) {
        const user = req.user;
        // Seul SUPER_ADMIN peut modifier l'abonnement d'un autre
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        return this.saasBilling.updateSubscription(wid, data);
    }

    // ==================== WORKFLOWS (USAGE) ====================

    @Get('workflows')
    async getWorkflows(@Request() req: any, @Query('workspaceId') workspaceId: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        const workflows = await this.saasBilling.getActiveWorkflows(wid);
        const count = workflows.length;
        return { workflows, count };
    }

    // ==================== INVOICES ====================

    @Get('invoices')
    async getInvoices(
        @Request() req: any,
        @Query('workspaceId') workspaceId: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN' && workspaceId) ? workspaceId : user.workspaceId;
        return this.saasBilling.getInvoices(wid, parseInt(page || '1'), parseInt(limit || '20'));
    }

    @Get('invoices/:id')
    async getInvoice(@Request() req: any, @Param('id') id: string) {
        const invoice = await this.saasBilling.getInvoiceById(id);
        if (req.user.role !== 'SUPER_ADMIN' && invoice.subscription.workspaceId !== req.user.workspaceId) {
            throw new ForbiddenException("Détails de facture inaccessibles.");
        }
        return invoice;
    }

    @Post('invoices/generate')
    @Roles('SUPER_ADMIN')
    async generateInvoice(
        @Body() data: { workspaceId: string; month: number; year: number },
    ) {
        const wid = data.workspaceId;
        return this.saasBilling.generateMonthlyInvoice(wid, data.month, data.year);
    }

    @Patch('invoices/:id/cancel')
    @Roles('SUPER_ADMIN')
    async cancelInvoice(@Param('id') id: string) {
        return this.saasBilling.cancelInvoice(id);
    }

    // ==================== PAYMENT ====================

    @Post('payments')
    async recordPayment(
        @Request() req: any,
        @Body()
        data: {
            invoiceId: string;
            amount: number;
            method: SaasPaymentMethod;
            reference?: string;
        },
    ) {
        const invoice = await this.saasBilling.getInvoiceById(data.invoiceId);
        if (req.user.role !== 'SUPER_ADMIN' && invoice.subscription.workspaceId !== req.user.workspaceId) {
            throw new ForbiddenException("Opération de paiement interdite sur ce workspace.");
        }
        return this.saasBilling.recordPayment(data.invoiceId, {
            amount: data.amount,
            method: data.method,
            reference: data.reference,
        });
    }

    // ==================== MULTI-TENANT OVERVIEW ====================

    @Get('all-subscriptions')
    @Roles('SUPER_ADMIN')
    async getAllSubscriptions(
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.saasBilling.getAllSubscriptions(
            parseInt(page || '1'),
            parseInt(limit || '50'),
        );
    }
}
