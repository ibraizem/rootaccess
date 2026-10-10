import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSubcontractingContractDto } from './dto/create-contract.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class SubcontractingService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly notificationsService: NotificationsService,
    ) { }

    async createContract(dto: CreateSubcontractingContractDto) {
        const contract = await (this.prisma as any).subcontractingContract.create({
            data: {
                name: dto.name,
                clientWorkspaceId: dto.clientWorkspaceId,
                startDate: dto.startDate,
                endDate: dto.endDate,
                userQuota: dto.userQuota || 1,
                pricePerUR: dto.pricePerUR || 0,
                status: 'ACTIVE',
            },
        });

        // Notifier les admins du workspace client
        const admins = await this.prisma.user.findMany({
            where: { workspaceId: dto.clientWorkspaceId, role: { in: ['ADMIN', 'SUPER_ADMIN'] } }
        });

        admins.forEach(admin => {
            this.notificationsService.notifyUser(admin.id, 'teamAct', {
                title: 'Nouveau contrat de sous-traitance',
                message: `Un nouveau contrat "${dto.name}" a été ouvert pour votre workspace.`,
                linkLabel: 'Voir les détails',
                linkUrl: '/subcontracting'
            }).catch(err => console.error('Échec notification création contrat:', err));
        });

        return contract;
    }

    async getContracts() {
        const contracts = await (this.prisma as any).subcontractingContract.findMany({
            include: {
                clientWorkspace: { select: { id: true, name: true } },
                assignments: {
                    include: {
                        user: { select: { id: true, name: true, email: true, role: true } },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        // Calcul de la production pour chaque contrat
        const results = await Promise.all(
            contracts.map(async (contract: any) => {
                const assignedUserIds = contract.assignments.map((a: any) => a.userId);

                // 1. Production d'UR (Validées par l'admin du workspace client)
                const producedUR = await this.prisma.resultUnit.count({
                    where: {
                        createdBy: { in: assignedUserIds },
                        campaign: { workspaceId: contract.clientWorkspaceId },
                        validatedAt: { not: null },
                        createdAt: { gte: contract.startDate, lte: contract.endDate },
                    } as any,
                });

                // 2. Production de RDV (MeetingSession / Appointment)
                // On compte les rendez-vous complétés par les agents affectés
                const completedAppointments = await this.prisma.appointment.count({
                    where: {
                        agentId: { in: assignedUserIds },
                        startTime: { gte: contract.startDate, lte: contract.endDate },
                        status: 'COMPLETED',
                    },
                });

                return {
                    ...contract,
                    stats: {
                        producedUR,
                        completedAppointments,
                        totalBilling: producedUR * contract.pricePerUR,
                    },
                };
            }),
        );

        return results;
    }

    async updateContractStatus(id: string, status: string) {
        return (this.prisma as any).subcontractingContract.update({
            where: { id },
            data: { status },
        });
    }

    async deleteContract(id: string) {
        const contract = await (this.prisma as any).subcontractingContract.findUnique({
            where: { id },
            include: { assignments: { include: { user: true } } }
        });

        if (contract) {
            // Notifier les utilisateurs encore assignés avant suppression (facultatif mais pro)
            contract.assignments.forEach((assignment: any) => {
                this.notificationsService.notifyUser(assignment.userId, 'teamAct', {
                    title: 'Fin de contrat',
                    message: `Le contrat "${contract.name}" a été résilié. Votre affectation prend fin.`,
                }).catch(err => console.error('Échec notification fin contrat user:', err));
            });
        }

        return (this.prisma as any).subcontractingContract.delete({
            where: { id },
        });
    }

    async assignUserToContract(contractId: string, userId: string, expiresAt: Date, assignedById: string) {
        const contract = await (this.prisma as any).subcontractingContract.findUnique({
            where: { id: contractId },
        });
        if (!contract) throw new NotFoundException('Contrat introuvable');

        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Utilisateur introuvable');

        // On s'assure que l'utilisateur est un agent/manager/validateur (pas SuperAdmin)
        if (user.role === 'SUPER_ADMIN') {
            throw new ForbiddenException("Impossible d'affecter un Super Admin à un contrat.");
        }

        const assignment = await (this.prisma as any).userAssignment.upsert({
            where: {
                userId_targetWorkspaceId: {
                    userId,
                    targetWorkspaceId: contract.clientWorkspaceId,
                },
            },
            update: {
                contractId,
                expiresAt,
                assignedById,
            },
            create: {
                userId,
                targetWorkspaceId: contract.clientWorkspaceId,
                assignedById,
                expiresAt,
                contractId,
            },
        });

        // Notification à l'utilisateur affecté
        this.notificationsService.notifyUser(userId, 'teamAct', {
            title: 'Nouvelle affectation',
            message: `Vous avez été affecté au contrat "${contract.name}" pour le workspace "${contract.clientWorkspaceId}".`,
            linkLabel: 'Voir mes tâches',
            linkUrl: '/tasks'
        }).catch(err => console.error('Échec notification affectation:', err));

        return assignment;
    }

    async removeAssignment(assignmentId: string) {
        const assignment = await (this.prisma as any).userAssignment.findUnique({
            where: { id: assignmentId },
            include: { user: true }
        });

        const deleted = await (this.prisma as any).userAssignment.delete({
            where: { id: assignmentId },
        });

        if (assignment?.userId) {
            this.notificationsService.notifyUser(assignment.userId, 'teamAct', {
                title: 'Fin d\'affectation',
                message: `Votre affectation temporaire a pris fin.`,
                linkLabel: 'Dashboard',
                linkUrl: '/dashboard'
            }).catch(err => console.error('Échec notification retrait:', err));
        }

        return deleted;
    }
}
