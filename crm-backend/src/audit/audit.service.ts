import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
    constructor(private prisma: PrismaService) { }

    async log(data: {
        userId: string;
        action: string;
        targetId: string;
        targetType: string;
        metadata?: any;
        processId?: string;
    }) {
        return this.prisma.actionLog.create({
            data: {
                userId: data.userId,
                action: data.action,
                targetId: data.targetId,
                targetType: data.targetType,
                metadata: data.metadata || {},
                processId: data.processId,
            },
        });
    }
}
