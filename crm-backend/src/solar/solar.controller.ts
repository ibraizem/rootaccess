import { Controller, Get, Post, Body, Param, UseGuards, Req } from "@nestjs/common";
import { SolarService } from "./solar.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";

@Controller('solar')
@UseGuards(AuthGuard, RolesGuard)
export class SolarController {
  constructor(private readonly solarService: SolarService) {}

  @Post("estimate/:leadId")
  estimate(@Req() req: any, @Param("leadId") leadId: string) {
    return this.solarService.estimateForLead(req, leadId, req.user.id);
  }

  @Post("batch")
  startBatch(@Req() req: any, @Body("leadIds") leadIds: string[]) {
    return this.solarService.startBatch(req, leadIds, req.user.id);
  }

  @Get("batch/:jobId")
  batchStatus(@Req() _req: any, @Param("jobId") jobId: string) {
    return this.solarService.batchStatus(jobId);
  }
}
