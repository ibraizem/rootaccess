// AllaxProxyController — passerelle authentifiée Allax CRM → RA backend.
//
// Expose toutes les primitives RA `/v{1,2}/*` et `/dashboard/*` derrière
// `/api/allax/*`. L'auth utilisateur reste côté CRM (cookie better-auth +
// `AuthGuard`) ; la machine RA, elle, est authentifiée via la clé API
// `RA_ALLAX_API_KEY` injectée par `RaApiService.proxyServiceAccount`.
//
// Tracking : chaque appel `/v{1,2}/leads/extract` ou `/v1/workspaces/:id/search`
// passé par ce proxy incrémente le compteur du cycle courant via
// `AllaxBillingService` pour calculer l'overage Stripe en fin de mois.
//
// **Endpoints non couverts par ce proxy** :
//   - SSE streams (`/v1/crawl/stream`, `/v1/answer` stream:true, etc.)
//     — à câbler séparément quand le frontend en aura besoin.
//   - Multipart `/v1/documents/parse-bytes` — câblé via `RaApiService.parseBytes`
//     côté `OcrService` (route NestJS dédiée).
//
// Conserve les query params pour les GET et le body JSON pour les autres
// verbes, relaie le status code et le body de la réponse RA fidèlement
// (y compris 402 `insufficient_credits`, 503, etc.).

import {
  All,
  Controller,
  HttpException,
  Logger,
  Param,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { RaApiService } from './ra-api.service';
import { PrismaService } from '../prisma/prisma.service';
import { AllaxBillingService } from '../allax-billing/allax-billing.service';

// Note: `setGlobalPrefix('api')` est configuré dans `main.ts`, donc le path
// effectif de ce controller est `/api/allax/*`.
@Controller('allax')
@UseGuards(AuthGuard)
export class AllaxProxyController {
  private readonly logger = new Logger(AllaxProxyController.name);

  constructor(
    private readonly raApi: RaApiService,
    private readonly prisma: PrismaService,
    private readonly billing: AllaxBillingService,
  ) {}

  @All('v1/*path')
  async proxyV1(
    @Param('path') path: string | string[],
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.forward('/v1/', path, req, res);
  }

  @All('v2/*path')
  async proxyV2(
    @Param('path') path: string | string[],
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.forward('/v2/', path, req, res);
  }

  @All('dashboard/*path')
  async proxyDashboard(
    @Param('path') path: string | string[],
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.forward('/dashboard/', path, req, res);
  }

  /// Cœur du forward : normalise le path, appelle RA en service-account,
  /// tracke l'usage si applicable, relaie le status + body.
  private async forward(
    prefix: string,
    pathParam: string | string[],
    req: Request,
    res: Response,
  ) {
    const subPath = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
    const raPath = `${prefix}${subPath}`;
    const method = req.method;
    const query = this.stringifyQuery(req.query);
    const userId: string | undefined = (req as any).user?.id;

    let result;
    try {
      result = await this.raApi.proxyServiceAccount(method, raPath, req.body, query);
    } catch (e) {
      if (e instanceof HttpException) {
        return res
          .status(e.getStatus())
          .json({ error: e.getResponse() });
      }
      throw e;
    }

    // Tracking usage Allax — fire-and-forget pour ne pas bloquer la réponse.
    // On ne tracke que sur 2xx pour éviter de facturer des erreurs.
    // Parse seulement si la réponse RA est JSON (sinon ignore — exports
    // PDF/pptx ne contiennent pas de `contacts[]`).
    if (
      result.status >= 200 &&
      result.status < 300 &&
      userId &&
      result.contentType.includes('application/json')
    ) {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(result.data.toString('utf8'));
      } catch {
        // Body non-JSON malgré le Content-Type — skip tracking.
      }
      if (parsed) {
        this.trackUsage(userId, method, raPath, parsed).catch((err) =>
          this.logger.warn(`Track usage KO (${raPath}): ${err?.message ?? err}`),
        );
      }
    }

    return res
      .status(result.status)
      .type(result.contentType)
      .send(result.data);
  }

  /// Résout le workspaceId du user puis incrémente le compteur du cycle
  /// courant selon l'endpoint :
  ///   - POST /v{1,2}/leads/extract → +N contacts (N = response.contacts.length)
  ///   - POST /v1/workspaces/:id/search → +1 session Research
  ///
  /// Les autres endpoints (discover, scrape, brand, etc.) sont des
  /// primitives PAYG facturées par RA contre l'org `allax-saas` directement
  /// — Allax les revend en marge mais ne les compte pas dans les quotas
  /// d'abonnement Suite/Research.
  private async trackUsage(
    userId: string,
    method: string,
    raPath: string,
    body: unknown,
  ): Promise<void> {
    if (method.toUpperCase() !== 'POST') return;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { workspaceId: true },
    });
    if (!user?.workspaceId) return;

    // /v{1,2}/leads/extract → compte les contacts livrés.
    if (raPath === '/v1/leads/extract' || raPath === '/v2/leads/extract') {
      const contacts = (body as any)?.contacts;
      const n = Array.isArray(contacts) ? contacts.length : 0;
      if (n > 0) {
        await this.billing.trackLeadConsumption(user.workspaceId, n);
      }
      return;
    }

    // /v1/workspaces/:id/search → 1 session Research consommée.
    if (/^\/v1\/workspaces\/[^/]+\/search$/.test(raPath)) {
      await this.billing.trackResearchSession(user.workspaceId);
      return;
    }
  }

  /// Sérialise query params préservant l'ordre et la répétition (axios par
  /// défaut sérialise sans répétition pour les arrays). On part de
  /// `req.query` qui est déjà parsé par Express — on le re-stringify.
  private stringifyQuery(query: Record<string, any>): string {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v == null) continue;
      if (Array.isArray(v)) {
        for (const item of v) params.append(k, String(item));
      } else {
        params.append(k, String(v));
      }
    }
    return params.toString();
  }
}
