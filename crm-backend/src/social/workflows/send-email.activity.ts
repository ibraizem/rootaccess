import { Injectable } from '@nestjs/common';
import { Activity, ActivityMethod } from 'nestjs-temporal-core';
import { EmailService } from '../services/email.service';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  addTo: 'top' | 'bottom';
}

@Injectable()
@Activity({ name: 'send-email-activities' })
export class SendEmailActivity {
  constructor(private _emailService: EmailService) {}

  @ActivityMethod('sendEmail')
  async sendEmail(msg: EmailMessage): Promise<void> {
    await this._emailService.sendEmailSync(msg.to, msg.subject, msg.html, msg.replyTo);
  }
}
