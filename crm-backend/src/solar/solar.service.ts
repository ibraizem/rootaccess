// SolarService — orchestration de l'estimation solaire (analyze + simulate
// combinés côté RA) et persistance du résultat sur le lead.
//
// Deux modes :
//   - estimateForLead : 1 lead synchrone, appelle RA /v1/solar/estimate, écrit
//     le résultat dans `lead.enrichedData.solar` (sans écraser les autres blocs).
//   - startBatch / batchStatus : lot asynchrone via RA /v1/solar/jobs ; au
//     polling, à la complétion, persiste chaque estimate sur son lead.
//
// La config (hypothèses financières FR + facteurs physiques) est résolue par
// `SettingsService.getSolarConfig(userId)` (le workspace est résolu en interne).
// Les FACTEURS PHYSIQUES (exploitable_factor, kwc_per_m2, grid_factor_kg_per_kwh,
// system_loss_pct) vivent DANS le bloc `assumptions` : on les LIFT au top-level
// du body (input à plat attendu par RA) tout en passant `assumptions` entier.

import { Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { RaApiService } from '../ra-api/ra-api.service';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class SolarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ra: RaApiService,
    private readonly settings: SettingsService,
  ) {}

  /** Construit l'adresse texte d'un lead (repli géocodage si pas de lat/lon). */
  private buildAddress(lead: any): string | undefined {
    const addr = [lead.address, lead.postalCode, lead.city]
      .filter(Boolean)
      .join(' ')
      .trim();
    return addr.length > 0 ? addr : undefined;
  }

  /** analyze + simulate combinés pour un lead, résultat persisté. */
  async estimateForLead(req: Request, leadId: string, userId: string) {
    const lead = await (this.prisma as any).lead.findUnique({
      where: { id: leadId },
    });
    if (!lead) throw new NotFoundException('lead not found');

    const { assumptions } = await this.settings.getSolarConfig(userId);
    const a = assumptions as any;

    const hasGeo = lead.latitude != null && lead.longitude != null;

    // Facteurs physiques LIFTÉS au top-level (input à plat) depuis assumptions.
    const input: any = {
      lat: hasGeo ? lead.latitude : undefined,
      lon: hasGeo ? lead.longitude : undefined,
      address: hasGeo ? undefined : this.buildAddress(lead),
      exploitable_factor: a.exploitable_factor,
      kwc_per_m2: a.kwc_per_m2,
      grid_factor_kg_per_kwh: a.grid_factor_kg_per_kwh,
      system_loss_pct: a.system_loss_pct,
    };

    const result: any = await this.ra.post(req, '/v1/solar/estimate', {
      ...input,
      assumptions,
    });

    const enriched = { ...((lead.enrichedData as any) ?? {}) };
    enriched.solar = {
      input: result.input,
      analysis: result.analysis,
      simulation: result.simulation,
      computedAt: new Date().toISOString(),
    };

    const patch: any = { enrichedData: enriched };
    // Comble lat/lon si RA les a géocodés et qu'ils manquaient sur le lead.
    if (!hasGeo && result.input?.lat != null) {
      patch.latitude = result.input.lat;
      patch.longitude = result.input.lon;
    }

    await (this.prisma as any).lead.update({
      where: { id: leadId },
      data: patch,
    });
    return result;
  }

  /** Démarre un job RA batch sur N leads. Renvoie `{ id }`. */
  async startBatch(req: Request, leadIds: string[], userId: string) {
    const { assumptions } = await this.settings.getSolarConfig(userId);
    const leads = await (this.prisma as any).lead.findMany({
      where: { id: { in: leadIds } },
    });
    const items = leads.map((l: any) => {
      const hasGeo = l.latitude != null && l.longitude != null;
      return {
        lead_id: l.id,
        lat: hasGeo ? l.latitude : undefined,
        lon: hasGeo ? l.longitude : undefined,
        address: hasGeo ? undefined : this.buildAddress(l),
      };
    });
    return this.ra.post<{ id: string }>(req, '/v1/solar/jobs', {
      items,
      assumptions,
    });
  }

  /**
   * Lit le statut RA d'un job. À la complétion, persiste chaque estimate
   * sur son lead (sans écraser les autres blocs d'enrichedData).
   */
  async batchStatus(jobId: string) {
    const status: any = await this.ra.getJson(`/v1/solar/jobs/${jobId}`);
    if (status?.status === 'completed' && Array.isArray(status.results)) {
      for (const r of status.results) {
        if (r.status === 'ok' && r.estimate) {
          const lead = await (this.prisma as any).lead.findUnique({
            where: { id: r.lead_id },
          });
          if (!lead) continue;
          const enriched = { ...((lead.enrichedData as any) ?? {}) };
          enriched.solar = {
            ...r.estimate,
            computedAt: new Date().toISOString(),
          };
          await (this.prisma as any).lead.update({
            where: { id: r.lead_id },
            data: { enrichedData: enriched },
          });
        }
      }
    }
    return status;
  }
}
