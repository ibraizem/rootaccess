import { Provider } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaClient } from "@prisma/client";
import * as nodemailer from "nodemailer";
import { admin, twoFactor, jwt } from "better-auth/plugins";
import * as bcrypt from "bcrypt";

export const AUTH_PROVIDER = "AUTH_PROVIDER";

const prisma = new PrismaClient();

export const authProvider: Provider = {
  provide: AUTH_PROVIDER,
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    const transporter = nodemailer.createTransport({
      host: configService.get<string>("SMTP_HOST"),
      port: configService.get<number>("SMTP_PORT"),
      auth: {
        user: configService.get<string>("SMTP_USER"),
        pass: configService.get<string>("SMTP_PASS"),
      },
    });

    return betterAuth({
      database: prismaAdapter(prisma, {
        provider: "postgresql",
      }),
      user: {
        additionalFields: {
          performance: {
            type: "number",
            defaultValue: 0,
          },
          workspaceId: {
            type: "string",
          },
        },
      },
      secret: configService.get<string>("BETTER_AUTH_SECRET"),
      baseURL: configService.get<string>("BETTER_AUTH_URL"),
      trustedOrigins: [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "192.168.*.*:3002",
        "10.*.*.*:3002",
        "172.*.*.*:3002",
        "127.0.0.1:3002",
      ],
      basePath: "/api/auth",
      emailVerification: {
        sendOnSignUp: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) => {
          await transporter.sendMail({
            from: configService.get<string>("MAIL_FROM"),
            to: user.email,
            subject: "Vérifiez votre adresse email",
            html: `Cliquez sur le lien pour vérifier votre email: <a href="${url}">Vérifier</a>`,
          });
        },
      },
      emailAndPassword: {
        enabled: true,
        password: {
          hash: async (password) => await bcrypt.hash(password, 10),
          verify: async (data) =>
            await bcrypt.compare(data.password, data.hash),
        },
        sendResetPassword: async ({ user, url }) => {
          await transporter.sendMail({
            from: configService.get<string>("MAIL_FROM"),
            to: user.email,
            subject: "Réinitialisation de mot de passe",
            html: `Cliquez sur le lien pour réinitialiser votre mot de passe: <a href="${url}">Réinitialiser</a>`,
          });
        },
      },
      plugins: [
        // Désactive l'inscription publique
        {
          id: "disable-public-signup",
          hooks: {
            before: [
              {
                matcher: (ctx) =>
                  ctx.path === "/sign-up/email" && ctx.method === "POST",
                handler: async () => {
                  throw new Error("SIGNUP_DISABLED");
                },
              },
            ],
          },
        },
        {
          id: "password-policy",
          hooks: {
            after: [
              {
                matcher: (ctx) =>
                  ctx.path === "/sign-in/email" && ctx.method === "POST",
                handler: async (ctx: any) => {
                  const result = ctx.data || ctx.context?.returned;
                  if (!result || !result.user) return {};

                  const workspace = await prisma.workspace.findFirst();
                  if (!workspace || !workspace.passwordExpirationEnabled)
                    return {};

                  const account = await prisma.account.findFirst({
                    where: { userId: result.user.id, providerId: "credential" },
                  });

                  if (account && account.passwordUpdatedAt) {
                    const expiryDate = new Date(account.passwordUpdatedAt);
                    expiryDate.setDate(
                      expiryDate.getDate() + workspace.passwordExpirationDays,
                    );

                    if (new Date() > expiryDate) {
                      throw new Error("PASSWORD_EXPIRED");
                    }
                  }

                  // better-auth ≥1.5 (cf. to-auth-endpoints.mjs:150) fait
                  // `result.headers.forEach(...)` sur la valeur retournée
                  // sans vérifier qu'elle est définie. On DOIT donc retourner
                  // un objet (au minimum `{}`) — `return;` undefined crashe,
                  // `return result;` crashe aussi (result.headers undef).
                  return {};
                },
              },
              // Auto-création abonnement SaaS au premier login ADMIN (100€/mois par compte admin)
              {
                matcher: (ctx) =>
                  ctx.path === "/sign-in/email" && ctx.method === "POST",
                handler: async (ctx: any) => {
                  const result = ctx.data || ctx.context?.returned;
                  if (!result || !result.user) return {};

                  const userRole = result.user.role;
                  const workspaceId = result.user.workspaceId;
                  if (!workspaceId || (userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN')) return {};

                  const existing = await prisma.saasSubscription.findUnique({
                    where: { workspaceId: workspaceId },
                  });

                  if (!existing) {
                    const now = new Date();
                    await prisma.saasSubscription.create({
                      data: {
                        workspaceId: workspaceId,
                        status: 'ACTIVE',
                        pricePerWorkflow: 100.0,
                        currentPeriodStart: now,
                        currentPeriodEnd: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59),
                        paymentMethod: 'CARD',
                      },
                    });
                  }

                  return {};
                },
              },
              // Met à jour passwordUpdatedAt après reset/change password
              {
                matcher: (ctx) =>
                  ["/reset-password", "/change-password"].includes(ctx.path) &&
                  ctx.method === "POST",
                handler: async (ctx: any) => {
                  const userId =
                    ctx.data?.user?.id || ctx.context?.returned?.user?.id;
                  if (!userId) return {};
                  await prisma.account.updateMany({
                    where: { userId, providerId: "credential" },
                    data: { passwordUpdatedAt: new Date() },
                  });
                  return {};
                },
              },
            ],
          },
        },
        twoFactor({
          issuer: "Allax CRM",
          otpOptions: {
            async sendOTP({ user, otp }) {
              await transporter.sendMail({
                from: configService.get<string>("MAIL_FROM"),
                to: user.email,
                subject: "Votre code de vérification",
                html: `Votre code de vérification est: <b>${otp}</b>`,
              });
            },
          },
        }),
        admin({
          defaultRole: "ADMIN",
        }),
        // Plugin JWT : expose
        //   - GET  /api/auth/token  → renvoie un JWT signé à partir de la session cookie
        //   - GET  /api/auth/jwks   → publie les clés publiques (consommé par le backend Rust RA)
        // Allax CRM est seule source de vérité user/org ; les backends downstream
        // (Rust /v1/* RA) valident la signature via JWKS, sans DB lookup.
        jwt({
          jwt: {
            issuer:
              configService.get<string>("JWT_ISSUER") || "allax-crm",
            audience:
              configService.get<string>("JWT_AUDIENCE") || "allax-api",
            // expiry du token applicatif. Le cookie session better-auth reste source
            // d'identité ; le JWT est ré-émis tant que la session est vivante.
            expirationTime:
              configService.get<string>("JWT_EXPIRATION") || "15m",
            // Inclut les champs custom du User (workspaceId, performance, role)
            // en claims top-level pour que Rust et autres consumers les voient.
            definePayload: ({ user }) => ({
              user_id: user.id,
              email: user.email,
              role: (user as { role?: string }).role ?? "AGENT",
              workspace_id:
                (user as { workspaceId?: string }).workspaceId ?? null,
              name: user.name ?? null,
            }),
          },
        }),
      ],
    });
  },
};
