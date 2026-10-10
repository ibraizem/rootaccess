import { Module } from '@nestjs/common';
import { BillingService } from './billing.service';
import { BillingController } from './billing.controller';
import { InvoiceTemplateController } from './invoice-template.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ActionLogModule } from '../action-log/action-log.module';

// import { PdfService } from './pdf.service';

@Module({
    imports: [PrismaModule, AuthModule, ActionLogModule],
    controllers: [BillingController, InvoiceTemplateController],
    providers: [BillingService],
    exports: [BillingService],
})
export class BillingModule { }
