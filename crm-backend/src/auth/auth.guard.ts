import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { Auth } from "better-auth";
import { AUTH_PROVIDER } from "./auth.provider";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AUTH_PROVIDER) private readonly auth: Auth,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Better-Auth nécessite les headers pour récupérer la session
    if (!request.headers) {
      throw new UnauthorizedException("Headers manquants dans la requête");
    }

    const session = await this.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (!session) {
      throw new UnauthorizedException("Utilisateur non authentifié");
    }

    // On attache l'utilisateur à la requête pour un usage ultérieur
    request.user = session.user;
    request.session = session.session;

    // Synchronisation et mapping du contexte utilisateur/org CRM vers Social natif
    const sessionUser = session.user as any;
    if (sessionUser) {
      // Si workspaceId n'est pas dans la session, le récupérer depuis la DB
      let workspaceId = sessionUser.workspaceId;
      if (!workspaceId) {
        try {
          const dbUser = await this.prisma.user.findUnique({
            where: { id: session.user.id },
            select: { workspaceId: true },
          });
          workspaceId = dbUser?.workspaceId;
        } catch {}
      }

      if (workspaceId) {
        const userId = session.user.id;
        const userEmail = session.user.email;
        const userName = session.user.name || 'User';

        // 1. Récupérer le nom du workspace CRM
        let workspaceName = 'Workspace';
        try {
          const ws = await this.prisma.workspace.findUnique({
            where: { id: workspaceId },
          });
          if (ws) {
            workspaceName = ws.name;
          }
        } catch (err) {
          // Fallback en cas d'erreur
        }

        // 2. Assurer l'existence de SocialOrganization
        let org = await this.prisma.socialOrganization.findUnique({
          where: { id: workspaceId },
          include: {
            subscription: {
              select: {
                subscriptionTier: true,
                totalChannels: true,
                isLifetime: true,
              },
            },
          },
        });

        if (!org) {
          org = await this.prisma.socialOrganization.create({
            data: {
              id: workspaceId,
              name: workspaceName,
              apiKey: `sk_allax_${Math.random().toString(36).substring(2, 15)}`,
              subscription: {
                create: {
                  subscriptionTier: 'ULTIMATE',
                  period: 'YEARLY',
                  totalChannels: 100,
                  isLifetime: true,
                },
              },
            },
            include: {
              subscription: {
                select: {
                  subscriptionTier: true,
                  totalChannels: true,
                  isLifetime: true,
                },
              },
            },
          });
        }

        // 3. Assurer l'existence de SocialUser
        let socialUser = await this.prisma.socialUser.findFirst({
          where: { email: userEmail, providerName: 'LOCAL' },
        });

        if (!socialUser) {
          socialUser = await this.prisma.socialUser.create({
            data: {
              id: userId, // On synchronise les IDs
              email: userEmail,
              name: userName,
              providerName: 'LOCAL',
              timezone: 0,
              activated: true,
              connectedAccount: true,
            },
          });
        }

        // 4. Assurer l'existence de SocialUserOrganization link
        const existingLink = await this.prisma.socialUserOrganization.findFirst({
          where: { userId: socialUser.id, organizationId: workspaceId },
        });

        if (!existingLink) {
          await this.prisma.socialUserOrganization.create({
            data: {
              userId: socialUser.id,
              organizationId: workspaceId,
              role: 'SUPERADMIN',
            },
          });
        }

        // 5. Attacher les objets social à la requête
        request.org = org;
        request.socialUser = socialUser;
      }
    }

    return true;
  }
}
