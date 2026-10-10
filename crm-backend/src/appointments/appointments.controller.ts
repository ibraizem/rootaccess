import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, Query, Req } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { SchedulerService } from './scheduler.service';
import { AuthGuard } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('appointments')
@UseGuards(AuthGuard)
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly schedulerService: SchedulerService,
    private readonly prisma: PrismaService,
  ) { }

  @Post()
  async create(@Body() createDto: any, @Req() req: any) {
    const user = req.user;
    return this.appointmentsService.createAppointment({
      ...createDto,
      agentId: createDto.assignedToId || user.id,
    });
  }

  @Get()
  async findAll(@Req() req: any) {
    return this.appointmentsService.getAppointmentsForUser(req.user.id);
  }

  @Get('upcoming')
  async getUpcoming(@Req() req: any) {
    return this.appointmentsService.getUpcomingForUser(req.user.id);
  }

  @Get('slots')
  async getSlots(
    @Query('agentId') agentId: string,
    @Query('date') date: string,
    @Query('duration') duration: string,
    @Req() req: any
  ) {
    const effectiveAgentId = agentId || req.user.id;
    return this.schedulerService.getAvailableSlots(
      effectiveAgentId,
      new Date(date),
      parseInt(duration, 10),
    );
  }

  /**
   * Génère un token LiveKit pour rejoindre le meeting d'un rendez-vous.
   * L'identité du participant est celle de l'utilisateur authentifié.
   */
  @Get(':id/token')
  async getJoinToken(@Param('id') id: string, @Req() req: any) {
    const user = req.user;
    const token = await this.appointmentsService.getJoinToken(id, user.id, user.name || user.email);
    return { token };
  }

  @Get('agent/:agentId')
  async getAgentAppointments(@Param('agentId') agentId: string) {
    return this.appointmentsService.getAgentAppointments(agentId);
  }

  @Post(':id/cancel')
  async cancel(@Param('id') id: string) {
    return this.appointmentsService.cancelAppointment(id);
  }

  @Post(':id/complete')
  async complete(@Param('id') id: string, @Req() req: any) {
    return this.appointmentsService.completeAppointment(id, req.user.id);
  }

  @Patch(':id/reassign')
  async reassign(@Param('id') id: string, @Body() body: { agentId: string }, @Req() req: any) {
    return this.appointmentsService.reassignAppointment(id, body.agentId, req.user.id);
  }

  @Post(':id/resend-invitation')
  async resendInvitation(
    @Param('id') id: string,
    @Body() body: { newEmail?: string }
  ) {
    return this.appointmentsService.resendInvitation(id, body.newEmail);
  }

  // ─── AgentAvailability CRUD ────────────────────────────────────────────────

  @Get('availability')
  async getAvailability(@Req() req: any) {
    return this.prisma.agentAvailability.findMany({
      where: { agentId: req.user.id },
      orderBy: { startTime: 'asc' },
    });
  }

  @Post('availability')
  async addAvailability(
    @Body() body: { startTime: string; endTime: string },
    @Req() req: any,
  ) {
    return this.prisma.agentAvailability.create({
      data: {
        agentId: req.user.id,
        startTime: new Date(body.startTime),
        endTime: new Date(body.endTime),
      },
    });
  }

  @Delete('availability/:id')
  async deleteAvailability(@Param('id') id: string, @Req() req: any) {
    // Vérifie que le créneau appartient bien à l'agent connecté
    await this.prisma.agentAvailability.deleteMany({
      where: { id, agentId: req.user.id },
    });
    return { success: true };
  }
}
