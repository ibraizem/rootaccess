import { ForbiddenException, Injectable, NotFoundException, Logger, forwardRef, Inject } from "@nestjs/common";
import { IsDateString, IsOptional, IsString, IsNumber } from 'class-validator';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import * as crypto from "crypto";
import { computeAllaxStoreKey } from './allax-store-key';
import { PrismaService } from "../prisma/prisma.service";
import { Lead, PrismaClient, CampaignStatus, CampaignType, OrderStatus } from "@prisma/client";
import { DynamicColumnService } from './dynamic-column.service';
import { ResendService } from "../mail/resend.service";
import { LeadActivityService } from "./lead-activity.service";
import { NotificationsService } from "../notifications/notifications.service";
import { ResultUnitService } from "../result-unit/result-unit.service";
import { RaApiService } from "../ra-api/ra-api.service";
import { ProcessResolutionService } from "./process-resolution.service";
import { ResultUnitOrchestratorService } from "../result-unit/result-unit-orchestrator.service";
import { AuditService } from "../audit/audit.service";
import { OnModuleInit } from "@nestjs/common";

export interface GoogleCandidate {
  placeId: string;
  name: string;
  formattedAddress: string;
  phone: string | null;
  website: string | null;
  rating: number;
  reviewCount: number;
  mapsUrl: string;
  photoUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  confidence: number;
}

const CORE_LEAD_FIELDS = [
  'contactName', 'company', 'email', 'phone', 'siren', 'siret',
  'address', 'city', 'postalCode', 'department', 'source',
  'status', 'score', 'frozenAt', 'createdBy', 'workspaceId',
  'processId', 'cdoId', 'assignedToId', 'trainingTrainerId',
  'enrichedData', 'enrichmentStatus', 'urssafSecurityCode', 'solvencyStatus',
  'manager', 'activite', 'siteWeb', 'territoire', 'codeNafApe',
  'dateCreationSirene', 'categorieEntreprise', 'gerant', 'noteGoogle',
  'nombreAvis', 'lienGoogleMaps', 'statutRge', 'typeQualification',
  'qualiteArtisanale', 'conventionsCollectives',
  'facebook', 'linkedin', 'instagram', 'description', 'services', 'equipe'
];

export interface PaginatedLeads {
  data: any[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UpdateLeadResult {
  lead: Lead;
  urCreated?: {
    urId: string;
    cdoId: string;
  };
}

const selectForList = {
  id: true,
  contactName: true,
  email: true,
  company: true,
  phone: true,
  siren: true,
  siret: true,
  urssafSecurityCode: true,
  solvencyStatus: true,
  complianceStatus: true,
  address: true,
  city: true,
  postalCode: true,
  department: true,
  status: true,
  score: true,
  latitude: true,
  longitude: true,
  source: true,
  enrichmentStatus: true,
  createdAt: true,
  updatedAt: true,
  isRge: true,
  artisanStatus: true,
  createdBy: true,
  frozenAt: true,
  customFields: true,
  manager: true,
  activite: true,
  siteWeb: true,
  territoire: true,
  codeNafApe: true,
  dateCreationSirene: true,
  categorieEntreprise: true,
  gerant: true,
  noteGoogle: true,
  nombreAvis: true,
  lienGoogleMaps: true,
  statutRge: true,
  typeQualification: true,
  qualiteArtisanale: true,
  conventionsCollectives: true,
  facebook: true,
  linkedin: true,
  instagram: true,
  description: true,
  services: true,
  equipe: true,
  enrichedData: true,
  marketInsights: true,
  certifications: true,
  rating: true,
  reviewCount: true,
  gmbUrl: true,
  cdoId: true,
  workspaceId: true,
  trainingTrainerId: true,
  tasks: {
    where: { processId: { not: null } },
    select: { status: true },
    take: 10,
  },
  resultUnits: {
    select: { id: true, status: true }
  },
  appointments: {
    select: { id: true, title: true, status: true, startTime: true, endTime: true }
  },
  campaigns: {
    select: {
      campaign: {
        select: {
          id: true,
          name: true,
          stage1Statuses: true,
          stage2Statuses: true,
          triggerStatus: true,
          step2TriggerStatus: true,
          process: {
            select: {
              id: true,
              name: true,
              stage1Name: true,
              stage2Name: true,
              stage1Statuses: true,
              stage2Statuses: true,
              productionSteps: true,
              triggerStatus: true,
              step2TriggerStatus: true,
              customStatuses: true
            }
          },
          order: {
            select: {
              process: {
                select: {
                  id: true,
                  name: true,
                  stage1Name: true,
                  stage2Name: true,
                  stage1Statuses: true,
                  stage2Statuses: true,
                  productionSteps: true,
                  triggerStatus: true,
                  step2TriggerStatus: true,
                  customStatuses: true
                }
              }
            }
          },
          cdo: {
            select: {
              id: true,
              processes: {
                where: { isActive: true },
                select: {
                  id: true,
                  name: true,
                  stage1Name: true,
                  stage2Name: true,
                  stage1Statuses: true,
                  stage2Statuses: true,
                  productionSteps: true,
                  triggerStatus: true,
                  step2TriggerStatus: true,
                  customStatuses: true
                },
                take: 1
              }
            }
          }
        }
      }
    },
    take: 5,
  },
  cdo: {
    select: {
      id: true,
      name: true,
      processes: {
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          stage1Name: true,
          stage2Name: true,
          stage1Statuses: true,
          stage2Statuses: true,
          productionSteps: true,
          triggerStatus: true,
          step2TriggerStatus: true,
          customStatuses: true
        },
        take: 1
      }
    }
  }
} as const;

@Injectable()
export class LeadsService implements OnModuleInit {
  private readonly logger = new Logger(LeadsService.name);
  private prisma: PrismaClient;

