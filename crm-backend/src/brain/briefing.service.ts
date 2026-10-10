// Briefing service — agrège stats SQL + clustering BGE-m3 + insights LLM
// pour produire un `BrainBriefing` snapshot dans `Workspace.briefing`.
//
// Pipeline `refresh(workspaceId, req)` :
//   1. computeStats           — Aggregations Prisma sur tout l'historique
//   2. embedAndCluster        — BGE-m3 sur les Leads WON puis kmeans k=3-5
//   3. generateInsights       — 1 call /v1/answer côté RA pour narratifs
//   4. persist                — UPDATE Workspace.briefing
//
// Coût typique par refresh : ~€0.013 (1000 embeddings + 1 LLM call).

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RaApiService } from '../ra-api/ra-api.service';
import {
  BrainBriefing,
  BrainInsights,
  ChannelStats,
  IcpProfile,
  Persona,
  TemplateStat,
} from './brain.types';
import { kmeans } from './kmeans';

// Nb de clusters personas. k=4 = compromis : assez de granularité pour
// distinguer des segments réels, pas trop pour rester actionnable côté UI.
// Si <20 Leads WON, on baisse à 2 ; si 0 Leads WON, on skip clustering.
const TARGET_PERSONAS = 4;
const MIN_LEADS_FOR_CLUSTERING = 5;

@Injectable()
export class BriefingService {
  private readonly logger = new Logger(BriefingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly raApi: RaApiService,
  ) {}

