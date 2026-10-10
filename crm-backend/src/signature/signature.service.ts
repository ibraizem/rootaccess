import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SignDocumentDto, ConfigureProviderDto, UpdateProviderDto } from './signature.dto';
import { createReadStream, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'express';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { MagikaService } from '../lib/magika.service';
import * as fs from 'node:fs';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class SignatureService {
    private readonly logger = new Logger(SignatureService.name);

    constructor(
        private prisma: PrismaService,
        private magika: MagikaService,
        private httpService: HttpService,
        private configService: ConfigService,
    ) { }

    /**
     * Récupère les documents signables pour un partenaire
     */
    async getSignableDocuments(email: string) {
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                resultUnits: {
                    where: { status: { in: ['DRAFT', 'IN_PROGRESS'] } },
                    include: {
                        checklistItems: {
                            where: { requiresSignature: true }
                        }
                    },
                    orderBy: { createdAt: 'desc' },
                    take: 1
                }
            }
        });

        if (!lead || !lead.resultUnits[0]) {
            return [];
        }

        return lead.resultUnits[0].checklistItems.map(item => ({
            id: item.id,
            code: item.code,
            label: item.label,
            required: item.required,
            isSigned: !!item.signedAt,
            signedAt: item.signedAt,
            signedByName: item.signedByName
        }));
    }

    /**
     * Récupère les documents déjà signés pour un partenaire
     */
    async getSignedDocuments(email: string) {
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                resultUnits: {
                    include: {
                        checklistItems: {
                            where: {
                                requiresSignature: true,
                                signedAt: { not: null }
                            }
                        }
                    }
                }
            }
        });

        if (!lead) {
            return [];
        }

        const signedDocs: any[] = [];
        for (const ru of lead.resultUnits) {
            for (const item of ru.checklistItems) {
                signedDocs.push({
                    id: item.id,
                    code: item.code,
                    label: item.label,
                    signedAt: item.signedAt,
                    signedByName: item.signedByName,
                    signatureProvider: item.signatureProvider || 'internal'
                });
            }
        }

        return signedDocs;
    }

    /**
     * Signe un document avec la signature interne (canvas)
     */
    async signDocument(itemId: string, dto: SignDocumentDto, userEmail: string) {
        // Vérifier que l'item appartient bien au partenaire
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            include: {
                resultUnit: {
                    include: {
                        lead: true
                    }
                }
            }
        });

        if (!item) {
            throw new NotFoundException('Document non trouvé');
        }

        if (item.resultUnit.lead.email !== userEmail) {
            throw new BadRequestException('Vous n\'êtes pas autorisé à signer ce document');
        }

        if (!item.requiresSignature) {
            throw new BadRequestException('Ce document ne nécessite pas de signature');
        }

        if (item.signedAt) {
            throw new BadRequestException('Ce document a déjà été signé');
        }

        if (item.signatureProvider && item.signatureProvider !== 'internal') {
            throw new BadRequestException(`Ce document doit être signé via ${item.signatureProvider}`);
        }

        // --- Logic PDF Embedding ---
        let signedDocumentPath = null;
        try {
            const templatePath = (item as any).documentTemplatePath;
            if (templatePath) {
                const fullTemplatePath = join(process.cwd(), templatePath);

                if (existsSync(fullTemplatePath)) {
                    // 1. Load the PDF
                    const existingPdfBytes = await fs.promises.readFile(fullTemplatePath);

                    // Magika Validation (Mandatory for templates)
                    const prediction = await this.magika.identify(existingPdfBytes);
                    if (prediction.label !== 'pdf') {
                        console.error(`[SignatureService] Invalid template type detected: ${prediction.label}`);
                        throw new BadRequestException(`Le template de document est invalide (Type détecté: ${prediction.label}). Seuls les fichiers PDF sont autorisés.`);
                    }

                    const pdfDoc = await PDFDocument.load(existingPdfBytes);

                    // 2. Embed the PNG signature
                    // Remove header part "data:image/png;base64," if present
                    const signatureBase64 = dto.signatureData.replace(/^data:image\/[a-z]+;base64,/, "");
                    const signatureImage = await pdfDoc.embedPng(signatureBase64);

                    // 3. Draw image on the last page
                    const pages = pdfDoc.getPages();
                    const lastPage = pages[pages.length - 1];
                    const { width, height } = lastPage.getSize();

                    // Scale down the image if necessary
                    const sigDims = signatureImage.scale(0.5);

                    // Place at bottom center-ish (heuristic)
                    lastPage.drawImage(signatureImage, {
                        x: width / 2 - (sigDims.width / 2),
                        y: 50, // 50 units from bottom
                        width: sigDims.width,
                        height: sigDims.height,
                    });

                    // Add date and time below the signature
                    const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
                    const now = new Date();
                    const dateStr = `Signé par ${dto.signerName} le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`;
                    
                    lastPage.drawText(dateStr, {
                        x: width / 2 - (sigDims.width / 2),
                        y: 35, // 15 units below the signature base (50 - 15 = 35)
                        size: 8,
                        font: helveticaFont,
                        color: rgb(0.3, 0.3, 0.3),
                    });

                    // 4. Save the new PDF
                    const pdfBytes = await pdfDoc.save();

                    // Define output path
                    const uploadDir = join(process.cwd(), 'uploads', 'partner_docs');
                    if (!existsSync(uploadDir)) {
                        mkdirSync(uploadDir, { recursive: true });
                    }

                    const filename = `signed_${item.code}_${itemId}_${Date.now()}.pdf`;
                    const relativePath = join('uploads', 'partner_docs', filename);
                    const absolutePath = join(uploadDir, filename);

                    writeFileSync(absolutePath, pdfBytes);
                    signedDocumentPath = relativePath;

                    // --- Génération de la Preuve eIDAS (Audit Trail) avec PDFKit ---
                    try {
                        const crypto = require('crypto');
                        const hash = crypto.createHash('sha256').update(pdfBytes).digest('hex');

                        const proofFilename = `eidas_proof_${item.code}_${itemId}_${Date.now()}.pdf`;
                        const relativeProofPath = join('uploads', 'partner_docs', proofFilename);
                        const absoluteProofPath = join(uploadDir, proofFilename);

                        const PDFDocumentProof = require('pdfkit');
                        const proofDoc = new PDFDocumentProof({ margin: 50 });
                        proofDoc.pipe(fs.createWriteStream(absoluteProofPath));

                        // Header
                        proofDoc.fontSize(20).text('Certificat de Traçabilité eIDAS', { align: 'center' });
                        proofDoc.moveDown();
                        proofDoc.fontSize(12).fillColor('gray').text(`Généré par DevLink le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`, { align: 'center' });
                        proofDoc.moveDown(2);

                        // Informations du Signataire
                        proofDoc.fillColor('black').fontSize(14).text('Informations du Signataire', { underline: true });
                        proofDoc.moveDown(0.5);
                        proofDoc.fontSize(11).text(`Nom : ${dto.signerName}`);
                        proofDoc.text(`Email : ${userEmail}`);
                        proofDoc.text(`Adresse IP : ${dto.signerIp || 'Inconnue'}`);
                        proofDoc.text(`Date de signature : ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`);
                        proofDoc.moveDown(2);

                        // Informations du Document
                        proofDoc.fontSize(14).text('Informations du Document Original', { underline: true });
                        proofDoc.moveDown(0.5);
                        proofDoc.fontSize(11).text(`Nom du document : ${item.label}`);
                        proofDoc.text(`Identifiant interne : ${itemId}`);
                        proofDoc.moveDown();
                        
                        // Empreinte Numérique SHA-256
                        proofDoc.fontSize(12).text('Empreinte cryptographique (SHA-256) :', { continued: false });
                        proofDoc.moveDown(0.5);
                        proofDoc.font('Courier').fontSize(10).text(hash, { width: 400 });
                        proofDoc.font('Helvetica');

                        proofDoc.end();

                        // Attacher le chemin de la preuve eIDAS dans une variable temporaire pour l'update
                        (item as any).eidasProofPath = relativeProofPath;

                    } catch (eidasErr) {
                        this.logger.error("Erreur lors de la génération de la preuve eIDAS", eidasErr);
                    }
                }
            }
        } catch (error) {
            console.error('Erreur lors de la génération du PDF signé:', error);
        }

        // Enregistrer la signature
        return this.prisma.resultUnitChecklistItem.update({
            where: { id: itemId },
            data: {
                signatureData: dto.signatureData,
                signedAt: new Date(),
                signedByName: dto.signerName,
                signedByIp: dto.signerIp || null,
                signatureProvider: null, // null = internal
                isValid: true, // Auto-validate signed documents
                documentPath: signedDocumentPath, // Save path to signed PDF
                documentName: signedDocumentPath ? `signed_${item.code}.pdf` : null, // Set document name for frontend visibility
                documentType: signedDocumentPath ? 'application/pdf' : null, // Set MIME type for frontend rendering
                externalSignatureId: (item as any).eidasProofPath || null // Utilisation du champ externalSignatureId pour stocker le lien vers l'Audit Trail JSON/PDF
            }
        });
    }

    /**
     * Récupère un document pour affichage avant signature
     */
    async getDocumentForSigning(itemId: string, userEmail: string) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            include: {
                resultUnit: {
                    include: {
                        lead: true,
                        cdo: true
                    }
                }
            }
        });

        if (!item) {
            throw new NotFoundException('Document non trouvé');
        }

        if (item.resultUnit.lead.email !== userEmail) {
            throw new BadRequestException('Accès non autorisé');
        }

        return {
            id: item.id,
            code: item.code,
            label: item.label,
            cdoName: item.resultUnit.cdo?.name,
            documentPath: item.documentPath,
            documentTemplatePath: (item as any).documentTemplatePath,
            isSigned: !!item.signedAt,
            signedAt: item.signedAt,
            signedByName: item.signedByName,
            signatureProvider: item.signatureProvider
        };
    }

    /**
     * Initie une procédure de signature externe
     */
    async initiateExternalSignature(itemId: string, userEmail: string) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            include: {
                resultUnit: {
                    include: {
                        lead: true
                    }
                }
            }
        });

        if (!item || !item.resultUnit) throw new NotFoundException('Document non trouvé');
        if (item.resultUnit.lead.email !== userEmail) throw new ForbiddenException('Non autorisé');
        if (item.signedAt) throw new BadRequestException('Déjà signé');
        if (!item.signatureProvider || item.signatureProvider === 'internal') {
            throw new BadRequestException('Ce document utilise la signature interne');
        }

        // Récupérer la config du provider pour ce workspace
        const providerConfig = await this.prisma.signatureProvider.findFirst({
            where: {
                workspaceId: item.resultUnit.lead.workspaceId,
                provider: item.signatureProvider,
                isActive: true
            }
        });

        if (!providerConfig) {
            throw new BadRequestException(`Fournisseur ${item.signatureProvider} non configuré pour votre espace.`);
        }

        if (item.signatureProvider === 'yousign') {
            return this.initiateYousign(item, providerConfig);
        } else if (item.signatureProvider === 'docusign') {
            return this.initiateDocusign(item, providerConfig);
        }

        throw new BadRequestException(`Provider ${item.signatureProvider} non supporté pour l'instant`);
    }

    private async initiateYousign(item: any, config: any) {
        this.logger.log(`Starting Yousign procedure for item ${item.id}`);

        try {
            const baseUrl = config.sandbox ? 'https://api-sandbox.yousign.app/v3' : 'https://api.yousign.app/v3';
            
            // 1. Créer la demande de signature
            const response = await firstValueFrom(
                this.httpService.post(`${baseUrl}/signature_requests`, {
                    name: `Signature document ${item.label}`,
                    delivery_modes: ['email'],
                    timezone: 'Europe/Paris'
                }, {
                    headers: {
                        Authorization: `Bearer ${config.apiKey}`,
                        'Content-Type': 'application/json'
                    }
                })
            );

            const signatureRequestId = response.data.id;

            // 2. Mettre à jour l'item avec l'ID externe
            await this.prisma.resultUnitChecklistItem.update({
                where: { id: item.id },
                data: {
                    externalSignatureId: signatureRequestId
                }
            });

            return {
                success: true,
                provider: 'yousign',
                externalId: signatureRequestId,
                message: 'Demande Yousign créée. En attente de signature.'
            };
        } catch (error) {
            this.logger.error('Erreur Yousign:', error.response?.data || error.message);
            throw new BadRequestException('Erreur lors de la communication avec Yousign');
        }
    }

    private async initiateDocusign(item: any, config: any) {
        this.logger.log(`Starting DocuSign procedure for item ${item.id}`);
        
        try {
            // Logique simplifiée pour DocuSign (nécessite accountId et tokens)
            // En prod : utiliser le SDK docusign-esign ou des appels REST directs
            const baseUrl = config.sandbox ? 'https://demo.docusign.net/restapi/v2.1' : 'https://www.docusign.net/restapi/v2.1';
            
            // Note: DocuSign nécessite un accountId. On suppose qu'il est dans config.apiSecret ou metadata
            const accountId = config.apiSecret; 

            const response = await firstValueFrom(
                this.httpService.post(`${baseUrl}/accounts/${accountId}/envelopes`, {
                    emailSubject: `Signature requise : ${item.label}`,
                    documents: [
                        {
                            documentBase64: '...', // À charger depuis disk
                            name: item.label,
                            fileExtension: 'pdf',
                            documentId: '1'
                        }
                    ],
                    recipients: {
                        signers: [
                            {
                                email: item.resultUnit.lead.email,
                                name: item.resultUnit.lead.contactName,
                                recipientId: '1',
                                routingOrder: '1'
                            }
                        ]
                    },
                    status: 'sent'
                }, {
                    headers: {
                        Authorization: `Bearer ${config.apiKey}`,
                        'Content-Type': 'application/json'
                    }
                })
            );

            await this.prisma.resultUnitChecklistItem.update({
                where: { id: item.id },
                data: { externalSignatureId: response.data.envelopeId }
            });

            return {
                success: true,
                provider: 'docusign',
                externalId: response.data.envelopeId,
                message: 'Enveloppe DocuSign envoyée.'
            };
        } catch (error) {
            this.logger.error('Erreur DocuSign:', error.response?.data || error.message);
            throw new BadRequestException('Erreur lors de la communication avec DocuSign');
        }
    }

    /**
     * Stream le document PDF pour la visualisation
     */
    async viewDocument(itemId: string, email: string, res: Response) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            include: {
                resultUnit: {
                    include: {
                        lead: true
                    }
                }
            }
        });

        if (!item || item.resultUnit.lead.email !== email) {
            throw new ForbiddenException('Document non accessible.');
        }

        const filePath = item.documentPath || (item as any).documentTemplatePath;

        if (!filePath) {
            throw new NotFoundException('Document introuvable.');
        }

        const fullPath = join(process.cwd(), filePath);

        if (!existsSync(fullPath)) {
            // Fallback logic for template
            if (filePath === item.documentPath && (item as any).documentTemplatePath) {
                const templateFullPath = join(process.cwd(), (item as any).documentTemplatePath);
                if (existsSync(templateFullPath)) {
                    const stream = createReadStream(templateFullPath);
                    res.setHeader('Content-Type', 'application/pdf');
                    res.setHeader('Content-Disposition', `inline; filename="${item.code}_template.pdf"`);
                    stream.pipe(res);
                    return;
                }
            }

            throw new NotFoundException('Fichier PDF introuvable sur le serveur.');
        }

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${item.code}.pdf"`);

        const stream = createReadStream(fullPath);
        stream.pipe(res);
    }

    /**
     * Stream la preuve d'audit eIDAS
     */
    async viewEidasProof(itemId: string, user: any, res: Response) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            include: {
                resultUnit: {
                    include: {
                        lead: true
                    }
                }
            }
        });

        if (!item) {
            throw new NotFoundException('Document introuvable.');
        }

        if (user.role === 'PARTNER' && item.resultUnit.lead.email !== user.email) {
             throw new ForbiddenException('Non autorisé.');
        } else if (user.role !== 'PARTNER' && item.resultUnit.lead.workspaceId !== user.workspaceId) {
             throw new ForbiddenException('Non autorisé dans cet espace.');
        }

        const proofPath = item.externalSignatureId;
        if (!proofPath || !proofPath.includes('eidas_proof')) {
            throw new NotFoundException('Aucune preuve eIDAS disponible pour ce document.');
        }

        const fullPath = join(process.cwd(), proofPath);
        if (!existsSync(fullPath)) {
            throw new NotFoundException('Fichier de preuve introuvable sur le serveur.');
        }

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="eIDAS_Audit_Trail_${item.code}.pdf"`);

        const stream = createReadStream(fullPath);
        stream.pipe(res);
    }

    // ============================================
    // GESTION DES FOURNISSEURS EXTERNES (Admin)
    // ============================================

    /**
     * Liste les fournisseurs de signature configurés
     */
    async getProviders(workspaceId: string) {
        return this.prisma.signatureProvider.findMany({
            where: { workspaceId },
            select: {
                id: true,
                provider: true,
                isActive: true,
                isDefault: true,
                sandbox: true,
                createdAt: true,
                updatedAt: true
            }
        });
    }

    /**
     * Configure un nouveau fournisseur de signature
     */
    async configureProvider(workspaceId: string, dto: ConfigureProviderDto) {
        const existing = await this.prisma.signatureProvider.findUnique({
            where: {
                workspaceId_provider: {
                    workspaceId,
                    provider: dto.provider
                }
            }
        });

        if (existing) {
            return this.prisma.signatureProvider.update({
                where: { id: existing.id },
                data: {
                    apiKey: dto.apiKey,
                    apiSecret: dto.apiSecret,
                    sandbox: dto.sandbox ?? true,
                    isDefault: dto.isDefault ?? false,
                    isActive: true
                }
            });
        }

        if (dto.isDefault) {
            await this.prisma.signatureProvider.updateMany({
                where: { workspaceId, isDefault: true },
                data: { isDefault: false }
            });
        }

        return this.prisma.signatureProvider.create({
            data: {
                workspaceId,
                provider: dto.provider,
                apiKey: dto.apiKey,
                apiSecret: dto.apiSecret,
                sandbox: dto.sandbox ?? true,
                isDefault: dto.isDefault ?? false
            }
        });
    }

    /**
     * Met à jour un fournisseur existant
     */
    async updateProvider(providerId: string, dto: UpdateProviderDto) {
        const provider = await this.prisma.signatureProvider.findUnique({
            where: { id: providerId }
        });

        if (!provider) {
            throw new NotFoundException('Fournisseur non trouvé');
        }

        if (dto.isDefault) {
            await this.prisma.signatureProvider.updateMany({
                where: { workspaceId: provider.workspaceId, isDefault: true },
                data: { isDefault: false }
            });
        }

        return this.prisma.signatureProvider.update({
            where: { id: providerId },
            data: dto
        });
    }

    /**
     * Supprime un fournisseur de signature
     */
    async deleteProvider(providerId: string) {
        return this.prisma.signatureProvider.delete({
            where: { id: providerId }
        });
    }

    /**
     * Obtient le fournisseur par défaut pour un workspace
     */
    async getDefaultProvider(workspaceId: string) {
        return this.prisma.signatureProvider.findFirst({
            where: { workspaceId, isDefault: true, isActive: true }
        });
    }
}
