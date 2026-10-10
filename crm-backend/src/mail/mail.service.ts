import { Injectable } from "@nestjs/common";
import { MailerService } from "@nestjs-modules/mailer";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class MailService {
  constructor(
    private mailerService: MailerService,
    private configService: ConfigService,
  ) { }

  async sendVerificationEmail(email: string, token: string) {
    const baseUrl = this.configService.get<string>("BETTER_AUTH_URL");
    const verificationUrl = `${baseUrl}/verify-email?token=${token}`;

    await this.mailerService.sendMail({
      to: email,
      subject: "Vérifiez votre adresse email - DevLink CRM",
      template: "verification",
      context: {
        name: email.split("@")[0],
        verificationUrl,
      },
    });
  }

  async sendPasswordResetEmail(email: string, token: string) {
    const baseUrl = this.configService.get<string>("BETTER_AUTH_URL");
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;

    await this.mailerService.sendMail({
      to: email,
      subject: "Réinitialisation de mot de passe - DevLink CRM",
      template: "password-reset",
      context: {
        name: email.split("@")[0],
        resetUrl,
      },
    });
  }
  async sendInvitationEmail(email: string, tempPassword: string) {
    const loginUrl = `${this.configService.get<string>(
      "BETTER_AUTH_URL",
    )}/signin`;

    await this.mailerService.sendMail({
      to: email,
      subject: "Invitation à rejoindre DevLink CRM",
      html: `
        <h1>Bienvenue sur DevLink CRM</h1>
        <p>Vous avez été invité à rejoindre l'espace de travail.</p>
        <p>Voici vos identifiants temporaires :</p>
        <ul>
          <li>Email: ${email}</li>
          <li>Mot de passe: <strong>${tempPassword}</strong></li>
        </ul>
        <p>Veuillez vous connecter et changer votre mot de passe dès que possible.</p>
        <a href="${loginUrl}">Se connecter</a>
      `,
    });
    console.log(`[MAIL SERVICE] Invitation sent to ${email}`);
  }

  async sendNotification(email: string, subject: string, message: string, linkLabel?: string, linkUrl?: string) {
    await this.mailerService.sendMail({
      to: email,
      subject: `${subject} - DevLink CRM`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #2563eb;">${subject}</h2>
          <p style="color: #475569; line-height: 1.6;">${message}</p>
          ${linkUrl ? `
            <div style="margin-top: 24px;">
              <a href="${linkUrl}" style="background-color: #2563eb; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
                ${linkLabel || 'Voir sur le CRM'}
              </a>
            </div>
          ` : ''}
          <hr style="margin-top: 30px; border: none; border-top: 1px solid #e2e8f0;" />
          <p style="font-size: 12px; color: #94a3b8;">Vous recevez cet email car vous avez activé les notifications dans vos paramètres DevLink CRM.</p>
        </div>
      `,
    });
    console.log(`[MAIL SERVICE] Notification email sent to ${email}: ${subject}`);
  }

  /**
   * Custom appointment confirmation email.
   * invitationUrl : lien pour accepter/refuser l'invitation (type Google Meet).
   */
  async sendAppointmentConfirmation(
    email: string,
    data: {
      contactName: string,
      title: string,
      dateFormatted: string,
      meetingUrl: string,
      customContent?: string,
      invitationUrl?: string,
    }
  ) {
    const subject = `Invitation au rendez-vous : ${data.title}`;
    const body = data.customContent || `
      Bonjour ${data.contactName},<br/><br/>
      Vous êtes invité au rendez-vous : <strong>${data.title}</strong>.<br/>
      Date prévue : <strong>${data.dateFormatted}</strong> en visioconférence.<br/><br/>
      Merci de confirmer votre présence en cliquant sur le lien ci-dessous (accepter ou refuser).
    `;
    const invitationBlock = data.invitationUrl ? `
          <div style="margin-top: 25px; text-align: center;">
            <a href="${data.invitationUrl}" style="background-color: #059669; color: white; padding: 14px 28px; text-decoration: none; border-radius: 12px; font-weight: bold; display: inline-block; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.2);">
              Répondre à l'invitation (accepter / refuser)
            </a>
          </div>
    ` : '';
    const joinBlock = data.meetingUrl ? `
          <div style="margin-top: 20px; text-align: center;">
            <a href="${data.meetingUrl}" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 12px; font-weight: bold; display: inline-block; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.2);">
              Rejoindre la Vidéo-Session
            </a>
          </div>
    ` : '';

    await this.mailerService.sendMail({
      to: email,
      subject: `${subject} - DevLink`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 30px; border: 1px solid #eef2f6; border-radius: 16px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 30px;">
            <div style="display: inline-block; padding: 10px 20px; background-color: #4f46e5; color: white; border-radius: 10px; font-weight: 800; font-size: 18px;">DevLink</div>
          </div>
          <h2 style="color: #1e293b; margin-bottom: 20px;">${data.invitationUrl ? 'Invitation au rendez-vous' : 'Confirmation de rendez-vous'}</h2>
          <div style="color: #475569; line-height: 1.8; font-size: 15px;">
            ${body}
          </div>
          ${invitationBlock}
          ${joinBlock}
          <div style="margin-top: 40px; padding: 20px; background-color: #f8fafc; border-radius: 12px; border: 1px solid #f1f5f9;">
            <p style="margin: 0; color: #64748b; font-size: 13px;">
              <strong>Date :</strong> ${data.dateFormatted}<br/>
              ${data.meetingUrl ? `<strong>Lien sécurisé :</strong> <span style="font-family: monospace;">${data.meetingUrl}</span>` : ''}
            </p>
          </div>
          <p style="margin-top: 30px; color: #94a3b8; font-size: 12px; text-align: center;">
            Besoin d'aide ? Répondez simplement à cet email.
          </p>
        </div>
      `,
    });
    console.log(`[MAIL SERVICE] Appointment confirmation sent to ${email}`);
  }

  async sendAppointmentCancellation(email: string, data: { title: string, dateFormatted: string }) {
    await this.mailerService.sendMail({
      to: email,
      subject: `Annulation de rendez-vous - ${data.title}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #dc2626;">Rendez-vous annulé</h2>
          <p>Le rendez-vous <strong>${data.title}</strong> prévu le ${data.dateFormatted} a été annulé.</p>
          <p>Nous vous prions de nous excuser pour ce désagrément.</p>
        </div>
      `
    });
  }
}