  async onModuleInit() {
    try {
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "isExcluded" BOOLEAN NOT NULL DEFAULT false`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "facebook" TEXT`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "linkedin" TEXT`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "instagram" TEXT`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "description" TEXT`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "services" TEXT`);
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "equipe" TEXT`);
      this.logger.log('Database synced: isExcluded + web scrape columns ensured on Lead table.');
    } catch (err) {
      this.logger.error('Failed to sync columns', err);
    }

    // Backfill one-shot : enrichedData → colonnes SQL — non-bloquant (fire-and-forget)
    this.backfillEnrichedDataToSqlColumns().catch((err) => {
      this.logger.error('Backfill enrichedData → SQL columns failed', err);
    });
  }

  /**
   * Backfill one-shot : lit enrichedData de tous les leads et remplit
   * les colonnes SQL qui sont encore NULL mais disponibles dans le JSON.
   */
  private async backfillEnrichedDataToSqlColumns(): Promise<void> {
    const batchSize = 200;
    let offset = 0;
    let totalUpdated = 0;

    while (true) {
      const leads = await this.prisma.lead.findMany({
        where: {
          enrichedData: { not: null },
          OR: [
            { noteGoogle: null },
            { nombreAvis: null },
            { lienGoogleMaps: null },
            { typeQualification: null },
            { qualiteArtisanale: null },
            { conventionsCollectives: null },
          ]
        },
        take: batchSize,
        skip: offset,
        orderBy: { createdAt: 'asc' },
      });

      if (leads.length === 0) break;

      for (const lead of leads) {
        const ed = lead.enrichedData && typeof lead.enrichedData === 'object'
          ? (lead.enrichedData as any)
          : {};
        const updateData: any = {};

        const pick = (obj: any, path: string) => path.split('.').reduce((o, k) => o?.[k], obj);

        if (!lead.noteGoogle && pick(ed, 'maps.rating')) {
          updateData.noteGoogle = String(ed.maps.rating);
        }
        if (!lead.nombreAvis && pick(ed, 'maps.reviewCount')) {
          updateData.nombreAvis = String(ed.maps.reviewCount);
        }
        if (!lead.lienGoogleMaps && pick(ed, 'maps.mapsUrl')) {
          updateData.lienGoogleMaps = ed.maps.mapsUrl;
        }
        if (!lead.typeQualification && pick(ed, 'sirene.complements.rge')) {
          updateData.typeQualification = 'RGE';
        }
        if (!lead.qualiteArtisanale && pick(ed, 'sirene.complements.qualification_artisan')) {
          updateData.qualiteArtisanale = `Artisanale (${ed.sirene.complements.qualification_artisan})`;
        }
        if (!lead.conventionsCollectives && pick(ed, 'sirene.conventions_collectives')) {
          const convs = ed.sirene.conventions_collectives;
          if (Array.isArray(convs)) {
            updateData.conventionsCollectives = convs.map((c: any) => `${c.idcc} - ${c.titre}`).join(' | ');
          }
        }

        if (Object.keys(updateData).length > 0) {
          await this.prisma.lead.update({
            where: { id: lead.id },
            data: updateData,
          });
          totalUpdated++;
        }
      }

      offset += batchSize;
      this.logger.log(`[Backfill] Processed ${offset} leads, updated ${totalUpdated} so far...`);
    }

    if (totalUpdated > 0) {
      this.logger.log(`[Backfill] Terminé — ${totalUpdated} leads mis à jour (enrichedData → SQL columns).`);
    } else {
      this.logger.log('[Backfill] Aucun lead à mettre à jour.');
    }
  }

  private processDynamicFields(data: any, existingCustomFields: any = {}) {
    const coreData: any = {};
    const customFields: any = (typeof existingCustomFields === 'object' && existingCustomFields)
      ? { ...existingCustomFields }
      : {};

    // Dispatch des nouvelles données
    Object.keys(data).forEach(key => {
      if (CORE_LEAD_FIELDS.includes(key)) {
        coreData[key] = data[key];
        // On ne nettoie le JSON que pour les champs qu'on est en train de mettre à jour en SQL
        // Cela évite de supprimer des données qui ne seraient présentes QUE dans le JSON (cas post-import)
        if (data[key] !== undefined && data[key] !== null) {
          delete customFields[key];
        }
      } else if (key === 'customFields' && typeof data.customFields === 'object') {
        // Fusionner si un objet customFields est directement passé
        Object.assign(customFields, data.customFields);
      } else if (!['campaignId', 'workspaceId', 'id', 'createdAt', 'updatedAt'].includes(key)) {
        // Rediriger les champs métier vers customFields JSON
        customFields[key] = data[key];
      }
    });

    return { coreData, customFields };
  }

  private mapLeadForFrontend(lead: any) {
    if (!lead) return null;
    const { customFields, ...rest } = lead;
    return {
      ...(typeof customFields === 'object' && customFields ? customFields : {}),
      ...rest,
      customFields: customFields // On conserve l'objet original pour la découverte de colonnes
    };
  }

  // Cache TTL 60s pour les statuts "gradués" (évite 2 queries par appel getAllLeads)
  private graduatedStatusesCache: { data: Set<string>; expiresAt: number } | null = null;
  private static readonly GRADUATED_CACHE_TTL_MS = 60_000;

  constructor(
    private prismaService: PrismaService,
    private resendService: ResendService,
    private activityService: LeadActivityService,
    private notificationsService: NotificationsService,
    private resultUnitService: ResultUnitService,
    private processResolutionService: ProcessResolutionService,
    private resultUnitOrchestrator: ResultUnitOrchestratorService,
    private auditService: AuditService,
    @InjectQueue('leads') private leadsQueue: Queue,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private dynamicColumnService: DynamicColumnService,
    private readonly raApi: RaApiService,
  ) {
    this.prisma = this.prismaService; // ← DÉCLARATION MANQUANTE
  }

  /// Cache mémoire `place_id → candidate` rempli par `enrichLeadWithGoogle`
  /// et lu par `applyGoogleCandidateToLead` / `createLeadFromGoogleCandidate`.
  /// Évite de re-fetcher les détails du candidat quand l'utilisateur clique
  /// "appliquer" depuis la modale. TTL 30 min, capacité 5000 entries (LRU FIFO
  /// simple — la 1ère ligne est evictée quand la map atteint le max).
  private static readonly GOOGLE_CANDIDATE_CACHE_MAX = 5000;
  private static readonly GOOGLE_CANDIDATE_TTL_MS = 30 * 60_000;
  private readonly googleCandidateCache = new Map<
    string,
    { candidate: GoogleCandidate; expiresAt: number }
  >();

  private cacheCandidate(candidate: GoogleCandidate): void {
    const now = Date.now();
    // Eviction simple : si full, on supprime le plus vieux (premier inséré).
    if (this.googleCandidateCache.size >= LeadsService.GOOGLE_CANDIDATE_CACHE_MAX) {
      const firstKey = this.googleCandidateCache.keys().next().value;
      if (firstKey) this.googleCandidateCache.delete(firstKey);
    }
    this.googleCandidateCache.set(candidate.placeId, {
      candidate,
      expiresAt: now + LeadsService.GOOGLE_CANDIDATE_TTL_MS,
    });
  }

  private getCachedCandidate(placeId: string): GoogleCandidate | null {
    const hit = this.googleCandidateCache.get(placeId);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      this.googleCandidateCache.delete(placeId);
      return null;
    }
    return hit.candidate;
  }

  /// Parse une adresse FR formatée Google Maps en composants structurés.
  /// Remplace l'ancien parsing approximatif (split simple sur `,`) qui
  /// cassait sur les rues avec virgule dans le nom, les codes postaux mal
  /// placés, et les arrondissements parisiens.
  ///
  /// Algorithme :
  /// 1. Split sur `,` puis trim
  /// 2. Drop le dernier segment s'il matche un pays connu (France, Belgique…)
  /// 3. Cherche le segment qui contient un code postal 5 digits FR
  /// 4. CP = la séquence de 5 chiffres ; ville = ce qu'il reste dans le segment
  /// 5. Tous les segments avant le segment CP+ville = la rue (joint)
  /// 6. Fallback : si pas de CP trouvé, retourne `{ address: full string }`
  private parseFrenchAddress(formatted: string): {
    address: string;
    postalCode: string | null;
    city: string | null;
  } {
    if (!formatted || !formatted.trim()) {
      return { address: '', postalCode: null, city: null };
    }
    const COUNTRIES = new Set([
      'france',
      'belgique',
      'belgium',
      'suisse',
      'switzerland',
      'luxembourg',
      'monaco',
    ]);
    let parts = formatted
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    // Drop pays final si présent.
    if (parts.length > 0 && COUNTRIES.has(parts[parts.length - 1].toLowerCase())) {
      parts = parts.slice(0, -1);
    }
    if (parts.length === 0) {
      return { address: '', postalCode: null, city: null };
    }
    // Cherche le segment avec un CP 5 digits (FR). Regex stricte : entouré
    // de word boundaries pour éviter de matcher un numéro de rue à 5 chiffres
    // ou un téléphone.
    const cpRe = /\b(\d{5})\b/;
    let cpSegmentIndex = -1;
    let cpValue: string | null = null;
    for (let i = parts.length - 1; i >= 0; i--) {
      const m = parts[i].match(cpRe);
      if (m) {
        cpSegmentIndex = i;
        cpValue = m[1];
        break;
      }
    }
    if (cpSegmentIndex === -1) {
      // Pas de CP détecté → adresse complète en address, pas de CP/ville.
      return { address: parts.join(', '), postalCode: null, city: null };
    }
    // Extrait la ville du segment CP : tout sauf le CP, trim, retire
    // arrondissements parisiens "8ᵉ Arrondissement" → garde "Paris".
    let citySegment = parts[cpSegmentIndex].replace(cpValue!, '').trim();
    citySegment = citySegment.replace(/\s+\d+(?:e|er|ème|ᵉ)\s+arrondissement$/i, '').trim();
    // Si la ville est dans le segment SUIVANT (cas où Google met le CP seul) :
    //   ["123 chemin X", "13119", "Saint-Savournin"] → CP=13119, ville=Saint-Savournin
    if (!citySegment && cpSegmentIndex + 1 < parts.length) {
      citySegment = parts[cpSegmentIndex + 1];
    }
    const city = citySegment || null;
    // L'adresse = tous les segments avant le segment CP.
    const address = parts.slice(0, cpSegmentIndex).join(', ').trim();
    return {
      address: address || parts[0], // fallback : 1er segment
      postalCode: cpValue,
      city,
    };
  }

  private static readonly NAF_MAPPING: Record<string, string> = {
    '43.21A': 'Électricité',
    '43.22A': 'Plomberie / Chauffage',
    '43.22B': 'Chauffage / Pompe à chaleur / Climatisation',
    '43.29Z': 'Autres travaux d\'installation (incl. Recherche de fuite)',
    '43.32A': 'Menuiserie Bois / PVC',
    '43.32B': 'Menuiserie Métallique / Serrurerie',
    '43.33Z': 'Pose de revêtements de sols et de murs',
    '43.34Z': 'Peinture / Vitrerie',
    '43.39Z': 'Autres travaux de finition / Bricolage',
    '43.91B': 'Couverture / Toiture',
    '43.99Z': 'Travaux de bâtiment spécialisés (incl. Pisciniste)',
    '81.29A': 'Dératisation / Désinsectisation / Nuisibles',
    '81.29Z': 'Dératisation / Désinsectisation / Nuisibles',
    '95.22Z': 'Réparation Électroménager',
    '41.20A': 'Construction (Tous corps d\'état)',
    '41.20B': 'Construction (Tous corps d\'état)',
    '43.11Z': 'Démolition',
    '43.12A': 'Terrassement courant',
    '43.31Z': 'Plâtrerie',
    '43.91A': 'Charpente',
    '81.21Z': 'Nettoyage courant des bâtiments',
    '88.99B': 'Action sociale sans hébergement n.c.a.',
    '37.00Z': 'Collecte et traitement des eaux usées',
    '78.30Z': 'Autre mise à disposition de ressources humaines',
    '81.22Z': 'Autres activités de nettoyage des bâtiments et nettoyage industriel',
  };

  private async getGraduatedStatuses(): Promise<Set<string>> {
    const now = Date.now();
    if (this.graduatedStatusesCache && this.graduatedStatusesCache.expiresAt > now) {
      return this.graduatedStatusesCache.data;
    }

    const activeProcesses = await this.prisma.process.findMany({
      where: { isActive: true },
      select: { step2TriggerStatus: true, triggerStatus: true, stage2Statuses: true }
    });

    const graduated = new Set<string>();
    activeProcesses.forEach(p => {
      if (p.step2TriggerStatus) graduated.add(p.step2TriggerStatus);
      if (p.triggerStatus) graduated.add(p.triggerStatus);
      if (p.stage2Statuses && Array.isArray(p.stage2Statuses)) {
        (p.stage2Statuses as string[]).forEach(s => graduated.add(s));
      }
    });

    this.graduatedStatusesCache = { data: graduated, expiresAt: now + LeadsService.GRADUATED_CACHE_TTL_MS };
    return graduated;
  }

  async getLeadById(id: string): Promise<Lead | null> {
    return this.prisma.lead.findUnique({ where: { id } });
  }

  async findOne(id: string): Promise<any> {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        resultUnits: {
          select: {
            id: true,
            status: true,
            createdAt: true,
          }
        },
        appointments: {
          select: {
            id: true,
            status: true,
            startTime: true,
            title: true,
          }
        }
      }
    });

    if (!lead) return null;
    return this.mapLeadForFrontend(lead);
  }

  async scheduleMeeting(leadId: string, agentId: string): Promise<{ bookingUrl: string }> {
    this.logger.log(`Initiating meeting scheduling for lead ${leadId} by agent ${agentId}`);
    // Placeholder for new native scheduling logic
    return { bookingUrl: '' };
  }


  async sendEmail(id: string, subject: string, content: string, userId?: string, templateId?: string) {
    await this.leadsQueue.add('send-email', {
      id,
      subject,
      content,
      userId,
      templateId
    });
    return { success: true, message: 'Email queued for sending' };
  }

  async processSendEmail(id: string, subject: string, content: string, userId?: string, templateId?: string) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException("Lead not found");
    if (!lead.email) throw new Error("Lead has no email address");

    const response = await this.resendService.sendEmail(
      lead.email,
      subject,
      content,
    );

    const responseData = response as any;
    // Resend API returns { data: { id: ... } }
    // Our simulation returns { id: 'simulated_...' }
    const emailId = responseData?.data?.id || responseData?.id;

    if (emailId) {
      await this.activityService.logEmailSent(id, subject, emailId, userId);
    } else {
      console.warn(`[LeadsService] Failed to get email ID from Resend response`, responseData);
    }

    return response;
  }

  async sendSms(id: string, message: string, userId?: string) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException("Lead not found");
    if (!lead.phone) throw new Error("Lead has no phone number");

    // Here you would integrate with an SMS provider (like Onoff API, Twilio, etc)
    // For now, we simulate the send and log it immediately.
    this.logger.log(`[SIMULATION] Sending SMS to ${lead.phone}: "${message}"`);

    await this.activityService.createActivity({
      leadId: id,
      type: "SMS" as any,
      title: `SMS Envoyé`,
      description: message,
      metadata: { phone: lead.phone, status: 'DELIVERED', outcome: 'DELIVERED' },
      createdBy: userId,
    });

    return { success: true, message: 'SMS envoyé avec succès' };
  }

  async getAllLeads(
    campaignId?: string,
    page: number = 1,
    limit: number = 50,
    status?: string | string[],
    cdoId?: string,
    sortBy?: string,
    sortDir?: string,
    search?: string,
    processId?: string,
    workspaceId?: string,
    includeFrozen: boolean = false,
    userRole?: string,
    filters?: string,
  ): Promise<PaginatedLeads> {
    const structuralWhere: any = { isExcluded: false };

    let parsedFilters: Record<string, string | string[]> = {};
    if (filters) {
      try {
        parsedFilters = JSON.parse(filters);
      } catch (e) {
        this.logger.warn(`Failed to parse filters: ${filters}`);
      }
    }

    if (!includeFrozen) {
      structuralWhere.frozenAt = null;
      if (!status) {
        const graduatedStatuses = await this.getGraduatedStatuses();
        if (graduatedStatuses.size > 0) {
          structuralWhere.status = { notIn: Array.from(graduatedStatuses) };
        }
      }
    }

    if (userRole !== 'SUPER_ADMIN') {
      if (!workspaceId) throw new ForbiddenException("Sécurité V11 : workspaceId manquant.");
      structuralWhere.workspaceId = workspaceId;
    } else if (workspaceId && workspaceId !== 'all') {
      structuralWhere.workspaceId = workspaceId;
    }

    if (processId) {
      structuralWhere.campaigns = { some: { campaign: { processId: processId } } };
    }

    if (status) {
      const statusArray = Array.isArray(status) ? status : status.split(',').map(s => s.trim());
      if (statusArray.length > 0) {
        structuralWhere.status = { in: statusArray };
      }
    }

    if (cdoId && cdoId !== "all") {
      structuralWhere.cdoId = cdoId;
    }

    if (search) {
      structuralWhere.AND = structuralWhere.AND || [];
      structuralWhere.AND.push({
        OR: [
          { contactName: { contains: search, mode: "insensitive" as const } },
          { email: { contains: search, mode: "insensitive" as const } },
          { company: { contains: search, mode: "insensitive" as const } },
          { phone: { contains: search, mode: "insensitive" as const } },
          { city: { contains: search, mode: "insensitive" as const } },
          { siren: { contains: search, mode: "insensitive" as const } },
          { siret: { contains: search, mode: "insensitive" as const } },
          { department: { contains: search, mode: "insensitive" as const } },
          { source: { contains: search, mode: "insensitive" as const } },
          { status: { contains: search, mode: "insensitive" as const } }
        ]
      });
    }

    const sqlFields = [...CORE_LEAD_FIELDS, 'createdAt', 'updatedAt', 'id'];
    const orderByDir = sortDir === "asc" ? "asc" : "desc";
    const hasAnyFilter = Object.keys(parsedFilters).length > 0;
    const isExplicitSort = !!sortBy || hasAnyFilter;
    const MAX_IN_MEMORY_SORT = 20000;

    const normalize = (v: any) => {
      if (v == null) return '';
      const s = String(v).trim();
      return (s === '' || s === '-') ? '' : s;
    };

    const campaignFilter = [
      { campaigns: { some: { campaign: { status: { not: 'ARCHIVED' } } } } },
      { campaigns: { none: {} } },
    ];

    const applyContext = (w: any) => {
      const withCampaign = (campaignId && campaignId !== "all")
        ? { ...w, campaigns: { some: { campaignId } } }
        : (w.OR
          ? { AND: [{ OR: w.OR }, { OR: campaignFilter }], ...Object.fromEntries(Object.entries(w).filter(([k]) => k !== 'OR')) }
          : { ...w, OR: campaignFilter });
      return withCampaign;
    };

    const runCount = async (whereClause: any) => {
      return this.prisma.lead.count({ where: applyContext(whereClause) });
    };

    const runFindMany = async (whereClause: any, take: number, skipVal: number, orderByClause: any) => {
      return (this.prisma as any).lead.findMany({
        where: applyContext(whereClause),
        take,
        skip: skipVal,
        orderBy: orderByClause,
        select: selectForList
      });
    };

    if (hasAnyFilter) {
      const filterConditions: any[] = [];
      Object.entries(parsedFilters).forEach(([key, value]) => {
        const values = Array.isArray(value) ? value : (value !== undefined && value !== null ? [String(value)] : []);
        if (values.length === 0) return;

        const hasEmpty = values.includes('');
        const otherValues = values.filter(v => v !== '');

        if (CORE_LEAD_FIELDS.includes(key) || ['createdAt', 'updatedAt', 'id'].includes(key)) {
          const orConditions: any[] = [];
          if (hasEmpty) orConditions.push({ [key]: null }, { [key]: '' }, { [key]: '-' });
          if (otherValues.length > 0) orConditions.push({ [key]: { in: otherValues } });

          if (orConditions.length === 1) filterConditions.push(orConditions[0]);
          else if (orConditions.length > 1) filterConditions.push({ OR: orConditions });
        } else {
          const conditions: any[] = otherValues.map((v) => ({
            customFields: { path: [key], equals: v }
          }));
          if (hasEmpty) {
            // Utiliser plusieurs conditions pour capturer tous les cas de champs vides dans JSON
            conditions.push(
              { customFields: { path: [key], equals: '' } },
              { customFields: { path: [key], equals: null } },
              { customFields: { path: [key], equals: '-' } },
              { customFields: { not: { path: [key] } } }  // Champ inexistant dans JSON
            );
          }
          if (conditions.length === 1) filterConditions.push(conditions[0]);
          else if (conditions.length > 1) filterConditions.push({ OR: conditions });
        }
      });
      if (filterConditions.length > 0) {
        structuralWhere.AND = structuralWhere.AND || [];
        structuralWhere.AND.push(...filterConditions);
      }
    }

    if (isExplicitSort) {
      const totalPool = await runCount(structuralWhere);
      const take = Math.min(MAX_IN_MEMORY_SORT, totalPool);
      const rawLeads = take > 0 ? await runFindMany(structuralWhere, take, 0, { createdAt: 'desc' }) : [];
      let mapped = rawLeads.map((l: any) => this.mapLeadForFrontend(l));

      if (hasAnyFilter) {
        mapped = mapped.filter((lead: any) => {
          return Object.entries(parsedFilters).every(([key, filterValue]) => {
            const values = Array.isArray(filterValue) ? filterValue : (filterValue !== undefined && filterValue !== null ? [String(filterValue)] : []);
            if (values.length === 0) return true;
            const leadVal = lead[key] ?? lead.customFields?.[key];
            return values.includes(normalize(leadVal));
          });
        });
      }

      if (sortBy) {
        mapped.sort((a, b) => {
          const valA = normalize(a[sortBy] ?? a.customFields?.[sortBy]);
          const valB = normalize(b[sortBy] ?? b.customFields?.[sortBy]);
          if (valA === valB) return 0;
          if (valA === '') return 1;
          if (valB === '') return -1;
          const numA = Number(valA);
          const numB = Number(valB);
          if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
            return orderByDir === "asc" ? numA - numB : numB - numA;
          }
          const res = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
          return orderByDir === "asc" ? res : -res;
        });
      }

      const total = mapped.length;
      const skip = (page - 1) * limit;
      return {
        data: mapped.slice(skip, skip + limit),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      };
    }

    const total = await runCount(structuralWhere);
    const orderBy = (sortBy && sqlFields.includes(sortBy)) ? { [sortBy]: orderByDir } : { createdAt: 'desc' };
    const leads = await runFindMany(structuralWhere, limit, (page - 1) * limit, orderBy);

    return {
      data: leads.map((l: any) => this.mapLeadForFrontend(l)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    };
  }

  /**
   * Retourne les valeurs distinctes + effectifs pour une colonne (dropdown filtres).
   * Les autres filtres sont appliqués pour que les options reflètent le contexte actuel.
   */
  async getFilterOptions(
    columnKey: string,
    campaignId?: string,
    processId?: string,
    workspaceId?: string,
    userRole?: string,
    status?: string | string[],
    filters?: string,
    search?: string,
  ): Promise<{ value: string; count: number }[]> {
    const where: any = { isExcluded: false, frozenAt: null };

    if (userRole !== 'SUPER_ADMIN') {
      if (!workspaceId) throw new ForbiddenException("Sécurité V11 : workspaceId manquant.");
      where.workspaceId = workspaceId;
    } else if (workspaceId && workspaceId !== 'all') {
      where.workspaceId = workspaceId;
    }

    if (processId) {
      where.campaigns = { some: { campaign: { processId } } };
    }
    if (status) {
      const statusArray = Array.isArray(status) ? status : status.split(',').map((s: string) => s.trim());
      if (statusArray.length > 0) where.status = { in: statusArray };
    }

    let parsedFilters: Record<string, string | string[]> = {};
    if (filters) {
      try {
        parsedFilters = JSON.parse(filters);
      } catch {
        // ignore
      }
    }
    // Exclure la colonne courante pour avoir toutes les valeurs possibles dans le contexte
    const { [columnKey]: _, ...restFilters } = parsedFilters;
    parsedFilters = restFilters;

    if (Object.keys(parsedFilters).length > 0) {
      const filterConditions: any[] = [];
      Object.entries(parsedFilters).forEach(([key, value]) => {
        const values = Array.isArray(value) ? value : (value !== undefined && value !== null ? [String(value)] : []);
        if (values.length === 0) return;

        const hasEmpty = values.includes('');
        const otherValues = values.filter(v => v !== '');

        if (CORE_LEAD_FIELDS.includes(key) || key === 'createdAt' || key === 'updatedAt' || key === 'id') {
          const orConditions: any[] = [];
          if (hasEmpty) {
            orConditions.push({ [key]: null }, { [key]: '' }, { [key]: '-' });
          }
          if (otherValues.length > 0) {
            orConditions.push({ [key]: { in: otherValues } });
          }
          if (orConditions.length === 1) {
            filterConditions.push(orConditions[0]);
          } else if (orConditions.length > 1) {
            filterConditions.push({ OR: orConditions });
          }
        } else {
          // Pour les colonnes custom, on utilise une approche plus robuste pour les valeurs vides
          const conditions: any[] = otherValues.map((v) => ({
            customFields: { path: [key], equals: v }
          }));
          if (hasEmpty) {
            // Utiliser plusieurs conditions pour capturer tous les cas de champs vides dans JSON
            conditions.push(
              { customFields: { path: [key], equals: '' } },
              { customFields: { path: [key], equals: null } },
              { customFields: { path: [key], equals: '-' } },
              { customFields: { not: { path: [key] } } }  // Champ inexistant dans JSON
            );
          }
          if (conditions.length === 1) {
            filterConditions.push(conditions[0]);
          } else if (conditions.length > 1) {
            filterConditions.push({ OR: conditions });
          }
        }
      });
      if (filterConditions.length > 0) {
        where.AND = filterConditions;
      }
    }

    if (search) {
      const searchCondition = {
        OR: [
          { contactName: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
          { company: { contains: search, mode: 'insensitive' as const } },
        ],
      };
      where.AND = where.AND || [];
      where.AND.push(searchCondition);
    }

    const applyCampaignWhere = (w: any) => {
      if (campaignId && campaignId !== 'all') {
        return { ...w, campaigns: { some: { campaignId } } };
      }
      const campaignFilter = [
        { campaigns: { some: { campaign: { status: { not: 'ARCHIVED' } } } } },
        { campaigns: { none: {} } },
      ];
      return w.OR
        ? { AND: [{ OR: w.OR }, { OR: campaignFilter }], ...Object.fromEntries(Object.entries(w).filter(([k]) => k !== 'OR')) }
        : { ...w, OR: campaignFilter };
    };

    const sqlFields = [...CORE_LEAD_FIELDS, 'createdAt', 'updatedAt', 'id'];
    const isCoreColumn = sqlFields.includes(columnKey);
    const hasAnyFilter = Object.keys(parsedFilters).length > 0;

    const normalize = (v: any) => {
      if (v == null) return '';
      const s = String(v).trim();
      return (s === '' || s === '-') ? '' : s;
    };

    // Si on a des filtres, on doit filtrer en mémoire pour être robuste (clés JSON manquantes, tirets, etc.)
    // MAIS nous passons d'abord les filtres au backend SQL (Prisma) pour ne pas rater les leads si la base est grande.
    if (hasAnyFilter) {
      const baseWhere = applyCampaignWhere(where);

      const selectAllCores = CORE_LEAD_FIELDS.reduce((acc: any, f) => {
        acc[f] = true;
        return acc;
      }, { id: true, customFields: true, createdAt: true, updatedAt: true });

      const leads = await (this.prisma as any).lead.findMany({
        where: baseWhere,
        select: selectAllCores,
        take: 20000,
      });

      // Filtrage en mémoire du contexte (ce qui réduit les options des autres colonnes)
      let filtered = leads.map(l => this.mapLeadForFrontend(l));
      filtered = filtered.filter((lead: any) => {
        return Object.entries(parsedFilters).every(([key, value]) => {
          const values = Array.isArray(value) ? value : [String(value)];
          if (values.length === 0) return true;
          const leadVal = lead[key] ?? lead.customFields?.[key];
          return values.includes(normalize(leadVal));
        });
      });

      // Agrégations
      const aggregatedCounts = new Map<string, number>();
      for (const lead of filtered) {
        const leadVal = lead[columnKey] ?? lead.customFields?.[columnKey];
        const val = normalize(leadVal);
        aggregatedCounts.set(val, (aggregatedCounts.get(val) ?? 0) + 1);
      }

      return Array.from(aggregatedCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    }

    // Cas sans filtre : on peut utiliser le SQL pour la performance sur les Core Columns
    const baseWhere = applyCampaignWhere(where);
    if (isCoreColumn) {
      const col = columnKey as any;
      const rows = await (this.prisma as any).lead.groupBy({
        by: [col],
        where: baseWhere,
        _count: { id: true },
      });

      const aggregatedCounts = new Map<string, number>();
      for (const row of rows) {
        const val = normalize(row[col]);
        aggregatedCounts.set(val, (aggregatedCounts.get(val) ?? 0) + row._count.id);
      }

      return Array.from(aggregatedCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    } else {
      const leads = await (this.prisma as any).lead.findMany({
        where: baseWhere,
        select: { customFields: true },
        take: 20000,
      });
      const counts = new Map<string, number>();
      for (const lead of leads) {
        // Vérifier si le champ existe dans les customFields
        const hasField = lead.customFields && columnKey in lead.customFields;
        let val = '';

        if (hasField) {
          val = normalize(lead.customFields[columnKey]);
        } else {
          // Champ inexistant = considéré comme vide
          val = '';
        }

        counts.set(val, (counts.get(val) ?? 0) + 1);
      }
      return Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    }
  }

  async createLead(data: any): Promise<Lead> {
    // Résolution du statut initial depuis le process de la campagne
    let initialStatus = data.status || null;
    if (!data.status && data.campaignId) {
      try {
        const camp = await this.prisma.campaign.findUnique({
          where: { id: data.campaignId },
          select: {
            process: { select: { stage1Statuses: true } },
            cdo: { select: { processes: { where: { isActive: true }, select: { stage1Statuses: true }, take: 1 } } }
          }
        });
        const proc = camp?.process || camp?.cdo?.processes?.[0];
        if (proc?.stage1Statuses && Array.isArray(proc.stage1Statuses) && (proc.stage1Statuses as string[]).length > 0) {
          initialStatus = (proc.stage1Statuses as string[])[0];
        }
      } catch (e) {
        this.logger.warn('Could not resolve initial status from process', (e as Error).message);
      }
    }

    const { coreData, customFields } = this.processDynamicFields(data);

    const lead = await (this.prisma as any).lead.create({
      data: {
        ...coreData,
        status: initialStatus,
        workspaceId: data.workspaceId,
        customFields,
      },
    });

    if (data.campaignId) {
      await (this.prisma as any).campaignLead.create({
        data: {
          campaignId: data.campaignId,
          leadId: lead.id,
        },
      });
    }

    try {
      const admins = await this.prisma.user.findMany({
        where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] } },
        select: { id: true }
      });

      const notificationPayload = {
        title: 'Nouveau Lead Importé',
        message: `Un nouveau lead de ${lead.company} (${lead.contactName}) a été ajouté.`,
        linkLabel: 'Voir le lead',
        linkUrl: `/leads`
      };

      Promise.allSettled(
        admins.map(admin => this.notificationsService.notifyUser(admin.id, 'newLeads', notificationPayload))
      ).catch(err => this.logger.error('Échec des notifications de création de lead', err.stack));

      // Audit Log
      await this.auditService.log({
        userId: lead.createdBy || 'SYSTEM',
        action: 'LEAD_CREATED',
        targetId: lead.id,
        targetType: 'Lead',
        metadata: { email: lead.email, company: lead.company }
      });

    } catch (err) {
      this.logger.warn('Erreur lors de la récupération des admins pour notification', err.stack);
    }

    return this.mapLeadForFrontend(lead);
  }

  async updateLead(id: string, data: any, user?: any): Promise<UpdateLeadResult> {
    const updateData: any = { ...data };

    const existingLead = await (this.prisma as any).lead.findUnique({ where: { id } });

    if (existingLead?.frozenAt) {
      // Liste des champs autorisés même si le lead est figé (Rapport d'entretien et Formation)
      const allowedFields = [
        'interviewedBy', 'interviewDate', 'rejectionReason', 'rejectionComment',
        'qualifications', 'currentClients', 'subcontracting', 'companySeniority',
        'workType', 'materialSuppliers', 'emergencyInterventions', 'rates',
        'avgLeadTime', 'afterSalesTime', 'experienceTime', 'noteET',
        'recruiterFeeling', 'expressionCapacity', 'dynamism', 'motivation',
        'interviewNotes', 'trainingStatus', 'trainingDate', 'trainingTrainerId',
        'trainingDuration', 'customFields' // Ajouté pour autoriser les champs personnalisés
      ];

      const attemptedFields = Object.keys(updateData);
      const isTryingToUpdateForbiddenFields = attemptedFields.some(field => !allowedFields.includes(field));

      if (isTryingToUpdateForbiddenFields) {
        throw new ForbiddenException('Ce lead est figé car il possède une Unité de Résultat active. Les modifications des informations d\'identité sont interdites.');
      }
    }

    // Résolution unique du Process (au lieu de 3 appels séquentiels)
    let resolution: any = null;
    let triggerStatusForCheck = null;
    try {
      resolution = await this.processResolutionService.resolveForLead(id);
      if (resolution?.process?.triggerStatus) {
        triggerStatusForCheck = resolution.process.triggerStatus;
      }
    } catch (e) {
      this.logger.warn(`Process resolution failed for lead ${id}`, (e as Error).message);
    }

    if (existingLead && updateData.status && updateData.status !== existingLead.status) {
      if (existingLead.status === triggerStatusForCheck) {
        if (user?.role !== 'SUPER_ADMIN') {
          throw new ForbiddenException(`Seul un SUPER_ADMIN peut modifier un lead au statut ${triggerStatusForCheck}.`);
        }

        const existingUR = await this.prisma.resultUnit.findFirst({ where: { leadId: id } });

        if (existingUR && existingUR.status === 'VALIDATED') {
          throw new ForbiddenException(`ACTION BLOQUÉE : L'Unité de Résultat est VALIDÉE et immortelle. Impossible de modifier le lead.`);
        }

