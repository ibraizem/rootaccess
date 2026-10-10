import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, CommType, CommDirection } from '@prisma/client';

@Injectable()
export class CommunicationsService {
    private readonly logger = new Logger(CommunicationsService.name);

    constructor(
        private readonly prisma: PrismaService,
    ) { }

    async findAll(params: {
        skip?: number;
        take?: number;
        where?: Prisma.CommunicationWhereInput;
        orderBy?: Prisma.CommunicationOrderByWithRelationInput;
    }) {
        const { skip, take, where, orderBy } = params;
        return this.prisma.communication.findMany({
            skip,
            take,
            where,
            orderBy,
            include: {
                lead: { select: { id: true, contactName: true, company: true, email: true, phone: true } },
                user: { select: { id: true, name: true, email: true } },
                task: { select: { id: true, title: true } }
            }
        });
    }

    async count(where?: Prisma.CommunicationWhereInput) {
        return this.prisma.communication.count({ where });
    }

    async handleOnoffWebhook(payload: any) {
        this.logger.debug(`Received Onoff Webhook payload: ${JSON.stringify(payload)}`);

        const event = payload.event || '';
        const data = payload.data || payload;

        if (!data.from && !data.to) {
            this.logger.warn('Onoff Webhook missing from/to numbers');
            return { success: false, reason: 'Missing numbers' };
        }

        const type: CommType = (event.includes('sms') || event.includes('message')) ? CommType.SMS : CommType.CALL;
        const direction: CommDirection = (data.direction === 'outbound' || event.includes('outbound')) ? CommDirection.OUTBOUND : CommDirection.INBOUND;

        const contactNumber = direction === CommDirection.INBOUND ? data.from : data.to;

        let lead = null;
        if (contactNumber) {
            const searchNumber = contactNumber.replace(/\D/g, '');
            if (searchNumber.length > 5) {
                lead = await this.prisma.lead.findFirst({
                    where: {
                        phone: {
                            contains: searchNumber
                        }
                    }
                });
            }
        }

        const communication = await this.prisma.communication.create({
            data: {
                type,
                direction,
                status: data.status || 'COMPLETED',
                duration: data.duration ? parseInt(data.duration, 10) : null,
                content: data.text || data.transcription || null,
                metadata: payload,
                leadId: lead?.id || null,
                workspaceId: lead?.workspaceId || (payload.workspaceId as string) || 'unknown',
            }
        });

        if (lead) {
            await this.prisma.leadActivity.create({
                data: {
                    leadId: lead.id,
                    type: type === CommType.CALL ? 'CALL' : 'SMS',
                    title: `Onoff ${type} ${direction}`,
                    description: `Durée: ${communication.duration || 0}s. Statut: ${communication.status}`,
                    metadata: { communicationId: communication.id }
                }
            });
        }

        return { success: true, communicationId: communication.id, matchedLeadId: lead?.id };
    }

    async handleAircallWebhook(payload: any) {
        this.logger.debug(`Received Aircall Webhook payload: ${JSON.stringify(payload)}`);
        
        const event = payload.event;
        if (event !== 'call.ended') {
            return { success: true, processed: false, reason: 'Event ignored' };
        }

        const data = payload.data;
        const direction = data.direction === 'outbound' ? CommDirection.OUTBOUND : CommDirection.INBOUND;
        const contactNumber = data.raw_digits || '';

        let lead = null;
        if (contactNumber) {
            const searchNumber = contactNumber.replace(/\D/g, '');
            if (searchNumber.length > 5) {
                lead = await this.prisma.lead.findFirst({
                    where: { phone: { contains: searchNumber } }
                });
            }
        }

        const communication = await this.prisma.communication.create({
            data: {
                type: CommType.CALL,
                direction,
                status: data.status === 'answered' ? 'COMPLETED' : 'MISSED',
                duration: data.duration ? parseInt(data.duration, 10) : 0,
                content: data.recording || null,
                metadata: payload,
                leadId: lead?.id || null,
                workspaceId: lead?.workspaceId || 'system',
            }
        });

        if (lead) {
            await this.prisma.leadActivity.create({
                data: {
                    leadId: lead.id,
                    type: 'CALL',
                    title: `Aircall ${direction}`,
                    description: `Détails: ${communication.status}. Durée: ${communication.duration}s. ${data.recording ? 'Enregistrement disponible' : ''}`,
                    metadata: { communicationId: communication.id }
                }
            });
        }

        return { success: true, communicationId: communication.id, matchedLeadId: lead?.id };
    }

    async getTelephonyConfigs(workspaceId: string) {
        return this.prisma.telephonyProvider.findMany({
            where: { workspaceId },
        });
    }

    async upsertTelephonyConfig(workspaceId: string, data: { provider: string; apiKey?: string; apiSecret?: string; isActive?: boolean }) {
        return this.prisma.telephonyProvider.upsert({
            where: {
                workspaceId_provider: {
                    workspaceId,
                    provider: data.provider,
                },
            },
            create: {
                workspaceId,
                provider: data.provider,
                apiKey: data.apiKey,
                apiSecret: data.apiSecret,
                isActive: data.isActive ?? true,
            },
            update: {
                apiKey: data.apiKey,
                apiSecret: data.apiSecret,
                isActive: data.isActive,
            },
        });
    }

    async deleteTelephonyConfig(workspaceId: string, provider: string) {
        return this.prisma.telephonyProvider.delete({
            where: {
                workspaceId_provider: {
                    workspaceId,
                    provider,
                },
            },
        });
    }

    // ========== WhatsApp Config ==========

    async getWhatsAppConfig(workspaceId: string) {
        return this.prisma.whatsAppConfig.findUnique({
            where: { workspaceId },
        });
    }

    async upsertWhatsAppConfig(
        workspaceId: string,
        data: { accessToken: string; phoneNumberId: string; phoneNumber: string; isActive?: boolean },
    ) {
        return this.prisma.whatsAppConfig.upsert({
            where: { workspaceId },
            create: {
                workspaceId,
                accessToken: data.accessToken,
                phoneNumberId: data.phoneNumberId,
                phoneNumber: data.phoneNumber,
                isActive: data.isActive ?? true,
            },
            update: {
                accessToken: data.accessToken,
                phoneNumberId: data.phoneNumberId,
                phoneNumber: data.phoneNumber,
                isActive: data.isActive,
            },
        });
    }

    async deleteWhatsAppConfig(workspaceId: string) {
        return this.prisma.whatsAppConfig.delete({
            where: { workspaceId },
        });
    }
}
