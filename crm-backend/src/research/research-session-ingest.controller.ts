// Endpoint webhook RA → CRM pour tracking sessions Research.
//
// Reçoit après chaque /v1/workspaces/:id/search réussie côté RA. Met à jour
// `AllaxUsageRecord.researchSessions` pour le workspace via
// `AllaxBillingService.trackResearchSession()`.
//
// Auth : HMAC SHA-256 signature, même secret que /api/leads/allax-ingest
// (`ALLAX_WEBHOOK_SECRET`). Pas d'auth JWT user — c'est du machine-to-machine.

import {
  Body,
  Controller,
  Headers,
  HttpException,
  HttpStatus,
  Logger,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { AllaxBillingService } from '../allax-billing/allax-billing.service';

interface ResearchSessionPayload {
  workspace_id: string;
  session_id: string;
  depth: string;
  cost_eur: number;
}

@Controller('research')
export class ResearchSessionIngestController {
  private readonly logger = new Logger(ResearchSessionIngestController.name);

  constructor(
    private readonly allaxBilling: AllaxBillingService,
    private readonly config: ConfigService,
  ) {}

  @Post('session-ingest')
  async ingest(
    @Req() req: Request,
    @Headers('x-allax-signature') signature: string,
    @Body() body: ResearchSessionPayload,
  ): Promise<{ ok: true }> {
    // Vérification HMAC (même secret que /api/leads/allax-ingest)
    const secret = this.config.get<string>('ALLAX_WEBHOOK_SECRET');
    if (!secret) {
      throw new HttpException(
        'ALLAX_WEBHOOK_SECRET non configuré côté CRM',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    if (!signature) {
      throw new HttpException(
        'Signature X-Allax-Signature manquante',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Re-sérialise le body pour vérifier (NestJS a déjà parsé en JSON).
    const raw = JSON.stringify(body);
    const expected = crypto
      .createHmac('sha256', secret)
      .update(raw)
      .digest('hex');
    const provided = signature.replace(/^sha256=/, '');
    if (
      provided.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
    ) {
      throw new HttpException('Signature HMAC invalide', HttpStatus.UNAUTHORIZED);
    }

    if (!body.workspace_id || !body.session_id) {
      throw new HttpException(
        'workspace_id + session_id requis',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Track la session. No-op si workspace n'a pas de subscription Allax active.
    await this.allaxBilling.trackResearchSession(body.workspace_id);

    this.logger.log(
      `Research session ingested : ws=${body.workspace_id} session=${body.session_id} depth=${body.depth} cost=${body.cost_eur}€`,
    );
    return { ok: true };
  }
}
