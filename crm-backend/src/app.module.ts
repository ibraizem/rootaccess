import { Module } from "@nestjs/common";
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD, APP_INTERCEPTOR, RouterModule } from "@nestjs/core";
import { AuthModule } from "./auth/auth.module";
import { AuthGuard } from "./auth/auth.guard";
import { LeadsModule } from "./leads/leads.module";
import { CampaignsModule } from "./campaigns/campaigns.module";
import { StatsModule } from "./stats/stats.module";
import { PrismaService } from "./prisma/prisma.service";
import { DebugController, DebugService } from "./debug.controller";
import { UsersModule } from "./users/users.module";
import { ImportModule } from "./import/import.module";
import { WebhooksModule } from "./webhooks/webhooks.module";
import { EmailTemplatesModule } from "./email-templates/email-templates.module";
import { ViewsModule } from "./views/views.module";
import { TasksModule } from "./tasks/tasks.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { SettingsModule } from "./settings/settings.module";
import { validationSchema } from "./config/validation";
import { ProcessesModule } from './processes/processes.module';
import { TaskEventsModule } from './task-events/task-events.module';
import { SlaModule } from './sla/sla.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ComplianceModule } from './compliance/compliance.module';
import { BillingModule } from './billing/billing.module';
import { PdfModule } from './pdf/pdf.module';

import { CdoModule } from './cdo/cdo.module';
import { ResultUnitModule } from './result-unit/result-unit.module';
import { OrdersModule } from './orders/orders.module';
import { LoggerModule } from 'nestjs-pino';
import { EventsModule } from './events/events.module';
import { ListenersModule } from './listeners/listeners.module';

import { AppointmentsModule } from './appointments/appointments.module';
import { CalendarModule } from './calendar/calendar.module';
import { PartnerModule } from './partner/partner.module';
import { SignatureModule } from './signature/signature.module';
import { LiveKitModule } from './livekit/livekit.module';
import { DriveModule } from './drive/drive.module';
import { BlueprintModule } from './blueprint/blueprint.module';
import { CommunicationsModule } from './communications/communications.module';
import { BullChatModule } from './bullchat/bullchat.module';
import { SaasBillingModule } from './saas-billing/saas-billing.module';
import { AuditModule } from './audit/audit.module';
import { WorkspaceDocumentsModule } from './workspace-documents/workspace-documents.module';
import { ChatModule } from './chat/chat.module';
import { SubcontractingModule } from './subcontracting/subcontracting.module';
import { ProspectingModule } from './prospecting/prospecting.module';
import { OcrModule } from './ocr/ocr.module';
import { RaApiModule } from './ra-api/ra-api.module';
import { SocialModule } from './social/social.module';
import { BrainModule } from './brain/brain.module';
import { AllaxBillingModule } from './allax-billing/allax-billing.module';
import { ResearchModule } from './research/research.module';
import { AgentsModule } from './agents/agents.module';
import { BuyerModule } from './buyer/buyer.module';
import { ArtisanDatabaseModule } from './artisan-database/artisan-database.module';
import { ContactModule } from './contact/contact.module';
import { SolarModule } from './solar/solar.module';
import { WorkspaceInterceptor } from './common/interceptors/workspace.interceptor';

import { ClsModule } from 'nestjs-cls';
import { StorageService } from "./common/storage.service";

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
    }),
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath:
        process.env.NODE_ENV === "production"
          ? ".env.production"
          : ".env.development",
      validationSchema,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get('REDIS_HOST', 'localhost'),
          port: config.get('REDIS_PORT', 6379),
        },
      }),
    }),
    AuthModule,
    RaApiModule,
    SocialModule,
    RouterModule.register([
      {
        path: 'social',
        module: SocialModule,
      },
    ]),
    BrainModule,
    AgentsModule,
    AllaxBillingModule,
    ResearchModule,
    LeadsModule,
    CampaignsModule,
    StatsModule,
    UsersModule,
    ImportModule,
    WebhooksModule,
    EmailTemplatesModule,
    ViewsModule,
    TasksModule,
    NotificationsModule,
    SettingsModule,
    ProcessesModule,
    TaskEventsModule,
    SlaModule,
    ComplianceModule,
    BillingModule,
    PdfModule,
    CdoModule,
    ResultUnitModule,
    OrdersModule,
    EventsModule,
    ListenersModule,
    LoggerModule.forRoot({
      pinoHttp: {
        transport: process.env.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
      },
    }),
    AppointmentsModule,
    CalendarModule,
    PartnerModule,
    SignatureModule,
    LiveKitModule,
    DriveModule,
    BlueprintModule,
    CommunicationsModule,
    BullChatModule,
    SaasBillingModule,
    BuyerModule,
    ArtisanDatabaseModule,
    AuditModule,
    WorkspaceDocumentsModule,
    ChatModule,
    SubcontractingModule,
    ProspectingModule,
    OcrModule,
    ContactModule,
    SolarModule,
  ],
  controllers: [DebugController],
  providers: [
    PrismaService,
    StorageService,
    DebugService,
    {
      provide: APP_INTERCEPTOR,
      useClass: WorkspaceInterceptor,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
  ],
})
export class AppModule { }

