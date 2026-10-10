// AllaxBillingModule — CRM Base + add-ons + crédits data PAYG
// CRM Base + add-ons + crédits data PAYG. Un seul abonnement Stripe.

import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { SaasBillingModule } from '../saas-billing/saas-billing.module';
import { AllaxBillingController } from './allax-billing.controller';
import { AllaxBillingService } from './allax-billing.service';

@Module({
  imports: [PrismaModule, AuthModule, ConfigModule, forwardRef(() => SaasBillingModule)],
  controllers: [AllaxBillingController],
  providers: [AllaxBillingService],
  exports: [AllaxBillingService],
})
export class AllaxBillingModule {}
