import { Module } from '@nestjs/common';
import { CommunicationsService } from './communications.service';
import { CommunicationsController } from './communications.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AgentsModule } from '../agents/agents.module';

@Module({
    imports: [PrismaModule, AuthModule, AgentsModule],
    controllers: [CommunicationsController],
    providers: [CommunicationsService],
    exports: [CommunicationsService],
})
export class CommunicationsModule { }
