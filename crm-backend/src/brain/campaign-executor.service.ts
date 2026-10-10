// CampaignExecutorService — transforme un `BrainCampaign` VALIDATED en
// exécution réelle dans le CRM :
//
//   1. Source les leads cibles selon l'ICP du plan (matching SQL sur les
//      Leads existants du workspace)
//   2. Crée un `Campaign` Prisma classique (le `BrainCampaign` reste comme
//      brouillon de référence, lié via `executedCampaignId`)
//   3. Lie chaque lead matchant via `CampaignLead`
//   4. Crée les `Task` programmées pour chaque step de séquence × chaque lead
//      (dueAt = startDate + step.offsetDays * 86400_000 ms)
//   5. Bascule `BrainCampaign.status` DRAFT → EXECUTING + remplit executedCampaignId
//
// Tout est transactionnel : si une étape échoue, rien n'est persisté.

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CampaignPlan,
  CampaignChannel,
  SequenceStep,
} from './brain.types';

/// Mapping CampaignChannel → TaskType + CampaignType Prisma.
function channelToTaskType(c: CampaignChannel): 'CALL' | 'SMS' | 'EMAIL' {
  return c; // 1:1 — les 3 valeurs existent dans l'enum Prisma
}

function channelToCampaignType(c: CampaignChannel): 'CALL' | 'SMS' | 'EMAIL' {
  return c;
}

@Injectable()
export class CampaignExecutorService {
  private readonly logger = new Logger(CampaignExecutorService.name);

  constructor(private readonly prisma: PrismaService) {}

  /// Exécute un BrainCampaign VALIDATED. Idempotent : si déjà EXECUTING,
  /// retourne le campaign existant sans ré-exécuter.
  async execute(brainCampaignId: string) {
    const brain = await this.prisma.brainCampaign.findUnique({
      where: { id: brainCampaignId },
    });
    if (!brain) throw new NotFoundException('BrainCampaign introuvable');

    if (brain.status === 'EXECUTING' && brain.executedCampaignId) {
      this.logger.log(`BrainCampaign ${brainCampaignId} déjà exécuté (idempotent)`);
      return this.prisma.campaign.findUnique({
        where: { id: brain.executedCampaignId },
      });
    }
    if (brain.status !== 'VALIDATED') {
      throw new BadRequestException(
        `Le BrainCampaign doit être VALIDATED pour être exécuté (statut actuel : ${brain.status})`,
      );
    }

    const plan = brain.plan as unknown as CampaignPlan;
    if (!plan || !Array.isArray(plan.sequence) || plan.sequence.length === 0) {
      throw new BadRequestException(
        'Plan invalide : aucune séquence définie. Régénère la section "sequence".',
      );
    }

    this.logger.log(
      `Brain execute start : ${brainCampaignId} (volume cible ${plan.volume.target})`,
    );
    const t0 = Date.now();

    // ── 1. Sourcing leads matchant l'ICP ──────────────────────────────
    const leads = await this.sourceLeadsMatchingIcp(
      brain.workspaceId,
      plan.icpRefined,
      plan.volume.target,
    );
    if (leads.length === 0) {
      throw new BadRequestException(
        `Aucun lead du workspace ne matche l'ICP (secteurs: ${plan.icpRefined.sectors.join(', ') || 'none'}, ` +
          `tailles: ${plan.icpRefined.sizes.join(', ') || 'none'}, ` +
          `régions: ${plan.icpRefined.regions.join(', ') || 'none'}). ` +
          `Importe ou génère des leads via /lead/discover avant d'exécuter.`,
      );
    }

    // Canal principal de la campagne Prisma = 1er canal de la séquence
    // (utilisé pour le `Campaign.type` qui pilote la vue UI par défaut).
    const primaryChannel = plan.sequence[0].channel;

    // ── Transaction : Campaign + CampaignLead + Tasks ─────────────────
    const startDate = new Date();
    const endDate = new Date(plan.volume.deadline);

    const result = await this.prisma.$transaction(async (tx) => {
      // 2. Création Campaign Prisma classique
      const campaign = await tx.campaign.create({
        data: {
          name: brain.name,
          description: brain.goal,
          workspaceId: brain.workspaceId,
          type: channelToCampaignType(primaryChannel) as any,
          status: 'ACTIVE' as any,
          startDate,
          endDate,
          // Snapshot du plan dans `scheduleConfig` pour audit / rollback
          // si besoin de re-générer les Tasks plus tard avec le même plan.
          scheduleConfig: { brainCampaignId: brain.id, plan } as any,
        },
      });

      // 3. Liaison CampaignLead (createMany pour la perf)
      await tx.campaignLead.createMany({
        data: leads.map((l) => ({
          campaignId: campaign.id,
          leadId: l.id,
        })),
        skipDuplicates: true,
      });

      // 4. Création Tasks : N steps × M leads = N*M tasks
      //    dueAt = startDate + offsetDays * 86400_000 ms
      const tasksToCreate: Array<{
        leadId: string;
        campaignId: string;
        userId: string;
        title: string;
        description: string;
        type: 'CALL' | 'SMS' | 'EMAIL';
        status: 'PENDING';
        dueAt: Date;
      }> = [];
      for (const lead of leads) {
        for (const step of plan.sequence) {
          const dueAt = new Date(startDate.getTime() + step.offsetDays * 86_400_000);
          const template = findTemplateBody(plan, step);
          tasksToCreate.push({
            leadId: lead.id,
            campaignId: campaign.id,
            userId: brain.createdById,
            title: this.buildTaskTitle(step, brain.name),
            description: template,
            type: channelToTaskType(step.channel),
            status: 'PENDING',
            dueAt,
          });
        }
      }
      await tx.task.createMany({ data: tasksToCreate as any });

      // 5. Bascule BrainCampaign → EXECUTING
      await tx.brainCampaign.update({
        where: { id: brain.id },
        data: {
          status: 'EXECUTING',
          executedCampaignId: campaign.id,
        },
      });

      return { campaign, tasksCount: tasksToCreate.length, leadsCount: leads.length };
    });

    this.logger.log(
      `Brain execute OK : ${brainCampaignId} → Campaign ${result.campaign.id} ` +
        `(${result.leadsCount} leads, ${result.tasksCount} tasks programmées, ${Date.now() - t0}ms)`,
    );
    return result.campaign;
  }