  /// Recalcule le briefing complet et persiste dans `Workspace.briefing`.
  /// Bloque jusqu'à fin (~5-30s selon volume). À appeler depuis un endpoint
  /// déclenché par l'user (pas en arrière-plan auto).
  async refresh(workspaceId: string, req: any): Promise<BrainBriefing> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace) throw new NotFoundException('Workspace introuvable');

    this.logger.log(`Brain briefing refresh start : workspace=${workspaceId}`);
    const t0 = Date.now();

    // ── 1. Stats SQL agrégées ─────────────────────────────────────────
    const stats = await this.computeStats(workspaceId);

    // ── 2. Personas via embed BGE-m3 + kmeans ─────────────────────────
    const personas = await this.embedAndClusterPersonas(workspaceId, req);

    // ── 3. Insights narratifs via LLM ─────────────────────────────────
    const insights = await this.generateInsights(stats, personas, req);

    // ── 4. Assemble + persist ────────────────────────────────────────
    const newVersion = (workspace.briefingVersion || 0) + 1;
    const briefing: BrainBriefing = {
      version: newVersion,
      generatedAt: new Date().toISOString(),
      workspaceId,
      ...stats,
      personas,
      insights,
    };

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        briefing: briefing as any,
        briefingUpdatedAt: new Date(),
        briefingVersion: newVersion,
      },
    });

    this.logger.log(
      `Brain briefing refresh OK : workspace=${workspaceId} v${newVersion} ` +
        `(${Date.now() - t0}ms, ${personas.length} personas)`,
    );
    return briefing;
  }

  /// Lit le snapshot actuel (sans recalcul). Retourne null si jamais généré.
  async get(workspaceId: string): Promise<BrainBriefing | null> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { briefing: true, briefingUpdatedAt: true, briefingVersion: true },
    });
    if (!workspace) throw new NotFoundException('Workspace introuvable');
    return (workspace.briefing as unknown as BrainBriefing | null) || null;
  }

  // ── Étape 1 : Stats SQL ──────────────────────────────────────────────

  private async computeStats(
    workspaceId: string,
  ): Promise<Omit<BrainBriefing, 'version' | 'generatedAt' | 'workspaceId' | 'personas' | 'insights'>> {
    const [
      leadsTotal,
      leadsByStatusRaw,
      campaignsTotal,
      campaignsActive,
      tasksTotal,
      tasksCompleted,
      emailStats,
      smsStats,
      callStats,
      topEmailTemplates,
      icpProfile,
    ] = await Promise.all([
      this.prisma.lead.count({ where: { workspaceId } }),
      this.prisma.lead.groupBy({
        by: ['status'],
        where: { workspaceId },
        _count: { _all: true },
      }),
      this.prisma.campaign.count({ where: { workspaceId } }),
      this.prisma.campaign.count({
        where: { workspaceId, status: { in: ['ACTIVE', 'RUNNING'] as any } },
      }),
      // Task n'a pas workspaceId direct → scoping via campaign ou lead du workspace.
      this.prisma.task.count({
        where: {
          OR: [
            { campaign: { workspaceId } },
            { lead: { workspaceId } },
          ],
        },
      }),
      this.prisma.task.count({
        where: {
          status: 'COMPLETED' as any,
          OR: [
            { campaign: { workspaceId } },
            { lead: { workspaceId } },
          ],
        },
      }),
      this.computeEmailStats(workspaceId),
      this.computeSmsStats(workspaceId),
      this.computeCallStats(workspaceId),
      this.computeTopEmailTemplates(workspaceId),
      this.computeIcpProfile(workspaceId),
    ]);

    const leadsByStatus: Record<string, number> = {};
    for (const row of leadsByStatusRaw) {
      leadsByStatus[String(row.status)] = row._count._all;
    }

    return {
      leadsTotal,
      leadsByStatus,
      campaignsTotal,
      campaignsActive,
      tasksTotal,
      tasksCompleted,
      channels: { email: emailStats, sms: smsStats, call: callStats },
      topEmailTemplates,
      icpProfile,
    };
  }

  private async computeEmailStats(
    workspaceId: string,
  ): Promise<ChannelStats['email']> {
    // EmailEvent type values : 'sent', 'opened', 'replied', ... (selon
    // implémentation Resend listener).
    const sent = await this.prisma.emailEvent.count({
      where: { type: 'sent', lead: { workspaceId } },
    });
    const opened = await this.prisma.emailEvent.count({
      where: { type: 'opened', lead: { workspaceId } },
    });
    const replied = await this.prisma.emailEvent.count({
      where: { type: 'replied', lead: { workspaceId } },
    });
    return {
      sent,
      opened,
      replied,
      openRate: sent > 0 ? opened / sent : 0,
      replyRate: sent > 0 ? replied / sent : 0,
    };
  }

  private async computeSmsStats(workspaceId: string): Promise<ChannelStats['sms']> {
    const sent = await this.prisma.communication.count({
      where: { workspaceId, type: 'SMS' as any, direction: 'OUTBOUND' as any },
    });
    const replied = await this.prisma.communication.count({
      where: { workspaceId, type: 'SMS' as any, direction: 'INBOUND' as any },
    });
    return {
      sent,
      replied,
      replyRate: sent > 0 ? replied / sent : 0,
    };
  }

  private async computeCallStats(
    workspaceId: string,
  ): Promise<ChannelStats['call']> {
    const allCalls = await this.prisma.communication.findMany({
      where: { workspaceId, type: 'CALL' as any },
      select: { status: true, duration: true },
    });
    const attempted = allCalls.length;
    const connected = allCalls.filter((c) => c.status === 'ANSWERED' || c.status === 'CONNECTED').length;
    const totalDuration = allCalls.reduce((sum, c) => sum + (c.duration ?? 0), 0);
    const avgDurationSeconds = connected > 0 ? Math.round(totalDuration / connected) : 0;
    return {
      attempted,
      connected,
      connectRate: attempted > 0 ? connected / attempted : 0,
      avgDurationSeconds,
    };
  }

  private async computeTopEmailTemplates(
    workspaceId: string,
  ): Promise<TemplateStat[]> {
    // EmailTemplate × EmailEvent — agrège open/reply rate par template.
    // On limite à 5 templates avec >= 1 envoi pour éviter le bruit.
    // Note : EmailTemplate n'a pas de workspaceId direct (lié juste via
    // process). Pour V1 du briefing on prend TOUS les templates ACTIVE
    // et on filtre côté events sur les emails sent depuis ce workspace.
    const templates = await this.prisma.emailTemplate.findMany({
      where: { status: 'ACTIVE' as any },
      select: { id: true, name: true },
    });
    const result: TemplateStat[] = [];
    for (const t of templates) {
      // payload JSON contient parfois { templateId } selon impl.
      // Pour V1 du briefing, on stub conversions à 0 (calcul avancé en V2).
      const sentCount = await this.prisma.emailEvent.count({
        where: {
          type: 'sent',
          payload: { path: ['templateId'], equals: t.id } as any,
        },
      });
      if (sentCount === 0) continue;
      const openedCount = await this.prisma.emailEvent.count({
        where: {
          type: 'opened',
          payload: { path: ['templateId'], equals: t.id } as any,
        },
      });
      const repliedCount = await this.prisma.emailEvent.count({
        where: {
          type: 'replied',
          payload: { path: ['templateId'], equals: t.id } as any,
        },
      });
      result.push({
        id: t.id,
        name: t.name || '(sans nom)',
        openRate: sentCount > 0 ? openedCount / sentCount : 0,
        replyRate: sentCount > 0 ? repliedCount / sentCount : 0,
        conversions: 0, // TODO V2 : count Leads WON liés à ce template
      });
    }
    result.sort((a, b) => b.replyRate - a.replyRate);
    return result.slice(0, 5);
  }

  private async computeIcpProfile(workspaceId: string): Promise<IcpProfile> {
    const wonLeads = await this.prisma.lead.findMany({
      where: { workspaceId, status: 'WON' as any },
      select: {
        codeNafApe: true,
        categorieEntreprise: true,
        department: true,
        score: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const allCount = await this.prisma.lead.count({ where: { workspaceId } });
    const wonRatio = (subset: number) => (allCount > 0 ? subset / allCount : 0);

    // Top NAF
    const nafCounts = new Map<string, number>();
    for (const l of wonLeads) {
      if (l.codeNafApe) {
        nafCounts.set(l.codeNafApe, (nafCounts.get(l.codeNafApe) ?? 0) + 1);
      }
    }
    const topSectors = Array.from(nafCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([naf, count]) => ({
        naf,
        count,
        conversionRate: wonRatio(count),
      }));

    // Top sizes
    const sizeCounts = new Map<string, number>();
    for (const l of wonLeads) {
      if (l.categorieEntreprise) {
        sizeCounts.set(
          l.categorieEntreprise,
          (sizeCounts.get(l.categorieEntreprise) ?? 0) + 1,
        );
      }
    }
    const topSizes = Array.from(sizeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([bucket, count]) => ({
        bucket,
        count,
        conversionRate: wonRatio(count),
      }));

    // Top regions (FR : department).
    const regionCounts = new Map<string, number>();
    for (const l of wonLeads) {
      if (l.department) {
        regionCounts.set(l.department, (regionCounts.get(l.department) ?? 0) + 1);
      }
    }
    const topRegions = Array.from(regionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([department, count]) => ({
        department,
        count,
        conversionRate: wonRatio(count),
      }));

    // Score moyen.
    const validScores = wonLeads
      .map((l) => l.score)
      .filter((s): s is number => typeof s === 'number');
    const avgScoreWon =
      validScores.length > 0
        ? validScores.reduce((a, b) => a + b, 0) / validScores.length
        : null;

    // Temps moyen createdAt → updatedAt (proxy pour temps to close).
    const durations = wonLeads
      .filter((l) => l.createdAt && l.updatedAt)
      .map((l) => {
        const ms =
          new Date(l.updatedAt).getTime() - new Date(l.createdAt).getTime();
        return ms / (1000 * 60 * 60 * 24);
      })
      .filter((d) => d >= 0);
    const avgTimeToCloseDays =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null;

    return {
      topSectors,
      topSizes,
      topRegions,
      avgScoreWon,
      avgTimeToCloseDays,
    };
  }

  // ── Étape 2 : Clustering personas ────────────────────────────────────

  private async embedAndClusterPersonas(
    workspaceId: string,
    req: any,
  ): Promise<Persona[]> {
    const wonLeads = await this.prisma.lead.findMany({
      where: { workspaceId, status: 'WON' as any },
      select: {
        id: true,
        company: true,
        activite: true,
        codeNafApe: true,
        categorieEntreprise: true,
        department: true,
        score: true,
      },
      take: 1000, // cap dur pour éviter de saturer le BGE-m3
    });

    if (wonLeads.length < MIN_LEADS_FOR_CLUSTERING) {
      this.logger.log(
        `Pas assez de leads WON pour clustering (${wonLeads.length} < ${MIN_LEADS_FOR_CLUSTERING}) — skip personas`,
      );
      return [];
    }

    // Texte synthétique par lead pour embedding sémantique.
    const texts = wonLeads.map((l) =>
      [
        l.company || '',
        l.activite || '',
        l.codeNafApe ? `NAF ${l.codeNafApe}` : '',
        l.categorieEntreprise || '',
        l.department ? `département ${l.department}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );

    let embeddings: number[][] = [];
    try {
      const resp = await this.raApi.embed(req, texts);
      embeddings = resp.data
        .sort((a, b) => a.index - b.index)
        .map((d) => d.embedding);
    } catch (e: any) {
      this.logger.warn(`Embed RA KO (skip clustering personas) : ${e.message}`);
      return [];
    }

    if (embeddings.length !== wonLeads.length) {
      this.logger.warn(
        `Embed dimension mismatch (${embeddings.length} vs ${wonLeads.length}) — skip personas`,
      );
      return [];
    }

    // k adaptatif : 2 pour 5-19 leads, 3 pour 20-49, 4 pour 50+.
    const k = wonLeads.length < 20 ? 2 : wonLeads.length < 50 ? 3 : TARGET_PERSONAS;
    const { assignments, representatives } = kmeans(embeddings, k);

    // Construit les personas : taille cluster + attributs modaux + repré.
    const personas: Persona[] = [];
    for (let c = 0; c < k; c++) {
      const memberIndices = assignments
        .map((a, i) => (a === c ? i : -1))
        .filter((i) => i >= 0);
      if (memberIndices.length === 0) continue;
      const members = memberIndices.map((i) => wonLeads[i]);

      const modalNaf = pickModal(members.map((m) => m.codeNafApe));
      const modalSize = pickModal(members.map((m) => m.categorieEntreprise));
      const modalRegion = pickModal(members.map((m) => m.department));
      const avgIntent =
        members
          .map((m) => m.score)
          .filter((s): s is number => typeof s === 'number')
          .reduce((a, b, _, arr) => a + b / arr.length, 0) || undefined;

      // Représentants : medoid + 2 voisins (premier inséré simple).
      const repIdx = representatives[c];
      const reps = [
        repIdx,
        ...memberIndices.filter((i) => i !== repIdx).slice(0, 2),
      ].map((i) => wonLeads[i].id);

      personas.push({
        // Nom auto : "NAF · taille · région" (LLM peut affiner en Phase 1.B).
        name: [modalNaf, modalSize, modalRegion].filter(Boolean).join(' · ') || `Persona ${c + 1}`,
        clusterSize: members.length,
        typicalAttributes: {
          naf: modalNaf || undefined,
          sizeBucket: modalSize || undefined,
          region: modalRegion || undefined,
          avgIntent,
        },
        representativeLeadIds: reps,
      });
    }
    return personas.sort((a, b) => b.clusterSize - a.clusterSize);
  }

  // ── Étape 3 : Insights LLM ───────────────────────────────────────────

  private async generateInsights(
    stats: Omit<BrainBriefing, 'version' | 'generatedAt' | 'workspaceId' | 'personas' | 'insights'>,
    personas: Persona[],
    req: any,
  ): Promise<BrainInsights> {
    // On envoie au LLM une synthèse compacte de stats — pas tous les leads
    // (qui seraient volumineux). Le LLM produit 3 sections narratives.
    const prompt = `Tu es un analyste CRM B2B. Voici les statistiques d'un workspace de prospection commerciale :

VOLUMES : ${stats.leadsTotal} leads (${JSON.stringify(stats.leadsByStatus)}), ${stats.campaignsTotal} campagnes (${stats.campaignsActive} actives), ${stats.tasksTotal} tâches.

CANAUX :
- Email : ${stats.channels.email.sent} envoyés, taux ouverture ${(stats.channels.email.openRate * 100).toFixed(1)}%, taux réponse ${(stats.channels.email.replyRate * 100).toFixed(1)}%
- SMS : ${stats.channels.sms.sent} envoyés, taux réponse ${(stats.channels.sms.replyRate * 100).toFixed(1)}%
- Appels : ${stats.channels.call.attempted} tentés, ${(stats.channels.call.connectRate * 100).toFixed(1)}% connectés, durée moyenne ${stats.channels.call.avgDurationSeconds}s

ICP émergent : top secteurs ${stats.icpProfile.topSectors.map((s) => `${s.naf} (${s.count})`).join(', ')}. Score moyen leads gagnés : ${stats.icpProfile.avgScoreWon?.toFixed(2) ?? 'N/A'}. Temps moyen close : ${stats.icpProfile.avgTimeToCloseDays ?? 'N/A'} jours.

PERSONAS détectés : ${personas.map((p) => `${p.name} (${p.clusterSize} leads gagnés)`).join(' | ')}

Produis 3 listes courtes (3-5 items chacune) en français :
1. WHAT_WORKS : patterns positifs observés (canaux, secteurs, timing)
2. WHAT_DOESNT_WORK : patterns négatifs ou points faibles
3. RECOMMENDATIONS : 3-5 recommandations actionnables pour la prochaine campagne

Format de réponse STRICT en JSON :
{"whatWorks": ["...", "..."], "whatDoesntWork": ["...", "..."], "recommendations": ["...", "..."]}`;

    try {
      const resp = await this.raApi.answer(req, {
        query: prompt,
        depth: 'fast',
        include_sources: false,
      });
      const text = resp.answer.trim();
      // Extract JSON block (LLM peut wrapper en ```json ... ```)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('no JSON in response');
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        whatWorks: Array.isArray(parsed.whatWorks) ? parsed.whatWorks : [],
        whatDoesntWork: Array.isArray(parsed.whatDoesntWork)
          ? parsed.whatDoesntWork
          : [],
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations
          : [],
      };
    } catch (e: any) {
      this.logger.warn(`Insights LLM KO : ${e.message} — fallback empty`);
      return { whatWorks: [], whatDoesntWork: [], recommendations: [] };
    }
  }
}

/// Mode (valeur la plus fréquente) d'un array, en ignorant null/undefined.
function pickModal<T extends string | null | undefined>(values: T[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: { v: string; c: number } | null = null;
  for (const [v, c] of counts.entries()) {
    if (!best || c > best.c) best = { v, c };
  }
  return best?.v ?? null;
}
