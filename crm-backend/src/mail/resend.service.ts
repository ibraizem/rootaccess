import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Resend } from "resend";

@Injectable()
export class ResendService {
  private resend: Resend | null = null;
  private readonly logger = new Logger(ResendService.name);

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>("RESEND_API_KEY");
    if (apiKey) {
      this.resend = new Resend(apiKey);
    } else {
      this.logger.warn("RESEND_API_KEY not found. Emails will be simulated.");
    }
  }

  async sendEmail(to: string, subject: string, htmlContent: string) {
    if (!this.resend) {
      this.logger.log(
        `[SIMULATION] Sending email to ${to} with subject "${subject}"`,
      );
      return { id: "simulated_" + Date.now(), success: true };
    }

    try {
      const from =
        this.configService.get<string>("RESEND_FROM") ||
        "onboarding@resend.dev";
      const response = await this.resend.emails.send({
        from,
        to,
        subject,
        html: htmlContent,
      });
      this.logger.log(`Email sent to ${to}: ${response.data?.id}`);
      return response;
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}`, error);
      throw error;
    }
  }

  async sendBatchEmails(
    batch: { to: string; subject: string; html: string }[],
  ) {
    if (!this.resend) {
      this.logger.log(`[SIMULATION] Sending batch of ${batch.length} emails`);
      return batch.map((_) => ({
        id: "simulated_" + Math.random(),
        success: true,
      }));
    }

    try {
      const from =
        this.configService.get<string>("RESEND_FROM") ||
        "onboarding@resend.dev";
      const payload = batch.map((item) => ({
        from,
        to: [item.to],
        subject: item.subject,
        html: item.html,
      }));

      const response = await (this.resend as any).batch.send(payload);
      this.logger.log(`Batch email sent: ${batch.length} emails`);
      return response;
    } catch (error) {
      this.logger.error("Failed to send batch emails", error);
      throw error;
    }
  }
}
