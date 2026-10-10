export enum DomainEventType {
    // ResultUnit
    RESULT_UNIT_CREATED = 'ResultUnitCreated',
    RESULT_UNIT_STARTED = 'ResultUnitStarted',
    RESULT_UNIT_SUBMITTED = 'ResultUnitSubmitted',
    RESULT_UNIT_VALIDATED = 'ResultUnitValidated',
    RESULT_UNIT_REJECTED = 'ResultUnitRejected',
    RESULT_UNIT_CANCELLED = 'ResultUnitCancelled',

    // Production
    TASK_CREATED = 'TaskCreated',
    TASK_COMPLETED = 'TaskCompleted',
    CHECKLIST_COMPLETED = 'ChecklistCompleted',

    // SLA
    SLA_APPLIED = 'SLAApplied',
    SLA_BREACHED = 'SLABreached',

    // Finance
    INVOICE_GENERATED = 'InvoiceGenerated',
    INVOICE_PAID = 'InvoicePaid',
}

export interface DomainEventPayload {
    aggregateId: string;
    aggregateType: string;
    type: DomainEventType;
    payload: any;
    actorId?: string;
    actorRole?: string;
}
