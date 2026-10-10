// Brain module — Allax Research Brain orchestrator.
// Cf. CLAUDE.md "Allax Research Brain" + brain.types.ts.

import { Module } from '@nestjs/common';
import { BrainController } from './brain.controller';
import { BriefingService } from './briefing.service';
import { CampaignPlanService } from './campaign-plan.service';
import { CampaignExecutorService } from './campaign-executor.service';
import { CampaignTrackingService } from './campaign-tracking.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RaApiModule } from '../ra-api/ra-api.module';

@Module({
  imports: [PrismaModule, AuthModule, RaApiModule],
  controllers: [BrainController],
  providers: [
    BriefingService,
    CampaignPlanService,
    CampaignExecutorService,
    CampaignTrackingService,
  ],
  exports: [
    BriefingService,
    CampaignPlanService,
    CampaignExecutorService,
    CampaignTrackingService,
  ],
})
export class BrainModule {}
