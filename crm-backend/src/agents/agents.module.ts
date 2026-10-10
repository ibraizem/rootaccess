import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AgentsController } from './agents.controller';
import { AgentProcessor } from './agents.processor';
import { RaToolsService } from './ra-tools.service';
import { CrmToolsService } from './crm-tools.service';
import { SocialToolsService } from './social-tools.service';
import { BrainModule } from '../brain/brain.module';
import { RaApiModule } from '../ra-api/ra-api.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { LeadsModule } from '../leads/leads.module';
import { AppointmentsModule } from '../appointments/appointments.module';

@Module({
  imports: [
    BrainModule,
    RaApiModule,
    PrismaModule,
    AuthModule,
    CampaignsModule,
    LeadsModule,
    AppointmentsModule,
    BullModule.registerQueue({
      name: 'agents',
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
      },
    }),
  ],
  controllers: [AgentsController],
  providers: [
    AgentProcessor,
    RaToolsService,
    CrmToolsService,
    SocialToolsService,
  ],
  exports: [
    RaToolsService,
    CrmToolsService,
    SocialToolsService,
  ],
})
export class AgentsModule {}
