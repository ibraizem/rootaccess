// Endpoint machine-to-machine : RA (Rust) push les leads extraits par Allax
// Lead vers le CRM Prisma. Auth = signature HMAC sur le body brut (secret
// partagé ALLAX_WEBHOOK_SECRET).
//
// Upsert via (workspaceId, allaxDomain) — un même domaine ré-extrait
// remplace les données précédentes sans dupliquer le lead.

import {
  Controller,
  Post,
  Body,
  Headers,
  Req,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AllaxBillingService } from '../allax-billing/allax-billing.service';
import { computeAllaxStoreKey } from './allax-store-key';

// ── DTO du payload RA → CRM ────────────────────────────────────────────

interface AllaxLeadExtractData {
  domain: string;
  company: {
    name?: string;
    website?: string;
    industry?: string;
    size_hint?: string;
    value_proposition?: string;
    legal_form?: string;
    capital?: string;
  };
  contacts: Array<{
    name?: string;
    role?: string;
    email?: string;
    phone?: string;
    linkedin?: string;
    siret?: string;
    siren?: string;
    address?: string;
    source_url?: string;
  }>;
  signals: {
    is_hiring?: boolean;
    tech_stack: string[];
    intent_score?: number;
    industry_fit_score?: number;
    size_fit_score?: number;
    intent_signals?: string[];
    signals_evidence?: Array<{ signal: string; snippet: string }>;
  };
  stats: {
    pages_crawled: number;
    pages_discovered: number;
    latency_ms: number;
    cost: number;
  };
  google_maps?: {
    rating?: number;
    review_count?: number;
    google_maps_url: string;
    verified_address?: string;
    verified_phone?: string;
  } | null;
  from_cache: boolean;
}

interface AllaxIngestRequest {
  workspace_id: string;
  job_id?: string | null;
  /// Campagne CRM cible : lie chaque lead ingéré via CampaignLead (upsert).
  campaign_id?: string | null;
  leads: AllaxLeadExtractData[];
}

interface AllaxIngestResponse {
  upserted: number;
  errors: Array<{ domain: string; error: string }>;
}

// ── DTO du payload check (dédup CRM) RA → CRM ──────────────────────────
//
// Le pipeline RA appelle POST /leads/allax-ingest/check AVANT extraction
// pour écarter les domaines/SIREN déjà présents dans le CRM (dédup).
// Scope = workspace_id (miroir exact de `ingest`). `organization_id` est
// accepté en alias mais le scoping réel du modèle Lead est `workspaceId`.
interface AllaxCheckRequest {
  workspace_id?: string;
  organization_id?: string;
  domains?: string[];
  sirens?: string[];
}

interface AllaxCheckResponse {
  existing_domains: string[];
  existing_sirens: string[];
}

/// Normalise un domaine : retire scheme/www, lowercase. Idempotent.
function normalizeDomain(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .trim();
}

@Controller('leads/allax-ingest')
export class AllaxIngestController {
  private readonly logger = new Logger(AllaxIngestController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly allaxBilling: AllaxBillingService,
  ) {}

