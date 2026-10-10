import { Module } from '@nestjs/common';
import { TaskEventsService } from './task-events.service';
import { TaskEventsController } from './task-events.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [TaskEventsController],
  providers: [TaskEventsService],
  exports: [TaskEventsService],
})
export class TaskEventsModule { }
