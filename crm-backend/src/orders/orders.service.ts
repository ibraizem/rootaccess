import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus, Prisma, ResultUnitStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class OrdersService {
    constructor(
        private prisma: PrismaService,
        private auditService: AuditService,
    ) { }

    async create(data: {
        name: string;
        cdoId: string;
        processId: string;
        targetUR: number;
        startDate: Date | string;
        endDate: Date | string;
        workspaceId: string;
        agentAssignments?: any;
    }) {
        const { cdoId, processId, ...rest } = data;
        const order = await this.prisma.order.create({
            data: {
                ...rest,
                startDate: new Date(data.startDate),
                endDate: new Date(data.endDate),
                status: OrderStatus.DRAFT,
                producedUR: 0,
                cdo: {
                    connect: { id: cdoId }
                },
                process: {
                    connect: { id: processId }
                }
            },
        });

        await this.auditService.log({
            userId: 'SYSTEM',
            action: 'ORDER_CREATED',
            targetId: order.id,
            targetType: 'Order',
            metadata: data
        });

        return order;
    }

    async findAll(workspaceId: string, userRole?: string) {
        const where: any = {};

        if (userRole !== 'SUPER_ADMIN') {
            where.workspaceId = workspaceId;
        } else if (workspaceId && workspaceId !== 'all') {
            where.workspaceId = workspaceId;
        }

        const orders = await this.prisma.order.findMany({
            where,
            include: {
                cdo: true,
                process: true,
                _count: {
                    select: {
                        resultUnits: {
                            where: { status: 'VALIDATED' }
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Map producedUR from count if we don't want to rely solely on the stored field
        return orders.map(o => ({
            ...o,
            producedUR: o._count.resultUnits // Dynamic count
        }));
    }

    async findOne(id: string, workspaceId?: string, userRole?: string) {
        const where: any = { id };

        // Vérifier l'accès par workspace sauf pour SuperAdmin
        if (userRole !== 'SUPER_ADMIN' && workspaceId && workspaceId !== 'all') {
            where.workspaceId = workspaceId;
        }

        const order = await this.prisma.order.findUnique({
            where,
            include: {
                cdo: true,
                process: true,
                campaigns: true,
                _count: {
                    select: {
                        resultUnits: {
                            where: { status: 'VALIDATED' }
                        }
                    }
                }
            }
        });

        if (order) {
            (order as any).producedUR = order._count.resultUnits;
        }
        return order;
    }

    async update(id: string, data: any) {
        // Filtrer les champs scalaires autorisés — exclure les relations (cdo, process, campaigns, etc.)
        const allowedFields = ['name', 'status', 'targetUR', 'startDate', 'endDate', 'cdoId', 'processId', 'agentAssignments'];
        const updateData: Record<string, any> = {};
        for (const key of allowedFields) {
            if (data[key] !== undefined) {
                updateData[key] = data[key];
            }
        }
        if (updateData.startDate) updateData.startDate = new Date(updateData.startDate);
        if (updateData.endDate) updateData.endDate = new Date(updateData.endDate);

        const updatedOrder = await this.prisma.order.update({
            where: { id },
            data: updateData,
        });

        await this.auditService.log({
            userId: 'SYSTEM',
            action: 'ORDER_UPDATED',
            targetId: id,
            targetType: 'Order',
            metadata: updateData
        });

        return updatedOrder;
    }

    async remove(id: string, userRole?: string, workspaceId?: string) {
        // Vérifier l'existence de la commande
        const order = await this.prisma.order.findUnique({
            where: { id },
        });

        if (!order) {
            throw new BadRequestException('Commande introuvable');
        }

        // Vérification de sécurité pour les Admins : ne peuvent supprimer que dans leur workspace
        if (userRole !== 'SUPER_ADMIN' && workspaceId && order.workspaceId !== workspaceId) {
            throw new BadRequestException('Vous n\'avez pas les permissions nécessaires pour cette action');
        }

        // SI SUPER_ADMIN: SUPPRESSION TOTALE SANS CONDITION
        if (userRole === 'SUPER_ADMIN') {
            const results = await this.prisma.resultUnit.findMany({ where: { orderId: id }, select: { id: true } });
            const resultIds = results.map(r => r.id);
            
            if (resultIds.length > 0) {
                await this.prisma.domainEvent.deleteMany({
                    where: {
                        aggregateType: 'ResultUnit',
                        aggregateId: { in: resultIds }
                    }
                });

                // Nettoyer les communications des tâches rattachées à ces UR
                const tasks = await this.prisma.task.findMany({
                    where: { resultUnitId: { in: resultIds } },
                    select: { id: true }
                });
                const taskIds = tasks.map(t => t.id);
                if (taskIds.length > 0) {
                    await this.prisma.communication.deleteMany({
                        where: { taskId: { in: taskIds } }
                    });
                }
            }

            await this.prisma.resultUnit.deleteMany({ where: { orderId: id } });
            await this.prisma.meetingSession.deleteMany({ where: { orderId: id } });
            return this.prisma.order.delete({
                where: { id },
            });
        }

        // Pour les autres rôles: vérification des UR
        const urByStatus = await this.prisma.resultUnit.groupBy({
            by: ['status'],
            where: { orderId: id },
            _count: { status: true },
        });

        const urStats = urByStatus.reduce((acc, curr) => {
            acc[curr.status] = curr._count.status;
            return acc;
        }, {} as Record<string, number>);

        const validatedUR = urStats['VALIDATED'] || 0;
        const inProgressUR = (urStats['IN_PROGRESS'] || 0) +
            (urStats['SUBMITTED'] || 0);
        const totalUR = Object.values(urStats).reduce((sum: number, count: number) => sum + count, 0);

        // Règle 1: Blocage si UR validées
        if (validatedUR > 0) {
            throw new BadRequestException(
                `Impossible de supprimer cette commande : ${validatedUR} UR ont été validées. ` +
                `Archivage ou annulation des UR nécessaires avant suppression.`
            );
        }

        // Règle 2: Archivage si UR en cours
        if (inProgressUR > 0) {
            return this.archiveOrder(id);
        }

        // Règle 3: Suppression réelle si aucune UR (ou seulement des rejetées/annulées)
        // On nettoie les dépendances qui ne sont pas en cascade (ex: MeetingSessions, DomainEvents, Communications)
        const results = await this.prisma.resultUnit.findMany({
            where: {
                OR: [
                    { orderId: id },
                    { campaign: { orderId: id } }
                ]
            },
            select: { id: true }
        });
        const resultIds = results.map(r => r.id);

        if (resultIds.length > 0) {
            await this.prisma.domainEvent.deleteMany({
                where: {
                    aggregateType: 'ResultUnit',
                    aggregateId: { in: resultIds }
                }
            });

            const tasks = await this.prisma.task.findMany({
                where: {
                    OR: [
                        { resultUnitId: { in: resultIds } },
                        { campaign: { orderId: id } }
                    ]
                },
                select: { id: true }
            });
            const taskIds = tasks.map(t => t.id);
            if (taskIds.length > 0) {
                await this.prisma.communication.deleteMany({
                    where: { taskId: { in: taskIds } }
                });
            }
        }

        await this.prisma.meetingSession.deleteMany({
            where: { orderId: id }
        });

        return this.prisma.order.delete({
            where: { id },
        });
    }

    /**
     * Archive une commande et ses campagnes associées
     */
    private async archiveOrder(id: string) {
        // Archiver la commande
        await this.prisma.order.update({
            where: { id },
            data: { status: OrderStatus.CANCELLED },
        });

        // Archiver toutes les campagnes liées
        await this.prisma.campaign.updateMany({
            where: { orderId: id },
            data: { status: 'ARCHIVED' },
        });

        return { message: 'Commande et campagnes archivées avec succès' };
    }

    /**
     * Obtenir les statistiques UR d'une commande pour le frontend
     */
    async getOrderURStats(id: string) {
        const urByStatus = await this.prisma.resultUnit.groupBy({
            by: ['status'],
            where: { orderId: id },
            _count: { status: true },
        });

        const stats = urByStatus.reduce((acc, curr) => {
            acc[curr.status] = curr._count.status;
            return acc;
        }, {} as Record<string, number>);

        return {
            validated: stats['VALIDATED'] || 0,
            inProgress: (stats['IN_PROGRESS'] || 0) +
                (stats['SUBMITTED'] || 0),
            rejected: stats['REJECTED'] || 0,
            total: Object.values(stats).reduce((sum: number, count: number) => sum + count, 0),
        };
    }
}