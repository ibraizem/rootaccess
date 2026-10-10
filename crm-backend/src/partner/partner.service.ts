import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { OcrService } from '../ocr/ocr.service';
import { ArtisanDatabaseService } from '../artisan-database/artisan-database.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

@Injectable()
export class PartnerService {
    constructor(
        private prisma: PrismaService,
        private mailService: MailService,
        private ocrService: OcrService,
        private artisanDbService: ArtisanDatabaseService,
    ) { }

    async getPartnerDossier(email: string) {
        // 1. Find Lead by Email
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                cdo: true,
                resultUnits: {
                    where: { status: { in: ['DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED', 'VALIDATED'] } },
                    include: {
                        checklistItems: true
                    },
                    orderBy: { createdAt: 'desc' },
                    take: 1
                }
            }
        });

        if (!lead) {
            throw new NotFoundException('Dossier introuvable pour cet email.');
        }

        // 2. Get Active Result Unit (if any)
        const activeUR = lead.resultUnits[0];

        // 3. Construct response
        const customFields = (lead.customFields as any) || {};
        return {
            isIdentityVerified: !!customFields.selfiePath,
            identityVerifiedAt: customFields.selfieTimestamp,
            urssafData: customFields.urssafData || null,
            lead: {
                id: lead.id,
                contactName: lead.contactName,
                company: lead.company,
                email: lead.email,
                phone: lead.phone,
                siret: lead.siret || (lead.customFields as any)?.siret || '',
                urssafSecurityCode: lead.urssafSecurityCode || '',
                address: lead.address || (lead.customFields as any)?.address || '',
                solvencyStatus: lead.solvencyStatus,
                complianceStatus: lead.complianceStatus
                // Add other editable fields
            },
            cdoName: lead.cdo?.name,
            checklist: activeUR ? activeUR.checklistItems.map(item => ({
                id: item.id,
                code: item.code,
                label: item.label,
                required: item.required,
                isValid: item.isValid,
                documentName: item.documentName,
                documentUploadedAt: item.documentUploadedAt,
                // Signature fields
                requiresSignature: item.requiresSignature,
                documentTemplatePath: item.documentTemplatePath,
                isSigned: !!item.signedAt,
                signedAt: item.signedAt,
                signedByName: item.signedByName
            })) : []
        };
    }

    async updatePartnerInfo(email: string, data: any) {
        const lead = await this.prisma.lead.findFirst({ where: { email } });
        if (!lead) throw new NotFoundException('Dossier introuvable.');

        // Update basic fields + customFields
        return this.prisma.lead.update({
            where: { id: lead.id },
            data: {
                contactName: data.contactName,
                company: data.company,
                phone: data.phone,
                siret: data.siret, // Enregistrement natif (nouveau champ prisma)
                urssafSecurityCode: data.urssafSecurityCode,
                address: data.address,
                // Merge custom fields securely
                customFields: {
                    ...(lead.customFields as any || {}),
                }
            }
        });
    }

    async verifyUrssafCode(email: string, code: string) {
        const lead = await this.prisma.lead.findFirst({ where: { email } });
        if (!lead) throw new NotFoundException('Dossier introuvable.');

        // TODO (Mémoire) : Intégrer la vraie API URSSAF une fois les clés récupérées.
        // Endpoint cible: developer.urssaf.fr (Oauth2 Client Credentials).
        // 1. Obtenir un token via POST /oauth2/token avec URSSAF_CLIENT_ID et SECRET
        // 2. Call GET avec le token Bearer et le 'code' en paramètre.
        
        // --- DEBUT DU MOCK ACTUEL (A REMPLACER) ---
        const mockData = {
            status: 'À JOUR',
            verifiedAt: new Date().toISOString(),
            validUntil: new Date(Date.now() + 6 * 30 * 24 * 60 * 60 * 1000).toISOString(),
            companyName: lead.company || 'Entreprise',
            siret: lead.siret || 'Non spécifié'
        };

        const customFields = (lead.customFields as any) || {};
        customFields.urssafData = mockData;

        await this.prisma.lead.update({
            where: { id: lead.id },
            data: {
                urssafSecurityCode: code,
                customFields
            }
        });

        return mockData;
    }

    async uploadDocument(email: string, itemCode: string, file: Express.Multer.File, req?: any) {
        // 1. Find the active UR for this partner
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                resultUnits: {
                    where: { status: { in: ['DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED'] } },
                    take: 1
                }
            }
        });

        if (!lead || !lead.resultUnits[0]) {
            throw new NotFoundException('Aucun dossier actif trouvé.');
        }

        const activeUR = lead.resultUnits[0];

        // 2. Find the checklist item
        const item = await this.prisma.resultUnitChecklistItem.findFirst({
            where: {
                resultUnitId: activeUR.id,
                code: itemCode
            }
        });

        if (!item) {
            throw new NotFoundException('Critère non trouvé.');
        }

        // 3. OCR Analysis s'il s'agit d'une assurance
        let ocrDate: Date = null;
        let ocrAlert = null;

        const labelUpper = item.label.toUpperCase();
        if (labelUpper.includes('ASSURANCE') || labelUpper.includes('RC PRO') || labelUpper.includes('DÉCENNALE') || labelUpper.includes('DECENNALE')) {
             try {
                 const ocrResult = await this.ocrService.analyzeDocument(file.path, file.mimetype, req);
                 
                 if (ocrResult && ocrResult.expiryDate) {
                     ocrDate = new Date(ocrResult.expiryDate);
                 }
                 
                 // Alerte sur la date
                 if (ocrDate && ocrDate < new Date()) {
                     ocrAlert = "Alerte OCR : Le document semble expiré.";
                 } else if (ocrResult && ocrResult.foundActivities && ocrResult.foundActivities.length === 0) {
                     ocrAlert = "Alerte OCR : L'activité attendue ne semble pas mentionnée sur cette attestation.";
                 }
                 
                 // Sauvegarder les résultats détaillés dans customFields du Lead
                 const cf = (lead.customFields as any) || {};
                 if (!cf.ocrAnalysis) cf.ocrAnalysis = {};
                 cf.ocrAnalysis[item.code] = ocrResult;
                 cf.ocrAnalysis[`${item.code}_alert`] = ocrAlert;
                 
                 await this.prisma.lead.update({
                     where: { id: lead.id },
                     data: { customFields: cf }
                 });

             } catch (ocrErr) {
                 console.error("Erreur OCR non bloquante :", ocrErr);
             }
        }

        // 4. Update the item with document info
        // Note: We DO NOT validate the item here. Validation is manual by Admin.
        // We just mark it as having a document and update validUntil with OCR date if found
        return this.prisma.resultUnitChecklistItem.update({
            where: { id: item.id },
            data: {
                documentPath: file.path,
                documentName: file.originalname,
                documentType: file.mimetype,
                documentUploadedAt: new Date(),
                validUntil: ocrDate || undefined
                // isValid stays false/unchanged until Admin validation
            }
        });
    }

    async uploadSelfie(email: string, file: Express.Multer.File) {
        const lead = await this.prisma.lead.findFirst({ where: { email } });
        if (!lead) throw new NotFoundException('Dossier introuvable.');

        const customFields = (lead.customFields as any) || {};
        customFields.selfiePath = file.path;
        customFields.selfieOriginalName = file.originalname;
        customFields.selfieMimeType = file.mimetype;
        customFields.selfieTimestamp = new Date().toISOString();

        await this.prisma.lead.update({
            where: { id: lead.id },
            data: { customFields }
        });

        return { success: true, timestamp: customFields.selfieTimestamp };
    }

    async viewSelfie(email: string) {
        const lead = await this.prisma.lead.findFirst({ where: { email } });
        if (!lead) throw new NotFoundException('Dossier introuvable.');

        const customFields = (lead.customFields as any) || {};
        if (!customFields.selfiePath) throw new NotFoundException('Aucun selfie trouvé.');

        return {
            path: customFields.selfiePath,
            type: customFields.selfieMimeType || 'image/jpeg',
            name: customFields.selfieOriginalName || 'selfie.jpeg'
        };
    }

    async viewSelfieByLeadId(leadId: string, user: any) {
        const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
        if (!lead) throw new NotFoundException('Dossier introuvable.');

        if (user.role !== 'SUPER_ADMIN' && lead.workspaceId !== user.workspaceId) {
            throw new ForbiddenException('Accès refusé au dossier de ce partenaire.');
        }

        const customFields = (lead.customFields as any) || {};
        if (!customFields.selfiePath) throw new NotFoundException('Aucun selfie trouvé.');

        return {
            path: customFields.selfiePath,
            type: customFields.selfieMimeType || 'image/jpeg',
            name: customFields.selfieOriginalName || 'selfie.jpeg',
            timestamp: customFields.selfieTimestamp
        };
    }

    async invitePartner(data: { leadId: string; email: string; name?: string }, operatorWorkspaceId: string) {
        // 0. Ensure the lead's email is linked to this partner so getPartnerDossier works
        const lead = await this.prisma.lead.findUnique({
            where: { id: data.leadId }
        });
        
        if (!lead) throw new NotFoundException('Lead introuvable');
        
        const targetWorkspaceId = lead.workspaceId || operatorWorkspaceId;

        // Mettre à jour l'email du lead si différent (crucial pour le matching de getPartnerDossier)
        if (lead.email !== data.email) {
             await this.prisma.lead.update({
                 where: { id: data.leadId },
                 data: { email: data.email }
             });
        }

        // 1. Check if user exists
        let user = await this.prisma.user.findUnique({
            where: { email: data.email },
            include: { accounts: { where: { providerId: 'credential' } } }
        });

        const tempPassword = crypto.randomBytes(6).toString("hex") + "Aa1!";
        const hashedPassword = await bcrypt.hash(tempPassword, 12);

        if (user) {
            // Ensure workspace association matches the lead's workspace
            if (user.workspaceId !== targetWorkspaceId && targetWorkspaceId) {
                await this.prisma.user.update({
                    where: { id: user.id },
                    data: { workspaceId: targetWorkspaceId }
                });
            }

            // If user exists but has no credential account (e.g. created via Prisma directly before)
            if (user.accounts.length === 0) {
                await this.prisma.account.create({
                    data: {
                        userId: user.id,
                        providerId: "credential",
                        accountId: data.email,
                        password: hashedPassword,
                    }
                });
                await this.mailService.sendInvitationEmail(data.email, tempPassword);
            }

            return { message: "Utilisateur déjà existant", userId: user.id, isNew: false };
        }

        // 2. Create Partner User with better-auth Account
        user = await this.prisma.user.create({
            data: {
                email: data.email,
                name: data.name || data.email.split('@')[0],
                role: 'PARTNER',
                workspaceId: targetWorkspaceId,
                accounts: {
                    create: {
                        providerId: "credential",
                        accountId: data.email,
                        password: hashedPassword,
                    },
                },
            },
            include: { accounts: true }
        });

        // 3. Send Invitation Email
        await this.mailService.sendInvitationEmail(data.email, tempPassword);

        // 4. Auto-add dans ArtisanDatabase
        await this.artisanDbService.createFromPartner({
            userId: user.id,
            company: lead.company,
            contactName: lead.contactName,
            email: data.email,
            phone: lead.phone,
            siret: lead.siret,
            address: lead.address,
            department: lead.department,
            metiers: lead.metiers,
        });

        console.log(`[PARTNER INVITE] Invitation sent to ${data.email} with temp password.`);

        return { message: "Invitation envoyée", userId: user.id, isNew: true };
    }

    async deleteDocument(email: string, itemCode: string) {
        // 1. Find the active UR for this partner
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                resultUnits: {
                    where: { status: { in: ['DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED'] } },
                    take: 1
                }
            }
        });

        if (!lead || !lead.resultUnits[0]) {
            throw new NotFoundException('Aucun dossier actif trouvé.');
        }

        const activeUR = lead.resultUnits[0];

        // 2. Find the checklist item
        const item = await this.prisma.resultUnitChecklistItem.findFirst({
            where: {
                resultUnitId: activeUR.id,
                code: itemCode
            }
        });

        if (!item) {
            throw new NotFoundException('Critère non trouvé.');
        }

        // 3. Check if there's a document or signature to delete
        if (!item.documentPath && !item.signedAt) {
            throw new NotFoundException('Aucun document ou signature à supprimer.');
        }

        // 4. Optionally delete the file from disk
        const fs = require('fs');
        if (item.documentPath && fs.existsSync(item.documentPath)) {
            try {
                fs.unlinkSync(item.documentPath);
            } catch (err) {
                console.error(`[PartnerService] Erreur lors de la suppression du fichier ${item.documentPath}:`, err);
            }
        }

        // 5. Clear document and signature fields
        return this.prisma.resultUnitChecklistItem.update({
            where: { id: item.id },
            data: {
                documentPath: null,
                documentName: null,
                documentType: null,
                documentUploadedAt: null,
                signatureData: null,
                signedAt: null,
                signedByName: null,
                signedByIp: null,
                signatureProvider: null,
                isValid: false // Reset validation
            }
        });
    }

    async viewDocument(email: string, itemCode: string) {
        // 1. Find the active UR for this partner
        const lead = await this.prisma.lead.findFirst({
            where: { email },
            include: {
                resultUnits: {
                    where: { status: { in: ['DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED', 'VALIDATED'] } },
                    take: 1
                }
            }
        });

        if (!lead || !lead.resultUnits[0]) {
            throw new NotFoundException('Aucun dossier actif trouvé.');
        }

        const activeUR = lead.resultUnits[0];

        // 2. Find the checklist item
        const item = await this.prisma.resultUnitChecklistItem.findFirst({
            where: {
                resultUnitId: activeUR.id,
                code: itemCode
            }
        });

        if (!item || !item.documentPath) {
            throw new NotFoundException('Document non trouvé.');
        }

        return {
            path: item.documentPath,
            type: item.documentType || 'application/pdf',
            name: item.documentName
        };
    }
}
