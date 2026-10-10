import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { TaskEventsModule } from '../task-events/task-events.module';
import { SlaModule } from '../sla/sla.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { ActionLogModule } from '../action-log/action-log.module';

@Module({
    imports: [PrismaModule, AuthModule, TaskEventsModule, SlaModule, ComplianceModule, ActionLogModule],
    controllers: [TasksController],
    providers: [TasksService],
    exports: [TasksService],
})
export class TasksModule { }
