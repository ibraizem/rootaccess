import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  NotFoundException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { LeadsService } from "./leads.service";
import { LeadScoringService } from "./lead-scoring.service";
import { LeadActivityService } from "./lead-activity.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { UpdateLeadDto } from "./dto/update-lead.dto";

@Controller('leads')
@UseGuards(AuthGuard, RolesGuard)
export class LeadsController {
  private readonly logger = new Logger(LeadsController.name);

  constructor(
    private readonly leadsService: LeadsService,
    private readonly scoringService: LeadScoringService,
    private readonly activityService: LeadActivityService,
  ) { }

  @Get()
  async findAll(
    @Req() req: any,
    @Query("campaignId") campaignId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("status") status?: string,
    @Query("cdoId") cdoId?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortDir") sortDir?: string,
    @Query("search") search?: string,
    @Query("processId") processId?: string,
    @Query("includeFrozen") includeFrozen?: string,
    @Query("workspaceId") workspaceId?: string,
    @Query("filters") filters?: string,
  ) {
    const user = req.user;
    const userRole = user?.role;

    // Sécurité V11 : Isolation totale par session.
    const finalWorkspaceId = user?.workspaceId;

    return this.leadsService.getAllLeads(
      campaignId,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 50,
      status,
      cdoId,
      sortBy,
      sortDir,
      search,
      processId,
      finalWorkspaceId === 'all' ? undefined : finalWorkspaceId,
      includeFrozen === 'true',
      req.user?.role,
      filters,
    );
  }

  @Get('filter-options')
  async getFilterOptions(
    @Req() req: any,
    @Query("columnKey") columnKey: string,
    @Query("campaignId") campaignId?: string,
    @Query("processId") processId?: string,
    @Query("status") status?: string,
    @Query("filters") filters?: string,
    @Query("search") search?: string,
  ) {
    const finalWorkspaceId = req.user?.workspaceId;
    return this.leadsService.getFilterOptions(
      columnKey,
      campaignId,
      processId,
      finalWorkspaceId === 'all' ? undefined : finalWorkspaceId,
      req.user?.role,
      status,
      filters,
      search,
    );
  }

  @Get("hot")
  async getHotLeads(@Query("limit") limit?: string) {
    return this.scoringService.getHotLeads(limit ? parseInt(limit, 10) : 10);
  }

  @Get(":id/activities")
  async getActivities(
    @Param("id") id: string,
    @Query("limit") limit?: string,
  ) {
    return this.activityService.getActivitiesByLead(
      id,
      limit ? parseInt(limit, 10) : undefined,
    );
  }

  @Get(":id/timeline")
  async getTimeline(@Param("id") id: string) {
    return this.activityService.getTimeline(id);
  }

  @Get(":id/process-info")
  async getProcessInfo(@Param("id") id: string) {
    const resolution = await this.leadsService.resolveProcessForLead(id);
    if (!resolution) {
      throw new NotFoundException('Process not found for this lead');
    }
    return resolution;
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const lead = await this.leadsService.findOne(id);
    if (!lead) {
      throw new NotFoundException(`Lead with ID ${id} not found`);
    }
    return lead;
  }

  @Post()
  async create(@Req() req: any, @Body() leadData: any) {
    const user = req.user;
    if (user.role === 'SUPER_ADMIN' && !leadData.workspaceId) {
      throw new BadRequestException("Sécurité V11 : Le Super Admin doit spécifier un workspaceId cible.");
    }
    const workspaceId = (user.role === 'SUPER_ADMIN') ? leadData.workspaceId : user.workspaceId;
    return this.leadsService.createLead({ ...leadData, workspaceId });
  }

  @Post(":id/activities")
  async addActivity(
    @Param("id") id: string,
    @Body() body: { type: string; title: string; description?: string; metadata?: any },
    @Req() req: any,
  ) {
    return this.activityService.createActivity({
      leadId: id,
      type: body.type as any,
      title: body.title,
      description: body.description,
      metadata: body.metadata,
      createdBy: req.user?.id,
    });
  }

  @Post(":id/note")
  async addNote(
    @Param("id") id: string,
    @Body() body: { content: string },
    @Req() req: any,
  ) {
    return this.activityService.addNote(id, body.content, req.user?.id);
  }

  @Post(":id/recalculate-score")
  async recalculateScore(@Param("id") id: string, @Req() req: any) {
    const score = await this.scoringService.updateLeadScore(id, req.user?.id);
    return { score };
  }

  @Post("recalculate-all-scores")
  @Roles("ADMIN")
  async recalculateAllScores() {
    return this.scoringService.recalculateAllScores();
  }

