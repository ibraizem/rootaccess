import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';
import { AppointmentInvitationController } from './appointment-invitation.controller';
import { FlashMeetController } from './flash-meet.controller';
import { SchedulerService } from './scheduler.service';
import { RoundRobinService } from './round-robin.service';
import { VideoService } from './video.service';
import { FlashMeetService } from './flash-meet.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';

import { MailModule } from '../mail/mail.module';
import { EmailTemplatesModule } from '../email-templates/email-templates.module';
import { LiveKitModule } from '../livekit/livekit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, MailModule, EmailTemplatesModule, LiveKitModule, NotificationsModule],
  providers: [AppointmentsService, SchedulerService, RoundRobinService, VideoService, FlashMeetService],
  controllers: [AppointmentsController, AppointmentInvitationController, FlashMeetController],
  exports: [AppointmentsService, SchedulerService, RoundRobinService, VideoService],
})
export class AppointmentsModule { }
