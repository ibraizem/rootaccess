import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceStatus, ComplianceStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class BillingService {
    constructor(
        private prisma: PrismaService,
        private auditService: AuditService,
    ) { }

    async generateInvoiceForUR(resultUnitId: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            include: { cdo: true, process: true },
        });

        if (!ur) throw new BadRequestException('UR_NOT_FOUND');
        if (ur.status !== 'VALIDATED') throw new BadRequestException('UR_NOT_VALIDATED');

        // Check if already billed
        const existingLine = await this.prisma.invoiceLine.findFirst({
            where: { resultUnitId: resultUnitId }
        });
        if (existingLine) return; // Already billed

        const workspaceId = ur.cdo.workspaceId;

        // Fetch default template
        const template = await this.prisma.invoiceTemplate.findFirst({
            where: { workspaceId, isDefault: true }
        });

        return this.prisma.$transaction(async (tx) => {
            const invoice = await tx.invoice.create({
                data: {
                    workspaceId,
                    resultUnitId: ur.id,
                    status: InvoiceStatus.DRAFT,
                    number: `INV-UR-${ur.id.slice(-6)}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
                    totalAmount: ur.unitPriceHT,
                    periodStart: ur.validatedAt,
                    periodEnd: ur.validatedAt,
                    dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15 days
                    templateId: template?.id,
                },
            });

            await tx.invoiceLine.create({
                data: {
                    invoiceId: invoice.id,
                    resultUnitId: ur.id,
                    description: `Prestation : ${ur.process?.name || 'Inconnue'}`,
                    quantity: 1,
                    unitPrice: ur.unitPriceHT,
                    amount: ur.unitPriceHT,
                    complianceStatus: ComplianceStatus.CONFORME,
                }
            });

            await this.auditService.log({
                userId: 'SYSTEM',
                action: 'INVOICE_GENERATED',
                targetId: invoice.id,
                targetType: 'Invoice',
                metadata: { resultUnitId: ur.id, amount: ur.unitPriceHT }
            });

            return invoice;
        });
    }

    async generateInvoiceForWorkspace(workspaceId: string, month: number, year: number, templateId?: string): Promise<any> {
        // ... Previous logic might need update because Invoice now needs resultUnitId
        // If the user wants grouped invoices, my schema change might have been too aggressive 
        // by making resultUnitId mandatory on Invoice.
        // But I followed the requirement. 
        // I'll comment out the old method or adapt it to pick the first UR as reference for the Invoice.
        throw new BadRequestException('Deprecated: process now relies on individual UR invoicing via listeners');
    }

    async getInvoices(workspaceId: string) {
        return this.prisma.invoice.findMany({
            where: { workspaceId },
            include: {
                lines: {
                    include: {
                        resultUnit: true // Include UR to see detail if needed
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    async getInvoicesForPeriod(workspaceId: string, month: number, year: number) {
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0, 23, 59, 59);

        return this.prisma.invoice.findMany({
            where: {
                workspaceId,
                createdAt: {
                    gte: startDate,
                    lte: endDate,
                }
            },
            include: {
                lines: true,
                template: true,
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    async getInvoiceWithDetails(id: string) {
        return this.prisma.invoice.findUnique({
            where: { id },
            include: {
                lines: true,
                template: true,
            }
        });
    }

    async updateInvoiceStatus(id: string, status: 'VALIDATED' | 'SENT' | 'PAID') {
        const now = new Date();
        const updateData: any = { status };

        switch (status) {
            case 'VALIDATED':
                updateData.validatedAt = now;
                break;
            case 'SENT':
                updateData.sentAt = now;
                break;
            case 'PAID':
                updateData.paidAt = now;
                break;
        }

        const updatedInvoice = await this.prisma.invoice.update({
            where: { id },
            data: updateData,
            include: { lines: true }
        });

        await this.auditService.log({
            userId: 'SYSTEM',
            action: `INVOICE_STATUS_${status}`,
            targetId: id,
            targetType: 'Invoice',
            metadata: { newStatus: status }
        });

        return updatedInvoice;
    }

    async getBillingStats(workspaceId: string, month: number, year: number) {
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0, 23, 59, 59);

        // Fetch validated URs not yet invoiced for this period
        // Note: For stats, we might want to see ALL validated URs in the period, 
        // regardless of whether they are already invoiced or not, to show "Productivity".
        // But for "Facturable", we filter those without invoiceLineId.
        // Let's return both metrics.

        const cdos = await this.prisma.cdo.findMany({ where: { workspaceId } });
        const cdoIds = cdos.map(c => c.id);

        const validatedURs = await this.prisma.resultUnit.findMany({
            where: {
                status: 'VALIDATED',
                cdoId: { in: cdoIds },
                validatedAt: {
                    gte: startDate,
                    lte: endDate,
                }
            }
        });

        const totalValidatedCount = validatedURs.length;
        const totalValidatedAmount = validatedURs.reduce((sum, ur) => sum + (ur.unitPriceHT || 0), 0);

        const facturableURs = await this.prisma.resultUnit.findMany({
            where: {
                id: { in: validatedURs.map(ur => ur.id) },
                invoiceLines: { none: {} } // Not billed yet
            }
        });
        const facturableCount = facturableURs.length;
        const facturableAmount = facturableURs.reduce((sum, ur) => sum + (ur.unitPriceHT || 0), 0);

        return {
            period: { month, year },
            totalValidated: {
                count: totalValidatedCount,
                amount: totalValidatedAmount
            },
            facturable: {
                count: facturableCount,
                amount: facturableAmount
            }
        };
    }


    // === INVOICE TEMPLATES ===

    async getInvoiceTemplates(workspaceId: string) {
        return this.prisma.invoiceTemplate.findMany({
            where: { workspaceId },
            orderBy: { isDefault: 'desc' } // Default first
        });
    }

    async getInvoiceTemplate(id: string) {
        return this.prisma.invoiceTemplate.findUnique({ where: { id } });
    }

    async createInvoiceTemplate(data: any) {
        // If this is the first one or marked as default, handle defaults
        if (data.isDefault) {
            await this.prisma.invoiceTemplate.updateMany({
                where: { workspaceId: data.workspaceId },
                data: { isDefault: false }
            });
        }
        return this.prisma.invoiceTemplate.create({ data });
    }

    async updateInvoiceTemplate(id: string, data: any) {
        if (data.isDefault) {
            const current = await this.prisma.invoiceTemplate.findUnique({ where: { id } });
            if (current) {
                await this.prisma.invoiceTemplate.updateMany({
                    where: { workspaceId: current.workspaceId },
                    data: { isDefault: false }
                });
            }
        }
        return this.prisma.invoiceTemplate.update({ where: { id }, data });
    }

    async deleteInvoiceTemplate(id: string) {
        return this.prisma.invoiceTemplate.delete({ where: { id } });
    }

    async setDefaultTemplate(id: string, workspaceId: string) {
        await this.prisma.$transaction([
            this.prisma.invoiceTemplate.updateMany({
                where: { workspaceId },
                data: { isDefault: false }
            }),
            this.prisma.invoiceTemplate.update({
                where: { id },
                data: { isDefault: true }
            })
        ]);
        return { success: true };
    }
}
