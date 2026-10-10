import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type ActionType =
    | 'TASK_VALIDATED'
    | 'TASK_REJECTED'
    | 'TASK_STATUS_CHANGE'
    | 'INVOICE_GENERATED'
    | 'INVOICE_VALIDATED'
    | 'INVOICE_SENT'
    | 'INVOICE_PAID'
    | 'SLA_OVERRIDDEN'
    | 'PROCESS_CREATED'
    | 'PROCESS_UPDATED'
    | 'PROCESS_DELETED'
    | 'USER_ROLE_CHANGED';

export type TargetType = 'Task' | 'Invoice' | 'Process' | 'User' | 'SLARecord';

@Injectable()
export class ActionLogService {
    constructor(private prisma: PrismaService) { }

    async log(
        userId: string,
        action: ActionType,
        targetId: string,
        targetType: TargetType,
        metadata?: Record<string, any>
    ) {
        return this.prisma.actionLog.create({
            data: {
                userId,
                action,
                targetId,
                targetType,
                metadata: metadata ?? {},
            },
        });
    }

    async getLogsByUser(userId: string, limit = 50) {
        return this.prisma.actionLog.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: limit,
        });
    }

    async getLogsByTarget(targetId: string, targetType: TargetType) {
        return this.prisma.actionLog.findMany({
            where: { targetId, targetType },
            orderBy: { createdAt: 'desc' },
        });
    }

    async getRecentActions(limit = 100) {
        return this.prisma.actionLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: limit,
        });
    }
}
