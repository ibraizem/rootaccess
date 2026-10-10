// CampaignTrackingService — KPI live + anomaly detection + suggest replan.
//
// Phase 3 du Brain. Lit les tables Task + Communication + EmailEvent + Lead
// pour calculer un `CampaignDashboard` à la demande (pas de persistance,
// 100% donnée dérivée).
//
// Anomalies = règles déterministes simples (seuils sur taux + délais),
// pas du ML — pour V1 c'est suffisamment robuste et explicable.
// Phase 3.5 future : remplacer les règles par un modèle ML qui apprend
// des patterns du briefing.

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaApiService } from '../ra-api/ra-api.service';
import {
  BrainBriefing,
  CampaignAlert,
  CampaignDashboard,
  CampaignPlan,
  ReplanSuggestion,
} from './brain.types';

@Injectable()
export class CampaignTrackingService {
  private readonly logger = new Logger(CampaignTrackingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly raApi: RaApiService,
  ) {}

  /// Calcule le dashboard live d'un BrainCampaign EXECUTING.
  /// Pas de cache — recalculé à chaque appel pour refléter l'instant T.
  async getDashboard(brainCampaignId: string): Promise<CampaignDashboard> {
    const brain = await this.prisma.brainCampaign.findUnique({
      where: { id: brainCampaignId },
    });
    if (!brain) throw new NotFoundException('BrainCampaign introuvable');
    if (!brain.executedCampaignId) {
      throw new BadRequestException(
        `Pas de Campaign CRM associé. Le BrainCampaign doit avoir été exécuté (statut actuel : ${brain.status}).`,
      );
    }
    const executedCampaignId = brain.executedCampaignId;
    const briefing = brain.briefingSnapshot as unknown as BrainBriefing | null;

    const t0 = Date.now();

    const [
      taskStats,
      emailStats,
      smsStats,
      callStats,
      funnel,
      timeline,
    ] = await Promise.all([
      this.computeTaskStats(executedCampaignId),
      this.computeEmailStats(executedCampaignId),
      this.computeSmsStats(executedCampaignId),
      this.computeCallStats(executedCampaignId),
      this.computeFunnel(executedCampaignId),
      this.computeTimeline(executedCampaignId),
    ]);

    const benchmarks = briefing
      ? {
          emailOpenRateDelta:
            briefing.channels.email.openRate > 0
              ? emailStats.openRate - briefing.channels.email.openRate
              : null,
          emailReplyRateDelta:
            briefing.channels.email.replyRate > 0
              ? emailStats.replyRate - briefing.channels.email.replyRate
              : null,
          smsReplyRateDelta:
            briefing.channels.sms.replyRate > 0
              ? smsStats.replyRate - briefing.channels.sms.replyRate
              : null,
          callConnectRateDelta:
            briefing.channels.call.connectRate > 0
              ? callStats.connectRate - briefing.channels.call.connectRate
              : null,
        }
      : null;

    const alerts = this.detectAnomalies(brain.createdAt, {
      ...taskStats,
      emailStats,
      smsStats,
      callStats,
      funnel,
      benchmarks,
    });

    this.logger.log(
      `Dashboard ${brainCampaignId}: ${taskStats.tasksTotal} tasks, ${alerts.length} alerts (${Date.now() - t0}ms)`,
    );

    return {
      brainCampaignId,
      executedCampaignId,
      status: brain.status,
      generatedAt: new Date().toISOString(),
      ...taskStats,
      channels: {
        email: emailStats,
        sms: smsStats,
        call: callStats,
      },
      funnel,
      timeline,
      benchmarks,
      alerts,
    };
  }

