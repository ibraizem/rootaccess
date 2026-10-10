// CampaignPlanService — orchestre la génération du `CampaignPlan` pour un
// `BrainCampaign` DRAFT. Croise :
//   - le `briefing` actuel du workspace (Phase 1.A)
//   - le `goal` libre exprimé par l'user
// puis envoie un prompt structuré au LLM (RA `/v1/answer`) qui retourne un
// CampaignPlan JSON éditable section par section.
//
// Le user reste dans la boucle copilote : chaque section (ICP, personas,
// templates, séquence) est régénérable indépendamment via
// `regenerateSection()` ; l'user édite ensuite manuellement ou re-prompt.

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaApiService } from '../ra-api/ra-api.service';
import { BrainBriefing, CampaignPlan } from './brain.types';

/// Sections individuellement régénérables. Permet à l'user de demander
/// "régénère juste les templates email" sans toucher au reste du plan.
export type CampaignPlanSection =
  | 'icp'
  | 'personas'
  | 'channels'
  | 'sequence'
  | 'templates'
  | 'volume';

@Injectable()
export class CampaignPlanService {
  private readonly logger = new Logger(CampaignPlanService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly raApi: RaApiService,
  ) {}

  /// Crée un brouillon `BrainCampaign` et lance la génération initiale.
  /// Retourne le brouillon avec son plan complet (status = DRAFT).
  async createDraft(
    workspaceId: string,
    createdById: string,
    name: string,
    goal: string,
    req: any,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { briefing: true },
    });
    if (!workspace) throw new NotFoundException('Workspace introuvable');

    const briefing = (workspace.briefing as unknown as BrainBriefing | null) ?? null;
    const plan = await this.generatePlan(briefing, goal, req);

    const draft = await this.prisma.brainCampaign.create({
      data: {
        workspaceId,
        createdById,
        name,
        goal,
        status: 'DRAFT',
        plan: plan as any,
        briefingSnapshot: briefing as any,
        estimatedVolume: plan.volume.target,
        estimatedBudgetEur: plan.estimatedBudget.totalEur,
      },
    });
    return draft;
  }

  /// Lit un brouillon. Vérifie ownership workspace côté controller.
  async get(campaignId: string) {
    const c = await this.prisma.brainCampaign.findUnique({
      where: { id: campaignId },
    });
    if (!c) throw new NotFoundException('Campagne brouillon introuvable');
    return c;
  }

  /// Liste les brouillons d'un workspace, du plus récent au plus ancien.
  async list(workspaceId: string, status?: string) {
    return this.prisma.brainCampaign.findMany({
      where: { workspaceId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /// Édite manuellement un plan (user a modifié dans le wizard).
  /// `plan` est validé client-side avant submit ; côté serveur on fait
  /// confiance au shape (pas de runtime validation du JSON — coût/bénéfice).
  async update(
    campaignId: string,
    patch: Partial<{ name: string; goal: string; plan: CampaignPlan }>,
  ) {
    const c = await this.get(campaignId);
    if (c.status !== 'DRAFT') {
      throw new Error(`Impossible d'éditer un BrainCampaign en statut ${c.status}`);
    }
    const updated = await this.prisma.brainCampaign.update({
      where: { id: campaignId },
      data: {
        name: patch.name ?? c.name,
        goal: patch.goal ?? c.goal,
        plan: (patch.plan ?? c.plan) as any,
        ...(patch.plan
          ? {
              estimatedVolume: patch.plan.volume.target,
              estimatedBudgetEur: patch.plan.estimatedBudget.totalEur,
            }
          : {}),
      },
    });
    return updated;
  }

  /// Régénère une section spécifique en gardant le reste du plan intact.
  /// Le LLM reçoit le plan actuel + la section à régénérer en input pour
  /// rester cohérent (ex: les nouveaux templates respectent les personas).
  async regenerateSection(
    campaignId: string,
    section: CampaignPlanSection,
    req: any,
  ) {
    const c = await this.get(campaignId);
    if (c.status !== 'DRAFT') {
      throw new Error(
        `Impossible de régénérer une section sur un BrainCampaign en statut ${c.status}`,
      );
    }
    const currentPlan = c.plan as unknown as CampaignPlan;
    const briefing = c.briefingSnapshot as unknown as BrainBriefing | null;

    const newSection = await this.regenerateOneSection(
      currentPlan,
      briefing,
      c.goal,
      section,
      req,
    );

    const newPlan: CampaignPlan = { ...currentPlan, ...newSection };
    return this.update(campaignId, { plan: newPlan });
  }

  /// Marque comme validé (prêt pour exécution Phase 2).
  /// La création du `Campaign` Prisma classique + planification des tasks
  /// se fera dans une PR séparée — pour Phase 1.B on bascule juste le statut.
  async validate(campaignId: string) {
    const c = await this.get(campaignId);
    if (c.status !== 'DRAFT') {
      throw new Error(`Déjà validé (statut: ${c.status})`);
    }
    return this.prisma.brainCampaign.update({
      where: { id: campaignId },
      data: { status: 'VALIDATED', validatedAt: new Date() },
    });
  }

  // ── Génération initiale via LLM ──────────────────────────────────────

  private async generatePlan(
    briefing: BrainBriefing | null,
    goal: string,
    req: any,
  ): Promise<CampaignPlan> {
    const briefingContext = briefing
      ? `
CONTEXTE WORKSPACE (audit automatique) :
- Volumes : ${briefing.leadsTotal} leads · ${briefing.campaignsTotal} campagnes
- Canaux performants : email reply ${(briefing.channels.email.replyRate * 100).toFixed(1)}%, SMS reply ${(briefing.channels.sms.replyRate * 100).toFixed(1)}%
- ICP émergent : ${briefing.icpProfile.topSectors.map((s) => s.naf).join(', ') || 'N/A'} | tailles ${briefing.icpProfile.topSizes.map((s) => s.bucket).join(', ') || 'N/A'} | régions ${briefing.icpProfile.topRegions.map((r) => r.department).join(', ') || 'N/A'}
- Score moyen leads gagnés : ${briefing.icpProfile.avgScoreWon?.toFixed(2) ?? 'N/A'}
- Personas détectés : ${briefing.personas.map((p) => p.name).join(' | ') || 'aucun'}
- Recommandations briefing : ${briefing.insights.recommendations.slice(0, 3).join(' · ')}
`
      : `\n(Pas d'audit briefing disponible — génération basée sur le goal seul.)\n`;

    const prompt = `Tu es un expert CRM B2B + growth marketing. Tu génères un plan de campagne de prospection complet et actionnable.

${briefingContext}
OBJECTIF UTILISATEUR :
${goal}

Génère un plan de campagne JSON STRICT avec EXACTEMENT cette structure (pas de markdown, pas de prose autour) :

{
  "icpRefined": {
    "sectors": ["code NAF ou label secteur", ...],
    "sizes": ["bucket taille catégorie entreprise", ...],
    "regions": ["département FR", ...],
    "additionalCriteria": ["critère métier 1", "critère métier 2"]
  },
  "personas": [
    {
      "name": "Nom court 5-8 mots",
      "description": "2-3 phrases narratives",
      "painPoints": ["pain 1", "pain 2", "pain 3"],
      "valueProps": ["value prop 1", "value prop 2", "value prop 3"]
    }
  ],
  "channels": ["EMAIL", "SMS", "CALL"],
  "sequence": [
    { "order": 0, "offsetDays": 0, "channel": "EMAIL", "templateRef": "email-1", "condition": null, "notes": null },
    { "order": 1, "offsetDays": 3, "channel": "EMAIL", "templateRef": "email-2", "condition": "si pas de réponse", "notes": null }
  ],
  "templates": {
    "email": [
      { "id": "email-1", "name": "Email J0 - Découverte", "subject": "Sujet email accrocheur", "body": "Corps email avec {{firstName}}, {{company}} placeholders", "tags": ["variant-A"] }
    ],
    "sms": [
      { "id": "sms-1", "name": "SMS J+5 - Relance", "subject": null, "body": "Message court 140 chars max avec {{firstName}}", "tags": ["follow-up"] }
    ],
    "callScript": "Script appel J+7 : pitch 30s + 3 questions de découverte"
  },
  "volume": { "target": 100, "deadline": "ISO date 30 jours", "weeklyPace": 25 },
  "estimatedBudget": { "llmCostEur": 0.5, "apiCostEur": 2, "smsCostEur": 5, "totalEur": 7.5 }
}

Contraintes :
- 3 personas exactement, alignés avec les patterns du briefing si disponible
- Séquence multi-canal réaliste (email J0, email J+3, SMS J+5, call J+7 typique)
- 2-3 templates email avec subject + body (~100-150 mots, placeholders {{...}})
- 1-2 templates SMS (~100-140 chars)
- Volume cohérent avec le goal user, deadline réaliste
- Budget estimé honnête (LLM coût ~€0.003/call, RA ~€0.001/scrape, SMS ~€0.05/envoi)

Réponds UNIQUEMENT avec le JSON, rien d'autre.`;

    try {
      const resp = await this.raApi.answer(req, {
        query: prompt,
        depth: 'balanced',
        include_sources: false,
      });
      return this.parseLLMPlan(resp.answer);
    } catch (e: any) {
      this.logger.error(`LLM generatePlan KO : ${e.message}`);
      return this.fallbackPlan(goal);
    }
  }

  private async regenerateOneSection(
    currentPlan: CampaignPlan,
    briefing: BrainBriefing | null,
    goal: string,
    section: CampaignPlanSection,
    req: any,
  ): Promise<Partial<CampaignPlan>> {
    const sectionDescriptions: Record<CampaignPlanSection, string> = {
      icp: 'Affine l\'ICP (secteurs/tailles/régions/critères additionnels)',
      personas: 'Génère 3 nouveaux personas (name + description + painPoints + valueProps)',
      channels: 'Décide quels canaux retenir parmi EMAIL/SMS/CALL',
      sequence: 'Reconçois la séquence multi-canal (timing + condition)',
      templates: 'Régénère tous les templates email/sms/callScript',
      volume: 'Recalibre le volume cible + cadence + budget',
    };

    const prompt = `Tu es un expert CRM B2B. Voici un plan de campagne existant + un goal user. Régénère UNIQUEMENT la section "${section}" en cohérence avec le reste.

GOAL : ${goal}

PLAN ACTUEL : ${JSON.stringify(currentPlan, null, 2)}

${briefing ? `BRIEFING : ${briefing.insights.recommendations.slice(0, 3).join(' · ')}` : ''}

Action demandée : ${sectionDescriptions[section]}.

Réponds avec un JSON STRICT contenant UNIQUEMENT la section "${section}" au même format que dans le plan actuel. Pas de markdown, pas de prose. Exemple :
{
  "${section}": ...
}`;

    try {
      const resp = await this.raApi.answer(req, {
        query: prompt,
        depth: 'balanced',
        include_sources: false,
      });
      const parsed = this.extractJson(resp.answer);
      if (parsed && parsed[section] !== undefined) {
        return { [section]: parsed[section] } as Partial<CampaignPlan>;
      }
      this.logger.warn(`Régénération ${section} : JSON sans champ attendu, no-op`);
      return {};
    } catch (e: any) {
      this.logger.warn(`Régénération ${section} KO : ${e.message}`);
      return {};
    }
  }

  // ── Helpers JSON ─────────────────────────────────────────────────────

  private parseLLMPlan(answer: string): CampaignPlan {
    const parsed = this.extractJson(answer);
    if (!parsed) throw new Error('LLM response not JSON');
    // Validation minimale : on s'assure des sections obligatoires.
    if (!parsed.icpRefined || !parsed.personas || !parsed.sequence) {
      throw new Error('LLM response missing required sections');
    }
    return parsed as CampaignPlan;
  }

  private extractJson(text: string): any | null {
    const trimmed = text.trim();
    // Cas 1 : JSON pur
    if (trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        /* fallthrough */
      }
    }
    // Cas 2 : extrait depuis ```json ... ```
    const fenceMatch = trimmed.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1]);
      } catch {
        /* fallthrough */
      }
    }
    // Cas 3 : trouve le 1er { et le dernier } (heuristique)
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }

  /// Plan vide minimal si LLM KO. L'user pourra régénérer section par section.
  private fallbackPlan(goal: string): CampaignPlan {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 30);
    return {
      icpRefined: {
        sectors: [],
        sizes: [],
        regions: [],
        additionalCriteria: [goal],
      },
      personas: [],
      channels: ['EMAIL'],
      sequence: [],
      templates: { email: [], sms: [], callScript: '' },
      volume: { target: 0, deadline: deadline.toISOString(), weeklyPace: 0 },
      estimatedBudget: {
        llmCostEur: 0,
        apiCostEur: 0,
        smsCostEur: 0,
        totalEur: 0,
      },
    };
  }
}
