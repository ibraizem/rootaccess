import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Task, TaskStatus, TaskType, Process } from '@prisma/client';
import { TaskEventsService } from '../task-events/task-events.service';
import { SlaService } from '../sla/sla.service';
import { ComplianceService } from '../compliance/compliance.service';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class TasksService {
    constructor(
        private prisma: PrismaService,
        private taskEvents: TaskEventsService,
        private slaService: SlaService,
        private complianceService: ComplianceService
    ) { }

    async create(data: {
        title: string;
        description?: string;
        type: TaskType;
        dueAt: Date;
        leadId?: string;
        userId: string;
        processId?: string;
        assignedToId?: string;
        resultUnitId?: string;
    }): Promise<Task> {
        const task = await this.prisma.task.create({
            data: {
                title: data.title,
                description: data.description,
                type: data.type,
                dueAt: data.dueAt,
                leadId: data.leadId,
                userId: data.assignedToId || data.userId,
                processId: data.processId,
                resultUnitId: data.resultUnitId,
                status: 'PENDING',
            },
        });

        await this.taskEvents.create(task.id, 'CREATED', null, 'PENDING', { data });

        if (data.processId) {
            const process = await this.prisma.process.findUnique({ where: { id: data.processId } });
            if (process) {
                await this.slaService.createRecord(task.id, process.slaTargetMin, data.resultUnitId);
            }
        }

        return task;
    }

    async createBulk(data: {
        title: string;
        description?: string;
        type: TaskType;
        dueAt: Date;
        leadIds: string[];
        userId: string;
        resultUnitId?: string;
    }): Promise<any> {
        const tasks = data.leadIds.map(leadId => ({
            title: data.title,
            description: data.description,
            type: data.type,
            dueAt: data.dueAt,
            leadId,
            userId: data.userId,
            resultUnitId: data.resultUnitId,
            status: 'PENDING'
        }));

        return this.prisma.task.createMany({
            data: tasks as any
        });
    }

    async findAll(userId: string, filters?: { status?: TaskStatus; leadId?: string; processId?: string; search?: string; workspaceId?: string; userRole?: string }): Promise<Task[]> {
        const { processId, search, workspaceId, userRole, ...otherFilters } = filters || {};

        const where: any = {
            ...otherFilters,
            ...(processId ? { processId } : {}),
        };

        // Sécurité V10 : Isolation par workspace/rôle
        if (userRole === 'SUPER_ADMIN') {
            if (workspaceId && workspaceId !== 'all') {
                where.OR = [
                    { lead: { workspaceId } },
                    { process: { workspaceId } }
                ];
            }
        } else if (userRole === 'ADMIN') {
            const wid = workspaceId;
            where.OR = [
                { lead: { workspaceId: wid } },
                { process: { workspaceId: wid } }
            ];
        } else {
            // AGENT, MANAGER, etc. ne voient que leurs propres tâches ou celles assignées
            where.OR = [
                { userId },
                { assignedToId: userId }
            ];
        }

        if (search) {
            const searchCondition = {
                OR: [
                    { title: { contains: search, mode: 'insensitive' as const } },
                    { description: { contains: search, mode: 'insensitive' as const } },
                ]
            };
            // Si OR existe déjà, on le combine avec AND
            if (where.OR) {
                const existingOR = where.OR;
                delete where.OR;
                where.AND = [
                    { OR: existingOR },
                    { OR: searchCondition.OR }
                ];
            } else {
                where.OR = searchCondition.OR;
            }
        }

        return this.prisma.task.findMany({
            where,
            include: {
                lead: true,
                process: true,
            },
            orderBy: {
                dueAt: 'asc',
            },
        });
    }

    async findOne(id: string): Promise<Task | null> {
        return this.prisma.task.findUnique({
            where: { id },
            include: {
                lead: true,
            },
        });
    }

    async update(id: string, data: Partial<{
        title: string;
        description: string;
        status: TaskStatus;
        dueAt: Date;
        processId: string;
        assignedToId: string;
        completedAt: Date;
        validatedAt: Date;
        startedAt: Date;
    }>): Promise<Task> {
        const oldTask = await this.prisma.task.findUnique({ where: { id } });
        if (!oldTask) throw new BadRequestException('Tâche introuvable');

        const updateData: any = { ...data };

        // Logique de conformité bloquante pour "V10"
        if (data.status && ['COMPLETED', 'VALIDATED'].includes(data.status)) {
            const isCompliant = await this.complianceService.isTaskCompliant(id);
            if (!isCompliant) {
                throw new BadRequestException('La tâche n\'est pas conforme (checklist incomplète)');
            }
        }

        // Auto-timestamping fusionné pour éviter les transactions multiples
        if (data.status && oldTask.status !== data.status) {
            const now = new Date();
            if (data.status === 'IN_PROGRESS' && !oldTask.startedAt) {
                updateData.startedAt = now;
            }
            if (data.status === 'COMPLETED' && !oldTask.completedAt) {
                updateData.completedAt = now;
            }
            if (data.status === 'VALIDATED' && !oldTask.validatedAt) {
                updateData.validatedAt = now;
            }
        }

        const task = await this.prisma.task.update({
            where: { id },
            data: updateData,
        });

        // Notifications d'événements (Post-update)
        if (data.status && oldTask.status !== data.status) {
            await this.taskEvents.create(id, 'STATUS_CHANGE', oldTask.status, data.status);

            if (data.status === 'VALIDATED') {
                await this.taskEvents.create(id, 'TASK_VALIDATED', oldTask.status, 'VALIDATED');
            } else if (data.status === 'REJECTED') {
                await this.taskEvents.create(id, 'TASK_REJECTED', oldTask.status, 'REJECTED');
            }

            if (['COMPLETED', 'VALIDATED'].includes(data.status)) {
                await this.slaService.completeSla(id);
            }
        }

        return task;
    }

    async remove(id: string): Promise<Task> {
        return this.prisma.task.delete({
            where: { id },
        });
    }

    async getUpcomingTasks(userId: string, limit: number = 5): Promise<Task[]> {
        return this.prisma.task.findMany({
            where: {
                OR: [
                    { userId },
                    { assignedToId: userId }
                ],
                status: 'PENDING',
                dueAt: {
                    gte: new Date(),
                },
            },
            take: limit,
            orderBy: {
                dueAt: 'asc',
            },
            include: {
                lead: true,
            },
        });
    }

    async getEvents(taskId: string) {
        return this.taskEvents.findByTask(taskId);
    }
}
