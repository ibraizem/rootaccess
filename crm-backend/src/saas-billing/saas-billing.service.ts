import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SaasSubscriptionStatus, SaasInvoiceStatus, SaasPaymentMethod } from '@prisma/client';

@Injectable()
export class SaasBillingService {
    constructor(private readonly prisma: PrismaService) { }

    // ==================== SUBSCRIPTION MANAGEMENT ====================

    async getSubscription(workspaceId: string) {
        const sub = await this.prisma.saasSubscription.findUnique({
            where: { workspaceId },
            include: {
                invoices: {
                    orderBy: { createdAt: 'desc' },
                    take: 12,
                    include: { payments: true },
                },
            },
        });
        if (!sub) return null;
        return sub;
    }

    async getOrCreateSubscription(workspaceId: string) {
        const existing = await this.prisma.saasSubscription.findUnique({
            where: { workspaceId },
        });
        if (existing) return existing;

        // Créer un abonnement trial de 30 jours
        const trialEnd = new Date();
        trialEnd.setDate(trialEnd.getDate() + 30);

        return this.prisma.saasSubscription.create({
            data: {
                workspaceId,
                status: SaasSubscriptionStatus.TRIAL,
                pricePerWorkflow: 100.0,
                trialEndsAt: trialEnd,
                currentPeriodStart: new Date(),
                currentPeriodEnd: trialEnd,
                paymentMethod: SaasPaymentMethod.CARD,
            },
        });
    }

    async updateSubscription(
        workspaceId: string,
        data: {
            status?: SaasSubscriptionStatus;
            pricePerWorkflow?: number;
            paymentMethod?: SaasPaymentMethod;
            stripeCustomerId?: string;
            notes?: string;
        },
    ) {
        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (!sub) throw new NotFoundException('SUBSCRIPTION_NOT_FOUND');

        const updateData: Record<string, any> = {};

        if (data.status !== undefined) {
            updateData.status = data.status;
            if (data.status === SaasSubscriptionStatus.CANCELLED) {
                updateData.cancelledAt = new Date();
            }
            if (data.status === SaasSubscriptionStatus.SUSPENDED) {
                updateData.suspendedAt = new Date();
            }
            if (data.status === SaasSubscriptionStatus.ACTIVE) {
                updateData.cancelledAt = null;
                updateData.suspendedAt = null;
            }
        }
        if (data.pricePerWorkflow !== undefined) updateData.pricePerWorkflow = data.pricePerWorkflow;
        if (data.paymentMethod !== undefined) updateData.paymentMethod = data.paymentMethod;
        if (data.stripeCustomerId !== undefined) updateData.stripeCustomerId = data.stripeCustomerId;
        if (data.notes !== undefined) updateData.notes = data.notes;

        return this.prisma.saasSubscription.update({
            where: { workspaceId },
            data: updateData,
        });
    }

    // ==================== WORKFLOW COUNTING ====================

    // Chaque workspace est une unité de facturation réelle (Licence Admin)
    async countActiveWorkflows(workspaceId: string): Promise<number> {
        return 1;
    }

    async getActiveWorkflows(workspaceId: string) {
        // Une instance Admin = un Workspace réel = une Licence
        return [{
            id: `license-${workspaceId}`,
            name: 'Licence Workspace DevLink (Instance Admin)',
            code: 'WS_ADMIN',
            unitPriceHT: 100.0,
            _count: { resultUnits: 0, orders: 0 }
        }];
    }

    // ==================== INVOICE GENERATION ====================

