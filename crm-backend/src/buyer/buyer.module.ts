import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { SaasBillingModule } from '../saas-billing/saas-billing.module';
import { BuyerAuthService } from './buyer-auth.service';
import { BuyerAuthController } from './buyer-auth.controller';
import { BuyerCatalogService } from './buyer-catalog.service';
import { BuyerCatalogController } from './buyer-catalog.controller';
import { BuyerLotController } from './buyer-lot.controller';
import { BuyerExportService } from './buyer-export.service';
import { BuyerLotService } from './buyer-lot.service';
import { BuyerLotFulfillmentService } from './buyer-lot-fulfillment.service';
import { BuyerContactService } from './buyer-contact.service';
import { BuyerContactController } from './buyer-contact.controller';

@Module({
  imports: [PrismaModule, AuthModule, forwardRef(() => SaasBillingModule)],
  controllers: [BuyerAuthController, BuyerCatalogController, BuyerLotController, BuyerContactController],
  providers: [BuyerAuthService, BuyerCatalogService, BuyerExportService, BuyerLotService, BuyerLotFulfillmentService, BuyerContactService],
  exports: [BuyerCatalogService, BuyerExportService, BuyerLotService, BuyerLotFulfillmentService],
})
export class BuyerModule {}