  /// Demande au LLM de proposer un re-plan en analysant le dashboard.
  /// L'user voit le diagnostic + actions ordonnées, peut appliquer chaque.
  async suggestReplan(brainCampaignId: string, req: any): Promise<ReplanSuggestion> {
    const dashboard = await this.getDashboard(brainCampaignId);
    const brain = await this.prisma.brainCampaign.findUnique({
      where: { id: brainCampaignId },
    });
    if (!brain) throw new NotFoundException('BrainCampaign introuvable');
    const plan = brain.plan as unknown as CampaignPlan;

    const prompt = `Tu es expert CRM B2B. Analyse cette campagne en cours et propose un ajustement.

PLAN INITIAL :
- ICP : ${JSON.stringify(plan.icpRefined)}
- Personas : ${plan.personas.map((p) => p.name).join(' | ')}
- Séquence (${plan.sequence.length} steps) : ${plan.sequence.map((s) => `${s.channel} J+${s.offsetDays}`).join(' → ')}
- Volume cible : ${plan.volume.target}

PERFORMANCE ACTUELLE :
- Tasks : ${dashboard.tasksCompleted}/${dashboard.tasksTotal} done (${(dashboard.completionRate * 100).toFixed(0)}%), ${dashboard.tasksOverdue} overdue
- Email : ${dashboard.channels.email.sent} envoyés, ${(dashboard.channels.email.openRate * 100).toFixed(1)}% open, ${(dashboard.channels.email.replyRate * 100).toFixed(1)}% reply
- SMS : ${dashboard.channels.sms.sent} envoyés, ${(dashboard.channels.sms.replyRate * 100).toFixed(1)}% reply
- Appels : ${dashboard.channels.call.attempted} tentés, ${(dashboard.channels.call.connectRate * 100).toFixed(1)}% connect
- Funnel : ${JSON.stringify(dashboard.funnel.leadsByStatus)}
${dashboard.benchmarks ? `\nÉCARTS VS BRIEFING (négatif = sous-performance) :
- Email open : ${dashboard.benchmarks.emailOpenRateDelta !== null ? (dashboard.benchmarks.emailOpenRateDelta * 100).toFixed(1) + '%' : 'N/A'}
- Email reply : ${dashboard.benchmarks.emailReplyRateDelta !== null ? (dashboard.benchmarks.emailReplyRateDelta * 100).toFixed(1) + '%' : 'N/A'}` : ''}

ALERTES AUTO-DÉTECTÉES :
${dashboard.alerts.length > 0 ? dashboard.alerts.map((a) => `- [${a.severity}] ${a.title}: ${a.detail}`).join('\n') : 'Aucune'}

Produis un JSON STRICT (pas de markdown, pas de prose) :
{
  "diagnosis": "2-3 phrases qui résument la situation",
  "actions": [
    { "target": "templates" | "sequence" | "icp" | "volume", "summary": "action concrète en 1 phrase", "rationale": "pourquoi en 1-2 phrases" }
  ]
}

3-5 actions max, ordonnées du plus impactant au moins. Si tout va bien (pas d'alerte), produis une action "target":"volume" avec summary "Maintenir l'effort actuel" et rationale.`;

    try {
      const resp = await this.raApi.answer(req, {
        query: prompt,
        depth: 'balanced',
        include_sources: false,
      });
      const text = resp.answer.trim();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('LLM response not JSON');
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        generatedAt: new Date().toISOString(),
        brainCampaignId,
        diagnosis: parsed.diagnosis || 'Pas de diagnostic.',
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      };
    } catch (e: any) {
      this.logger.warn(`Suggest replan LLM KO : ${e.message}`);
      return {
        generatedAt: new Date().toISOString(),
        brainCampaignId,
        diagnosis:
          'Impossible de générer le diagnostic IA. Vérifie ton service LLM.',
        actions: [],
      };
    }
  }

  // ── Compute helpers ─────────────────────────────────────────────────

  private async computeTaskStats(campaignId: string) {
    const now = new Date();
    const [total, pending, inProgress, completed, overdue] = await Promise.all([
      this.prisma.task.count({ where: { campaignId } }),
      this.prisma.task.count({
        where: { campaignId, status: 'PENDING' as any },
      }),
      this.prisma.task.count({
        where: { campaignId, status: 'IN_PROGRESS' as any },
      }),
      this.prisma.task.count({
        where: { campaignId, status: { in: ['COMPLETED', 'VALIDATED'] } as any },
      }),
      this.prisma.task.count({
        where: {
          campaignId,
          status: 'PENDING' as any,
          dueAt: { lt: now },
        },
      }),
    ]);
    return {
      tasksTotal: total,
      tasksPending: pending,
      tasksInProgress: inProgress,
      tasksCompleted: completed,
      tasksOverdue: overdue,
      completionRate: total > 0 ? completed / total : 0,
    };
  }

  private async computeEmailStats(campaignId: string) {
    // EmailEvent.campaignId est lié pour les emails envoyés via Resend
    // depuis le module Campaign. type peut être 'sent'/'opened'/'replied'/etc.
    const sent = await this.prisma.emailEvent.count({
      where: { campaignId, type: 'sent' },
    });
    const opened = await this.prisma.emailEvent.count({
      where: { campaignId, type: 'opened' },
    });
    const replied = await this.prisma.emailEvent.count({
      where: { campaignId, type: 'replied' },
    });
    return {
      sent,
      opened,
      replied,
      openRate: sent > 0 ? opened / sent : 0,
      replyRate: sent > 0 ? replied / sent : 0,
    };
  }

  private async computeSmsStats(campaignId: string) {
    // Communications liées indirectement via la Task (Task.campaignId).
    // On compte les Communications dont la Task parente appartient au campaign.
    const sent = await this.prisma.communication.count({
      where: {
        task: { campaignId },
        type: 'SMS' as any,
        direction: 'OUTBOUND' as any,
      },
    });
    const replied = await this.prisma.communication.count({
      where: {
        task: { campaignId },
        type: 'SMS' as any,
        direction: 'INBOUND' as any,
      },
    });
    return {
      sent,
      replied,
      replyRate: sent > 0 ? replied / sent : 0,
    };
  }

  private async computeCallStats(campaignId: string) {
    const calls = await this.prisma.communication.findMany({
      where: {
        task: { campaignId },
        type: 'CALL' as any,
      },
      select: { status: true },
    });
    const attempted = calls.length;
    const connected = calls.filter(
      (c) => c.status === 'ANSWERED' || c.status === 'CONNECTED',
    ).length;
    return {
      attempted,
      connected,
      connectRate: attempted > 0 ? connected / attempted : 0,
    };
  }

  private async computeFunnel(campaignId: string) {
    const links = await this.prisma.campaignLead.findMany({
      where: { campaignId },
      select: { lead: { select: { status: true } } },
    });
    const leadsByStatus: Record<string, number> = {};
    for (const l of links) {
      const s = String(l.lead?.status ?? 'UNKNOWN');
      leadsByStatus[s] = (leadsByStatus[s] ?? 0) + 1;
    }
    return {
      leadsLinked: links.length,
      leadsByStatus,
    };
  }

  private async computeTimeline(campaignId: string) {
    const days = 14;
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - days + 1);

    const [tasksCompleted, outbound, inbound] = await Promise.all([
      this.prisma.task.findMany({
        where: {
          campaignId,
          status: { in: ['COMPLETED', 'VALIDATED'] as any },
          completedAt: { gte: startDate },
        },
        select: { completedAt: true },
      }),
      this.prisma.communication.findMany({
        where: {
          task: { campaignId },
          direction: 'OUTBOUND' as any,
          createdAt: { gte: startDate },
        },
        select: { createdAt: true },
      }),
      this.prisma.communication.findMany({
        where: {
          task: { campaignId },
          direction: 'INBOUND' as any,
          createdAt: { gte: startDate },
        },
        select: { createdAt: true },
      }),
    ]);

    // Bucketize par jour ISO.
    const buckets = new Map<string, { tc: number; out: number; in_: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      buckets.set(d.toISOString().slice(0, 10), { tc: 0, out: 0, in_: 0 });
    }
    for (const t of tasksCompleted) {
      if (!t.completedAt) continue;
      const key = new Date(t.completedAt).toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) b.tc++;
    }
    for (const c of outbound) {
      const key = new Date(c.createdAt).toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) b.out++;
    }
    for (const c of inbound) {
      const key = new Date(c.createdAt).toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) b.in_++;
    }
    return Array.from(buckets.entries()).map(([date, v]) => ({
      date,
      tasksCompleted: v.tc,
      outboundComms: v.out,
      inboundReplies: v.in_,
    }));
  }

  // ── Anomaly detection (règles déterministes) ─────────────────────────

  private detectAnomalies(
    createdAt: Date,
    snapshot: {
      tasksTotal: number;
      tasksOverdue: number;
      completionRate: number;
      emailStats: { sent: number; opened: number; replied: number; openRate: number; replyRate: number };
      smsStats: { sent: number; replyRate: number };
      callStats: { attempted: number; connectRate: number };
      funnel: { leadsLinked: number; leadsByStatus: Record<string, number> };
      benchmarks: any;
    },
  ): CampaignAlert[] {
    const alerts: CampaignAlert[] = [];
    const ageDays = Math.floor((Date.now() - createdAt.getTime()) / 86_400_000);

    // 1. Tasks overdue > 20% du total = critique.
    if (snapshot.tasksTotal >= 10 && snapshot.tasksOverdue / snapshot.tasksTotal > 0.2) {
      alerts.push({
        id: 'tasks-overdue',
        severity: 'CRITICAL',
        title: `${snapshot.tasksOverdue} tâches en retard (${((snapshot.tasksOverdue / snapshot.tasksTotal) * 100).toFixed(0)}%)`,
        detail: 'Trop de tâches `PENDING` avec dueAt dépassé. Risque d\'abandon de la séquence.',
        suggestedAction: 'Réassigner les tâches ou rallonger la séquence (`offsetDays` plus larges).',
      });
    }

    // 2. Email open rate sous benchmark briefing.
    if (
      snapshot.benchmarks?.emailOpenRateDelta != null &&
      snapshot.benchmarks.emailOpenRateDelta < -0.15 &&
      snapshot.emailStats.sent >= 10
    ) {
      alerts.push({
        id: 'email-open-low',
        severity: 'WARNING',
        title: `Open rate email ${((snapshot.emailStats.openRate) * 100).toFixed(1)}% — ${(Math.abs(snapshot.benchmarks.emailOpenRateDelta) * 100).toFixed(0)} points sous ton historique`,
        detail: 'Les sujets d\'emails ne déclenchent pas l\'ouverture comme d\'habitude.',
        suggestedAction: 'Régénère les sujets via le wizard (Étape 3 → Régénérer templates).',
      });
    }

    // 3. Email reply rate < 1% après 7+ jours.
    if (
      ageDays >= 7 &&
      snapshot.emailStats.sent >= 20 &&
      snapshot.emailStats.replyRate < 0.01
    ) {
      alerts.push({
        id: 'email-no-reply',
        severity: 'WARNING',
        title: '0 ou très peu de réponses email après 7 jours',
        detail: `${snapshot.emailStats.sent} emails envoyés, seulement ${snapshot.emailStats.replied} réponse(s).`,
        suggestedAction:
          'Tester un canal alternatif (SMS, appel) ou raccourcir le corps des emails. Cf. le bouton "Suggérer un ajustement".',
      });
    }

    // 4. Aucune conversion alors que >= 50% des leads ont été touchés.
    const touched =
      (snapshot.funnel.leadsByStatus['CONTACTED'] ?? 0) +
      (snapshot.funnel.leadsByStatus['QUALIFIED'] ?? 0) +
      (snapshot.funnel.leadsByStatus['WON'] ?? 0) +
      (snapshot.funnel.leadsByStatus['LOST'] ?? 0);
    const won = snapshot.funnel.leadsByStatus['WON'] ?? 0;
    if (
      snapshot.funnel.leadsLinked >= 20 &&
      touched / snapshot.funnel.leadsLinked >= 0.5 &&
      won === 0
    ) {
      alerts.push({
        id: 'no-conversion',
        severity: 'CRITICAL',
        title: 'Aucun lead converti (0 WON) malgré 50%+ des leads touchés',
        detail: `${touched}/${snapshot.funnel.leadsLinked} leads contactés, 0 WON.`,
        suggestedAction:
          'Re-valider l\'ICP (le ciblage match peut-être pas la value prop) ou affiner le pitch via le wizard Étape 2.',
      });
    }

    // 5. Campagne stagnante (rien fait depuis 3+ jours alors qu'en EXECUTING)
    if (ageDays >= 3 && snapshot.tasksTotal > 0 && snapshot.completionRate < 0.05) {
      alerts.push({
        id: 'campaign-stagnant',
        severity: 'WARNING',
        title: 'Campagne quasi-stagnante',
        detail: `${(snapshot.completionRate * 100).toFixed(1)}% de tâches complétées après ${ageDays} jours.`,
        suggestedAction: 'L\'équipe a-t-elle ouvert les tâches ? Vérifier les assignations et notifications.',
      });
    }

    // 6. Si vraiment rien à signaler, alerte info "tout va bien".
    if (alerts.length === 0 && snapshot.tasksTotal > 0) {
      alerts.push({
        id: 'all-good',
        severity: 'INFO',
        title: 'Campagne en bonne santé',
        detail: 'Aucune anomalie détectée par les règles de monitoring.',
      });
    }

    return alerts;
  }
}
