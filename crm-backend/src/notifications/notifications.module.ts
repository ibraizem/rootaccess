import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { TeamsWebhookService } from './teams-webhook.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';

@Module({
    imports: [PrismaModule, AuthModule, MailModule],
    controllers: [NotificationsController],
    providers: [NotificationsService, TeamsWebhookService],
    exports: [NotificationsService, TeamsWebhookService],
})
export class NotificationsModule { }
