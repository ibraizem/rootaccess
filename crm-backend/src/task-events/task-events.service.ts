import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TaskEvent } from '@prisma/client';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class TaskEventsService {
    constructor(
        private prisma: PrismaService,
        private auditService: AuditService,
    ) { }

    async create(taskId: string, type: string, from?: string, to?: string, metadata?: any): Promise<TaskEvent> {
        const event = await this.prisma.taskEvent.create({
            data: {
                taskId,
                type,
                from,
                to,
                metadata,
            },
        });

        await this.auditService.log({
            userId: 'SYSTEM',
            action: `TASK_${type}`,
            targetId: taskId,
            targetType: 'Task',
            metadata: { from, to, ...metadata }
        });

        return event;
    }

    async findByTask(taskId: string): Promise<TaskEvent[]> {
        return this.prisma.taskEvent.findMany({
            where: { taskId },
            orderBy: { createdAt: 'desc' },
        });
    }
}
