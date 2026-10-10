import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SLAStatus } from '@prisma/client';
import { EventsService } from '../events/events.service';
import { DomainEventType } from '../events/domain-event.types';

@Injectable()
export class SlaService {
    private readonly logger = new Logger(SlaService.name);

    constructor(
        private prisma: PrismaService,
        private events: EventsService,
    ) { }

    async createRecord(taskId: string, targetMin: number, resultUnitId?: string) {
        return this.prisma.sLARecord.create({
            data: {
                taskId,
                resultUnitId,
                targetMin,
                status: 'PENDING',
            },
        });
    }

    async completeSla(taskId: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
            include: { slaRecords: true, process: true },
        });

        if (!task || !task.startedAt || !task.completedAt) return;

        const actualMin = Math.round((task.completedAt.getTime() - task.startedAt.getTime()) / 60000);
        const slaRecord = task.slaRecords.find((r) => r.status === 'PENDING');

        if (slaRecord) {
            const status = actualMin <= slaRecord.targetMin ? 'OK' : 'KO';
            await this.prisma.sLARecord.update({
                where: { id: slaRecord.id },
                data: {
                    actualMin,
                    status,
                },
            });
        }
    }

    @Cron(CronExpression.EVERY_MINUTE)
    async handleCron() {
        this.logger.debug('Checking SLAs...');
        const pendingSlas = await this.prisma.sLARecord.findMany({
            where: { status: 'PENDING' },
            include: { task: true },
        });

        const now = new Date();

        for (const sla of pendingSlas) {
            const startTime = sla.task.startedAt || sla.task.createdAt;
            const elapsedMin = Math.round((now.getTime() - startTime.getTime()) / 60000);

            if (elapsedMin > sla.targetMin) {
                await this.prisma.sLARecord.update({
                    where: { id: sla.id },
                    data: {
                        status: 'KO',
                        actualMin: elapsedMin,
                    },
                });
                this.logger.warn(`SLA Breach for task ${sla.taskId}`);

                await this.events.emit({
                    type: DomainEventType.SLA_BREACHED,
                    aggregateId: sla.resultUnitId,
                    aggregateType: 'ResultUnit',
                    payload: { taskId: sla.taskId, slaRecordId: sla.id, elapsedMin },
                    actorId: 'SYSTEM',
                    actorRole: 'SYSTEM'
                });
            }
        }
    }
}
