import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DomainEventType, DomainEventPayload } from '../events/domain-event.types';
import { BillingService } from '../billing/billing.service';

@Injectable()
export class BillingListener {
    constructor(private readonly billingService: BillingService) { }

    @OnEvent(DomainEventType.RESULT_UNIT_VALIDATED)
    async handleResultUnitValidated(event: DomainEventPayload) {
        console.log(`[BillingListener] ResultUnit Validated: ${event.aggregateId}. Generating invoice...`);
        try {
            // In a real scenario, we might want to group invoices or wait for a billing cycle.
            // But following the "Aggregate Root" logic where everything relates to UR:
            await this.billingService.generateInvoiceForUR(event.aggregateId);
        } catch (error) {
            console.error(`[BillingListener] Failed to generate invoice for UR ${event.aggregateId}:`, error);
        }
    }
}