        try {
          await this.prisma.resultUnit.deleteMany({
            where: { leadId: id }
          });

          await this.activityService.createActivity({
            leadId: id,
            type: 'STATUS_CHANGE' as any,
            title: 'Unité de Résultat Supprimée',
            description: `Statut modifié depuis ${triggerStatusForCheck} vers ${updateData.status} par SUPER_ADMIN. L'Unité de Résultat a été supprimée.`,
            createdBy: user.id
          });

        } catch (e) {
          console.error('Error deleting UR during status regression:', e);
        }
      } else {
        // Log status change normally
        await this.activityService.logStatusChange(
          id,
          existingLead.status,
          updateData.status,
          user?.id
        );
      }
    }

    // Identify if interview fields are being updated
    const interviewFields = [
      'interviewedBy', 'interviewDate', 'rejectionReason', 'rejectionComment',
      'qualifications', 'currentClients', 'subcontracting', 'companySeniority',
      'workType', 'materialSuppliers', 'emergencyInterventions', 'rates',
      'avgLeadTime', 'afterSalesTime', 'experienceTime', 'noteET',
      'recruiterFeeling', 'expressionCapacity', 'dynamism', 'motivation',
      'interviewNotes', 'trainingStatus', 'trainingDate', 'trainingTrainerId', 'trainingDuration'
    ];

    const updatedInterviewFields = Object.keys(updateData).filter(key => interviewFields.includes(key));
    if (updatedInterviewFields.length > 0) {
      await this.activityService.createActivity({
        leadId: id,
        type: 'NOTE' as any,
        title: 'Rapport d\'entretien mis à jour',
        description: `Modification des champs : ${updatedInterviewFields.join(', ')}`,
        createdBy: user?.id
      });
    }

    const { coreData, customFields } = this.processDynamicFields(
      updateData,
      existingLead?.customFields || {}
    );

    const updatedLead = await (this.prisma as any).lead.update({
      where: { id },
      data: {
        ...coreData,
        customFields,
      },
    });

    let urResult: { urId: string } | null = null;

    // Réutilisation de la résolution déjà effectuée (0 query supplémentaire)
    if (updateData.status && existingLead?.status !== updateData.status) {
      const shouldTriggerUR = updateData.status === triggerStatusForCheck;

      if (shouldTriggerUR && resolution) {
        urResult = await this.handleLeadTriggerStatus(updatedLead, triggerStatusForCheck, resolution);
      }
    }

    // Audit Log
    await this.auditService.log({
      userId: user?.id || updatedLead.createdBy || 'SYSTEM',
      action: 'LEAD_UPDATED',
      targetId: id,
      targetType: 'Lead',
      metadata: updateData
    });

    // Récupérer le lead complet avec toutes ses relations (comme dans getAllLeads)
    // pour que le frontend reçoive un objet cohérent et complet.
    const fullUpdatedLead = await (this.prisma as any).lead.findUnique({
      where: { id },
      select: selectForList
    });

    if (!fullUpdatedLead) {
      throw new NotFoundException(`Lead ${id} introuvable après mise à jour.`);
    }

    return {
      lead: this.mapLeadForFrontend(fullUpdatedLead),
      urCreated: urResult ? {
        urId: urResult.urId,
        cdoId: resolution?.cdoId
      } : undefined
    };
  }

  private async handleLeadTriggerStatus(lead: Lead, triggerStatus: string, preResolved?: any): Promise<{ urId: string } | null> {
    const resolution = preResolved || await this.processResolutionService.resolveForLead(lead.id);

    if (!resolution) {
      console.warn(`Lead ${lead.id} reached ${triggerStatus} but could not resolve CDO or active Process.`);
      return null;
    }

    const { cdoId, process } = resolution;

    let campaignId = '';
    try {
      const leadCampaigns = await this.prisma.campaignLead.findMany({
        where: { leadId: lead.id },
        select: { campaignId: true },
        take: 1
      });
      campaignId = leadCampaigns[0]?.campaignId || '';

      // Fallback robuste : si la piste n'a pas de campagne assignée, 
      // on récupère une campagne qui utilise ce CDO ou Process pour satisfaire la contrainte FK
      if (!campaignId) {
        const fallbackCampaign = await this.prisma.campaign.findFirst({
          where: {
            OR: [
              { processId: process.id },
              { cdoId: cdoId }
            ]
          },
          select: { id: true }
        });
        if (fallbackCampaign) {
          campaignId = fallbackCampaign.id;
        } else {
          // Si vraiment aucune campagne n'existe, on ne peut pas créer la ResultUnit via FK
          console.warn(`Impossible de trouver une campagne de fallback (FK) pour l'UR du lead ${lead.id}`);
          throw new Error("Aucune campagne disponible pour associer l'Unité de Résultat.");
        }
      }
    } catch (e) {
      console.warn('Could not resolve campaign for UR creation:', e);
      return null;
    }

    const existingUR = await this.prisma.resultUnit.findFirst({
      where: { leadId: lead.id }
    });

    if (existingUR) {
      console.log('Result Unit already exists for this lead.');
      return { urId: existingUR.id };
    }

    try {
      const ur = await this.resultUnitOrchestrator.create({
        cdoId: cdoId,
        leadId: lead.id,
        campaignId: campaignId,
        processId: process.id,
        // checklistTemplateId: process.checklistTemplateId // I need to check if this exists in process
      }, lead.id, 'LEAD_STATUS_TRIGGER'); // lead.id as actorId for now, or 'SYSTEM'

      const processName = process.id;
      await this.activityService.createActivity({
        leadId: lead.id,
        type: 'STATUS_CHANGE',
        title: 'Unité de Résultat Créée',
        description: `Le passage au statut ${triggerStatus} a déclenché la création automatique d'une Unité de Résultat (${processName}).`,
      });

      console.log(`UR Auto-created for lead ${lead.id}`);
      return { urId: ur.id };
    } catch (err: any) {
      console.error(`====== CRITICAL ERROR: Failed to auto-create UR for lead ${lead.id} ======`);
      console.error(err.message);
      console.error(err.stack);
      console.error(`===================================================================`);
      return null;
    }
  }

  async excludeLeadsBulk(ids: string[], user?: any) {
    const result = await (this.prisma as any).lead.updateMany({
      where: { id: { in: ids } },
      data: {
        status: 'HORS_CIBLE',
        isExcluded: true
      }
    });

    for (const id of ids) {
      await this.activityService.createActivity({
        leadId: id,
        type: 'STATUS_CHANGE' as any,
        title: 'Lead Exclu',
        description: `Lead marqué comme Hors Cible et exclu de la vue habituelle.`,
        createdBy: user?.id
      });
    }

    return result;
  }

  async updateLeadsStatusBulk(ids: string[], status: string, user?: any) {
    if (status === 'HORS_CIBLE') {
      return this.excludeLeadsBulk(ids, user);
    }

    const results = [];
    for (const id of ids) {
      try {
        const result = await this.updateLead(id, { status }, user);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to bulk update status for lead ${id}: ${error.message}`);
      }
    }
    return { count: results.length };
  }

  async deleteLead(id: string): Promise<Lead | null> {
    try {
      return await (this.prisma as any).lead.delete({
        where: { id },
      });
    } catch (error: any) {
      if (error.code === 'P2025') {
        console.warn(`Lead with ID ${id} not found for deletion.`);
        return null;
      }
      throw error;
    }
  }

  async deleteLeadsBulk(ids: string[]): Promise<{ count: number }> {
    return (this.prisma as any).lead.deleteMany({
      where: {
        id: { in: ids },
      },
    });
  }

  async resolveProcessForLead(leadId: string) {
    return this.processResolutionService.resolveForLead(leadId);
  }

  async allaxCampaignInject(
    userId: string,
    workspaceId: string,
    body: {
      campaignName: string;
      targetUR?: number;
      deadlineMonths?: number;
      cdoId?: string;
      processId?: string;
      leads: any[];
    }
  ) {
    const { campaignName, targetUR = 100, deadlineMonths = 1, cdoId, processId, leads } = body;

    return this.prismaService.$transaction(async (tx) => {
      // 1. Resolve or create CDO
      let finalCdoId = cdoId;
      if (!finalCdoId) {
        const existingCdo = await tx.cdo.findFirst({
          where: { workspaceId }
        });
        if (existingCdo) {
          finalCdoId = existingCdo.id;
        } else {
          const user = await tx.user.findUnique({ where: { id: userId }, select: { name: true } });
          const cdoName = user?.name ? `Client ${user.name}` : "Client Allax";
          const newCdo = await tx.cdo.create({
            data: {
              name: cdoName,
              workspaceId
            }
          });
          finalCdoId = newCdo.id;
        }
      }

      // 2. Resolve or create Process
      let finalProcessId = processId;
      if (!finalProcessId) {
        const existingProcess = await tx.process.findFirst({
          where: { workspaceId, cdoId: finalCdoId, isActive: true }
        });
        if (existingProcess) {
          finalProcessId = existingProcess.id;
        } else {
          const newProcess = await tx.process.create({
            data: {
              workspaceId,
              cdoId: finalCdoId,
              name: 'Prospection Allax',
              code: 'PROSPECTION_ALLAX_' + Math.floor(1000 + Math.random() * 9000),
              unitPriceHT: 0,
              customStatuses: ['NEW', 'CONTACTED', 'INTERVIEW', 'VALIDATED', 'REJECTED'],
              stage1Statuses: ['NEW', 'CONTACTED'],
              stage2Statuses: ['INTERVIEW', 'VALIDATED'],
              triggerStatus: 'VALIDATED',
              type: 'PROSPECTION',
              slaTargetMin: 0,
              productionSteps: []
            }
          });
          finalProcessId = newProcess.id;
        }
      }

      // Dates calculation
      const startDate = new Date();
      const endDate = new Date();
      endDate.setMonth(endDate.getMonth() + deadlineMonths);

      // 3. Create Order
      const order = await tx.order.create({
        data: {
          name: `Commande Allax — ${campaignName}`,
          cdoId: finalCdoId,
          processId: finalProcessId,
          targetUR,
          producedUR: 0,
          startDate,
          endDate,
          workspaceId,
          status: 'DRAFT'
        }
      });

      // 4. Create Campaign
      const campaign = await tx.campaign.create({
        data: {
          name: campaignName,
          description: `Campagne créée automatiquement depuis Allax Lead.`,
          startDate,
          endDate,
          status: 'ACTIVE',
          type: 'EMAIL',
          orderId: order.id,
          processId: finalProcessId,
          cdoId: finalCdoId,
          workspaceId
        }
      });

      // 5. Ingest and link leads
      let upsertedCount = 0;
      const upsertedLeadIds: string[] = [];

      for (const lead of leads) {
        const rawDomain = lead.domain || '';
        const allaxDomain = rawDomain
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/^www\./, '')
          .replace(/\/.*$/, '')
          .trim() || null;

        // Clé magasin (et non domaine) : permet d'injecter des magasins
        // distincts d'une même enseigne sans qu'ils s'écrasent.
        const allaxStoreKey = computeAllaxStoreKey(lead, allaxDomain);
        if (!allaxStoreKey) continue;

        const primaryContact = lead.contacts?.[0] ?? {};
        const company = lead.company ?? {};
        const signals = lead.signals ?? { tech_stack: [], intent_signals: [] };

        const createdOrUpdatedLead = await tx.lead.upsert({
          where: {
            workspaceId_allaxStoreKey: {
              workspaceId,
              allaxStoreKey,
            },
          },
          create: {
            workspaceId,
            allaxDomain,
            allaxStoreKey,
            allaxJobId: lead.job_id || null,
            allaxExtractedAt: new Date(),
            allaxIntentScore: signals.intent_score ?? null,
            allaxIndustryFit: signals.industry_fit_score ?? null,
            allaxSizeFit: signals.size_fit_score ?? null,
            allaxIsHiring: signals.is_hiring ?? null,
            allaxSignals: signals.intent_signals ?? [],
            allaxData: lead as any,
            contactName: primaryContact.name ?? company.dirigeant ?? null,
            company: company.name ?? null,
            email: primaryContact.email ?? null,
            phone: primaryContact.phone ?? company.phone ?? lead.phones?.[0]?.number ?? null,
            siret: primaryContact.siret ?? company.siret ?? null,
            siren: primaryContact.siren ?? company.siren ?? null,
            address: primaryContact.address ?? lead.address ?? null,
            siteWeb: company.website ?? null,
            activite: company.industry ?? company.activity_label ?? null,
            source: 'allax',
            rating: lead.google_maps?.rating ?? null,
            reviewCount: lead.google_maps?.review_count ?? null,
            gmbUrl: lead.google_maps?.google_maps_url ?? null,
            status: 'NEW'
          },
          update: {
            allaxJobId: lead.job_id || null,
            allaxExtractedAt: new Date(),
            allaxIntentScore: signals.intent_score ?? null,
            allaxIndustryFit: signals.industry_fit_score ?? null,
            allaxSizeFit: signals.size_fit_score ?? null,
            allaxIsHiring: signals.is_hiring ?? null,
            allaxSignals: signals.intent_signals ?? [],
            allaxData: lead as any,
            contactName: primaryContact.name ?? company.dirigeant ?? null,
            company: company.name ?? null,
            email: primaryContact.email ?? null,
            phone: primaryContact.phone ?? company.phone ?? lead.phones?.[0]?.number ?? null,
            siret: primaryContact.siret ?? company.siret ?? null,
            siren: primaryContact.siren ?? company.siren ?? null,
            address: primaryContact.address ?? lead.address ?? null,
            siteWeb: company.website ?? null,
            activite: company.industry ?? company.activity_label ?? null,
            rating: lead.google_maps?.rating ?? null,
            reviewCount: lead.google_maps?.review_count ?? null,
            gmbUrl: lead.google_maps?.google_maps_url ?? null,
          }
        });

        // Lien campagne : on collecte les IDs et on insère en une seule
        // requête après la boucle (évite le N+1 findUnique+create par lead,
        // qui faisait exploser le timeout de transaction sur de gros volumes).
        upsertedLeadIds.push(createdOrUpdatedLead.id);
        upsertedCount++;
      }

      // Liens campagne en masse (skipDuplicates = idempotent si déjà liés).
      if (upsertedLeadIds.length > 0) {
        await tx.campaignLead.createMany({
          data: upsertedLeadIds.map((leadId) => ({ campaignId: campaign.id, leadId })),
          skipDuplicates: true,
        });
      }

      return {
        success: true,
        campaignId: campaign.id,
        orderId: order.id,
        upsertedCount
      };
    }, {
      // Gros volumes (jusqu'à plusieurs centaines de leads) → le défaut 5s
      // déclenchait P2028 (« Transaction already closed »).
      maxWait: 15000,
      timeout: 180000,
    });
  }

  /**
   * Bulk import leads - pushes a job to the background queue
   */
  async bulkImport(campaignId: string, leadsData: any[], mapping: Record<string, string>, userId?: string): Promise<{ count: number }> {
    await this.leadsQueue.add('bulk-import', {
      campaignId,
      leadsData,
      mapping,
      userId
    });

    return { count: leadsData.length };
  }

  /**
   * Logique d'import massif vectorisée (O(2) queries).
   */
  async processBulkImport(campaignId: string, leadsData: any[], mapping: Record<string, string>, userId?: string): Promise<{ count: number }> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: {
        cdoId: true,
        processId: true,
        workspaceId: true,
        process: { select: { stage1Statuses: true } },
        cdo: { select: { processes: { where: { isActive: true }, select: { stage1Statuses: true }, take: 1 } } },
        order: { select: { agentAssignments: true } }
      }
    });

    if (!campaign) throw new NotFoundException('Campagne introuvable');

    // SOLUTION RADICALE : Synchroniser automatiquement les custom_fields vers colonnes SQL
    await this.syncCustomFieldsToSqlColumns(mapping);

    // Résolution du statut initial depuis la Phase 1 du process
    const proc = campaign.process || campaign.cdo?.processes?.[0];
    let defaultStatus = null;
    if (proc?.stage1Statuses && Array.isArray(proc.stage1Statuses) && (proc.stage1Statuses as string[]).length > 0) {
      defaultStatus = (proc.stage1Statuses as string[])[0];
    }

    const agentAssignments = campaign.order?.agentAssignments as any[] || [];

    // Récupération des utilisateurs du workspace ayant des secteurs définis
    const usersWithSectors = await (this.prisma.user as any).findMany({
      where: {
        workspaceId: campaign.workspaceId,
        sectors: { not: null }
      },
      select: { id: true, sectors: true }
    });

    const leadsToCreate = leadsData.map(rawLead => {
      const id = crypto.randomUUID();
      const coreData: any = {
        id,
        status: defaultStatus,
        workspaceId: campaign.workspaceId,
        cdoId: campaign.cdoId,
        createdBy: userId,
      };

      const customFields: Record<string, any> = {};

      Object.keys(rawLead).forEach(key => {
        const targetField = mapping[key];
        if (!targetField || targetField === 'unmapped' || targetField === 'create_new') {
          return;
        }

        if (CORE_LEAD_FIELDS.includes(targetField)) {
          coreData[targetField] = rawLead[key];
        } else {
          customFields[targetField] = rawLead[key];
        }
      });

      // Dispatch géographique automatique basé sur le postalCode
      if (coreData.postalCode) {
        const pCode = String(coreData.postalCode).trim();
        const dept = pCode.substring(0, 2);

        // 1. Priorité aux secteurs définis sur les utilisateurs (Global OS)
        if (usersWithSectors.length > 0) {
          for (const u of (usersWithSectors as any[])) {
            const sectors = u.sectors as any;
            if (sectors) {
              const zipCodes = sectors.zipCodes || [];
              const departments = sectors.departments || [];
              if (zipCodes.includes(pCode) || departments.includes(dept)) {
                coreData.assignedToId = u.id;
                break;
              }
            }
          }
        }

        // 2. Fallback sur les assignments spécifiques à la commande de la campagne
        if (!coreData.assignedToId && agentAssignments.length > 0) {
          for (const config of agentAssignments) {
            const regions = config.postalCodes || config.regions || [];
            if (regions && Array.isArray(regions)) {
              if (regions.some(region => pCode === region || pCode.startsWith(region))) {
                coreData.assignedToId = config.agentId;
                break;
              }
            }
          }
        }
      }

      return {
        ...coreData,
        customFields: customFields
      };
    });

    const campaignLeadsToCreate = leadsToCreate.map(lead => ({
      campaignId,
      leadId: lead.id
    }));

    await this.prisma.$transaction(async (tx) => {
      // Insertion vectorisée des leads
      await tx.lead.createMany({ data: leadsToCreate });

      // Insertion vectorisée des relations campagnes
      await tx.campaignLead.createMany({ data: campaignLeadsToCreate });

      // Mise à jour du mapping de la campagne pour le front (Source de Vérité Labels)
      await tx.campaign.update({
        where: { id: campaignId },
        data: { columnMapping: mapping }
      });
    });

    this.logger.log(`Import massif réussi : ${leadsToCreate.length} leads intégrés à la campagne ${campaignId}`);
    return { count: leadsToCreate.length };
  }

  /**
   * Affectation massive de leads à un agent.
   * Optimisé pour traiter des milliers de leads en une seule transaction.
   */
  async assignLeadsBulk(leadIds?: string[], campaignId?: string, assignedToId: string | null = null, operator?: any): Promise<{ count: number }> {
    const where: any = {};
    if (leadIds && leadIds.length > 0) {
      where.id = { in: leadIds };
    } else if (campaignId) {
      where.campaigns = { some: { campaignId } };
    } else {
      throw new Error("leadIds ou campaignId requis pour l'affectation massive.");
    }

    const { count } = await this.prisma.lead.updateMany({
      where,
      data: { assignedToId },
    });

    if (count > 0) {
      this.logger.log(`Affectation massive : ${count} leads assignés à ${assignedToId || 'Personne'} par ${operator?.id}`);

      const sampleLead = await this.prisma.lead.findFirst({ where, select: { id: true } });
      if (sampleLead) {
        await this.activityService.createActivity({
          leadId: sampleLead.id,
          type: 'STATUS_CHANGE' as any,
          title: `Affectation Massive`,
          description: `${count} leads réaffectés à ${assignedToId || 'Personne'}.`,
          createdBy: operator?.id
        });
      }
    }

    return { count };
  }

  // === ENRICHMENT METHODS ===

  async enrichLeadLocal(id: string): Promise<{ success: boolean; lead?: any; message?: string }> {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException('Lead introuvable');

    this.logger.log(`Enrichissement SIRENE local pour lead ${id}`);

    try {
      const siret = lead.siret?.replace(/\s/g, '');
      const siren = lead.siren?.replace(/\s/g, '');
      const company = lead.company;
      const city = lead.city;

      let query = '';
      // Si siren contient en fait un SIRET (14 chiffres)
      if (siren && siren.length === 14) {
        query = siren;
      } else if (siret && siret.length === 14) {
        query = siret;
      } else if (siren && siren.length === 9) {
        query = siren;
      } else if (company) {
        query = `${company} ${city || ''}`.trim();
      }

      if (!query) {
        return { success: false, message: 'Informations insuffisantes pour la recherche (SIREN, SIRET ou Nom requis).' };
      }

      let results: any[] = [];
      try {
        const response = await firstValueFrom(
          this.httpService.get(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(query)}&per_page=1`)
        );
        results = response.data.results || [];
      } catch (e) {
        this.logger.warn(`Échec recherche Sirene initiale (${query}): ${e.message}`);
      }

      // Fallback 1: Si pas de résultats et qu'on avait inclus la ville, on tente sans la ville
      if (results.length === 0 && company && query.includes(city || '')) {
        try {
          const retryResponse = await firstValueFrom(
            this.httpService.get(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(company)}&per_page=1`)
          );
          results = retryResponse.data.results || [];
        } catch (e) {
          this.logger.warn(`Échec recherche Sirene fallback (${company}): ${e.message}`);
        }
      }

      if (results.length === 0) {
        return { success: false, message: 'Aucune entreprise trouvée dans Sirene.' };
      }

      // Traitement du premier résultat trouvé
      return this.processSireneResults(results[0], lead);
    } catch (error: any) {
      this.logger.error(`Erreur enrichment Sirene: ${error.message}`);
      return { success: false, message: `Erreur Sirene: ${error.message}` };
    }
  }

  /**
   * Traite les résultats bruts de l'API Sirene pour mettre à jour le Lead.
   */
  private async processSireneResults(companyData: any, lead: any): Promise<{ success: boolean; lead?: any; message?: string }> {
    const siege = companyData.siege || {};
    const officialName = companyData.nom_complet || companyData.nom_raison_sociale || companyData.unite_legale?.denomination || lead.company;

    const nafCode = companyData.activite_principale_unite_legale || siege.activite_principale;
    const mappedActivity = LeadsService.NAF_MAPPING[nafCode] || companyData.libelle_activite_principale_unite_legale || siege.libelle_activite_principale;

    const conventions = companyData.conventions_collectives || [];
    const idccList = conventions.map((c: any) => `${c.idcc} - ${c.titre}`).join(' | ');
    const qualificationArtisanal = companyData.complements?.qualification_artisan || companyData.unite_legale?.qualification_artisan || null;

    // Extraction du dirigeant principal
    const firstDirigeant = companyData.dirigeants && companyData.dirigeants.length > 0
      ? `${companyData.dirigeants[0].prenoms || ''} ${companyData.dirigeants[0].nom || ''}`.trim()
      : null;

    // Mise à jour des données du Lead
    const updatedData: any = {
      company: officialName,
      contactName: (!lead.contactName || lead.contactName === '-') && firstDirigeant ? firstDirigeant : lead.contactName,
      siren: companyData.siren,
      siret: siege.siret,
      address: siege.adresse || lead.address,
      city: siege.libelle_commune || lead.city,
      postalCode: siege.code_postal || lead.postalCode,
      department: (siege.code_postal || lead.postalCode)?.substring(0, 2),
      artisanStatus: qualificationArtisanal || nafCode,

      // Nouvelles colonnes SQL dédiées
      codeNafApe: nafCode,
      activite: mappedActivity,
      gerant: firstDirigeant,
      categorieEntreprise: companyData.categorie_entreprise,
      dateCreationSirene: companyData.date_creation,
      isRge: companyData.complements?.rge || false,
      statutRge: companyData.complements?.rge ? 'OUI' : 'NON',
      conventionsCollectives: idccList,
      qualiteArtisanale: qualificationArtisanal ? `Artisanale (${qualificationArtisanal})` : null,

      customFields: {
        ...(typeof lead.customFields === 'object' ? (lead.customFields as any) : {}),
        isSireneConfirmed: true,
        lastSireneSync: new Date().toISOString()
      },
      enrichedData: {
        ...(typeof lead.enrichedData === 'object' ? (lead.enrichedData as any) : {}),
        sirene: companyData
      },
      enrichmentStatus: 'COMPLETED'
    };

    const updatedLead = await this.prisma.lead.update({
      where: { id: lead.id },
      data: updatedData
    });

    // Création d'une activité pour tracer l'enrichissement
    await this.activityService.createActivity({
      leadId: lead.id,
      type: 'NOTE' as any,
      title: 'Enrichissement SIRENE complet réussi',
      description: `SIRET: ${siege.siret || 'N/A'} | NAF: ${nafCode || 'N/A'} | Dirigeant: ${firstDirigeant || 'N/A'}`,
    });

    return { success: true, lead: this.mapLeadForFrontend(updatedLead) };
  }

  // ─── enrichLeadWithGoogle (via RaApiService) ─────────────────────────────

  /**
   * Recherche des candidats Google Maps correspondant au lead via le backend
   * Rust RA (`/v1/maps/search`). Remplace les calls directs à Google Places
   * Text Search par un fournisseur data unifié (cf. RaApiService).
   *
   * Les candidats sont cachés en mémoire (TTL 30 min) keyed par placeId pour
   * permettre à `applyGoogleCandidateToLead` / `createLeadFromGoogleCandidate`
   * de réutiliser leurs détails sans re-fetch.
   */
  async enrichLeadWithGoogle(
    id: string,
    req: any,
  ): Promise<{ success: boolean; candidates: GoogleCandidate[]; message?: string }> {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException('Lead introuvable');

    const cleanName = (lead.company || '').split('(')[0].trim();
    const cp = lead.postalCode || '';
    const city = lead.city || '';

    // Requêtes progressives du plus précis au plus large (mêmes que l'ancienne
    // version, on conserve le ranking — les meilleurs candidats sortent en
    // premier de la recherche la plus précise).
    const queries = [
      `${cleanName} ${cp} ${city}`.trim(),
      lead.activite ? `${lead.activite} ${lead.address || ''} ${cp} ${city}`.trim() : null,
      `${cleanName} ${city}`.trim(),
    ].filter((q): q is string => !!q && q.length > 3);

    const seenIds = new Set<string>();
    const candidates: GoogleCandidate[] = [];

    try {
      for (const textQuery of queries) {
        if (candidates.length >= 5) break;

        this.logger.log(`RA /v1/maps/search — requête: "${textQuery}"`);

        let results: Array<any> = [];
        try {
          const resp = await this.raApi.mapsSearch(req, {
            query: textQuery,
            location: city || undefined,
            language: 'fr',
            limit: 10,
          });
          results = resp.results || [];
        } catch (err: any) {
          this.logger.warn(`Erreur RA mapsSearch: ${err.message}`);
          continue;
        }

        for (const place of results) {
          const placeId = place.place_id || `${place.name}|${place.address || ''}`;
          if (seenIds.has(placeId) || candidates.length >= 5) continue;

          const addr = (place.address || '').toLowerCase();
          const name = (place.name || '').toLowerCase();

          // Filtre géographique : CP ou ville doit apparaître dans l'adresse.
          const geoOk = (cp && addr.includes(cp)) || (city && addr.includes(city.toLowerCase()));
          if (!geoOk) {
            this.logger.warn(`⛔ Hors zone géographique: "${place.address}"`);
            continue;
          }

          // Score de confiance (validation finale par l'utilisateur).
          let confidence = 30;
          if (cp && addr.includes(cp)) confidence += 25;
          const searchTokens = cleanName
            .toLowerCase()
            .replace(/[^a-z0-9àâäéèêëîïôöùûüç]/g, ' ')
            .split(' ')
            .filter((w: string) => w.length > 2);
          const genericSet = new Set(['sarl', 'eurl', 'sas', 'sasu', 'sci', 'groupe', 'france']);
          const keyTokens = searchTokens.filter((w: string) => !genericSet.has(w));
          if (name.includes(cleanName.toLowerCase()) || cleanName.toLowerCase().includes(name)) {
            confidence += 40;
          } else if (keyTokens.some((t: string) => name.includes(t))) {
            confidence += 20;
          }
          confidence = Math.min(100, confidence);

          seenIds.add(placeId);
          const candidate: GoogleCandidate = {
            placeId,
            name: place.name || '',
            formattedAddress: place.address || '',
            phone: place.phone || null,
            website: place.website || null,
            rating: place.rating || 0,
            reviewCount: place.review_count || 0,
            mapsUrl: place.google_maps_url || '',
            // Thumbnail Google scrapé par RA (1 image, CDN signé lh3.googleusercontent.com).
            // Pour la galerie multi-photos, voir applyGoogleCandidateToLead (call /v1/maps/photos).
            photoUrl: place.thumbnail_url || null,
            latitude: place.lat ?? null,
            longitude: place.lng ?? null,
            confidence,
          };
          candidates.push(candidate);
          this.cacheCandidate(candidate);
          this.logger.log(`✅ Candidat: "${candidate.name}" — ${candidate.formattedAddress} (${confidence}%)`);
        }
      }

      candidates.sort((a, b) => b.confidence - a.confidence);

      if (candidates.length === 0) {
        return {
          success: false,
          candidates: [],
          message: 'Aucun établissement trouvé dans la zone géographique du lead.',
        };
      }
      return { success: true, candidates };
    } catch (error: any) {
      this.logger.error(`Erreur enrichLeadWithGoogle: ${error.message}`);
      return {
        success: false,
        candidates: [],
        message: 'Erreur technique lors de la recherche Maps.',
      };
    }
  }

  // ─── applyGoogleCandidateToLead ───────────────────────────────────────────

  /**
   * Applique un candidat Google (sélectionné par l'utilisateur dans la modal)
   * sur le lead existant. Les détails du candidat sont lus depuis le cache
   * mémoire rempli par `enrichLeadWithGoogle`. Si le cache a expiré (>30 min),
   * on tente un fallback `raApi.mapsSearch` ciblé sur le nom.
   */
  async applyGoogleCandidateToLead(
    id: string,
    placeId: string,
    req: any,
  ): Promise<{ success: boolean; lead: any; message?: string }> {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException('Lead introuvable');

    let candidate = this.getCachedCandidate(placeId);

    // Fallback : si miss cache, on re-search via RA avec le nom du lead.
    if (!candidate) {
      this.logger.warn(`Cache miss pour placeId=${placeId}, fallback RA search`);
      try {
        const fresh = await this.enrichLeadWithGoogle(id, req);
        candidate = fresh.candidates.find((c) => c.placeId === placeId) || null;
      } catch (e: any) {
        this.logger.warn(`Fallback search KO : ${e.message}`);
      }
    }

    if (!candidate) {
      return {
        success: false,
        lead: this.mapLeadForFrontend(lead),
        message: 'Candidat introuvable. Relancez la recherche puis re-cliquez sur "Appliquer".',
      };
    }

    // Parse de l'adresse formatée pour extraire address/postalCode/city.
    let address = lead.address;
    let postalCode = lead.postalCode;
    let city = lead.city;
    if (candidate.formattedAddress) {
      const parsed = this.parseFrenchAddress(candidate.formattedAddress);
      address = parsed.address || address;
      postalCode = parsed.postalCode || postalCode;
      city = parsed.city || city;
    }

    // Galerie photos optionnelle — fire-and-forget. Si KO (POI sans photos
    // ou Google bloque le scrape), on garde le thumbnail unique du candidat.
    let photos: Array<{ url: string; width?: number; height?: number }> = [];
    if (candidate.mapsUrl) {
      try {
        const photosResp = await this.raApi.mapsPhotos(req, {
          google_url: candidate.mapsUrl,
          limit: 10,
        });
        photos = photosResp.photos || [];
        this.logger.log(`Photos Maps : ${photos.length} pour ${candidate.name}`);
      } catch (e: any) {
        this.logger.warn(`mapsPhotos KO (non-bloquant) : ${e.message}`);
      }
    }

    // Récupération des avis Google Maps (Reviews)
    let reviews: any[] = [];
    if (candidate.mapsUrl) {
      try {
        const reviewsResp = await this.raApi.mapsReviews(req, {
          url: candidate.mapsUrl,
          limit: 10,
        });
        reviews = reviewsResp.reviews || [];
        this.logger.log(`Avis Maps : ${reviews.length} pour ${candidate.name}`);
      } catch (e: any) {
        this.logger.warn(`mapsReviews KO (non-bloquant) : ${e.message}`);
      }
    }

    // Résumé éditorial via LLM (Lead Max uniquement)
    let summary: string | null = null;
    const sub = await (this.prisma as any).saasSubscription.findUnique({
      where: { workspaceId: lead.workspaceId },
      select: { allaxPlan: true },
    });
    const isMax = sub?.allaxPlan === 'CRM_BASE';
    if (isMax) {
      try {
        const ans = await this.raApi.answer(req, {
          query: `Résume en 2 sentences/phrases ce qu'est l'entreprise "${candidate.name}" située "${candidate.formattedAddress}"${candidate.website ? `, site web ${candidate.website}` : ''}. Décris ses services.`,
          depth: 'fast',
          include_sources: false,
        });
        summary = ans.answer?.trim() || null;
      } catch (e: any) {
        this.logger.warn(`Résumé LLM KO (non-bloquant) : ${e.message}`);
      }
    }

    const updatedLead = await this.prisma.lead.update({
      where: { id },
      data: {
        phone: candidate.phone || lead.phone,
        address: address || lead.address,
        postalCode: postalCode || lead.postalCode,
        city: city || lead.city,
        latitude: candidate.latitude ?? undefined,
        longitude: candidate.longitude ?? undefined,
        rating: candidate.rating || null,
        reviewCount: candidate.reviewCount || null,
        gmbUrl: candidate.mapsUrl || null,
        noteGoogle: candidate.rating > 0 ? candidate.rating.toString() : null,
        nombreAvis: candidate.reviewCount > 0 ? candidate.reviewCount.toString() : null,
        lienGoogleMaps: candidate.mapsUrl || null,
        siteWeb: candidate.website || lead.siteWeb,
        customFields: {
          ...(typeof lead.customFields === 'object' ? (lead.customFields as any) : {}),
          lastGoogleSync: new Date().toISOString(),
          description: summary || (lead.customFields as any)?.description,
        },
        enrichedData: {
          ...(typeof lead.enrichedData === 'object' ? (lead.enrichedData as any) : {}),
          maps: candidate,
          photos: photos.length > 0 ? photos : undefined,
          reviews: reviews.length > 0 ? reviews : undefined,
          summary: summary || undefined,
        },
      },
    });

    await this.activityService.createActivity({
      leadId: id,
      type: 'NOTE' as any,
      title: 'Enrichissement Maps (via RA)',
      description: `Fiche: ${candidate.name} — Note: ${candidate.rating}/5 (${candidate.reviewCount} avis). Site: ${candidate.website || 'N/A'}${summary ? `\n\nRésumé : ${summary}` : ''}`,
    });

    return { success: true, lead: this.mapLeadForFrontend(updatedLead) };
  }

  // ─── createLeadFromGoogleCandidate ──────────────────────────────────────────

  /**
   * Crée un nouveau lead depuis un candidat Maps (via RA mapsSearch).
   * Le lead de référence (referenceLeadId) fournit workspaceId + campaignId.
   * Le candidat est lu depuis le cache mémoire rempli par `enrichLeadWithGoogle`.
   */
  async createLeadFromGoogleCandidate(
    referenceLeadId: string,
    placeId: string,
    req: any,
  ): Promise<{ success: boolean; lead?: any; message?: string }> {
    const refLead = await this.prisma.lead.findUnique({
      where: { id: referenceLeadId },
      select: {
        workspaceId: true,
        campaigns: {
          select: { campaignId: true },
          take: 1,
        },
      },
    });
    if (!refLead) throw new NotFoundException('Lead de référence introuvable');

    let candidate = this.getCachedCandidate(placeId);
    if (!candidate) {
      this.logger.warn(`Cache miss pour placeId=${placeId}, fallback RA search`);
      try {
        const fresh = await this.enrichLeadWithGoogle(referenceLeadId, req);
        candidate = fresh.candidates.find((c) => c.placeId === placeId) || null;
      } catch (e: any) {
        this.logger.warn(`Fallback search KO : ${e.message}`);
      }
    }

    if (!candidate) {
      return {
        success: false,
        message: 'Candidat introuvable. Relancez la recherche puis re-cliquez sur "Créer".',
      };
    }

    // Parse de l'adresse formatée pour extraire address/postalCode/city.
    let addressLine = '';
    let postalCode = '';
    let city = '';
    if (candidate.formattedAddress) {
      const parsed = this.parseFrenchAddress(candidate.formattedAddress);
      addressLine = parsed.address;
      postalCode = parsed.postalCode || '';
      city = parsed.city || '';
    }

    const newLead = await this.prisma.lead.create({
      data: {
        company: candidate.name || 'Sans nom',
        contactName: candidate.name || 'Sans nom',
        phone: candidate.phone || undefined,
        address: addressLine || undefined,
        postalCode: postalCode || undefined,
        city: city || undefined,
        source: 'Allax Maps',
        workspaceId: refLead.workspaceId,
        campaigns: refLead.campaigns?.[0]?.campaignId
          ? { create: { campaignId: refLead.campaigns[0].campaignId } }
          : undefined,
        latitude: candidate.latitude ?? undefined,
        longitude: candidate.longitude ?? undefined,
        rating: candidate.rating > 0 ? candidate.rating : undefined,
        reviewCount: candidate.reviewCount > 0 ? candidate.reviewCount : undefined,
        gmbUrl: candidate.mapsUrl || undefined,
        siteWeb: candidate.website || undefined,
        noteGoogle: candidate.rating > 0 ? candidate.rating.toString() : undefined,
        nombreAvis: candidate.reviewCount > 0 ? candidate.reviewCount.toString() : undefined,
        lienGoogleMaps: candidate.mapsUrl || undefined,
        enrichedData: { maps: candidate as any },
        customFields: {
          lastGoogleSync: new Date().toISOString(),
          allaxPlaceId: placeId,
        },
      },
    });

    await this.activityService.createActivity({
      leadId: newLead.id,
      type: 'NOTE' as any,
      title: 'Lead créé depuis Maps (via RA)',
      description: `Fiche: ${candidate.name} — Note: ${candidate.rating}/5 (${candidate.reviewCount} avis). Site: ${candidate.website || 'N/A'}`,
    });

    return { success: true, lead: this.mapLeadForFrontend(newLead) };
  }

  async enrichLeadFullBackground(leadId: string, req: any): Promise<void> {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      this.logger.warn(`[Background Enrichment] Lead ${leadId} introuvable, abandon.`);
      return;
    }

    this.logger.log(`[Background Enrichment] Démarrage du pipeline IA Multi-sources pour lead ${leadId} (${lead.company})`);

    try {
      await this.prisma.lead.update({
        where: { id: leadId },
        data: { enrichmentStatus: 'IN_PROGRESS' }
      });

      // 1. Enrichissement Sirene local
      let sireneData: any = null;
      try {
        const res = await this.enrichLeadLocal(leadId);
        if (res.success && res.lead) {
          sireneData = res.lead;
        }
      } catch (e) {
        this.logger.error(`[Background Enrichment] Sirene failed for lead ${leadId}: ${e.message}`);
      }

      // Re-fetch lead state after Sirene sync
      const currentLead = await this.prisma.lead.findUnique({ where: { id: leadId } });
      if (!currentLead) return;

      // 2. Enrichissement Google Maps automatique (avec auto-match > 30% de confiance)
      let mapsData: any = null;
      try {
        const res = await this.enrichLeadWithGoogle(leadId, req);
        if (res.success && res.candidates && res.candidates.length > 0) {
          const best = res.candidates[0];
          if (best.confidence > 30) {
            const appliedRes = await this.applyGoogleCandidateToLead(leadId, best.placeId, req);
            if (appliedRes.success) {
              mapsData = best;
            }
          }
        }
      } catch (e) {
        this.logger.error(`[Background Enrichment] Maps failed for lead ${leadId}: ${e.message}`);
      }

      // Re-fetch lead state after Maps sync
      const leadAfterMaps = await this.prisma.lead.findUnique({ where: { id: leadId } });
      if (!leadAfterMaps) return;

      // 3. Scraping site web + extraction par regex (pas de LLM)
      const website = leadAfterMaps.siteWeb || (leadAfterMaps.customFields as any)?.website || mapsData?.website;
      let webScrapedData: any = null;
      if (website && website !== 'N/A' && website.startsWith('http')) {
        try {
          const baseUrl = website.replace(/\/$/, '');
          const [homeRes, mentionsRes, equipeRes, contactRes] = await Promise.all([
            this.raApi.scrape(req, { url: baseUrl, stealth: true }).catch(() => null),
            this.raApi.scrape(req, { url: `${baseUrl}/mentions-legales`, stealth: true }).catch(() => null),
            this.raApi.scrape(req, { url: `${baseUrl}/equipe`, stealth: true }).catch(() => null),
            this.raApi.scrape(req, { url: `${baseUrl}/contact`, stealth: true }).catch(() => null),
          ]);

          const extractPhones = (txt: string) =>
            [...new Set([...txt.matchAll(/(?:(?:\+|00)33[\s.-]?|0)[1-9](?:[\s.-]?\d{2}){4}/g)].map(m => m[0].replace(/[\s.-]/g, '')))];

          const extractEmails = (txt: string) =>
            [...new Set([...txt.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map(m => m[0]))];

          // Homepage (markdown)
          if (homeRes?.content?.markdown) {
            const t = homeRes.content.markdown;

            // Liens sociaux : URLs directes dans le texte markdown
            const fb = t.match(/https?:\/\/(?:www\.)?(?:facebook|fb)\.com\/[a-zA-Z0-9._-]+/);
            const li = t.match(/https?:\/\/(?:www\.)?linkedin\.com\/(?:company|in)\/[a-zA-Z0-9._-]+/);
            const ig = t.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._-]+/);

            // Description : premier heading H1/H2 ou première phrase > 60 car.
            const headings = [...t.matchAll(/^#{1,2}\s+(.+)$/gm)].map(m => m[1].trim());
            const firstPara = t.split('\n').find(l => l.trim().length > 60 && !/^(cookie|mentions|copyright|contact|menu|navigation|\||\#|\*|!\[)/i.test(l));
            const description = headings[0] || firstPara?.trim().substring(0, 300) || null;

            // Services : labels des liens markdown [Label](url) + headings H2/H3
            const excluded = new Set(['accueil', 'contact', 'mentions', 'cgv', 'confidentialité', 'cookie', 'connexion', 'inscription', 'mon compte', 'panier', 'se connecter', 'nous contacter']);
            const linkLabels = [...t.matchAll(/\[([^\]]+)\]\([^)]+\)/g)].map(m => m[1].trim()).filter(l => l.length > 2 && !excluded.has(l.toLowerCase()));
            const subHeadings = [...t.matchAll(/^#{2,3}\s+(.+)$/gm)].map(m => m[1].trim()).filter(l => l.length > 2 && !excluded.has(l.toLowerCase()));
            const services = [...new Set([...linkLabels, ...subHeadings])].slice(0, 12).join(', ') || null;

            webScrapedData = {
              facebook: fb?.[0] ?? null,
              linkedin: li?.[0] ?? null,
              instagram: ig?.[0] ?? null,
              description,
              services,
            };
          }

          // Mentions Légales → SIREN, SIRET, gérant, téléphone, email, adresse (colonnes SQL)
          if (mentionsRes?.content?.markdown) {
            const t = mentionsRes.content.markdown;
            const sirenM = t.match(/SIREN\s*[:\-]?\s*(\d{9})/i);
            const siretM = t.match(/SIRET\s*[:\-]?\s*(\d{14})/i);
            const gerantM = t.match(/(?:Gérant|Directeur\s*(?:de\s*la\s*publication|général)?|Responsable|Président|Fondateur)\s*[:\-]?\s*([A-Za-zÀ-ÿ\-]+(?:\s+[A-Za-zÀ-ÿ\-]+){1,3})/i);
            const addrLines = t.split('\n').filter(l => /^\d{1,5}\s/.test(l.trim()) && /(rue|avenue|boulevard|chemin|place|impasse|allée|cours)/i.test(l));
            const mlPhones = extractPhones(t);
            const mlEmails = extractEmails(t);
            if (!webScrapedData) webScrapedData = {};
            if (sirenM) webScrapedData.siren = sirenM[1];
            if (siretM) webScrapedData.siret = siretM[1];
            if (gerantM) webScrapedData.contactName = gerantM[1].trim();
            if (addrLines.length > 0) webScrapedData.address = addrLines[0].trim();
            if (mlPhones.length > 0) webScrapedData.phone = mlPhones[0];
            if (mlEmails.length > 0) webScrapedData.email = mlEmails[0];
          }

          // Équipe
          if (equipeRes?.content?.markdown) {
            const lines = equipeRes.content.markdown.split('\n').map(l => l.trim()).filter(Boolean);
            const patterns = [
              /([A-Za-zÀ-ÿ\-]+)\s+([A-Za-zÀ-ÿ\-]+)\s*[–\-–—]\s*(.+)/,
              /([A-Za-zÀ-ÿ\-]+)\s+([A-Za-zÀ-ÿ\-]+)\s*\|\s*(.+)/,
              /([A-Za-zÀ-ÿ\-]+)\s+([A-Za-zÀ-ÿ\-]+)\s*\((.+)\)/,
              /^(.+)\s*[–\-–—]\s*(.+)$/,
            ];
            const members: string[] = [];
            for (const line of lines) {
              if (line.length > 100 || /^(footer|copyright|menu|navigation)/i.test(line)) continue;
              for (const p of patterns) {
                const m = line.match(p);
                if (m) {
                  let entry = '';
                  if (m[3] && m[3].length < 60) entry = `${m[1]} ${m[2]} — ${m[3]}`;
                  else if (m[2] && m[2].length < 60) entry = `${m[1]} — ${m[2]}`;
                  else continue;
                  if (!/(cookie|rgpd|copyright|tous droits|design by)/i.test(entry)) members.push(entry);
                  break;
                }
              }
            }
            if (!webScrapedData) webScrapedData = {};
            webScrapedData.equipe = members.length > 0 ? members.slice(0, 15).join(' | ') : null;
          }

          // Contact page → priorité phone/email
          if (contactRes?.content?.markdown && webScrapedData) {
            const t = contactRes.content.markdown;
            const cPhones = extractPhones(t);
            const cEmails = extractEmails(t);
            if (cPhones.length > 0 && !webScrapedData.phone) webScrapedData.phone = cPhones[0];
            if (cEmails.length > 0 && !webScrapedData.email) webScrapedData.email = cEmails[0];
          }
        } catch (e) {
          this.logger.error(`[Background Enrichment] Scrape failed for lead ${leadId} (${website}): ${e.message}`);
        }
      }

      // 4. Appels API réels vers les annuaires français via le Search API RA
      const companyQueryName = leadAfterMaps.company || lead.company;
      const siren = leadAfterMaps.siren || lead.siren;
      const city = leadAfterMaps.city || lead.city;
      const queryBase = `${companyQueryName} ${city || ''} ${siren || ''}`.trim();
      const companyNameEnc = encodeURIComponent(companyQueryName);

      let searchData: Record<string, any> = {};
      let scrapedPages: Record<string, any> = {};

      try {
        // 4a. Recherche web ciblée sur chaque annuaire via /v1/search (domain filter)
        const [pappersSearch, societeSearch, datalegalSearch, verifSearch, pagesjaunesSearch] = await Promise.all([
          this.raApi.search(req, { query: queryBase, country: 'fr', domains: 'pappers.fr', limit: 3 }).catch(e => { this.logger.warn(`Pappers search: ${e.message}`); return null; }),
          this.raApi.search(req, { query: queryBase, country: 'fr', domains: 'societe.com', limit: 3 }).catch(e => { this.logger.warn(`Societe.com search: ${e.message}`); return null; }),
          this.raApi.search(req, { query: queryBase, country: 'fr', domains: 'datalegal.fr', limit: 3 }).catch(e => { this.logger.warn(`Datalegal search: ${e.message}`); return null; }),
          this.raApi.search(req, { query: queryBase, country: 'fr', domains: 'verif.com', limit: 3 }).catch(e => { this.logger.warn(`Verif search: ${e.message}`); return null; }),
          this.raApi.search(req, { query: queryBase, country: 'fr', domains: 'pagesjaunes.fr', lang: 'fr', limit: 3 }).catch(e => { this.logger.warn(`PagesJaunes search: ${e.message}`); return null; }),
        ]);

        searchData = {
          pappers: pappersSearch?.results ?? [],
          societe: societeSearch?.results ?? [],
          datalegal: datalegalSearch?.results ?? [],
          verif: verifSearch?.results ?? [],
          pagesjaunes: pagesjaunesSearch?.results ?? [],
        };

        // 4b. Scrape direct des pages trouvées (meilleur résultat qu'une recherche web)
        const topUrls: string[] = [];
        for (const results of [pappersSearch?.results, societeSearch?.results, datalegalSearch?.results, verifSearch?.results]) {
          if (results && results.length > 0) {
            topUrls.push(results[0].link);
          }
        }

        const scrapeResults = await Promise.all(
          topUrls.map(url =>
            this.raApi.scrape(req, { url, formats: ['markdown'], stealth: true })
              .then(res => ({ url, data: res }))
              .catch(e => { this.logger.warn(`Scrape ${url}: ${e.message}`); return null; })
          )
        );

        for (const sr of scrapeResults) {
          if (sr?.data?.content?.markdown) {
            const domain = new URL(sr.url).hostname.replace('www.', '');
            scrapedPages[domain] = sr.data.content.markdown.substring(0, 8000);
          }
        }
      } catch (searchErr) {
        this.logger.error(`[Background Enrichment] Search/Scrape phase failed: ${searchErr.message}`);
      }

      // 4c. Pas de LLM — on stocke les résultats bruts Search + Scrape directement
      const scrapedTextAll = Object.values(scrapedPages).join(' ').toLowerCase();
      const hasSolvencyAlert = /liquidation|redressement|procédure collective|cessation|faillite|dépôt de bilan/i.test(scrapedTextAll);

      // 5. Synchronisation des colonnes SQL depuis enrichedData + mise à jour finale
      const ed = leadAfterMaps.enrichedData && typeof leadAfterMaps.enrichedData === 'object'
        ? (leadAfterMaps.enrichedData as any)
        : {};

      // Ne pas écraser une colonne SQL déjà remplie par les étapes 1-2
      const pick = (obj: any, path: string) => path.split('.').reduce((o, k) => o?.[k], obj);
      const sqlSync: any = {};
      if (!leadAfterMaps.noteGoogle && pick(ed, 'maps.rating')) sqlSync.noteGoogle = String(ed.maps.rating);
      if (!leadAfterMaps.nombreAvis && pick(ed, 'maps.reviewCount')) sqlSync.nombreAvis = String(ed.maps.reviewCount);
      if (!leadAfterMaps.lienGoogleMaps && pick(ed, 'maps.mapsUrl')) sqlSync.lienGoogleMaps = ed.maps.mapsUrl;
      if (!leadAfterMaps.typeQualification && pick(ed, 'sirene.complements.rge')) sqlSync.typeQualification = 'RGE';
      if (!leadAfterMaps.qualiteArtisanale && pick(ed, 'sirene.complements.qualification_artisan')) sqlSync.qualiteArtisanale = `Artisanale (${ed.sirene.complements.qualification_artisan})`;
      if (!leadAfterMaps.conventionsCollectives && pick(ed, 'sirene.conventions_collectives')) {
        const convs = ed.sirene.conventions_collectives;
        if (Array.isArray(convs)) sqlSync.conventionsCollectives = convs.map((c: any) => `${c.idcc} - ${c.titre}`).join(' | ');
      }

      const finalEnrichedData = {
        ...ed,
        searchResults: searchData,
        scrapedDomains: Object.keys(scrapedPages),
        webScraped: webScrapedData,
      };

      const finalCustomFields = {
        ...(typeof leadAfterMaps.customFields === 'object' ? (leadAfterMaps.customFields as any) : {}),
        lastFullEnrichment: new Date().toISOString()
      };

      const override = (key: string, src: any) => {
        const val = webScrapedData?.[key] ?? (src ? src[key] : undefined);
        return val ?? undefined;
      };

      // ── Ne jamais écraser un champ déjà rempli ──
      const safeSet = (current: any, newVal: any) => {
        const cur = current ?? null;
        const fresh = newVal ?? null;
        if (cur && String(cur).trim() !== '') return cur; // déjà rempli → on garde
        return fresh;
      };

      // Snapshot avant écriture pour tracker les changements
      const before = leadAfterMaps;
      const filled: string[] = [];
      const skipped: string[] = [];
      const overwritten: string[] = [];

      const trackField = (name: string, newVal: any, oldVal: any) => {
        const hadValue = oldVal != null && String(oldVal).trim() !== '';
        const hasNew = newVal != null && String(newVal).trim() !== '';
        if (!hasNew) return;
        if (hadValue) {
          if (String(oldVal).trim() !== String(newVal).trim()) {
            overwritten.push(name);
          }
          skipped.push(name); // existe déjà → pas écrasé
        } else {
          filled.push(name);
        }
      };

      const newPhone = safeSet(before.phone, override('phone', before));
      const newEmail = safeSet(before.email, override('email', before));
      const newContactName = safeSet(before.contactName, override('contactName', before));
      const newSiren = safeSet(before.siren, override('siren', before));
      const newSiret = safeSet(before.siret, override('siret', before));
      const newAddress = safeSet(before.address, override('address', before));
      const newSiteWeb = safeSet(before.siteWeb, website);
      const newFacebook = safeSet(before.facebook, webScrapedData?.facebook);
      const newLinkedin = safeSet(before.linkedin, webScrapedData?.linkedin);
      const newInstagram = safeSet(before.instagram, webScrapedData?.instagram);
      const newDescription = safeSet(before.description, webScrapedData?.description);
      const newServices = safeSet(before.services, webScrapedData?.services);
      const newEquipe = safeSet(before.equipe, webScrapedData?.equipe);

      trackField('phone', newPhone, before.phone);
      trackField('email', newEmail, before.email);
      trackField('contactName', newContactName, before.contactName);
      trackField('siren', newSiren, before.siren);
      trackField('siret', newSiret, before.siret);
      trackField('address', newAddress, before.address);
      trackField('siteWeb', newSiteWeb, before.siteWeb);
      trackField('facebook', newFacebook, before.facebook);
      trackField('linkedin', newLinkedin, before.linkedin);
      trackField('instagram', newInstagram, before.instagram);
      trackField('description', newDescription, before.description);
      trackField('services', newServices, before.services);
      trackField('equipe', newEquipe, before.equipe);
      if (sqlSync.noteGoogle) trackField('noteGoogle', sqlSync.noteGoogle, before.noteGoogle);
      if (sqlSync.nombreAvis) trackField('nombreAvis', sqlSync.nombreAvis, before.nombreAvis);
      if (sqlSync.lienGoogleMaps) trackField('lienGoogleMaps', sqlSync.lienGoogleMaps, before.lienGoogleMaps);
      if (sqlSync.typeQualification) trackField('typeQualification', sqlSync.typeQualification, before.typeQualification);
      if (sqlSync.qualiteArtisanale) trackField('qualiteArtisanale', sqlSync.qualiteArtisanale, before.qualiteArtisanale);
      if (sqlSync.conventionsCollectives) trackField('conventionsCollectives', sqlSync.conventionsCollectives, before.conventionsCollectives);

      const sourcesReached = Object.entries(searchData)
        .filter(([, results]) => (results as any[]).length > 0)
        .map(([src]) => src.charAt(0).toUpperCase() + src.slice(1));

      const scrapedDomains = Object.keys(scrapedPages);

      const enrichmentStats = {
        filled,
        skipped,
        overwritten,
        sources: sourcesReached,
        scrapedDomains,
        solvencyAlert: hasSolvencyAlert,
        timestamp: new Date().toISOString(),
      };

      await this.prisma.lead.update({
        where: { id: leadId },
        data: {
          phone: newPhone || undefined,
          email: newEmail || undefined,
          contactName: newContactName || undefined,
          siren: newSiren || undefined,
          siret: newSiret || undefined,
          address: newAddress || undefined,
          siteWeb: newSiteWeb || undefined,
          facebook: newFacebook || undefined,
          linkedin: newLinkedin || undefined,
          instagram: newInstagram || undefined,
          description: newDescription || undefined,
          services: newServices || undefined,
          equipe: newEquipe || undefined,
          solvencyStatus: hasSolvencyAlert ? 'RED_FLAG' : 'OK',
          enrichedData: { ...finalEnrichedData, enrichmentStats },
          customFields: finalCustomFields,
          enrichmentStatus: 'COMPLETED',
          ...sqlSync
        }
      });

      // 6. Log activity
      const scrapedDesc = scrapedDomains.length > 0 ? scrapedDomains.join(', ') : 'aucune';
      const sourcesDesc = sourcesReached.length > 0 ? sourcesReached.join(', ') : 'aucune';
      await this.activityService.createActivity({
        leadId: leadId,
        type: 'NOTE' as any,
        title: 'Sourcing terminé',
        description: `Sources: ${sourcesDesc}. Pages scrapées: ${scrapedDesc}. Champs remplis: ${filled.length}. Champs déjà existants (pas écrasés): ${skipped.length}. Solvabilité: ${hasSolvencyAlert ? '⚠️ RED_FLAG' : 'OK'}.`,
      });

      this.logger.log(`[Background Enrichment] Pipeline complété pour lead ${leadId} — filled=${filled.length} skipped=${skipped.length} overwritten=${overwritten.length}`);
    } catch (error: any) {
      this.logger.error(`[Background Enrichment] Échec général pour lead ${leadId}: ${error.message}`);
      await this.prisma.lead.update({
        where: { id: leadId },
        data: { enrichmentStatus: 'FAILED' }
      }).catch(() => {});
    }
  }

  /**
   * SOLUTION RADICALE : Synchronise automatiquement les custom_fields vers colonnes SQL
   * Appelé automatiquement lors des imports massifs
   */
  async syncCustomFieldsToSqlColumns(mappings: Record<string, string>): Promise<void> {
    try {
      // Analyser les mappings pour trouver les champs custom fréquents
      const customColumns = Object.entries(mappings)
        .filter(([_, target]) => !this.isCoreColumn(target))
        .map(([_, target]) => target);

      if (customColumns.length === 0) {
        this.logger.log('Aucune colonne custom à synchroniser');
        return;
      }

      this.logger.log(`Synchronisation de ${customColumns.length} colonnes custom vers SQL...`);

      // Créer les colonnes SQL dynamiquement
      const result = await this.dynamicColumnService.createMultipleDynamicColumns(
        customColumns.map(name => ({ name, type: 'string' }))
      );

      if (result.success.length > 0) {
        this.logger.log(`✅ Colonnes SQL créées: ${result.success.join(', ')}`);

        // Mettre à jour CORE_LEAD_FIELDS pour le prochain redémarrage
        // Note: nécessite un redémarrage du service pour prendre effet
        this.logger.log('🔄 Redémarrage du service recommandé pour activer les nouvelles colonnes SQL');
      }

      if (result.failed.length > 0) {
        this.logger.error(`❌ Échecs création colonnes: ${result.failed.join(', ')}`);
      }
    } catch (error) {
      this.logger.error('Erreur synchronisation colonnes custom:', error);
    }
  }

  /**
   * Vérifie si une colonne est une colonne core
   */
  private isCoreColumn(columnName: string): boolean {
    const CORE_COLUMNS = [
      'contactName', 'company', 'email', 'phone', 'siren', 'siret',
      'address', 'city', 'postalCode', 'department', 'source',
      'status', 'score', 'frozenAt', 'createdBy', 'workspaceId',
      'processId', 'cdoId', 'assignedToId', 'trainingTrainerId',
      'enrichedData', 'enrichmentStatus', 'urssafSecurityCode', 'solvencyStatus'
    ];
    return CORE_COLUMNS.includes(columnName);
  }
}
