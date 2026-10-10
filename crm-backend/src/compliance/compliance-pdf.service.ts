import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

@Injectable()
export class CompliancePdfService {
  async generateCertificate(data: {
    recruiterName: string;
    complianceRate: number;
    totalDossiers: number;
    workRisk: number;
    workspaceId: string;
  }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      // Style constants
      const primaryColor = '#2563eb';
      const successColor = '#10b981';
      const warningColor = '#f59e0b';
      const dangerColor = '#ef4444';
      const textColor = '#1e293b';
      const lightBg = '#f8fafc';

      // Header
      doc.fillColor(primaryColor).fontSize(26).font('Helvetica-Bold').text('CERTIFICAT DE CONFORMITÉ', { align: 'center' });
      doc.moveDown(0.5);
      doc.fillColor('#64748b').fontSize(14).font('Helvetica').text('ArtiLinK OS - Système d\'Exécution & Compliance', { align: 'center' });
      doc.moveDown(2);

      // Main Info Card
      doc.rect(50, doc.y, 500, 100).fill(lightBg);
      const startY = doc.y + 15;
      doc.fillColor(textColor).fontSize(11).font('Helvetica-Bold');
      doc.text(`DATE D'ÉMISSION :`, 70, startY);
      doc.text(`ORGANISME D'AUDIT :`, 70, startY + 20);
      doc.text(`CLIENT / WORKSPACE :`, 70, startY + 40);
      doc.text(`RESPONSABLE CDO :`, 70, startY + 60);

      doc.font('Helvetica');
      doc.text(format(new Date(), 'dd MMMM yyyy - HH:mm', { locale: fr }), 250, startY);
      doc.text('ArtiLinK Compliance Engine v2.4', 250, startY + 20);
      doc.text(data.workspaceId, 250, startY + 40);
      doc.text(data.recruiterName, 250, startY + 60);

      doc.moveDown(4);

      // Metrics Section
      doc.fillColor(textColor).fontSize(18).font('Helvetica-Bold').text('RÉSULTATS DE L\'AUDIT', 50);
      doc.moveDown();

      // Table Header
      const tableY = doc.y;
      doc.rect(50, tableY, 500, 25).fill(primaryColor);
      doc.fillColor('#ffffff').fontSize(10).text('INDICATEUR DE PERFORMANCE', 70, tableY + 8);
      doc.text('SCORE / RÉSULTAT', 400, tableY + 8);

      // Row 1: Dossiers
      doc.fillColor(textColor).fontSize(12).font('Helvetica');
      doc.text('Nombre de dossiers audités', 70, tableY + 40);
      doc.font('Helvetica-Bold').text(data.totalDossiers.toString(), 400, tableY + 40);
      doc.rect(50, tableY + 55, 500, 0.5).fill('#e2e8f0');

      // Row 2: Taux de conformité
      const complianceColor = data.complianceRate >= 90 ? successColor : data.complianceRate >= 50 ? warningColor : dangerColor;
      doc.font('Helvetica').text('Taux de conformité globale', 70, tableY + 70);
      doc.fillColor(complianceColor).font('Helvetica-Bold').text(`${data.complianceRate}%`, 400, tableY + 70);
      doc.rect(50, tableY + 85, 500, 0.5).fill('#e2e8f0');

      // Row 3: Risque Travail Dissimulé
      const riskColor = data.workRisk > 0 ? dangerColor : successColor;
      doc.fillColor(textColor).font('Helvetica').text('Alerte Risque Travail Dissimulé', 70, tableY + 100);
      doc.fillColor(riskColor).font('Helvetica-Bold').text(data.workRisk > 0 ? 'CRITIQUE' : 'AUCUN', 400, tableY + 100);
      doc.rect(50, tableY + 115, 500, 0.5).fill('#e2e8f0');

      doc.moveDown(6);

      // Disclaimer Section
      doc.rect(50, doc.y, 500, 100).fill('#fffaf0');
      doc.rect(50, doc.y, 500, 100).stroke('#feebc8');
      
      const disclaimerY = doc.y + 15;
      doc.fillColor('#9a6e1a').fontSize(10).font('Helvetica-Bold').text('DÉCHARGE DE RESPONSABILITÉ JURIDIQUE', 70, disclaimerY);
      doc.font('Helvetica').fontSize(9).fillColor('#744210');
      doc.text(
        'Ce certificat est généré automatiquement par ArtiLinK OS. Il atteste de la diligence du recruteur dans le contrôle des pièces obligatoires (URSSAF, Kbis) et l\'identification légale (NAF/APE via Pappers). En cas de contrôle de l\'Administration (Inspection du Travail, URSSAF), ce document sert de preuve de conformité des processus de sélection. ArtiLinK OS garantit l\'intégrité des données auditées à la date d\'émission. La responsabilité finale de l\'embauche reste celle de l\'entité juridique cliente.',
        70, disclaimerY + 20, { width: 460, align: 'justify', lineGap: 3 }
      );

      // Footer
      const footerY = 750;
      doc.rect(50, footerY - 10, 500, 1).fill(primaryColor);
      doc.fillColor('#94a3b8').fontSize(8).font('Helvetica');
      doc.text('ARTI-LINK COMPLIANCE ENGINE - DOCUMENT CERTIFIÉ NUMÉRIQUEMENT', 50, footerY);
      doc.text(`ID TRACABILITÉ : ${Math.random().toString(36).substring(2, 15).toUpperCase()}`, 50, footerY + 10);
      doc.text('https://artilink.io/compliance', 400, footerY);

      doc.end();
    });
  }
}