    /** Génère la facture SaaS mensuelle pour un workspace */
    async generateMonthlyInvoice(workspaceId: string, month: number, year: number) {
        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (!sub) throw new NotFoundException('SUBSCRIPTION_NOT_FOUND');

        // Vérifier qu'une facture n'existe pas déjà pour cette période
        const periodStart = new Date(year, month - 1, 1);
        const periodEnd = new Date(year, month, 0, 23, 59, 59, 999);

        const existingInvoice = await this.prisma.saasInvoice.findFirst({
            where: {
                subscriptionId: sub.id,
                periodStart: { gte: periodStart },
                periodEnd: { lte: new Date(year, month, 0, 23, 59, 59, 999) },
            },
        });
        if (existingInvoice) throw new BadRequestException('INVOICE_ALREADY_EXISTS_FOR_PERIOD');

        // Compter les workflows actifs au moment de la facturation
        const workflowCount = await this.countActiveWorkflows(workspaceId);
        const workflows = await this.getActiveWorkflows(workspaceId);

        // Un client est toujours facturé au minimum 1 workflow (Abonnement de base)
        // La vérification workflowCount === 0 est supprimée pour permettre la facturation initiale


        const unitPrice = sub.pricePerWorkflow;
        const subtotal = workflowCount * unitPrice;
        const taxRate = 20.0;
        const taxAmount = parseFloat((subtotal * (taxRate / 100)).toFixed(2));
        const totalAmount = parseFloat((subtotal + taxAmount).toFixed(2));

        // Numéro de facture unique : SAAS-YYYYMM-XXX
        const invoiceCount = await this.prisma.saasInvoice.count({
            where: { subscriptionId: sub.id },
        });
        const invoiceNumber = `SAAS-${year}${String(month).padStart(2, '0')}-${String(invoiceCount + 1).padStart(3, '0')}`;

        const dueDate = new Date(year, month - 1, 1);
        dueDate.setDate(dueDate.getDate() + 30);

        return this.prisma.saasInvoice.create({
            data: {
                subscriptionId: sub.id,
                number: invoiceNumber,
                periodStart,
                periodEnd,
                workflowCount,
                unitPrice,
                subtotal,
                taxRate,
                taxAmount,
                totalAmount,
                status: SaasInvoiceStatus.PENDING,
                dueDate,
                details: workflows.map((w) => ({
                    workflowId: w.id,
                    workflowName: w.name,
                    workflowCode: w.code,
                    price: unitPrice,
                })),
            },
            include: { payments: true },
        });
    }

    // ==================== INVOICE QUERIES ====================

