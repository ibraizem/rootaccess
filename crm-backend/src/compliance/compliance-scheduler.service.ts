import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class ComplianceSchedulerService {
    private readonly logger = new Logger(ComplianceSchedulerService.name);

    constructor(
        private prisma: PrismaService,
        private mailService: MailService
    ) {}

    // Exécution tous les jours à 03:00 AM
    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async checkExpiringDocuments() {
        this.logger.log("Démarrage de l'analyse quotidienne des dates d'expiration des documents de conformité...");

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Délais de relance en jours
        const alertDays = [30, 15, 1];

        for (const days of alertDays) {
            const targetDate = new Date(today);
            targetDate.setDate(today.getDate() + days);
            
            // Plage de la journée cible
            const startOfDay = new Date(targetDate);
            const endOfDay = new Date(targetDate);
            endOfDay.setHours(23, 59, 59, 999);

            // Chercher les éléments de checklist ayant une date 'validUntil' expirant à J-X
            const expiringItems = await this.prisma.resultUnitChecklistItem.findMany({
                where: {
                    validUntil: {
                        gte: startOfDay,
                        lte: endOfDay
                    },
                    documentPath: { not: null }
                },
                include: {
                    resultUnit: {
                        include: {
                            lead: true, // Pour récupérer l'email du partenaire
                            cdo: true
                        }
                    }
                }
            });

            if (expiringItems.length > 0) {
                this.logger.log(`Trouvé ${expiringItems.length} documents expirant dans ${days} jours.`);
                
                for (const item of expiringItems) {
                    const email = item.resultUnit?.lead?.email;
                    if (email) {
                        try {
                            const message = `
                                Bonjour,<br/><br/>
                                Votre document <strong>${item.label}</strong> pour l'agrément <strong>${item.resultUnit.cdo.name}</strong> expire dans <strong>${days} jours</strong> (le ${item.validUntil.toLocaleDateString('fr-FR')}).<br/><br/>
                                Merci de vous connecter sur votre espace Partenaire ArtiLinK pour mettre à jour cette pièce afin d'éviter toute suspension d'activité.
                            `;
                            await this.mailService.sendNotification(
                                email,
                                `Alerte Expiration : ${item.label}`,
                                message,
                                'Mettre à jour mon dossier',
                                'http://localhost:3000/#/signin' // Assuming frontend URL is 3000 or similar
                            );
                            this.logger.debug(`Relance envoyée à ${email} pour l'item ${item.label} (J-${days})`);
                        } catch (err: any) {
                            this.logger.error(`Échec de l'envoi de relance à ${email} pour l'item ${item.id}`, err.stack);
                        }
                    }
                }
            }
        }
        
        // Gérer le J+1 (Documents expirés)
        const expiredDate = new Date(today);
        expiredDate.setDate(today.getDate() - 1);
        const startOfExpiredDay = new Date(expiredDate);
        const endOfExpiredDay = new Date(expiredDate);
        endOfExpiredDay.setHours(23, 59, 59, 999);
        
        const justExpiredItems = await this.prisma.resultUnitChecklistItem.findMany({
            where: {
                validUntil: {
                    gte: startOfExpiredDay,
                    lte: endOfExpiredDay
                },
                isValid: true // On cherche ceux qui étaient valides
            },
            include: {
                resultUnit: {
                    include: { lead: true, cdo: true }
                }
            }
        });
        
        if (justExpiredItems.length > 0) {
            for (const item of justExpiredItems) {
                // Invalider le document automatiquement
                await this.prisma.resultUnitChecklistItem.update({
                    where: { id: item.id },
                    data: { isValid: false, verificationStatus: 'REJECTED' }
                });
                
                const email = item.resultUnit?.lead?.email;
                if (email) {
                    await this.mailService.sendNotification(
                        email,
                        `Alerte Critique : ${item.label} a expiré`,
                        `Votre document <strong>${item.label}</strong> est désormais expiré. Son statut a été basculé en "Non valide". Veuillez régulariser votre situation immédiatement pour continuer vos missions.`
                    );
                }
                this.logger.warn(`Document expiré invalidé pour le lead ${item.resultUnit?.lead?.id} (${item.label})`);
            }
        }

        this.logger.log("Analyse des dates d'expiration terminée.");
    }
}
