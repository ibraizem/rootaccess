import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DomainEventPayload } from '../events/domain-event.types';
import { ActionLogService, ActionType, TargetType } from '../action-log/action-log.service';

@Injectable()
export class ActionLogListener {
    constructor(private readonly actionLog: ActionLogService) { }

    @OnEvent('*') // Listen to all domain events
    async handleAllEvents(event: DomainEventPayload) {
        // Only log events from the Domain Bus (they have aggregateType)
        if (!event.aggregateType) return;

        console.log(`[ActionLogListener] Event caught: ${event.type}`);

        // Map DomainEventType to ActionType (simplified for now)
        const actionMap: Record<string, string> = {
            'ResultUnitValidated': 'TASK_VALIDATED', // Mapping UR to Task for legacy log compatibility
            'ResultUnitRejected': 'TASK_REJECTED',
            'InvoiceGenerated': 'INVOICE_GENERATED',
            'InvoicePaid': 'INVOICE_PAID',
        };

        const action = actionMap[event.type] || event.type;

        if (event.actorId) {
            await this.actionLog.log(
                event.actorId,
                action as ActionType,
                event.aggregateId,
                event.aggregateType as TargetType,
                event.payload
            ).catch(err => console.error('[ActionLogListener] Error saving log:', err));
        }
    }
}
