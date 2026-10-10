import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ResultUnitStatus } from '@prisma/client';
import { ResultUnitService } from './result-unit.service';
import { EventsService } from '../events/events.service';
import { DomainEventType } from '../events/domain-event.types';

@Injectable()
export class SlaMonitorService {
    private readonly logger = new Logger(SlaMonitorService.name);

    constructor(
        private prisma: PrismaService,
        private resultUnitService: ResultUnitService,
        private events: EventsService,
    ) { }

    /**
     * Monitor for SLA breaches every 5 minutes
     */
    @Cron(CronExpression.EVERY_5_MINUTES)
    async handleSlaMonitoring() {
        this.logger.debug('Running SLA monitoring cron...');

        // Find ResultUnits that are not yet validated/rejected and have a startedAt date
        const pendingUnits = await this.prisma.resultUnit.findMany({
            where: {
                status: { in: [ResultUnitStatus.IN_PROGRESS, ResultUnitStatus.SUBMITTED, ResultUnitStatus.REJECTED] },
                slaDuration: { not: null },
                startedAt: { not: null },
            },
        });

        const now = new Date();

        for (const unit of pendingUnits) {
            if (!unit.startedAt || !unit.slaDuration) continue;

            // Calculate deadline: startedAt + slaDuration (in minutes)
            const deadline = new Date(unit.startedAt.getTime() + unit.slaDuration * 60000);

            if (now > deadline) {
                // Check if a breach event was already emitted to avoid duplicates
                const existingBreach = await this.prisma.resultUnitEvent.findFirst({
                    where: {
                        resultUnitId: unit.id,
                        type: 'SLA_BREACH',
                    },
                });

                if (!existingBreach) {
                    this.logger.warn(`SLA Breach detected for ResultUnit ${unit.id}`);

                    await this.events.emit({
                        aggregateId: unit.id,
                        aggregateType: 'ResultUnit',
                        type: DomainEventType.SLA_BREACHED,
                        payload: { deadline, breachedAt: now, duration: unit.slaDuration },
                        actorId: 'SYSTEM',
                        actorRole: 'SYSTEM',
                    });

                    // We don't change status to REJECTED automatically unless business rules say so.
                    // The request says "écrit un événement SLA_BREACH".
                }
            }
        }
    }
}