  /// Vérifie la signature HMAC-SHA256 du body brut (JSON.stringify) avec le
  /// secret partagé ALLAX_WEBHOOK_SECRET. Mécanisme identique pour tous les
  /// endpoints allax-ingest (push + check). Lève UnauthorizedException si KO.
  private verifySignature(
    body: unknown,
    signature: string | undefined,
    ip?: string,
  ): void {
    const secret = this.config.get<string>('ALLAX_WEBHOOK_SECRET');
    if (!secret) {
      this.logger.error('ALLAX_WEBHOOK_SECRET non configuré — endpoint inactif');
      throw new UnauthorizedException('Webhook disabled');
    }
    if (!signature) {
      throw new UnauthorizedException('Missing X-Allax-Signature header');
    }

    // Express buffer le body JSON parsé — pour HMAC on a besoin du raw.
    // On reconstruit via JSON.stringify (cohérent avec ce que RA signe).
    const rawBody = JSON.stringify(body);
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const provided = signature.replace(/^sha256=/, '');
    if (
      expected.length !== provided.length ||
      !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided))
    ) {
      this.logger.warn(`Signature HMAC invalide (IP=${ip ?? '-'}) — payload rejeté`);
      throw new UnauthorizedException('Invalid signature');
    }
  }

  @Post()
  async ingest(
    @Body() body: AllaxIngestRequest,
    @Headers('x-allax-signature') signature: string | undefined,
    @Req() req: Request,
  ): Promise<AllaxIngestResponse> {
    // ── 1. Vérification HMAC ───────────────────────────────────────
    // Le secret ALLAX_WEBHOOK_SECRET est partagé entre RA (env Rust) et
    // CRM (env NestJS). Le caller signe le body JSON brut avec SHA-256.
    this.verifySignature(body, signature, req.ip);

    // ── 2. Validation du payload ───────────────────────────────────
    if (!body.workspace_id || !Array.isArray(body.leads)) {
      throw new BadRequestException('workspace_id et leads[] sont requis');
    }
    if (body.leads.length === 0) {
      return { upserted: 0, errors: [] };
    }
    if (body.leads.length > 500) {
      throw new BadRequestException('Batch trop large (max 500 leads par appel)');
    }

    // ── 3. Vérifie que le workspace existe ─────────────────────────
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: body.workspace_id },
      select: { id: true },
    });
    if (!workspace) {
      throw new BadRequestException(`Workspace ${body.workspace_id} introuvable`);
    }

    let campaignId: string | null = body.campaign_id?.trim() || null;
    if (campaignId) {
      const campaign = await this.prisma.campaign.findFirst({
        where: { id: campaignId, workspaceId: body.workspace_id },
        select: { id: true },
      });
      if (!campaign) {
        throw new BadRequestException(
          `campaign_id ${campaignId} introuvable pour ce workspace`,
        );
      }
    }

    // ── 4. Upsert chaque lead via (workspaceId, allaxDomain) ───────
    let upserted = 0;
    const errors: AllaxIngestResponse['errors'] = [];

    for (const lead of body.leads) {
      try {
        const allaxDomain = normalizeDomain(lead.domain) || null;

        // Clé magasin (cf. computeAllaxStoreKey) : déduplication par magasin
        // et non par domaine, pour les enseignes multi-points de vente.
        const allaxStoreKey = computeAllaxStoreKey(lead, allaxDomain);
        if (!allaxStoreKey) {
          errors.push({ domain: lead.domain, error: 'lead non identifiable (ni domaine ni raison sociale/adresse)' });
          continue;
        }

        // Sélectionne le 1er contact "principal" (le plus complet).
        const primaryContact = lead.contacts[0] ?? {};
        const company = lead.company ?? {};
        const signals = lead.signals ?? { tech_stack: [], intent_signals: [] };

        const saved = await this.prisma.lead.upsert({
          where: {
            workspaceId_allaxStoreKey: {
              workspaceId: body.workspace_id,
              allaxStoreKey,
            },
          },
          create: {
            workspaceId: body.workspace_id,
            allaxDomain,
            allaxStoreKey,
            allaxJobId: body.job_id ?? null,
            allaxExtractedAt: new Date(),
            allaxIntentScore: signals.intent_score ?? null,
            allaxIndustryFit: signals.industry_fit_score ?? null,
            allaxSizeFit: signals.size_fit_score ?? null,
            allaxIsHiring: signals.is_hiring ?? null,
            allaxSignals: signals.intent_signals ?? [],
            allaxData: lead as any, // payload complet pour LeadDetailsDrawer
            // Champs Lead "natifs" enrichis par Allax
            contactName: primaryContact.name ?? null,
            company: company.name ?? null,
            email: primaryContact.email ?? null,
            phone: primaryContact.phone ?? null,
            siret: primaryContact.siret ?? null,
            siren: primaryContact.siren ?? null,
            address: primaryContact.address ?? null,
            siteWeb: company.website ?? null,
            activite: company.industry ?? null,
            source: 'allax',
            // Maps natifs (compat colonnes existantes)
            rating: lead.google_maps?.rating ?? null,
            reviewCount: lead.google_maps?.review_count ?? null,
            gmbUrl: lead.google_maps?.google_maps_url ?? null,
          },
          update: {
            allaxJobId: body.job_id ?? null,
            allaxExtractedAt: new Date(),
            allaxIntentScore: signals.intent_score ?? null,
            allaxIndustryFit: signals.industry_fit_score ?? null,
            allaxSizeFit: signals.size_fit_score ?? null,
            allaxIsHiring: signals.is_hiring ?? null,
            allaxSignals: signals.intent_signals ?? [],
            allaxData: lead as any,
            // Update les champs natifs sans écraser si l'utilisateur a
            // édité manuellement (pas de logique de merge avancée ici —
            // Allax = source of truth quand on re-pousse).
            contactName: primaryContact.name ?? null,
            company: company.name ?? null,
            email: primaryContact.email ?? null,
            phone: primaryContact.phone ?? null,
            siret: primaryContact.siret ?? null,
            siren: primaryContact.siren ?? null,
            address: primaryContact.address ?? null,
            siteWeb: company.website ?? null,
            activite: company.industry ?? null,
            rating: lead.google_maps?.rating ?? null,
            reviewCount: lead.google_maps?.review_count ?? null,
            gmbUrl: lead.google_maps?.google_maps_url ?? null,
          },
        });

        if (campaignId) {
          await this.prisma.campaignLead.upsert({
            where: {
              campaignId_leadId: {
                campaignId,
                leadId: saved.id,
              },
            },
            create: { campaignId, leadId: saved.id },
            update: {},
          });
        }

        upserted++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`Upsert lead ${lead.domain} échec : ${msg}`);
        errors.push({ domain: lead.domain, error: msg });
      }
    }

    // Track usage Allax pour le plan SUITE (quota leadContacts).
    // No-op si le workspace est PAYG ou sur le plan RESEARCH (qui ne couvre
    // pas les leads). Fire-and-forget — on ne bloque pas l'ingest sur erreur
    // tracking (déjà persisté en DB Lead, c'est ça qui compte).
    if (upserted > 0) {
      this.allaxBilling.trackLeadConsumption(body.workspace_id, upserted).catch((e) => {
        this.logger.warn(`Track lead consumption KO (non-bloquant) : ${e.message}`);
      });
    }

    this.logger.log(
      `Allax ingest : ${upserted}/${body.leads.length} upserted (job=${body.job_id ?? '-'})`,
    );
    return { upserted, errors };
  }

  /// Dédup CRM : le pipeline RA envoie une liste de domaines/SIREN et le CRM
  /// répond avec ceux déjà présents pour le workspace, afin d'éviter une
  /// ré-extraction coûteuse. Auth = même HMAC que `ingest`.
  @Post('check')
  async check(
    @Body() body: AllaxCheckRequest,
    @Headers('x-allax-signature') signature: string | undefined,
    @Req() req: Request,
  ): Promise<AllaxCheckResponse> {
    // ── 1. Vérification HMAC (identique à ingest) ──────────────────
    this.verifySignature(body, signature, req.ip);

    // ── 2. Validation du payload ───────────────────────────────────
    // Scope = workspace_id (miroir de ingest). organization_id accepté en
    // alias, mais le modèle Lead n'est scopé que par workspaceId.
    const workspaceId = (body.workspace_id ?? body.organization_id ?? '').trim();
    if (!workspaceId) {
      throw new BadRequestException(
        'workspace_id (ou organization_id) est requis',
      );
    }

    const domains = Array.isArray(body.domains) ? body.domains : [];
    const sirens = Array.isArray(body.sirens) ? body.sirens : [];
    if (domains.length === 0 && sirens.length === 0) {
      throw new BadRequestException('domains[] ou sirens[] doit être non vide');
    }
    if (domains.length > 500) {
      throw new BadRequestException('domains trop large (max 500 par appel)');
    }
    if (sirens.length > 500) {
      throw new BadRequestException('sirens trop large (max 500 par appel)');
    }

    // ── 3. Vérifie que le workspace existe (miroir de ingest) ──────
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    if (!workspace) {
      throw new BadRequestException(`Workspace ${workspaceId} introuvable`);
    }

    // ── 4. Normalise les entrées ───────────────────────────────────
    // Les domaines sont stockés normalisés dans Lead.allaxDomain
    // (host sans scheme/www, lowercase) — on applique la même normalisation
    // pour matcher. SIREN comparés tels quels (déjà numériques).
    const domainsNorm = Array.from(
      new Set(domains.map((d) => normalizeDomain(String(d))).filter(Boolean)),
    );
    const sirensClean = Array.from(
      new Set(sirens.map((s) => String(s).trim()).filter(Boolean)),
    );

    // ── 5. Requête Prisma directe (allaxDomain et siren = colonnes) ─
    const orConditions: Array<Record<string, unknown>> = [];
    if (domainsNorm.length > 0) {
      orConditions.push({ allaxDomain: { in: domainsNorm } });
    }
    if (sirensClean.length > 0) {
      orConditions.push({ siren: { in: sirensClean } });
    }

    const rows =
      orConditions.length === 0
        ? []
        : await this.prisma.lead.findMany({
            where: {
              workspaceId,
              OR: orConditions,
            },
            select: { allaxDomain: true, siren: true },
          });

    // ── 6. Agrège les identifiants présents (dédup, non nuls) ──────
    const existingDomains = new Set<string>();
    const existingSirens = new Set<string>();
    for (const row of rows) {
      if (row.allaxDomain) existingDomains.add(row.allaxDomain.toLowerCase());
      if (row.siren) existingSirens.add(row.siren);
    }

    return {
      existing_domains: Array.from(existingDomains),
      existing_sirens: Array.from(existingSirens),
    };
  }
}
