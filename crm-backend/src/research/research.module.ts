// ResearchModule — endpoints webhook côté CRM liés à Allax Research.
//
// Phase 2 Stripe : tracking sessions Research consommées (quota mensuel).
// Phase 3 future : push résultats sessions vers CRM (RAG corpus, exports…).

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AllaxBillingModule } from '../allax-billing/allax-billing.module';
import { ResearchSessionIngestController } from './research-session-ingest.controller';

@Module({
  imports: [ConfigModule, AllaxBillingModule],
  controllers: [ResearchSessionIngestController],
})
export class ResearchModule {}
