import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DomainEventPayload } from './domain-event.types';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class EventsService {
    constructor(
        private prisma: PrismaService,
        private eventEmitter: EventEmitter2
    ) { }

    async emit(event: DomainEventPayload) {
        // Persist event in database
        const savedEvent = await this.prisma.domainEvent.create({
            data: {
                type: event.type,
                aggregateType: event.aggregateType,
                aggregateId: event.aggregateId,
                payload: event.payload,
                actorId: event.actorId,
                actorRole: event.actorRole,
            },
        });

        // Emit locally for listeners
        this.eventEmitter.emit(event.type, event);

        return savedEvent;
    }
}
