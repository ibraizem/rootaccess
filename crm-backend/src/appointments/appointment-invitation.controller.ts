import { Controller, Get, Post, Body, Param, NotFoundException } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';

/**
 * Routes publiques (sans auth) pour le lien d'invitation envoyé par email.
 * L'invité / partenaire peut accepter ou refuser le RDV (type Google Meet).
 */
@Controller('public/appointments/invitation')
export class AppointmentInvitationController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get(':token')
  async getByToken(@Param('token') token: string) {
    const data = await this.appointmentsService.getInvitationByToken(token);
    if (!data) throw new NotFoundException('Invitation introuvable.');
    return data;
  }

  @Post('respond')
  async respond(@Body() body: { token: string; accept: boolean }) {
    const { token, accept } = body;
    if (token == null || typeof accept !== 'boolean') {
      throw new NotFoundException('Paramètres invalides (token, accept).');
    }
    return this.appointmentsService.respondToInvitation(token, accept);
  }
}
