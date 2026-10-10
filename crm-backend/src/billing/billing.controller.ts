import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Req, Res, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { BillingService } from './billing.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { UserRole } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
// import { PdfService } from './pdf.service';

@Controller('billing')
@UseGuards(AuthGuard, RolesGuard)
export class BillingController {
    constructor(
        private readonly billingService: BillingService,
        private readonly actionLog: ActionLogService,
        // private readonly pdfService: PdfService,
    ) { }

    @Get('invoices')
    async getInvoices(@Req() req: any, @Query('workspaceId') workspaceId?: string) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.billingService.getInvoices(wid);
    }

    @Get('stats')
    async getBillingStats(
        @Req() req: any,
        @Query('workspaceId') workspaceId: string,
        @Query('month') month: string,
        @Query('year') year: string
    ) {
        const user = req.user;
        const wid = (user.role === 'SUPER_ADMIN') ? (workspaceId || user.workspaceId) : user.workspaceId;
        return this.billingService.getBillingStats(
            wid,
            parseInt(month),
            parseInt(year)
        );
    }

    @Post('generate')
    @Roles("ADMIN")
    async generateInvoice(
        @Body() data: { workspaceId: string, month: number, year: number, templateId?: string },
        @Req() req: any
    ) {
        // Sécurité V10 : On force le workspace de l'admin
        const wid = (req.user.role === 'SUPER_ADMIN') ? (data.workspaceId || req.user.workspaceId) : req.user.workspaceId;
        const invoice = await this.billingService.generateInvoiceForWorkspace(
            wid,
            data.month,
            data.year,
            data.templateId
        );

        if (invoice && (invoice as any).id) {
            await this.actionLog.log(
                req.user.id,
                'INVOICE_GENERATED',
                (invoice as any).id,
                'Invoice',
                { workspaceId: wid, month: data.month, year: data.year }
            );
        }

        return invoice;
    }
    // @Get('invoices/:id/download')
    // async downloadInvoice(@Param('id') id: string, @Res() res: Response) {
    //     const invoice = await this.billingService.getInvoiceWithDetails(id);
    //     if (!invoice) throw new NotFoundException('Invoice not found');

    //     res.setHeader('Content-Type', 'application/pdf');
    //     res.setHeader('Content-Disposition', `attachment; filename=facture-${invoice.number}.pdf`);

    //     return this.pdfService.generateInvoicePdf(invoice, res);
    // }

    @Get('invoices/:id')
    async getInvoice(@Param('id') id: string) {
        // Implementation for single invoice fetch if needed
        return this.billingService.updateInvoiceStatus(id, 'VALIDATED'); // Placeholder or fix
    }

    // Removed BillingPeriods and Projections endpoints as per new architecture

    @Patch('invoices/:id/validate')
    @Roles("ADMIN")
    async validateInvoice(@Param('id') id: string, @Req() req: any) {
        const invoice = await this.billingService.updateInvoiceStatus(id, 'VALIDATED');

        await this.actionLog.log(
            req.user.id,
            'INVOICE_VALIDATED',
            id,
            'Invoice',
            { validatedBy: req.user.email }
        );

        return invoice;
    }

    @Patch('invoices/:id/send')
    @Roles("ADMIN")
    async sendInvoice(@Param('id') id: string, @Req() req: any) {
        const invoice = await this.billingService.updateInvoiceStatus(id, 'SENT');

        await this.actionLog.log(
            req.user.id,
            'INVOICE_SENT',
            id,
            'Invoice',
            { sentBy: req.user.email }
        );

        return invoice;
    }

    @Patch('invoices/:id/mark-paid')
    @Roles("ADMIN")
    async markPaid(@Param('id') id: string, @Req() req: any) {
        const invoice = await this.billingService.updateInvoiceStatus(id, 'PAID');

        await this.actionLog.log(
            req.user.id,
            'INVOICE_PAID',
            id,
            'Invoice',
            { markedPaidBy: req.user.email }
        );

        return invoice;
    }

    @Get('export/excel')
    @Roles("ADMIN")
    async exportExcel(
        @Query('workspaceId') workspaceId: string,
        @Query('month') month: string,
        @Query('year') year: string,
        @Res() res: Response
    ) {
        const invoices = await this.billingService.getInvoicesForPeriod(
            workspaceId,
            parseInt(month),
            parseInt(year)
        );

        const XLSX = require('xlsx');

        // Prepare data for Excel
        const data = invoices.map((inv: any) => ({
            'N° Facture': inv.number || 'BROUILLON',
            'Date': new Date(inv.createdAt).toLocaleDateString('fr-FR'),
            'Statut': inv.status,
            'Montant HT': inv.totalAmount,
            'TVA (20%)': (inv.totalAmount * 0.2).toFixed(2),
            'Montant TTC': (inv.totalAmount * 1.2).toFixed(2),
        }));

        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Factures');

        const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=factures-${month}-${year}.xlsx`);
        res.send(buffer);
    }

    @Get('export/pdf')
    @Roles("ADMIN")
    async exportPdf(
        @Query('workspaceId') workspaceId: string,
        @Query('month') month: string,
        @Query('year') year: string,
        @Res() res: Response
    ) {
        const invoices = await this.billingService.getInvoicesForPeriod(
            workspaceId,
            parseInt(month),
            parseInt(year)
        );

        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ margin: 50 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=factures-${month}-${year}.pdf`);
        doc.pipe(res);

        // Header
        doc.fontSize(18).font('Helvetica-Bold').text('RÉCAPITULATIF FACTURES', { align: 'center' });
        doc.fontSize(12).font('Helvetica').text(`Période: ${month}/${year}`, { align: 'center' });
        doc.moveDown(2);

        // Table header
        doc.font('Helvetica-Bold').fontSize(10);
        doc.text('N° Facture', 50, doc.y, { continued: true, width: 100 });
        doc.text('Date', 150, doc.y, { continued: true, width: 80 });
        doc.text('Statut', 230, doc.y, { continued: true, width: 80 });
        doc.text('Montant HT', 310, doc.y, { continued: true, width: 80 });
        doc.text('TTC', 390, doc.y);
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
        doc.moveDown(0.5);

        // Table rows
        doc.font('Helvetica').fontSize(9);
        let totalHT = 0;
        invoices.forEach((inv: any) => {
            const amount = Number(inv.totalAmount) || 0;
            totalHT += amount;
            doc.text(inv.number || 'BROUILLON', 50, doc.y, { continued: true, width: 100 });
            doc.text(new Date(inv.createdAt).toLocaleDateString('fr-FR'), 150, doc.y, { continued: true, width: 80 });
            doc.text(inv.status, 230, doc.y, { continued: true, width: 80 });
            doc.text(`${amount.toFixed(2)} €`, 310, doc.y, { continued: true, width: 80 });
            doc.text(`${(amount * 1.2).toFixed(2)} €`, 390, doc.y);
            doc.moveDown(0.5);
        });

        // Total
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
        doc.moveDown();
        doc.font('Helvetica-Bold').fontSize(12);
        doc.text(`TOTAL: ${totalHT.toFixed(2)} € HT | ${(totalHT * 1.2).toFixed(2)} € TTC`, { align: 'right' });

        doc.end();
    }

    @Get('export/word')
    @Roles("ADMIN")
    async exportWord(
        @Query('workspaceId') workspaceId: string,
        @Query('month') month: string,
        @Query('year') year: string,
        @Res() res: Response
    ) {
        const invoices = await this.billingService.getInvoicesForPeriod(
            workspaceId,
            parseInt(month),
            parseInt(year)
        );

        // Generate HTML content that Word can open
        let html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Récapitulatif Factures ${month}/${year}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { text-align: center; color: #1e40af; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
        th { background-color: #f3f4f6; font-weight: bold; }
        .total { font-weight: bold; text-align: right; margin-top: 20px; font-size: 14px; }
    </style>
</head>
<body>
    <h1>RÉCAPITULATIF FACTURES</h1>
    <p style="text-align: center;">Période: ${month}/${year}</p>
    <table>
        <tr>
            <th>N° Facture</th>
            <th>Date</th>
            <th>Statut</th>
            <th>Montant HT</th>
            <th>Montant TTC</th>
        </tr>`;

        let totalHT = 0;
        invoices.forEach((inv: any) => {
            const amount = Number(inv.totalAmount) || 0;
            totalHT += amount;
            html += `
        <tr>
            <td>${inv.number || 'BROUILLON'}</td>
            <td>${new Date(inv.createdAt).toLocaleDateString('fr-FR')}</td>
            <td>${inv.status}</td>
            <td>${amount.toFixed(2)} €</td>
            <td>${(amount * 1.2).toFixed(2)} €</td>
        </tr>`;
        });

        html += `
    </table>
    <p class="total">TOTAL: ${totalHT.toFixed(2)} € HT | ${(totalHT * 1.2).toFixed(2)} € TTC</p>
</body>
</html>`;

        res.setHeader('Content-Type', 'application/msword');
        res.setHeader('Content-Disposition', `attachment; filename=factures-${month}-${year}.doc`);
        res.send(html);
    }
}
