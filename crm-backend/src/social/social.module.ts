import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from './database/prisma/database.module';
import { ChatModule } from './chat/chat.module';
import { VideoModule } from './videos/video.module';
import { ThirdPartyModule } from './thirdparties/thirdparty.module';
import { AgentModule } from './agent/agent.module';
import { UploadModule } from './upload/upload.module';
import { AgentsModule } from '../agents/agents.module';

// Native Controllers
import { AdminController } from './controllers/admin.controller';
import { AnalyticsController } from './controllers/analytics.controller';
import { AnnouncementsController } from './controllers/announcements.controller';
import { ApprovedAppsController } from './controllers/approved-apps.controller';
import { AutopostController } from './controllers/autopost.controller';
import { CopilotController } from './controllers/copilot.controller';
import { IntegrationsController } from './controllers/integrations.controller';
import { MediaController } from './controllers/media.controller';
import { MonitorController } from './controllers/monitor.controller';
import { NoAuthIntegrationsController } from './controllers/no.auth.integrations.controller';
import { NotificationsController } from './controllers/notifications.controller';
import { OAuthController, OAuthAuthorizedController } from './controllers/oauth.controller';
import { PostsController } from './controllers/posts.controller';
import { PublicController } from './controllers/public.controller';
import { RootController } from './controllers/root.controller';
import { SetsController } from './controllers/sets.controller';
import { StripeController } from './controllers/stripe.controller';
import { ThirdPartyController } from './controllers/third-party.controller';
import { UsersController } from './controllers/users.controller';
import { WebhookController } from './controllers/webhooks.controller';

@Module({
  imports: [HttpModule, ConfigModule, AuthModule, DatabaseModule, ChatModule, VideoModule, ThirdPartyModule, AgentModule, UploadModule, AgentsModule],
  controllers: [
    AdminController,
    AnalyticsController,
    AnnouncementsController,
    ApprovedAppsController,
    AutopostController,
    CopilotController,
    IntegrationsController,
    MediaController,
    MonitorController,
    NoAuthIntegrationsController,
    NotificationsController,
    OAuthController,
    OAuthAuthorizedController,
    PostsController,
    PublicController,
    RootController,
    SetsController,
    StripeController,
    ThirdPartyController,
    UsersController,
    WebhookController,
  ],
  providers: [],
  exports: [],
})
export class SocialModule {}
