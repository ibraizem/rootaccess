import { Global, Module } from '@nestjs/common';
import { TemporalModule, TemporalService } from 'nestjs-temporal-core';
import { RaApiModule } from '../../../ra-api/ra-api.module';
import { PrismaRepository, PrismaService, PrismaTransaction } from './prisma.service';
import { OrganizationRepository } from '../../database/prisma/organizations/organization.repository';
import { OrganizationService } from '../../database/prisma/organizations/organization.service';
import { UsersService } from '../../database/prisma/users/users.service';
import { UsersRepository } from '../../database/prisma/users/users.repository';
import { SubscriptionService } from '../../database/prisma/subscriptions/subscription.service';
import { SubscriptionRepository } from '../../database/prisma/subscriptions/subscription.repository';
import { NotificationService } from '../../database/prisma/notifications/notification.service';
import { IntegrationService } from '../../database/prisma/integrations/integration.service';
import { IntegrationRepository } from '../../database/prisma/integrations/integration.repository';
import { PostsService } from '../../database/prisma/posts/posts.service';
import { PostsRepository } from '../../database/prisma/posts/posts.repository';
const _provDir = '../../providers';
const IntegrationManager = require(_provDir + '/integration.manager').IntegrationManager;
import { MediaService } from '../../database/prisma/media/media.service';
import { MediaRepository } from '../../database/prisma/media/media.repository';
import { NotificationsRepository } from '../../database/prisma/notifications/notifications.repository';
import { EmailService } from '../../services/email.service';
import { StripeService } from '../../services/stripe.service';
import { ExtractContentService } from '../../services/extract.content.service';
import { OpenaiService } from '../../services/openai.service';
import { AgenciesService } from '../../database/prisma/agencies/agencies.service';
import { AgenciesRepository } from '../../database/prisma/agencies/agencies.repository';
import { TrackService } from '../../track/track.service';
import { ShortLinkService } from '../../short-linking/short.link.service';
import { WebhooksRepository } from '../../database/prisma/webhooks/webhooks.repository';
import { WebhooksService } from '../../database/prisma/webhooks/webhooks.service';
import { SignatureRepository } from '../../database/prisma/signatures/signature.repository';
import { SignatureService } from '../../database/prisma/signatures/signature.service';
import { AutopostRepository } from '../../database/prisma/autopost/autopost.repository';
import { AutopostActivity } from '../../workflows/autopost.activity';
import { PostActivity } from '../../workflows/post.activity';
import { DigestEmailActivity } from '../../workflows/digest-email.activity';
import { SendEmailActivity } from '../../workflows/send-email.activity';
import { RefreshTokenActivity } from '../../workflows/refresh-token.activity';
import { AutopostService } from '../../database/prisma/autopost/autopost.service';
import { SetsService } from '../../database/prisma/sets/sets.service';
import { SetsRepository } from '../../database/prisma/sets/sets.repository';
import { ThirdPartyRepository } from '../../database/prisma/third-party/third-party.repository';
import { ThirdPartyService } from '../../database/prisma/third-party/third-party.service';
import { VideoManager } from '../../videos/video.manager';
import { FalService } from '../../services/fal.service';
const RefreshIntegrationService = require(_provDir + '/refresh.integration.service').RefreshIntegrationService;
import { OAuthRepository } from '../../database/prisma/oauth/oauth.repository';
import { OAuthService } from '../../database/prisma/oauth/oauth.service';
import { AnnouncementsRepository } from '../../database/prisma/announcements/announcements.repository';
import { AnnouncementsService } from '../../database/prisma/announcements/announcements.service';
import { ErrorsRepository } from '../../database/prisma/errors/errors.repository';
import { ErrorsService } from '../../database/prisma/errors/errors.service';

const temporalImports: any[] = [];
const temporalProviders: any[] = [];
if (process.env.ENABLE_TEMPORAL === 'true') {
  temporalImports.push(
    TemporalModule.register({
      connection: {
        address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
        namespace: 'default',
      },
      taskQueue: 'main',
      worker: {
        workflowsPath: require.resolve('../../workflows/index'),
        activityClasses: [
          AutopostActivity,
          PostActivity,
          DigestEmailActivity,
          SendEmailActivity,
          RefreshTokenActivity,
        ],
        autoStart: true,
      },
    }),
  );
} else {
  const mockWorkflowHandle = {
    describe: async () => ({ status: { name: 'TERMINATED' } }),
    terminate: async () => {},
    signal: async () => {},
  };
  const mockRawClient = {
    workflow: {
      start: async () => {},
      list: async function* () {},
      signalWithStart: async () => {},
    },
  };
  temporalProviders.push({
    provide: TemporalService,
    useValue: {
      client: {
        getRawClient: () => mockRawClient,
        getWorkflowHandle: async () => mockWorkflowHandle,
      },
      terminateWorkflow: async () => {},
    },
  });
}

@Global()
@Module({
  imports: [
    RaApiModule,
    ...temporalImports,
  ],
  controllers: [],
  providers: [
    PrismaService,
    PrismaRepository,
    PrismaTransaction,
    UsersService,
    UsersRepository,
    OrganizationService,
    OrganizationRepository,
    SubscriptionService,
    SubscriptionRepository,
    NotificationService,
    NotificationsRepository,
    WebhooksRepository,
    WebhooksService,
    IntegrationService,
    IntegrationRepository,
    PostsService,
    PostsRepository,
    StripeService,
    SignatureRepository,
    AutopostRepository,
    AutopostService,
    AutopostActivity,
    PostActivity,
    DigestEmailActivity,
    SendEmailActivity,
    RefreshTokenActivity,
    SignatureService,
    MediaService,
    MediaRepository,
    AgenciesService,
    AgenciesRepository,
    IntegrationManager,
    RefreshIntegrationService,
    ExtractContentService,
    OpenaiService,
    FalService,
    EmailService,
    TrackService,
    ShortLinkService,
    SetsService,
    SetsRepository,
    ThirdPartyRepository,
    ThirdPartyService,
    OAuthRepository,
    OAuthService,
    VideoManager,
    AnnouncementsRepository,
    AnnouncementsService,
    ErrorsRepository,
    ErrorsService,
    ...temporalProviders,
  ],
  get exports() {
    return this.providers;
  },
})
export class DatabaseModule {}
