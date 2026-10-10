import { Module } from '@nestjs/common';
import { ComplianceService } from './compliance.service';
import { CompliancePdfService } from './compliance-pdf.service';
import { ComplianceController } from './compliance.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { HttpModule } from '@nestjs/axios';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { ComplianceSchedulerService } from './compliance-scheduler.service';

@Module({
  imports: [PrismaModule, HttpModule, AuthModule, MailModule],
  controllers: [ComplianceController],
  providers: [ComplianceService, CompliancePdfService, ComplianceSchedulerService],
  exports: [ComplianceService, CompliancePdfService],
})
export class ComplianceModule { }
