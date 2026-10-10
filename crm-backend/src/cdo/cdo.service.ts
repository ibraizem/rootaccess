import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Cdo } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CdoService {
    constructor(
        private prisma: PrismaService,
        private notificationsService: NotificationsService
    ) { }

    async findAll(workspaceId?: string, processId?: string): Promise<Cdo[]> {
        const where: any = {};

        if (workspaceId && workspaceId !== 'all') {
            where.workspaceId = workspaceId;
        }

        // Filtrer par processId si spécifié
        if (processId) {
            where.processes = {
                some: { id: processId }
            };
        }

        const cdos = await this.prisma.cdo.findMany({
            where,
            include: {
                _count: {
                    select: { leads: true, processes: true },
                },
                processes: processId ? {
                    where: { id: processId }
                } : true
            },
        });

        // Jointure manuelle pour éviter de modifier le schéma Prisma (contrainte terminal interdiction)
        const workspaceIds = Array.from(new Set(cdos.map(c => c.workspaceId)));
        const workspaces = await this.prisma.workspace.findMany({
            where: { id: { in: workspaceIds } }
        });

        return cdos.map(cdo => ({
            ...cdo,
            workspace: workspaces.find(w => w.id === cdo.workspaceId)
        })) as any;
    }

    async findOne(id: string): Promise<Cdo | null> {
        return this.prisma.cdo.findUnique({
            where: { id },
            include: {
                processes: {
                    include: {
                        checklistTemplates: {
                            include: { items: true }
                        }
                    },
                },
                orders: true,
                campaigns: true,
            },
        });
    }

    async create(data: {
        name: string;
        workspaceId: string;
        logo?: string;
        processes?: {
            name: string;
            unitPriceHT: number;
            customStatuses?: string[];
            triggerStatus?: string;
            step2TriggerStatus?: string;
            stage1Statuses?: string[];
            stage2Statuses?: string[];
            productionSteps?: any[];
            stage1Name?: string;
            stage2Name?: string;
            checklist: { label: string; required: boolean; code: string; requiresSignature?: boolean; documentTemplatePath?: string }[];
            type?: string;
        }[]
    }): Promise<Cdo> {
        const { processes, ...cdoData } = data;

        return this.prisma.$transaction(async (tx) => {
            const cdo = await tx.cdo.create({
                data: cdoData,
            });

            if (processes && processes.length > 0) {
                for (const process of processes) {
                    await tx.process.create({
                        data: {
                            workspaceId: cdoData.workspaceId,
                            cdoId: cdo.id,
                            name: process.name,
                            code: process.name.toUpperCase().replace(/\s+/g, '_') + '_' + Math.floor(1000 + Math.random() * 9000),
                            unitPriceHT: process.unitPriceHT,
                            customStatuses: process.customStatuses || [],
                            triggerStatus: process.triggerStatus || null,
                            step2TriggerStatus: process.step2TriggerStatus || null,
                            stage1Name: process.stage1Name || null,
                            stage2Name: process.stage2Name || null,
                            stage1Statuses: process.stage1Statuses || [],
                            stage2Statuses: process.stage2Statuses || [],
                            productionSteps: process.productionSteps || [],
                            type: (process.type as any) || 'RECRUITMENT',
                            slaTargetMin: 0,
                            checklistTemplates: {
                                create: {
                                    name: 'Default Checklist',
                                    version: '1.0',
                                    cdoId: cdo.id,
                                    items: {
                                        create: process.checklist.map(item => ({
                                            code: item.code,
                                            label: item.label,
                                            required: item.required,
                                            requiresSignature: item.requiresSignature || false,
                                            documentTemplatePath: item.documentTemplatePath || null
                                        }))
                                    }
                                }
                            }
                        }
                    });
                }
            }

            return tx.cdo.findUniqueOrThrow({
                where: { id: cdo.id },
                include: { processes: true }
            });
        });
    }

    async update(id: string, data: {
        name?: string;
        logo?: string;
        process?: {
            id?: string;
            name: string;
            unitPriceHT: number;
            customStatuses?: string[];
            triggerStatus?: string;
            step2TriggerStatus?: string;
            stage1Statuses?: string[];
            stage2Statuses?: string[];
            productionSteps?: any[];
            stage1Name?: string;
            stage2Name?: string;
            checklist: { id?: string; label: string; required: boolean; code: string; requiresSignature?: boolean; documentTemplatePath?: string }[];
            type?: string;
        }
    }): Promise<Cdo> {
        const { process, ...cdoData } = data;

        return this.prisma.$transaction(async (tx) => {
            const cdo = await tx.cdo.update({
                where: { id },
                data: cdoData,
            });

            if (process) {
                if (process.id) {
                    // Update existing process
                    await tx.process.update({
                        where: { id: process.id },
                        data: {
                            name: process.name,
                            unitPriceHT: process.unitPriceHT,
                            customStatuses: process.customStatuses || [],
                            triggerStatus: process.triggerStatus || null,
                            step2TriggerStatus: process.step2TriggerStatus,
                            stage1Name: process.stage1Name,
                            stage2Name: process.stage2Name,
                            stage1Statuses: process.stage1Statuses,
                            stage2Statuses: process.stage2Statuses,
                            productionSteps: process.productionSteps,
                            type: process.type as any,
                        },
                    });

                    const template = await tx.checklistTemplate.findFirst({
                        where: { processId: process.id },
                    });

                    if (template) {
                        // Delete old items and create new ones to sync
                        await tx.checklistItem.deleteMany({ where: { checklistTemplateId: template.id } });
                        await tx.checklistItem.createMany({
                            data: process.checklist.map(item => ({
                                checklistTemplateId: template.id,
                                code: item.code,
                                label: item.label,
                                required: item.required,
                                requiresSignature: item.requiresSignature || false,
                                documentTemplatePath: item.documentTemplatePath || null
                            }))
                        });
                    }
                } else {
                    // Check if a process exists for this CDO to avoid duplicates
                    const existingProcess = await tx.process.findFirst({
                        where: { cdoId: cdo.id }
                    });

                    if (existingProcess) {
                        // Update the existing one found
                        await tx.process.update({
                            where: { id: existingProcess.id },
                            data: {
                                name: process.name,
                                unitPriceHT: process.unitPriceHT,
                                customStatuses: process.customStatuses || [],
                                triggerStatus: process.triggerStatus || null,
                                step2TriggerStatus: process.step2TriggerStatus || null,
                                stage1Statuses: process.stage1Statuses || [],
                                stage2Statuses: process.stage2Statuses || [],
                                type: process.type as any,
                            },
                        });

                        // Sync checklist for existing found process
                        let template = await tx.checklistTemplate.findFirst({
                            where: { processId: existingProcess.id }
                        });

                        if (!template) {
                            template = await tx.checklistTemplate.create({
                                data: {
                                    name: 'Default Checklist',
                                    version: '1.0',
                                    cdoId: cdo.id,
                                    processId: existingProcess.id
                                }
                            });
                        }

                        // Sync items
                        await tx.checklistItem.deleteMany({ where: { checklistTemplateId: template.id } });
                        await tx.checklistItem.createMany({
                            data: process.checklist.map(item => ({
                                checklistTemplateId: template.id,
                                code: item.code,
                                label: item.label,
                                required: item.required,
                                requiresSignature: item.requiresSignature || false,
                                documentTemplatePath: item.documentTemplatePath || null
                            }))
                        });

                    } else {
                        // Create new process only if none existed
                        await tx.process.create({
                            data: {
                                workspaceId: cdo.workspaceId,
                                cdoId: cdo.id,
                                name: process.name,
                                code: process.name.toUpperCase().replace(/\s+/g, '_') + '_' + Math.floor(1000 + Math.random() * 9000),
                                unitPriceHT: process.unitPriceHT,
                                customStatuses: process.customStatuses || [],
                                triggerStatus: process.triggerStatus || null,
                                step2TriggerStatus: process.step2TriggerStatus || null,
                                stage1Statuses: process.stage1Statuses || [],
                                stage2Statuses: process.stage2Statuses || [],
                                type: (process.type as any) || 'RECRUITMENT',
                                slaTargetMin: 0,
                                checklistTemplates: {
                                    create: {
                                        name: 'Default Checklist',
                                        version: '1.0',
                                        cdoId: cdo.id,
                                        items: {
                                            create: process.checklist.map(item => ({
                                                code: item.code,
                                                label: item.label,
                                                required: item.required,
                                                requiresSignature: item.requiresSignature || false,
                                                documentTemplatePath: item.documentTemplatePath || null
                                            }))
                                        }
                                    }
                                }
                            }
                        });
                    }
                }
            }

            return cdo;
        });
    }

    async delete(id: string, userId?: string): Promise<void> {
        // Récupérer les infos du CDO avant suppression pour la notification
        const cdo = await this.prisma.cdo.findUnique({
            where: { id },
            select: { name: true, workspaceId: true }
        });

        if (!cdo) return;

        await this.prisma.$transaction(async (tx) => {
            // 1. Get all related entity IDs first to avoid issues with cascading deletes
            const campaigns = await tx.campaign.findMany({
                where: { cdoId: id },
                select: { id: true }
            });
            const campaignIds = campaigns.map(c => c.id);

            // Get leads directly linked to CDO
            const cdoLeads = await tx.lead.findMany({
                where: { cdoId: id },
                select: { id: true }
            });

            // Get leads linked via campaigns
            const campaignLeads = await tx.campaignLead.findMany({
                where: { campaignId: { in: campaignIds } },
                select: { leadId: true }
            });

            // Combine all unique lead IDs to delete
            const allLeadIds = new Set([
                ...cdoLeads.map(l => l.id),
                ...campaignLeads.map(cl => cl.leadId)
            ]);
            const leadIds = Array.from(allLeadIds);

            const processes = await tx.process.findMany({
                where: { cdoId: id },
                select: { id: true }
            });
            const processIds = processes.map(p => p.id);

            const orders = await tx.order.findMany({
                where: { cdoId: id },
                select: { id: true }
            });
            const orderIds = orders.map(o => o.id);

            // 2. Delete SLARecords for tasks related to this CDO's entities
            await tx.sLARecord.deleteMany({
                where: {
                    task: {
                        OR: [
                            { leadId: { in: leadIds } },
                            { campaignId: { in: campaignIds } },
                            { processId: { in: processIds } }
                        ]
                    }
                }
            });

            // 3. Delete TaskChecklistItems for tasks related to this CDO's entities
            await tx.taskChecklistItem.deleteMany({
                where: {
                    task: {
                        OR: [
                            { leadId: { in: leadIds } },
                            { campaignId: { in: campaignIds } },
                            { processId: { in: processIds } }
                        ]
                    }
                }
            });

            // 4. Delete TaskEvents for tasks related to this CDO's entities
            await tx.taskEvent.deleteMany({
                where: {
                    task: {
                        OR: [
                            { leadId: { in: leadIds } },
                            { campaignId: { in: campaignIds } },
                            { processId: { in: processIds } }
                        ]
                    }
                }
            });

            // 5. Delete Tasks related to this CDO's leads, campaigns, and processes
            await tx.task.deleteMany({
                where: {
                    OR: [
                        { leadId: { in: leadIds } },
                        { campaignId: { in: campaignIds } },
                        { processId: { in: processIds } }
                    ]
                }
            });

            // 6. Delete EmailEvents for this CDO's leads and campaigns
            await tx.emailEvent.deleteMany({
                where: {
                    OR: [
                        { leadId: { in: leadIds } },
                        { campaignId: { in: campaignIds } }
                    ]
                }
            });

            // 7. Delete LeadActivities for this CDO's leads
            await tx.leadActivity.deleteMany({
                where: { leadId: { in: leadIds } }
            });

            // 8. Delete ResultUnit dependencies
            const resultUnits = await tx.resultUnit.findMany({
                where: { cdoId: id },
                select: { id: true }
            });
            const resultUnitIds = resultUnits.map(ru => ru.id);

            // Delete ResultUnitEvents
            await tx.resultUnitEvent.deleteMany({
                where: { resultUnitId: { in: resultUnitIds } }
            });

            // Delete ResultUnitChecklistItems
            await tx.resultUnitChecklistItem.deleteMany({
                where: { resultUnitId: { in: resultUnitIds } }
            });

            // Delete DomainEvents (New Requirement)
            await tx.domainEvent.deleteMany({
                where: {
                    aggregateId: { in: resultUnitIds },
                    aggregateType: 'ResultUnit'
                }
            });



            // 9. Delete ResultUnits
            await tx.resultUnit.deleteMany({ where: { cdoId: id } });

            // 10. Delete CampaignLead associations
            await tx.campaignLead.deleteMany({
                where: { campaignId: { in: campaignIds } }
            });

            // 11. Delete Campaigns
            await tx.campaign.deleteMany({ where: { cdoId: id } });

            // 12. Delete Leads (using the comprehensive list collected at the start)
            if (leadIds.length > 0) {
                await tx.lead.deleteMany({ where: { id: { in: leadIds } } });
            }

            // 13. Delete Orders
            await tx.order.deleteMany({ where: { cdoId: id } });

            // 14. Delete ChecklistItems for this CDO's processes
            await tx.checklistItem.deleteMany({
                where: {
                    template: {
                        processId: { in: processIds }
                    }
                }
            });

            // 15. Delete ChecklistTemplates for this CDO's processes
            await tx.checklistTemplate.deleteMany({
                where: { processId: { in: processIds } }
            });

            // 16. Delete Processes
            await tx.process.deleteMany({ where: { cdoId: id } });

            // 17. Finally delete CDO
            await tx.cdo.delete({ where: { id } });

            // 18. Notifier l'utilisateur (ou les admins du workspace)
            if (userId) {
                await this.notificationsService.create({
                    userId,
                    title: 'Suppression réussie',
                    message: `Le processus/dossier "${cdo.name}" a été supprimé avec succès.`,
                    type: 'success'
                });
            }
        });
    }
}