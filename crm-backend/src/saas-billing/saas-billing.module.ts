import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SaasBillingService } from './saas-billing.service';
import { SaasBillingController } from './saas-billing.controller';
import { StripeService } from './stripe.service';
import { StripeController, StripeWebhookController } from './stripe.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AllaxBillingModule } from '../allax-billing/allax-billing.module';
import { BuyerModule } from '../buyer/buyer.module';

@Module({
    imports: [PrismaModule, AuthModule, ConfigModule, forwardRef(() => AllaxBillingModule), forwardRef(() => BuyerModule)],
    controllers: [SaasBillingController, StripeController, StripeWebhookController],
    providers: [SaasBillingService, StripeService],
    exports: [SaasBillingService, StripeService],
})
export class SaasBillingModule { }