  /// Source les leads du workspace qui matchent l'ICP du plan.
  /// Stratégie OR sur chaque axe (secteurs OU tailles OU régions) — large
  /// par défaut. Le user pourra filtrer plus finement dans une PR future.
  /// Plafonne au volume cible × 1.5 pour avoir une marge de tri/filtrage.
  private async sourceLeadsMatchingIcp(
    workspaceId: string,
    icp: CampaignPlan['icpRefined'],
    targetVolume: number,
  ): Promise<Array<{ id: string }>> {
    const conditions: any[] = [];

    if (icp.sectors && icp.sectors.length > 0) {
      conditions.push({ codeNafApe: { in: icp.sectors } });
    }
    if (icp.sizes && icp.sizes.length > 0) {
      conditions.push({ categorieEntreprise: { in: icp.sizes } });
    }
    if (icp.regions && icp.regions.length > 0) {
      conditions.push({ department: { in: icp.regions } });
    }

    // Pas de critères ICP → fallback : tous les leads du workspace dans la
    // limite du volume (cas où le plan a été créé sans audit briefing).
    const where: any =
      conditions.length > 0
        ? { workspaceId, isExcluded: false, OR: conditions }
        : { workspaceId, isExcluded: false };

    const cap = Math.max(targetVolume, 1) * 2; // marge ×2 pour tri ultérieur
    return this.prisma.lead.findMany({
      where,
      select: { id: true },
      orderBy: [
        // Priorise les leads avec un score élevé (Allax intent ou score CRM)
        { score: 'desc' },
        { createdAt: 'desc' },
      ],
      take: cap,
    });
  }

  /// Construit un titre de Task lisible pour la vue Calendar/Inbox CRM.
  /// Format : `[Allax/Plomberie AURA] Email J+3 — Suivi découverte`
  private buildTaskTitle(step: SequenceStep, campaignName: string): string {
    const prefix = `[${truncate(campaignName, 30)}]`;
    const channelLabel =
      step.channel === 'EMAIL' ? 'Email' :
      step.channel === 'SMS' ? 'SMS' : 'Appel';
    const dayLabel = step.offsetDays === 0 ? 'J0' : `J+${step.offsetDays}`;
    return `${prefix} ${channelLabel} ${dayLabel} — ${step.templateRef}`;
  }
}

/// Récupère le body du template référencé par un SequenceStep.
/// Fallback : si templateRef ne match aucun template, on insère un placeholder
/// que l'user pourra éditer dans le Task avant envoi.
function findTemplateBody(plan: CampaignPlan, step: SequenceStep): string {
  const all = [
    ...plan.templates.email,
    ...plan.templates.sms,
  ];
  const found = all.find((t) => t.id === step.templateRef);
  if (found) {
    return found.subject
      ? `Sujet : ${found.subject}\n\n${found.body}`
      : found.body;
  }
  if (step.channel === 'CALL' && plan.templates.callScript) {
    return plan.templates.callScript;
  }
  return `[À éditer] Template ${step.templateRef} introuvable dans le plan. Adapte avant envoi.`;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}
