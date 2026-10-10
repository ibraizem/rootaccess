import { Global, Module } from '@nestjs/common';
import { EventsService } from './events.service';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PrismaModule } from '../prisma/prisma.module';

@Global()
@Module({
    imports: [
        PrismaModule,
        EventEmitterModule.forRoot({
            // global configuration
            wildcard: true,
            delimiter: '.',
        }),
    ],
    providers: [EventsService],
    exports: [EventsService],
})
export class EventsModule { }
