import { Controller, Get, Param, Res, UseGuards, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { PdfService } from './pdf.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';

@Controller('pdf')
@UseGuards(AuthGuard, RolesGuard)
export class PdfController {
    constructor(
        private readonly pdfService: PdfService,
        private readonly prisma: PrismaService
    ) { }

    @Get('invoice/:id')
    async downloadInvoice(@Param('id') id: string, @Res() res: Response) {
        const invoice = await this.prisma.invoice.findUnique({
            where: { id },
            include: { template: true }, // Ensure template is fetched
        });

        if (!invoice) {
            throw new NotFoundException('Facture non trouvée');
        }

        return this.pdfService.generateInvoicePdf(invoice, res);
    }

    @Get('ur/:id')
    async downloadResultUnit(@Param('id') id: string, @Res() res: Response) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id },
            include: { lead: true },
        });

        if (!ur) {
            throw new NotFoundException('Unité de résultat non trouvée');
        }

        return this.pdfService.generateResultUnitPdf(ur, res);
    }
}
