import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TeamsWebhookService {
    private readonly logger = new Logger(TeamsWebhookService.name);

    constructor(private prisma: PrismaService) { }

    async sendAppointmentScheduled(data: {
        appointmentId: string;
        title: string;
        startTime: Date;
        leadName: string;
        leadEmail: string;
        agentName: string;
        workspaceId: string;
        frontendUrl: string;
    }): Promise<void> {
        const webhookUrl = await this.getWebhookUrl(data.workspaceId);
        if (!webhookUrl) return;

        const startFormatted = data.startTime.toLocaleString('fr-FR', {
            dateStyle: 'full',
            timeStyle: 'short',
            timeZone: 'Europe/Paris',
        });

        const card = {
            type: 'message',
            attachments: [
                {
                    contentType: 'application/vnd.microsoft.card.adaptive',
                    content: {
                        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                        type: 'AdaptiveCard',
                        version: '1.4',
                        body: [
                            {
                                type: 'TextBlock',
                                text: '📅 Nouveau rendez-vous planifié',
                                weight: 'Bolder',
                                size: 'Medium',
                                color: 'Accent',
                            },
                            {
                                type: 'FactSet',
                                facts: [
                                    { title: 'Titre', value: data.title },
                                    { title: 'Artisan', value: `${data.leadName} (${data.leadEmail})` },
                                    { title: 'Assigné à', value: data.agentName },
                                    { title: 'Date', value: startFormatted },
                                ],
                            },
                        ],
                        actions: [
                            {
                                type: 'Action.OpenUrl',
                                title: 'Voir le profil',
                                url: `${data.frontendUrl}/leads`,
                            },
                        ],
                    },
                },
            ],
        };

        await this.send(webhookUrl, card);
    }

    async sendResultUnitValidated(data: {
        resultUnitId: string;
        leadName: string;
        leadEmail: string;
        validatedByName: string;
        unitPriceHT: number;
        workspaceId: string;
        frontendUrl: string;
    }): Promise<void> {
        const webhookUrl = await this.getWebhookUrl(data.workspaceId);
        if (!webhookUrl) return;

        const priceFormatted = new Intl.NumberFormat('fr-FR', {
            style: 'currency',
            currency: 'EUR',
        }).format(data.unitPriceHT);

        const card = {
            type: 'message',
            attachments: [
                {
                    contentType: 'application/vnd.microsoft.card.adaptive',
                    content: {
                        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                        type: 'AdaptiveCard',
                        version: '1.4',
                        body: [
                            {
                                type: 'TextBlock',
                                text: '✅ Dossier validé — Passage en facturation',
                                weight: 'Bolder',
                                size: 'Medium',
                                color: 'Good',
                            },
                            {
                                type: 'FactSet',
                                facts: [
                                    { title: 'Artisan', value: `${data.leadName} (${data.leadEmail})` },
                                    { title: 'Validé par', value: data.validatedByName },
                                    { title: 'Montant HT', value: priceFormatted },
                                    { title: 'Statut', value: 'Facturable ✓' },
                                ],
                            },
                        ],
                        actions: [
                            {
                                type: 'Action.OpenUrl',
                                title: 'Voir le dossier',
                                url: `${data.frontendUrl}/dossiers`,
                            },
                        ],
                    },
                },
            ],
        };

        await this.send(webhookUrl, card);
    }

    async getConfig(workspaceId: string) {
        return this.prisma.teamsWebhookConfig.findUnique({
            where: { workspaceId },
            select: { webhookUrl: true, isActive: true },
        });
    }

    async upsertConfig(workspaceId: string, webhookUrl: string) {
        return this.prisma.teamsWebhookConfig.upsert({
            where: { workspaceId },
            create: { workspaceId, webhookUrl, isActive: true },
            update: { webhookUrl, isActive: true },
        });
    }

    async deleteConfig(workspaceId: string) {
        return this.prisma.teamsWebhookConfig.deleteMany({ where: { workspaceId } });
    }

    private async getWebhookUrl(workspaceId: string): Promise<string | null> {
        const config = await this.prisma.teamsWebhookConfig.findUnique({
            where: { workspaceId },
        });
        if (!config || !config.isActive) return null;
        return config.webhookUrl;
    }

    private async send(webhookUrl: string, payload: object): Promise<void> {
        try {
            const response = await fetch(webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!response.ok) {
                this.logger.warn(`Teams webhook responded with ${response.status}`);
            }
        } catch (error) {
            this.logger.error('Teams webhook send failed', error);
        }
    }
}
