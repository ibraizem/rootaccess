import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Process } from '@prisma/client';

@Injectable()
export class ProcessesService {
    constructor(private prisma: PrismaService) { }

    async create(data: {
        workspaceId: string;
        code: string;
        name: string;
        description?: string;
        slaTargetMin: number;
        customStatuses?: any;
        stage1Statuses?: any;
        stage2Statuses?: any;
        triggerStatus?: string;
        step2TriggerStatus?: string;
        type?: any;
    }): Promise<Process> {
        return this.prisma.process.create({
            data: {
                ...data,
                type: data.type || 'RECRUITMENT'
            },
        });
    }

    async findAll(workspaceId: string): Promise<Process[]> {
        const where: any = {};
        if (workspaceId && workspaceId !== 'all') {
            where.workspaceId = workspaceId;
        }
        return this.prisma.process.findMany({
            where,
            orderBy: { createdAt: 'desc' }
        });
    }

    async findOne(id: string, workspaceId?: string): Promise<Process | null> {
        const where: any = { id };
        if (workspaceId && workspaceId !== 'all') {
            where.workspaceId = workspaceId;
        }
        return this.prisma.process.findUnique({
            where,
        });
    }

    async update(id: string, data: Partial<{
        name: string;
        description: string;
        slaTargetMin: number;
        isActive: boolean;
        customStatuses: any;
        stage1Statuses: any;
        stage2Statuses: any;
        triggerStatus: string;
        step2TriggerStatus: string;
        type: any;
    }>): Promise<Process> {
        return this.prisma.process.update({
            where: { id },
            data,
        });
    }

    async remove(id: string): Promise<Process> {
        // 1. Récupérer toutes les campagnes liées à ce processus pour trouver les leads
        const process = await this.prisma.process.findUnique({
            where: { id },
            include: {
                campaigns: {
                    include: {
                        leads: {
                            select: { leadId: true }
                        }
                    }
                }
            }
        });

        // Collecter tous les IDs de leads impactés
        const leadIds = new Set<string>();
        if (process && process.campaigns) {
            process.campaigns.forEach(c => {
                c.leads.forEach(cl => leadIds.add(cl.leadId));
            });
        }

        // 2. Laisser Prisma supprimer le processus en cascade (supprime Campaign & CampaignLead)
        const deletedProcess = await this.prisma.process.delete({
            where: { id },
        });

        // 3. Nettoyer les leads devenus orphelins (qui n'ont plus aucune campagne d'attachée)
        if (leadIds.size > 0) {
            const orphanLeads = await this.prisma.lead.findMany({
                where: {
                    id: { in: Array.from(leadIds) },
                    campaigns: { none: {} } // Leads n'ayant aucune entrée dans CampaignLead
                },
                select: { id: true }
            });

            if (orphanLeads.length > 0) {
                const orphanIds = orphanLeads.map(l => l.id);
                console.log(`[ProcessesService] Deleting ${orphanIds.length} orphan leads after process deletion.`);
                await this.prisma.lead.deleteMany({
                    where: { id: { in: orphanIds } }
                });
            }
        }

        return deletedProcess;
    }
}
