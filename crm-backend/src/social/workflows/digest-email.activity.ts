import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { NotificationService, NotificationType } from '../database/prisma/notifications/notification.service';

export interface DigestNotification {
  title: string;
  message: string;
  type: NotificationType;
}

@Injectable()
@Activity({ name: 'digest-email-activities' })
export class DigestEmailActivity {
  constructor(private _notificationService: NotificationService) {}

  @ActivityMethod('sendDigestEmails')
  async sendDigestEmails(orgId: string, notifications: DigestNotification[]): Promise<void> {
    for (const n of notifications) {
      await this._notificationService.sendEmailsToOrg(orgId, n.title, n.message, n.type);
    }
  }
}
