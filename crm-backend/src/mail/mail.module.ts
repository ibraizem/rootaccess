import { Module } from "@nestjs/common";
import { MailerModule } from "@nestjs-modules/mailer";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MailService } from "./mail.service";
import { ResendService } from "./resend.service";
import { MailOAuthService } from "./mail-oauth.service";
import { MailOAuthController } from "./mail-oauth.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { HandlebarsAdapter } from "@nestjs-modules/mailer/dist/adapters/handlebars.adapter";

@Module({
  imports: [
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (config: ConfigService) => ({
        transport: {
          host: config.get("SMTP_HOST") || "localhost",
          port: config.get("SMTP_PORT")
            ? parseInt(config.get("SMTP_PORT"))
            : 1025,
          secure: config.get("SMTP_SECURE") === "true",
          auth: config.get("SMTP_USER")
            ? {
                user: config.get("SMTP_USER"),
                pass: config.get("SMTP_PASS"),
              }
            : undefined,
        },
        defaults: {
          from: config.get("MAIL_FROM") || '"DevLink CRM" <noreply@localhost>',
        },
        template: {
          dir: process.cwd() + "/templates/pages",
          adapter: new HandlebarsAdapter(),
          options: {
            strict: true,
          },
        },
      }),
      inject: [ConfigService],
    }),
    PrismaModule,
    AuthModule,
  ],
  controllers: [MailOAuthController],
  providers: [MailService, ResendService, MailOAuthService],
  exports: [MailService, ResendService, MailOAuthService],
})
export class MailModule {}
