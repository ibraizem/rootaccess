import { Module, forwardRef } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { LeadsController } from "./leads.controller";
import { AllaxIngestController } from "./allax-ingest.controller";
import { LeadsService } from "./leads.service";
import { LeadScoringService } from "./lead-scoring.service";
import { LeadActivityService } from "./lead-activity.service";
import { ProcessResolutionService } from "./process-resolution.service";
import { DynamicColumnService } from "./dynamic-column.service";
import { LeadsProcessor } from "./leads.processor";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { MailModule } from "../mail/mail.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ResultUnitModule } from "../result-unit/result-unit.module";
import { RaApiModule } from "../ra-api/ra-api.module";
import { AllaxBillingModule } from "../allax-billing/allax-billing.module";
import { SettingsModule } from "../settings/settings.module";
import { BullModule } from '@nestjs/bullmq';

@Module({
  imports: [
    AuthModule,
    MailModule,
    NotificationsModule,
    PrismaModule,
    ResultUnitModule,
    RaApiModule,
    AllaxBillingModule,
    SettingsModule,
    HttpModule,
    BullModule.registerQueue({
      name: 'leads',
    }),
  ],
  controllers: [LeadsController, AllaxIngestController],
  providers: [LeadsService, LeadScoringService, LeadActivityService, ProcessResolutionService, DynamicColumnService, LeadsProcessor],
  exports: [LeadsService, LeadScoringService, LeadActivityService, ProcessResolutionService, DynamicColumnService],
})
export class LeadsModule { }