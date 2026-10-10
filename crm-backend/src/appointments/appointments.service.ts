import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { SchedulerService } from './scheduler.service';
import { VideoService } from './video.service';
import { AppointmentStatus } from '@prisma/client';
import { addMinutes, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { MailService } from '../mail/mail.service';
import { EmailTemplatesService } from '../email-templates/email-templates.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TeamsWebhookService } from '../notifications/teams-webhook.service';
import { randomBytes } from 'crypto';

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private prisma: PrismaService,
    private scheduler: SchedulerService,
    private video: VideoService,
    private mail: MailService,
    private emailTemplates: EmailTemplatesService,
    private notifications: NotificationsService,
    private teamsWebhook: TeamsWebhookService,
    private configService: ConfigService,
  ) { }

  /**
   * Creates a new appointment with an integrated Daily.co link.
   */
  async createAppointment(data: {
    leadId: string;
    agentId: string;
    templateId?: string;
    startTime: string;
    title: string;
    description?: string;
    emailTemplateId?: string;
    customEmailContent?: string;
    durationMin?: number; // Added for explicit duration
  }) {
    this.logger.log(`Creating native appointment for lead ${data.leadId}`);

    // 1. Get template for duration if exists
    let durationMin = data.durationMin || 30; // Use explicit duration if provided
    let validatedTemplateId = null;

    if (data.templateId && !data.durationMin) { // Only use template if no explicit duration
      // Temporary mapping for frontend mocks
      if (data.templateId === '1') durationMin = 30;
      else if (data.templateId === '2') durationMin = 60;
      else if (data.templateId === '3') durationMin = 45;

      try {
        const template = await (this.prisma as any).eventTemplate.findUnique({
          where: { id: data.templateId },
        });
        if (template) {
          durationMin = template.durationMin;
          validatedTemplateId = template.id;
        }
      } catch (e) {
        // Ignore invalid ID format errors
        this.logger.warn(`Invalid template ID provided: ${data.templateId}`);
      }
    }

    const startDate = new Date(data.startTime);
    const endDate = addMinutes(startDate, durationMin);

    // 2. Validate availability
    await this.scheduler.validateSlotAvailability(data.agentId, startDate, durationMin);

    // 3. Persist PENDING appointment first to get ID
    let appointment;
    try {
      appointment = await this.prisma.appointment.create({
        data: {
          title: data.title,
          description: data.description,
          startTime: startDate,
          endTime: endDate,
          status: 'PENDING' as any,
          leadId: data.leadId,
          agentId: data.agentId,
          templateId: validatedTemplateId,
        },
      });
    } catch (dbError) {
      this.logger.error(`Failed to insert appointment into DB for lead ${data.leadId}:`, dbError);
      throw new Error("Erreur base de données lors de la création du rendez-vous.");
    }

    // 4. Generate LiveKit meeting session + frontend meeting URL
    try {
      const meetingUrl = await this.video.createMeeting(appointment.id);
      const invitationToken = randomBytes(24).toString('base64url');

      // 5. Update appointment with meeting URL + token d'invitation (reste PENDING jusqu'à confirmation par l'invité)
      const updatedAppt = await this.prisma.appointment.update({
        where: { id: appointment.id },
        data: {
          meetingUrl: meetingUrl,
          invitationToken,
          // status reste PENDING : "Confirmé" seulement quand le partenaire accepte via le lien email
        },
        include: {
          lead: true,
          agent: true,
        }
      });

      // 6. Send Notifications (email au lead avec lien accepter/refuser)
      await this.sendConfirmationEmails(updatedAppt, data.emailTemplateId, data.customEmailContent);

      // 7. Bridge Teams
      const workspaceId = updatedAppt.agent?.workspaceId;
      if (workspaceId) {
        await this.teamsWebhook.sendAppointmentScheduled({
          appointmentId: updatedAppt.id,
          title: updatedAppt.title,
          startTime: updatedAppt.startTime,
          leadName: updatedAppt.lead?.contactName ?? 'Inconnu',
          leadEmail: updatedAppt.lead?.email ?? '',
          agentName: updatedAppt.agent?.name ?? 'Inconnu',
          workspaceId,
          frontendUrl: this.configService.get('FRONTEND_URL') ?? 'http://localhost:5173',
        }).catch(err => this.logger.error('Teams webhook error', err));
      }

      return updatedAppt;
    } catch (error) {
      this.logger.error(`Failed to generate video link for appt ${appointment.id}, rolling back.`);
      await this.prisma.appointment.delete({ where: { id: appointment.id } });
      throw error;
    }
  }

  async getJoinToken(appointmentId: string, userId: string, userName: string): Promise<string> {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appointment) throw new NotFoundException('Rendez-vous non trouvé.');
    // Seul l'agent assigné peut rejoindre la session (l'admin voit la liste mais ne participe pas)
    if (appointment.agentId !== userId) {
      throw new NotFoundException('Vous n\'êtes pas assigné à ce rendez-vous. Seul l\'agent peut rejoindre la session.');
    }
    return this.video.getJoinToken(appointmentId, userId, userName);
  }

  /** Retourne les RDV pour l'utilisateur : tous ceux du workspace si ADMIN/SUPER_ADMIN, sinon ceux de l'agent. */
  async getAppointmentsForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, workspaceId: true },
    });
    const isWorkspaceAdmin = user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && user.workspaceId;
    if (isWorkspaceAdmin) {
      return this.prisma.appointment.findMany({
        where: { agent: { workspaceId: user.workspaceId! } },
        include: { lead: true, agent: { select: { id: true, name: true, email: true } } },
        orderBy: { startTime: 'asc' },
      });
    }
    return this.getAgentAppointments(userId);
  }

  /** Prochains RDV : idem logique workspace pour l'admin. */
  async getUpcomingForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, workspaceId: true },
    });
    const isWorkspaceAdmin = user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && user.workspaceId;
    if (isWorkspaceAdmin) {
      return this.prisma.appointment.findMany({
        where: {
          agent: { workspaceId: user.workspaceId! },
          startTime: { gte: new Date() },
          status: AppointmentStatus.CONFIRMED,
        },
        include: { lead: true, agent: { select: { id: true, name: true, email: true } } },
        orderBy: { startTime: 'asc' },
        take: 20,
      });
    }
    return this.getUpcomingAppointments(userId);
  }

  async getAgentAppointments(agentId: string) {
    return this.prisma.appointment.findMany({
      where: { agentId },
      include: { lead: true, agent: { select: { id: true, name: true, email: true } } },
      orderBy: { startTime: 'asc' },
    });
  }

  async getUpcomingAppointments(agentId: string) {
    return this.prisma.appointment.findMany({
      where: {
        agentId,
        startTime: { gte: new Date() },
        status: AppointmentStatus.CONFIRMED,
      },
      include: { lead: true, agent: { select: { id: true, name: true, email: true } } },
      orderBy: { startTime: 'asc' },
      take: 10,
    });
  }

  async cancelAppointment(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { lead: true, agent: true }
    });
    if (!appointment) throw new NotFoundException('Rendez-vous non trouvé.');

    const result = await this.prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED' as any },
    });

    const dateStr = format(appointment.startTime, "d MMMM 'à' HH:mm", { locale: fr });

    // Email au lead
    if (appointment.lead?.email) {
      this.mail.sendAppointmentCancellation(appointment.lead.email, {
        title: appointment.title,
        dateFormatted: dateStr
      }).catch(err => this.logger.error('Failed to send cancellation email to lead', err));
    }

    // Notifier les admins du workspace (contrôle de tout ce qui se passe)
    if (appointment.agent?.workspaceId) {
      const admins = await this.prisma.user.findMany({
        where: {
          workspaceId: appointment.agent.workspaceId,
          role: { in: ['ADMIN', 'SUPER_ADMIN'] },
        },
        select: { id: true },
      });
      const agentName = appointment.agent.name || appointment.agent.email || 'Un agent';
      const message = `RDV annulé : ${appointment.lead?.contactName || appointment.title} (${dateStr}) — planifié par ${agentName}.`;
      await Promise.all(admins.map(admin =>
        this.notifications.create({
          userId: admin.id,
          title: 'Rendez-vous annulé',
          message,
          type: 'warning',
          link: '/appointments',
        }).catch(err => this.logger.warn('Failed to notify admin of cancellation', err))
      ));
    }

    return result;
  }

  /** Marque un RDV comme réalisé (appelé par l'agent à la fin de la session). Notifie les admins du workspace. */
  async completeAppointment(id: string, userId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { lead: true, agent: true },
    });
    if (!appointment) throw new NotFoundException('Rendez-vous non trouvé.');
    if (appointment.agentId !== userId) {
      throw new NotFoundException('Seul l\'agent assigné peut marquer ce rendez-vous comme réalisé.');
    }
    const result = await this.prisma.appointment.update({
      where: { id },
      data: { status: 'COMPLETED' as any },
    });
    const dateStr = format(appointment.startTime, "d MMMM 'à' HH:mm", { locale: fr });
    const agentName = appointment.agent?.name || appointment.agent?.email || 'Un agent';
    const message = `RDV réalisé : ${appointment.lead?.contactName || appointment.title} (${dateStr}) — par ${agentName}.`;
    if (appointment.agent?.workspaceId) {
      const admins = await this.prisma.user.findMany({
        where: {
          workspaceId: appointment.agent.workspaceId,
          role: { in: ['ADMIN', 'SUPER_ADMIN'] },
        },
        select: { id: true },
      });
      await Promise.all(admins.map(admin =>
        this.notifications.create({
          userId: admin.id,
          title: 'Rendez-vous réalisé',
          message,
          type: 'success',
          link: '/appointments',
        }).catch(err => this.logger.warn('Failed to notify admin of completion', err))
      ));
    }
    return result;
  }

  /** Infos minimales pour la page d’invitation (lien email, sans auth). */
  async reassignAppointment(appointmentId: string, newAgentId: string, requestedByUserId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { lead: true, agent: true },
    });
    if (!appointment) throw new NotFoundException('Rendez-vous non trouvé.');

    const requester = await this.prisma.user.findUnique({
      where: { id: requestedByUserId },
      select: { role: true, workspaceId: true },
    });
    const isAdmin = requester && (requester.role === 'ADMIN' || requester.role === 'SUPER_ADMIN') && requester.workspaceId;
    if (!isAdmin || requester.workspaceId !== appointment.agent?.workspaceId) {
      throw new NotFoundException('Seul un admin du workspace peut réassigner ce rendez-vous.');
    }

    const newAgent = await this.prisma.user.findUnique({
      where: { id: newAgentId },
      select: { id: true, name: true, email: true, workspaceId: true, role: true },
    });
    if (!newAgent || newAgent.workspaceId !== appointment.agent?.workspaceId) {
      throw new NotFoundException('Le nouveau responsable doit appartenir au même workspace.');
    }
    if (['PARTNER', 'PARTENAIRE'].includes(newAgent.role || '')) {
      throw new NotFoundException('Impossible d\'assigner un partenaire à ce rendez-vous.');
    }
    if (newAgentId === appointment.agentId) {
      throw new NotFoundException('Ce membre est déjà assigné à ce rendez-vous.');
    }

    const previousAgentName = appointment.agent?.name || appointment.agent?.email || 'L\'agent';
    const result = await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: { agentId: newAgentId },
      include: { lead: true, agent: { select: { id: true, name: true, email: true } } },
    });

    const dateStr = format(appointment.startTime, "EEEE d MMMM 'à' HH:mm", { locale: fr });
    await this.notifications.create({
      userId: newAgentId,
      title: 'RDV confié à vous',
      message: `${previousAgentName} ne peut pas honorer le rendez-vous. Vous remplacez pour : ${appointment.lead?.contactName || appointment.title} — ${dateStr}.`,
      type: 'info',
      link: '/appointments',
    }).catch(err => this.logger.warn('Failed to notify new agent', err));

    return result;
  }

  async getInvitationByToken(token: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { invitationToken: token },
      include: { lead: true },
    });
    if (!appointment) return null;
    const dateStr = format(appointment.startTime, "EEEE d MMMM 'à' HH:mm", { locale: fr });
    return {
      id: appointment.id,
      title: appointment.title,
      dateFormatted: dateStr,
      status: appointment.status,
      contactName: appointment.lead?.contactName,
    };
  }

  /** Accepter ou refuser l’invitation (lien email). Pas d’auth requise. */
  async respondToInvitation(token: string, accept: boolean) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { invitationToken: token },
      include: { lead: true, agent: true },
    });
    if (!appointment) throw new NotFoundException('Invitation introuvable ou déjà utilisée.');
    if (appointment.status !== 'PENDING') {
      throw new NotFoundException('Cette invitation a déjà été traitée.');
    }
    const newStatus = accept ? ('CONFIRMED' as const) : ('CANCELLED' as const);
    await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: newStatus },
    });
    if (accept && appointment.agent?.email) {
      const dateStr = format(appointment.startTime, "EEEE d MMMM 'à' HH:mm", { locale: fr });
      this.mail.sendAppointmentConfirmation(appointment.agent.email, {
        contactName: appointment.agent.name || 'Agent',
        title: appointment.title,
        dateFormatted: dateStr,
        meetingUrl: appointment.meetingUrl || '',
        customContent: `L'invité <strong>${appointment.lead?.contactName}</strong> a accepté le rendez-vous du ${dateStr}.`,
      }).catch(err => this.logger.warn('Failed to send confirmation to agent', err));
    }
    return { success: true, accepted: accept };
  }

  private async sendConfirmationEmails(appointment: any, templateId?: string, customContent?: string) {
    try {
      const dateStr = format(appointment.startTime, "EEEE d MMMM 'à' HH:mm", { locale: fr });

      let leadMessage = customContent;
      if (templateId && !leadMessage) {
        const template = await this.emailTemplates.getTemplateById(templateId);
        if (template) {
          // Dynamic placeholders replacement
          leadMessage = (template.htmlContent || template.textContent || '')
            .replace(/{{contactName}}/g, appointment.lead?.contactName || 'Client')
            .replace(/{{startTime}}/g, dateStr)
            .replace(/{{appointmentDate}}/g, format(appointment.startTime, "EEEE d MMMM yyyy", { locale: fr }))
            .replace(/{{appointmentTime}}/g, format(appointment.startTime, "HH:mm", { locale: fr }))
            .replace(/{{company}}/g, appointment.lead?.company || '')
            .replace(/{{title}}/g, appointment.title)
            .replace(/{{meetingUrl}}/g, appointment.meetingUrl || '');
        }
      }

      // 1. To Lead (avec lien pour accepter/refuser l'invitation, type Google Meet)
      const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
      const invitationUrl = appointment.invitationToken
        ? `${frontendUrl}/invitation?token=${encodeURIComponent(appointment.invitationToken)}`
        : undefined;
      if (appointment.lead?.email) {
        await this.mail.sendAppointmentConfirmation(appointment.lead.email, {
          contactName: appointment.lead.contactName,
          title: appointment.title,
          dateFormatted: dateStr,
          meetingUrl: appointment.meetingUrl,
          customContent: leadMessage,
          invitationUrl,
        });
      }

      // 2. To Agent
      if (appointment.agent?.email) {
        await this.mail.sendAppointmentConfirmation(appointment.agent.email, {
          contactName: appointment.agent.name || 'Agent',
          title: appointment.title,
          dateFormatted: dateStr,
          meetingUrl: appointment.meetingUrl,
          customContent: `Bonjour,<br/><br/>Votre rendez-vous avec <strong>${appointment.lead?.contactName}</strong> (${appointment.lead?.company}) est confirmé.<br/>Date : ${dateStr}`
        });

        // 3. In-App Notification to Agent
        await this.notifications.create({
          userId: appointment.agentId,
          title: "Nouveau Rendez-Vous",
          message: `Un rendez-vous a été planifié avec ${appointment.lead?.contactName} (${appointment.lead?.company}) pour le ${dateStr}.`,
          type: "info",
          link: `/appointments`
        });
      }
    } catch (error) {
      this.logger.error('Failed to send confirmation emails', error);
    }
  }

  /**
   * Resends the invitation email to a lead, optional with a new email address.
   */
  async resendInvitation(appointmentId: string, newEmail?: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { 
        lead: true,
        agent: true 
      }
    });

    if (!appointment) throw new NotFoundException('Rendez-vous non trouvé.');

    // Update lead email if a new one is provided
    if (newEmail && appointment.lead) {
      await this.prisma.lead.update({
        where: { id: appointment.leadId },
        data: { email: newEmail }
      });
      appointment.lead.email = newEmail;
    }

    // Reuse the email sending logic
    await this.sendConfirmationEmails(appointment);

    return { success: true, email: appointment.lead?.email };
  }
}
