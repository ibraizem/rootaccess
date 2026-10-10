// RaApiModule — proxy NestJS → RA backend Rust (mode wholesale Allax).
//
// Expose deux surfaces :
//   1. `RaApiService` (provider exporté) : utilisé en interne par les autres
//      modules (LeadsService, OcrService, …) qui ont besoin d'appeler RA
//      depuis du code serveur.
//   2. `AllaxProxyController` (route `/api/allax/*`) : passerelle HTTP
//      pour le frontend CRM. Authentification user via cookie better-auth
//      + AuthGuard, attribution RA via clé API service-account, tracking
//      d'usage par workspace via AllaxBillingService.

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { RaApiService } from './ra-api.service';
import { AllaxProxyController } from './allax-proxy.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AllaxBillingModule } from '../allax-billing/allax-billing.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [HttpModule, ConfigModule, AllaxBillingModule, AuthModule],
  controllers: [AllaxProxyController],
  providers: [RaApiService, PrismaService],
  exports: [RaApiService],
})
export class RaApiModule {}