  @Post(":id/send-email")
  async sendEmail(
    @Param("id") id: string,
    @Body() body: { subject: string; content: string; templateId?: string },
    @Req() req: any,
  ) {
    return this.leadsService.sendEmail(id, body.subject, body.content, req.user?.id, body.templateId);
  }

  @Post(":id/send-sms")
  async sendSms(
    @Param("id") id: string,
    @Body() body: { message: string },
    @Req() req: any,
  ) {
    return this.leadsService.sendSms(id, body.message, req.user?.id);
  }

  @Post(":id/schedule-meeting")
  async scheduleMeeting(@Param("id") id: string, @Req() req: any) {
    // This will call the service to generate a scheduling link
    return this.leadsService.scheduleMeeting(id, req.user?.id);
  }

  @Put(":id")
  async update(@Param("id") id: string, @Body() leadData: UpdateLeadDto, @Req() req: any) {
    return this.leadsService.updateLead(id, leadData, req.user);
  }

  @Delete("bulk")
  @Roles("ADMIN")
  async removeBulk(@Body() body: { ids: string[] }) {
    return this.leadsService.deleteLeadsBulk(body.ids);
  }

  @Post("bulk-import")
  async bulkImport(
    @Body() body: { campaignId: string; leads: any[]; mapping: Record<string, string>; workspaceId?: string },
    @Req() req: any
  ) {
    const user = req.user;
    if (user.role === 'SUPER_ADMIN' && !body.workspaceId && !body.campaignId) {
      throw new BadRequestException("Sécurité V11 : Le Super Admin doit spécifier un workspaceId ou une campagne cible.");
    }
    return this.leadsService.bulkImport(body.campaignId, body.leads, body.mapping, req.user?.id);
  }

  @Post("bulk-assign")
  @Roles("ADMIN", "SUPER_ADMIN", "MANAGER")
  async assignBulk(
    @Body() body: { leadIds?: string[]; campaignId?: string; assignedToId: string | null },
    @Req() req: any
  ) {
    return this.leadsService.assignLeadsBulk(body.leadIds, body.campaignId, body.assignedToId, req.user);
  }

  @Post("bulk-exclude")
  @Roles("ADMIN", "SUPER_ADMIN", "MANAGER")
  async excludeBulk(
    @Body() body: { ids: string[] },
    @Req() req: any
  ) {
    return this.leadsService.excludeLeadsBulk(body.ids, req.user);
  }
  
  @Post("bulk-status")
  @Roles("ADMIN", "SUPER_ADMIN", "MANAGER")
  async bulkStatus(
    @Body() body: { ids: string[]; status: string },
    @Req() req: any
  ) {
    return this.leadsService.updateLeadsStatusBulk(body.ids, body.status, req.user);
  }

  @Post(":id/enrich-local")
  async enrichLocal(@Param("id") id: string) {
    return this.leadsService.enrichLeadLocal(id);
  }

  @Post(":id/enrich-google")
  async enrichGoogle(@Param("id") id: string, @Req() req: any) {
    return this.leadsService.enrichLeadWithGoogle(id, req);
  }

  @Post(":id/enrich-full")
  async enrichFull(@Param("id") id: string, @Req() req: any) {
    this.leadsService.enrichLeadFullBackground(id, req).catch((err) => {
      this.logger.error(`Erreur lors de l'enrichissement en tâche de fond pour ${id}: ${err.message}`);
    });
    return { success: true, message: "Enrichissement IA multi-sources démarré en arrière-plan." };
  }

  @Post(":id/apply-google")
  async applyGoogle(
    @Param("id") id: string,
    @Body() body: { placeId: string },
    @Req() req: any,
  ) {
    return this.leadsService.applyGoogleCandidateToLead(id, body.placeId, req);
  }

  @Post(":id/create-from-google")
  async createFromGoogle(
    @Param("id") id: string,
    @Body() body: { placeId: string },
    @Req() req: any,
  ) {
    return this.leadsService.createLeadFromGoogleCandidate(id, body.placeId, req);
  }

  @Post("allax-campaign-inject")
  async allaxCampaignInject(
    @Req() req: any,
    @Body() body: {
      campaignName: string;
      targetUR?: number;
      deadlineMonths?: number;
      cdoId?: string;
      processId?: string;
      leads: any[];
    }
  ) {
    const user = req.user;
    if (!body.campaignName) {
      throw new BadRequestException("Le nom de la campagne est obligatoire.");
    }
    if (!body.leads || !Array.isArray(body.leads) || body.leads.length === 0) {
      throw new BadRequestException("La liste des leads à injecter ne peut pas être vide.");
    }
    return this.leadsService.allaxCampaignInject(user.id, user.workspaceId, body);
  }

  @Delete(":id")
  @Roles("SUPER_ADMIN")
  async remove(@Param("id") id: string) {
    return this.leadsService.deleteLead(id);
  }
}