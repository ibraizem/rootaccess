import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Res,
  Request,
  Query,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import type { Response } from "express";
import { CampaignsService } from "./campaigns.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { CreateCampaignDto } from "./dto/create-campaign.dto";
import { UpdateCampaignDto } from "./dto/update-campaign.dto";
import { SendTestCampaignDto } from "./dto/send-test-campaign.dto";

@Controller('campaigns')
@UseGuards(AuthGuard, RolesGuard)
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) { }

  @Get()
  async findAll(
    @Request() req: any,
    @Query("includeArchived") includeArchived?: string,
    @Query("processId") processId?: string,
    @Query("search") search?: string,
    @Query("workspaceId") workspaceId?: string,
  ) {
    const user = req.user;
    const userRole = user?.role;

    // Sécurité V11 : Isolation totale par session.
    const finalWorkspaceId = req.user?.workspaceId;

    return this.campaignsService.getAllCampaigns(
      includeArchived === 'true',
      processId,
      finalWorkspaceId === 'all' ? undefined : finalWorkspaceId,
      search,
      userRole
    );
  }

  @Get(":id")
  async findOne(@Param("id") id: string, @Request() req: any) { // Added @Request() req: any
    const workspaceId = req.user?.workspaceId; // Extracted workspaceId
    return this.campaignsService.getCampaignById(id, workspaceId); // Passed workspaceId to service
  }

  @Get(":id/stats")
  async getStats(@Param("id") id: string) {
    return this.campaignsService.getCampaignStats(id);
  }

  @Post()
  async create(@Request() req: any, @Body() campaignData: any) {
    const user = req.user;
    if (user.role === 'SUPER_ADMIN' && !campaignData.workspaceId) {
      throw new BadRequestException("Sécurité V11 : Le Super Admin doit spécifier un workspaceId cible pour la campagne.");
    }
    const workspaceId = (user.role === 'SUPER_ADMIN') ? campaignData.workspaceId : user.workspaceId;
    return this.campaignsService.createCampaign({ ...campaignData, workspaceId });
  }

  @Put(":id")
  async update(
    @Request() req: any,
    @Param("id") id: string,
    @Body() campaignData: any,
  ) {
    const workspaceId = req.user?.workspaceId;
    // Vérifier si la campagne appartient au workspace
    const existing = await this.campaignsService.getCampaignById(id, workspaceId);
    if (!existing && req.user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Campagne introuvable dans votre workspace.");
    }
    return this.campaignsService.updateCampaign(id, { ...campaignData, workspaceId });
  }

  @Delete(":id")
  @Roles("ADMIN", "SUPER_ADMIN")
  async remove(@Param("id") id: string, @Request() req: any) {
    return this.campaignsService.deleteCampaign(id, req.user?.role);
  }

  @Post(":id/archive")
  @Roles("ADMIN", "MANAGER", "SUPER_ADMIN")
  async archiveCampaign(@Param("id") id: string) {
    return this.campaignsService.archiveCampaign(id);
  }

  @Post(":id/send")
  @Roles("ADMIN")
  async sendCampaign(@Param("id") id: string) {
    return this.campaignsService.sendCampaign(id);
  }

  @Post(":id/clone")
  @Roles("ADMIN")
  async cloneCampaign(@Param("id") id: string) {
    return this.campaignsService.cloneCampaign(id);
  }

  @Post(":id/send-test")
  @Roles("ADMIN")
  async sendTestCampaign(
    @Param("id") id: string,
    @Body() sendTestCampaignDto: SendTestCampaignDto,
  ) {
    return this.campaignsService.sendTestCampaign(
      id,
      sendTestCampaignDto.email,
    );
  }

  @Get(":id/events")
  async getCampaignEvents(@Param("id") id: string) {
    return this.campaignsService.getCampaignEvents(id);
  }

  @Post(":id/schedule")
  @Roles("ADMIN")
  async scheduleCampaign(@Param("id") id: string) {
    return this.campaignsService.scheduleCampaign(id);
  }

  @Get(":id/export/csv")
  @Roles("ADMIN")
  async exportCampaignLeadsToCsv(
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    const csvData = await this.campaignsService.exportCampaignLeadsToCsv(id);
    res.header("Content-Type", "text/csv");
    res.attachment(`campaign-${id}-leads.csv`);
    return res.send(csvData);
  }
}
