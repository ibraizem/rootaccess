import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import type { Response } from 'express';

@Injectable()
export class PdfService {

    // Generates a standard invoice PDF
    async generateInvoicePdf(invoice: any, res: Response) {
        const doc = new PDFDocument({ margin: 50 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=facture-${invoice.number || 'draft'}.pdf`);

        doc.pipe(res);

        // Header
        doc.fontSize(20).text('FACTURE', { align: 'center' });
        doc.moveDown();

        // Template and Invoice Info
        const template = invoice.template;
        if (template) {
            doc.font('Helvetica-Bold').fontSize(12).text(template.companyName);
            doc.font('Helvetica').fontSize(10).text(template.address);
            doc.text(`SIRET: ${template.siret}`);
            doc.text(`TVA: ${template.vatNumber}`);
        } else {
            doc.font('Helvetica-Bold').fontSize(12).text('DevLink CRM');
        }

        doc.moveDown();
        doc.font('Helvetica').fontSize(10).text(`Numéro de facture: ${invoice.number}`, { align: 'right' });
        doc.text(`Date: ${new Date(invoice.createdAt).toLocaleDateString()}`, { align: 'right' });
        doc.text(`Date d'échéance: ${new Date(invoice.dueDate).toLocaleDateString()}`, { align: 'right' });

        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
        doc.moveDown();

        // Table Header
        const startY = doc.y;
        doc.fontSize(11).text('Description', 50, startY, { continued: true, width: 280 });
        doc.text('Qté', 350, startY, { continued: true, width: 50 });
        doc.text('Prix Unit. HT', 400, startY, { continued: true, width: 100 });
        doc.text('Total HT', 500, startY);
        doc.moveDown();

        // Lines
        invoice.lines.forEach((line: any) => {
            const currentY = doc.y;
            doc.fontSize(10).text(line.description || 'Prestation', 50, currentY, { width: 280 });
            doc.text(line.quantity.toString(), 350, currentY, { width: 50 });
            doc.text(`${Number(line.unitPrice).toFixed(2)} €`, 400, currentY, { width: 100 });
            doc.text(`${(line.quantity * line.unitPrice).toFixed(2)} €`, 500, currentY);
            doc.moveDown(0.5);
        });

        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
        doc.moveDown();

        // Totals
        const totalAmount = Number(invoice.totalAmount);
        const tva = totalAmount * 0.2;

        doc.fontSize(12).text(`TOTAL HT: ${totalAmount.toFixed(2)} €`, { align: 'right' });
        doc.text(`TVA (20%): ${tva.toFixed(2)} €`, { align: 'right' });
        doc.font('Helvetica-Bold').fontSize(14).text(`TOTAL TTC: ${(totalAmount + tva).toFixed(2)} €`, { align: 'right' });

        // Footer
        if (template?.footerText) {
            doc.moveDown(4);
            doc.fillColor('gray').fontSize(8).text(template.footerText, { align: 'center' });
        }

        doc.end();
    }

    // Generates a report for a Result Unit (UR)
    async generateResultUnitPdf(resultUnit: any, res: Response) {
        const doc = new PDFDocument({ margin: 50 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=ur-${resultUnit.id}.pdf`);

        doc.pipe(res);

        // Header
        doc.image('assets/logo.png', 50, 45, { width: 50 }) // Assuming logo exists, otherwise remove or mock
            .fontSize(20)
            .text('Rapport de Production', 110, 57)
            .moveDown();

        doc.fontSize(10).text(`Référence UR: ${resultUnit.id}`, { align: 'right' });
        doc.text(`Date: ${new Date().toLocaleDateString()}`, { align: 'right' });

        doc.moveDown(2);

        // UR Info
        doc.font('Helvetica-Bold').fontSize(14).text('Informations Dossier');
        doc.font('Helvetica').fontSize(12);

        const lead = resultUnit.lead;
        if (lead) {
            doc.text(`Nom: ${lead.contactName}`);
            doc.text(`Société: ${lead.company}`);
            doc.text(`Email: ${lead.email}`);
            if (lead.phone) doc.text(`Téléphone: ${lead.phone}`);

            // Custom Fields
            if (lead.customFields) {
                doc.moveDown(0.5);
                doc.font('Helvetica-Bold').fontSize(12).text('Données Métier');
                doc.font('Helvetica').fontSize(10);
                Object.entries(lead.customFields).forEach(([key, value]) => {
                    doc.text(`${key}: ${value}`);
                });
            }
        }

        doc.moveDown(2);

        // Checklist
        if (resultUnit.checklistItems && resultUnit.checklistItems.length > 0) {
            doc.font('Helvetica-Bold').fontSize(14).text('Contrôle de Conformité');
            doc.moveDown(0.5);

            resultUnit.checklistItems.forEach((item: any) => {
                const status = item.isValid ? '[OK]' : '[  ]';
                const color = item.isValid ? 'green' : 'red';

                doc.font('Helvetica').fontSize(10).fillColor(color).text(`${status} ${item.label}`);
            });
            doc.fillColor('black');
        }

        doc.moveDown(2);

        // Validation Info
        doc.font('Helvetica-Bold').fontSize(14).text('Statut de Validation');
        doc.font('Helvetica').fontSize(12).text(`Satut actuel: ${resultUnit.status}`);

        if (resultUnit.status === 'VALIDATED') {
            doc.fillColor('green').text('Ce dossier a été validé et est conforme aux exigences.');
        } else if (resultUnit.status === 'REJECTED') {
            doc.fillColor('red').text('Ce dossier a été rejeté.');
        }

        doc.end();
    }
}
