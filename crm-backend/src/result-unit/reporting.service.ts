import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import * as XLSX from 'xlsx';

@Injectable()
export class ReportingService {
    constructor(private prisma: PrismaService) { }

    async exportExcel(where: any, res: Response) {
        const data = await this.prisma.resultUnit.findMany({
            where,
            include: {
                lead: true,
                cdo: true,
                checklistItems: true
            },
            orderBy: { createdAt: 'desc' }
        });

        const workbook = XLSX.utils.book_new();
        const worksheetData = data.map(ur => ({
            'ID': ur.id,
            'Dossier / CDO': ur.cdo.name,
            'Entreprise': ur.lead?.company || 'N/A',
            'Contact': ur.lead?.contactName || 'N/A',
            'Email': ur.lead?.email || 'N/A',
            'Téléphone': ur.lead?.phone || 'N/A',
            'Statut': ur.status,
            'Checklist (%)': ur.checklistItems.length > 0
                ? Math.round((ur.checklistItems.filter(i => i.isValid).length / ur.checklistItems.length) * 100) + '%'
                : '0%',
            'Créé le': ur.createdAt.toLocaleString('fr-FR'),
            'Validé le': ur.validatedAt ? ur.validatedAt.toLocaleString('fr-FR') : '-'
        }));

        const worksheet = XLSX.utils.json_to_sheet(worksheetData);
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Dossiers Resultats');

        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=Export_Dossiers_${new Date().toISOString().split('T')[0]}.xlsx`);
        res.send(buffer);
    }

    async generateProductionBail(urId: string, res: Response) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: urId },
            include: {
                cdo: true,
                order: true,
                lead: true,
                checklistItems: {
                    include: { validatedByUser: { select: { name: true } } }
                },
            },
        });

        if (!ur) throw new NotFoundException('Result Unit not found');

        const doc = new PDFDocument({ margin: 50 });

        // Header settings for the response
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Bail_Production_${ur.id.slice(-6).toUpperCase()}.pdf`);

        // Pipes the PDF to the response
        doc.pipe(res);

        // Header section
        doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(20).text('BAIL DE PRODUCTION INDUSTRIELLE', { align: 'center' });
        doc.moveDown(0.5);
        doc.rect(50, doc.y, 500, 2).fill('#3b82f6');
        doc.moveDown(1);

        doc.fillColor('#64748b').font('Helvetica').fontSize(10).text(`ID Dossier: ${ur.id.toUpperCase()}`, { align: 'right' });
        doc.text(`Généré le: ${new Date().toLocaleString('fr-FR')}`, { align: 'right' });
        doc.moveDown(2);

        // CDO Info
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text('INFORMATION DONNEUR D\'ORDRE', { underline: true });
        doc.moveDown(0.5);

        doc.fontSize(12).font('Helvetica-Bold').text(`Client Ordonneur : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.cdo.name);

        if (ur.order) {
            doc.fillColor('#0f172a').font('Helvetica-Bold').text(`Commande de Production : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.order.name);
        }
        doc.moveDown(1.5);

        // Lead Info
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text('IDENTITÉ DU DOSSIER INDUSTRIEL', { underline: true });
        doc.moveDown(0.5);

        doc.fontSize(12).font('Helvetica-Bold').text(`Entreprise / Raison Sociale : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.lead.company);
        doc.fillColor('#0f172a').font('Helvetica-Bold').text(`Contact Responsable : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.lead.contactName);
        doc.fillColor('#0f172a').font('Helvetica-Bold').text(`Email Certifié : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.lead.email);
        doc.fillColor('#0f172a').font('Helvetica-Bold').text(`Téléphone : `, { continued: true }).font('Helvetica').fillColor('#475569').text(ur.lead.phone || 'Non renseigné');
        doc.moveDown(1.5);

        // Checklist
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text('PROCESSUS DE CERTIFICATION ET COMPLIANCE', { underline: true });
        doc.moveDown(1);

        ur.checklistItems.forEach((item) => {
            const statusColor = item.isValid ? '#10b981' : '#f43f5e';
            const statusLabel = item.isValid ? 'CONFORME' : 'NON CONFORME';

            doc.fillColor('#0f172a').font('Helvetica').fontSize(11).text(`${item.label} (${item.code})`, { continued: true });
            doc.fillColor(statusColor).fontSize(10).text(` - ${statusLabel}`, { align: 'right' });

            if (item.isValid) {
                doc.fillColor('#94a3b8').fontSize(9).text(`   Certifié par ${item.validatedByUser?.name || 'Contrôle Automatique'} le ${item.validatedAt?.toLocaleString('fr-FR')}`);
            }
            doc.moveDown(0.8);
        });

        // Final Validation
        doc.moveDown(2);
        doc.rect(50, doc.y, 500, 100).strokeColor('#e2e8f0').stroke();
        const currentY = doc.y;
        doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(12).text('SIGNATURE ET CACHET DE VALIDATION', 50, currentY + 10, { width: 500, align: 'center' });
        doc.fillColor('#64748b').font('Helvetica').fontSize(9).text('Document généré numériquement - Traçabilité Audit Trail Garantie', 50, currentY + 70, { width: 500, align: 'center' });

        // Footer
        doc.fontSize(8).fillColor('#94a3b8').text('DevLink Industrial CRM - Système OS d\'Exécution. Ce document est strictement confidentiel.', 50, 750, { align: 'center' });

        doc.end();
    }
}