    async getInvoices(workspaceId: string, page = 1, limit = 20) {
        const sub = await this.prisma.saasSubscription.findUnique({ where: { workspaceId } });
        if (!sub) return { data: [], total: 0, page, limit, totalPages: 0 };

        const where = { subscriptionId: sub.id };
        const [data, total] = await Promise.all([
            this.prisma.saasInvoice.findMany({
                where,
                include: { payments: true },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.saasInvoice.count({ where }),
        ]);

        return {
            data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }

    async getInvoiceById(invoiceId: string) {
        const invoice = await this.prisma.saasInvoice.findUnique({
            where: { id: invoiceId },
            include: {
                payments: true,
                subscription: true,
            },
        });
        if (!invoice) throw new NotFoundException('SAAS_INVOICE_NOT_FOUND');
        return invoice;
    }

    // ==================== PAYMENT ====================

    async recordPayment(
        invoiceId: string,
        data: {
            amount: number;
            method: SaasPaymentMethod;
            reference?: string;
        },
    ) {
        const invoice = await this.prisma.saasInvoice.findUnique({
            where: { id: invoiceId },
            include: { payments: true },
        });
        if (!invoice) throw new NotFoundException('SAAS_INVOICE_NOT_FOUND');

        if (invoice.status === SaasInvoiceStatus.PAID) {
            throw new BadRequestException('INVOICE_ALREADY_PAID');
        }
        if (invoice.status === SaasInvoiceStatus.CANCELLED) {
            throw new BadRequestException('INVOICE_CANCELLED');
        }

        return this.prisma.$transaction(async (tx) => {
            const payment = await tx.saasPayment.create({
                data: {
                    invoiceId,
                    amount: data.amount,
                    method: data.method,
                    reference: data.reference || null,
                    paidAt: new Date(),
                },
            });

            // Vérifier si le total des paiements couvre la facture
            const allPayments = await tx.saasPayment.findMany({
                where: { invoiceId },
            });
            const totalPaid = allPayments.reduce((sum, p) => sum + p.amount, 0);

            if (totalPaid >= invoice.totalAmount) {
                await tx.saasInvoice.update({
                    where: { id: invoiceId },
                    data: {
                        status: SaasInvoiceStatus.PAID,
                        paidAt: new Date(),
                    },
                });
            }

            return payment;
        });
    }

    async cancelInvoice(invoiceId: string) {
        const invoice = await this.prisma.saasInvoice.findUnique({ where: { id: invoiceId } });
        if (!invoice) throw new NotFoundException('SAAS_INVOICE_NOT_FOUND');
        if (invoice.status === SaasInvoiceStatus.PAID) {
            throw new BadRequestException('CANNOT_CANCEL_PAID_INVOICE');
        }

        return this.prisma.saasInvoice.update({
            where: { id: invoiceId },
            data: { status: SaasInvoiceStatus.CANCELLED },
        });
    }

    // ==================== DASHBOARD STATS ====================

    async getDashboardStats(workspaceId: string) {
        const sub = await this.getOrCreateSubscription(workspaceId);
        const workflowCount = await this.countActiveWorkflows(workspaceId);
        const workflows = await this.getActiveWorkflows(workspaceId);

        // Factures du workspace
        const invoices = await this.prisma.saasInvoice.findMany({
            where: { subscriptionId: sub.id },
            orderBy: { createdAt: 'desc' },
            take: 12,
            include: { payments: true },
        });

        const totalPaid = invoices
            .filter((inv) => inv.status === SaasInvoiceStatus.PAID)
            .reduce((sum, inv) => sum + inv.totalAmount, 0);

        const totalPending = invoices
            .filter((inv) => inv.status === SaasInvoiceStatus.PENDING || inv.status === SaasInvoiceStatus.OVERDUE)
            .reduce((sum, inv) => sum + inv.totalAmount, 0);

        const overdueCount = invoices.filter(
            (inv) => inv.status === SaasInvoiceStatus.PENDING && new Date(inv.dueDate) < new Date(),
        ).length;

        // Estimation mensuelle courante
        const monthlyEstimate = workflowCount * sub.pricePerWorkflow;
        const monthlyEstimateTTC = parseFloat((monthlyEstimate * 1.2).toFixed(2));

        // Comptage users par rôle filtré par workspace
        const userCounts = await this.prisma.user.groupBy({
            by: ['role'],
            where: { workspaceId },
            _count: true,
        });

        const adminCount = userCounts
            .filter((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN')
            .reduce((sum, u) => sum + u._count, 0);

        const otherUsersCount = userCounts
            .filter((u) => u.role !== 'ADMIN' && u.role !== 'SUPER_ADMIN')
            .reduce((sum, u) => sum + u._count, 0);

        return {
            subscription: {
                id: sub.id,
                status: sub.status,
                pricePerWorkflow: sub.pricePerWorkflow,
                paymentMethod: sub.paymentMethod,
                trialEndsAt: sub.trialEndsAt,
                currentPeriodStart: sub.currentPeriodStart,
                currentPeriodEnd: sub.currentPeriodEnd,
            },
            usage: {
                activeWorkflows: workflowCount,
                workflows,
                monthlyEstimateHT: monthlyEstimate,
                monthlyEstimateTTC,
            },
            billing: {
                totalPaid,
                totalPending,
                overdueCount,
                recentInvoices: invoices,
            },
            users: {
                adminCount,
                otherUsersCount,
                totalUsers: adminCount + otherUsersCount,
                breakdown: userCounts.map((u) => ({
                    role: u.role,
                    count: u._count,
                })),
            },
        };
    }

    // ==================== MULTI-TENANT OVERVIEW (SUPER_ADMIN) ====================

    /** Vue globale de tous les workspaces pour le SUPER_ADMIN */
    async getAllSubscriptions(page = 1, limit = 50) {
        const [data, total] = await Promise.all([
            this.prisma.saasSubscription.findMany({
                include: {
                    invoices: {
                        orderBy: { createdAt: 'desc' },
                        take: 3,
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.saasSubscription.count(),
        ]);

        // Enrichir avec le workspace name et workflow count
        const enriched = await Promise.all(
            data.map(async (sub) => {
                const workspace = await this.prisma.workspace.findUnique({
                    where: { id: sub.workspaceId },
                    select: { name: true },
                });
                const workflowCount = await this.prisma.process.count({
                    where: { workspaceId: sub.workspaceId, isActive: true },
                });

                const activeWorkflows = workflowCount > 0 ? workflowCount : 1;

                return {
                    ...sub,
                    workspaceName: workspace?.name || 'Inconnu',
                    activeWorkflows: workflowCount, // On garde le vrai compte pour info
                    monthlyRevenue: activeWorkflows * sub.pricePerWorkflow,
                };
            }),
        );

        return { data: enriched, total, page, limit, totalPages: Math.ceil(total / limit) };
    }
}
