import { Controller, Post, Get, Delete, Body, Headers, UnauthorizedException, Req, Logger, Query, UseGuards } from "@nestjs/common";
import { WebhooksService } from "./webhooks.service";
import { ConfigService } from "@nestjs/config";
import { AuthGuard } from "../auth/auth.guard";
import * as crypto from "crypto";
import type { Request } from "express";

@Controller("webhooks")
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly configService: ConfigService,
  ) { }

  @Post("resend")
  async handleResendWebhook(
    @Body() payload: any,
    @Headers("x-resend-signature") signature: string,
    @Req() req: Request,
  ) {
    const webhookSecret = this.configService.get<string>("RESEND_WEBHOOK_SECRET");

    if (webhookSecret && signature) {
      const rawBody = (req as any).rawBody;
      if (!rawBody || !this.verifySignature(rawBody, signature, webhookSecret, "resend")) {
        this.logger.error("Signature Resend invalide reçue");
        throw new UnauthorizedException("Signature invalide");
      }
    }

    await this.webhooksService.handleResendWebhook(payload);
    return { received: true };
  }

  @Post("onoff")
  async handleOnoffWebhook(
    @Body() payload: any,
    @Headers("x-onoff-signature") signature: string,
    @Req() req: Request,
  ) {
    const webhookSecret = this.configService.get<string>("ONOFF_WEBHOOK_SECRET");

    if (webhookSecret && signature) {
      const rawBody = (req as any).rawBody;
      if (!rawBody || !this.verifySignature(rawBody, signature, webhookSecret, "onoff")) {
        this.logger.error("Signature Onoff invalide reçue");
        throw new UnauthorizedException("Signature invalide");
      }
    }

    await this.webhooksService.handleOnoffWebhook(payload);
    return { received: true };
  }

  @Post("calendly")
  async handleCalendlyWebhook(
    @Body() payload: any,
    @Headers("x-calendly-signature") signature: string,
    @Query("workspace_id") workspaceId: string,
    @Req() req: Request,
  ) {
    const rawBody = (req as any).rawBody;
    if (!workspaceId) {
      this.logger.error("Calendly webhook missing workspace_id query param");
      throw new UnauthorizedException("Missing workspace_id");
    }
    await this.webhooksService.handleCalendlyWebhook(payload, signature, rawBody, workspaceId);
    return { received: true };
  }

  @Get("calendly/config")
  @UseGuards(AuthGuard)
  async getCalendlyConfig(@Req() req: any) {
    return this.webhooksService.getCalendlyConfig(req.user.workspaceId);
  }

  @Post("calendly/config")
  @UseGuards(AuthGuard)
  async upsertCalendlyConfig(@Req() req: any, @Body() body: { webhookSecret: string }) {
    return this.webhooksService.upsertCalendlyConfig(req.user.workspaceId, body.webhookSecret);
  }

  @Delete("calendly/config")
  @UseGuards(AuthGuard)
  async deleteCalendlyConfig(@Req() req: any) {
    return this.webhooksService.deleteCalendlyConfig(req.user.workspaceId);
  }

  /**
   * Vérification générique de signature HMAC pour les webhooks (V10).
   */
  private verifySignature(rawBody: Buffer, signature: string, secret: string, provider: string): boolean {
    try {
      if (provider === "resend") {
        // Resend utilise Svix : le secret est la clé base64
        // Format hypothétique si Svix non utilisé, sinon implémentation conforme
        const hash = crypto
          .createHmac("sha256", secret)
          .update(rawBody)
          .digest("hex");

        // Comparaison temporelle constante pour éviter les attaques par timing
        return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
      }

      const hmac = crypto.createHmac("sha256", secret);
      const digest = hmac.update(rawBody).digest("hex");
      return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
    } catch (err) {
      this.logger.error(`Erreur lors de la vérification de la signature ${provider}: ${err.message}`);
      return false;
    }
  }
}
