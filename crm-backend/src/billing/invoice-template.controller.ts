
import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { BillingService } from './billing.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/guards/roles.decorator';

@Controller('billing/templates')
@UseGuards(AuthGuard, RolesGuard)
export class InvoiceTemplateController {
    constructor(private readonly billingService: BillingService) { }

    @Get()
    async getTemplates(@Req() req: any, @Query('workspaceId') workspaceId?: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.billingService.getInvoiceTemplates(wid);
    }

    @Get(':id')
    async getTemplate(@Param('id') id: string, @Req() req: any) {
        const template = await this.billingService.getInvoiceTemplate(id);
        if (req.user.role !== 'SUPER_ADMIN' && template?.workspaceId !== req.user.workspaceId) {
            throw new ForbiddenException("Accès refusé à ce modèle de facture.");
        }
        return template;
    }

    @Post()
    @Roles("ADMIN")
    async createTemplate(@Body() data: any, @Req() req: any) {
        // Sécurité V10 : On force le workspace de l'admin
        data.workspaceId = req.user.workspaceId;
        return this.billingService.createInvoiceTemplate(data);
    }

    @Put(':id')
    @Roles("ADMIN")
    async updateTemplate(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        if (req.user.role !== 'SUPER_ADMIN') {
            const template = await this.billingService.getInvoiceTemplate(id);
            if (!template || template.workspaceId !== req.user.workspaceId) {
                throw new ForbiddenException("Accès refusé à ce modèle de facture.");
            }
        }
        return this.billingService.updateInvoiceTemplate(id, data);
    }

    @Delete(':id')
    @Roles("ADMIN")
    async deleteTemplate(@Param('id') id: string, @Req() req: any) {
        if (req.user.role !== 'SUPER_ADMIN') {
            const template = await this.billingService.getInvoiceTemplate(id);
            if (!template || template.workspaceId !== req.user.workspaceId) {
                throw new ForbiddenException("Accès refusé à ce modèle de facture.");
            }
        }
        return this.billingService.deleteInvoiceTemplate(id);
    }

    @Post(':id/set-default')
    @Roles("ADMIN")
    async setDefaultTemplate(@Param('id') id: string, @Body('workspaceId') workspaceId: string, @Req() req: any) {
        const wid = (req.user.role === 'SUPER_ADMIN') ? (workspaceId || req.user.workspaceId) : req.user.workspaceId;
        return this.billingService.setDefaultTemplate(id, wid);
    }
}
