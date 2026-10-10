import { Injectable, Logger, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as crypto from "crypto";

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(private prisma: PrismaService) { }

  async handleResendWebhook(payload: any) {
    this.logger.log("Received Resend webhook", payload);

    try {
      const { type, data } = payload;
      const emailId = data.emailId || data.id; // Depending on event type, email ID might be in 'emailId' or 'id'
      const eventType = type; // e.g., 'email.sent', 'email.delivered', 'email.opened', 'email.clicked', 'email.bounced'

      if (!emailId || !eventType) {
        this.logger.warn(
          "Webhook payload missing essential fields (emailId or type)",
          payload,
        );
        return;
      }

      // Find the existing email event with 'email.sent' type to link the new event
      const sentEvent = await (this.prisma as any).emailEvent.findFirst({
        where: { emailId: emailId, type: "email.sent" },
      });

      if (sentEvent) {
        await (this.prisma as any).emailEvent.create({
          data: {
            type: eventType,
            emailId: emailId,
            payload: payload,
            leadId: sentEvent.leadId,
            campaignId: sentEvent.campaignId,
          },
        });
        this.logger.log(
          `Stored webhook event: ${eventType} for emailId: ${emailId}`,
        );
      } else {
        this.logger.warn(
          `No 'email.sent' event found for emailId: ${emailId}. Storing event without lead/campaign context.`,
          payload,
        );
        // Optionally store the event even without linking to a lead/campaign if needed for auditing
        await (this.prisma as any).emailEvent.create({
          data: {
            type: eventType,
            emailId: emailId,
            payload: payload,
          },
        });
      }
    } catch (error) {
      this.logger.error(
        "Error handling Resend webhook:",
        error.message,
        payload,
      );
      throw error;
    }
  }

  async handleOnoffWebhook(payload: any) {
    this.logger.log("Received Onoff webhook", payload);

    try {
      // Extraction des données du payload Onoff (Format hypothétique basé sur les standards)
      // Souvent dans data.from_number ou data.to_number ou payload.phone
      const eventType = payload.type || 'call.completed';
      const data = payload.data || payload;

      // On cherche le numéro de l'interlocuteur (celui qui n'est pas nous)
      // Si c'est un appel sortant, c'est le to_number. Si c'est entrant, c'est le from_number.
      const phoneNumber = data.to_number || data.from_number || data.phone;
      const duration = data.duration || 0;
      const status = data.status || 'completed';

      if (!phoneNumber) {
        this.logger.warn("Onoff webhook missing phone number", payload);
        return;
      }

      // Recherche du lead par téléphone
      // On essaie de normaliser un peu la recherche (le numéro peut être stocké différemment)
      const lead = await (this.prisma as any).lead.findFirst({
        where: {
          OR: [
            { phone: phoneNumber },
            { phone: phoneNumber.replace(/\s+/g, '') }, // Sans espaces
            { phone: phoneNumber.startsWith('+33') ? phoneNumber.replace('+33', '0') : phoneNumber }, // Format national
          ]
        }
      });

      if (!lead) {
        this.logger.warn(`No lead found for phone number: ${phoneNumber}`);
        return;
      }

      // Enregistrement de l'activité
      await (this.prisma as any).leadActivity.create({
        data: {
          leadId: lead.id,
          type: "CALL",
          title: `Appel Onoff Business: ${status}`,
          description: `Durée: ${duration}s. Statut: ${status}. Événement: ${eventType}`,
          metadata: {
            source: "onoff-webhook",
            payload: payload,
            duration: duration,
            status: status
          }
        }
      });

      this.logger.log(`Logged Onoff call for lead: ${lead.contactName} (${lead.id})`);

    } catch (error) {
      this.logger.error("Error handling Onoff webhook:", error.message, payload);
      throw error;
    }
  }

  // ========== Calendly ==========

  async handleCalendlyWebhook(payload: any, signature: string, rawBody: Buffer, workspaceId: string) {
    this.logger.log(`Received Calendly webhook for workspace ${workspaceId}`);

    const config = await this.prisma.calendlyConfig.findUnique({ where: { workspaceId } });
    if (!config?.webhookSecret) {
      this.logger.error(`No Calendly config found for workspace ${workspaceId}`);
      throw new UnauthorizedException("Calendly not configured");
    }

    if (signature) {
      const hash = crypto.createHmac("sha256", config.webhookSecret).update(rawBody).digest("hex");
      const isValid = crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
      if (!isValid) {
        this.logger.error(`Invalid Calendly signature for workspace ${workspaceId}`);
        throw new UnauthorizedException("Invalid signature");
      }
    }

    try {
      const event = payload.event || "";
      const data = payload.payload || payload;

      // Calendly webhook structure
      const eventType = event; // e.g. "invitee.created", "invitee.canceled"
      const invitee = data?.invitee || data?.scheduled_event?.invitee || {};
      const inviteeEmail = invitee.email || data?.email || "";
      const inviteeName = invitee.name || inviteeEmail?.split("@")[0] || "";
      const inviteePhone = invitee.phone || invitee.sms_reminder_number || "";
      const scheduledEventUri = data?.scheduled_event?.uri || data?.event_uri || "";
      const scheduledAt = data?.scheduled_event?.start_time
        ? new Date(data.scheduled_event.start_time)
        : data?.event?.start_time
          ? new Date(data.event.start_time)
          : null;

      await this.prisma.calendlyEvent.create({
        data: {
          workspaceId,
          eventType,
          inviteeEmail,
          inviteeName,
          inviteePhone,
          scheduledEventUri,
          scheduledAt,
          payload,
        },
      });

      // Find lead by email and create activity
      if (inviteeEmail) {
        const lead = await this.prisma.lead.findFirst({
          where: {
            email: inviteeEmail,
            workspaceId,
          },
        });

        if (lead) {
          await this.prisma.leadActivity.create({
            data: {
              leadId: lead.id,
              type: "MEETING",
              title: `Rendez-vous Calendly: ${eventType}`,
              description: `Invité: ${inviteeName} (${inviteeEmail}). ${scheduledAt ? `Prévu le ${scheduledAt.toISOString()}` : ""}`,
              metadata: { source: "calendly-webhook", eventType, calendlyEventUri: scheduledEventUri },
            },
          });
          this.logger.log(`Calendly event linked to lead: ${lead.contactName}`);
        }
      }

      this.logger.log(`Calendly webhook processed: ${eventType}`);
    } catch (error) {
      this.logger.error("Error handling Calendly webhook:", error.message, payload);
      throw error;
    }
  }

  async getCalendlyConfig(workspaceId: string) {
    const config = await this.prisma.calendlyConfig.findUnique({
      where: { workspaceId },
    });
    return {
      webhookSecret: config?.webhookSecret || null,
      isActive: config?.isActive ?? false,
      webhookUrl: `${process.env.API_URL || "https://crm.example.com"}/api/webhooks/calendly?workspace_id=${workspaceId}`,
    };
  }

  async upsertCalendlyConfig(workspaceId: string, webhookSecret: string) {
    return this.prisma.calendlyConfig.upsert({
      where: { workspaceId },
      create: { workspaceId, webhookSecret, isActive: true },
      update: { webhookSecret, isActive: true },
    });
  }

  async deleteCalendlyConfig(workspaceId: string) {
    return this.prisma.calendlyConfig.delete({ where: { workspaceId } });
  }
}
