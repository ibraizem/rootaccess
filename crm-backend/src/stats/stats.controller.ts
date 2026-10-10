import { Controller, Get, Query, UseGuards, Res, Request } from "@nestjs/common";
import { StatsService } from "./stats.service";
import { AuthGuard } from "../auth/auth.guard";
import type { Response } from "express";

@Controller('stats')
@UseGuards(AuthGuard)
export class StatsController {
  constructor(private readonly statsService: StatsService) { }

  @Get("dashboard")
  async getDashboardStats(
    @Request() req: any,
    @Query("period") period?: string,
    @Query("type") type?: string
  ) {
    const workspaceId = req.query.workspaceId as string || req.user?.workspaceId;
    return this.statsService.getDashboardStats(period, type as any, workspaceId, req.user?.role);
  }

  @Get("analytics")
  async getAnalyticsStats(
    @Request() req: any,
    @Query("period") period?: string,
    @Query("workspaceId") workspaceId?: string
  ) {
    const wId = workspaceId || req.user?.workspaceId;
    return this.statsService.getAnalyticsStats(period, wId, req.user?.role);
  }

  @Get("cockpit")
  async getCockpitStats(@Request() req: any, @Query("period") period?: string, @Query("workspaceId") workspaceId?: string) {
    const wId = workspaceId || req.user?.workspaceId;
    return this.statsService.getCockpitStats(period, wId, req.user?.role);
  }

  @Get("leads-timeline")
  async getLeadsTimeline(@Request() req: any, @Query("period") period?: string) {
    const workspaceId = req.user?.workspaceId;
    return this.statsService.getLeadsTimeline(period, workspaceId, req.user?.role);
  }

  @Get("top-campaigns")
  async getTopCampaigns(@Request() req: any, @Query("limit") limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 4;
    const workspaceId = req.user?.workspaceId;
    return this.statsService.getTopCampaigns(limitNum, workspaceId, req.user?.role);
  }

  @Get("recent-leads")
  async getRecentLeads(@Request() req: any, @Query("limit") limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 5;
    const workspaceId = req.user?.workspaceId;
    return this.statsService.getRecentLeads(limitNum, workspaceId, req.user?.role);
  }

  @Get("export")
  async exportReports(
    @Query("type") type: string,
    @Res() res: Response
  ) {
    const csv = await this.statsService.exportCampaignReports(type as any);
    const filename = `report-campaigns-${type || 'all'}-${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    return res.send(csv);
  }
}
