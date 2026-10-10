import { Injectable, ConflictException, ForbiddenException, Logger, NotFoundException } from "@nestjs/common";
import { User, UserRole } from "@prisma/client";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly mailService: MailService,
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) { }

  async getAllUsers(workspaceId?: string, userRole?: string): Promise<any[]> {
    const where: any = {};

    // RBAC logic: Isolation stricte par défaut
    // Si l'opérateur n'est PAS formellement SUPER_ADMIN, on filtre le workspace ET on cache le SUPER_ADMIN
    const targetWorkspaceId = (workspaceId === 'all') ? undefined : workspaceId;

    if (targetWorkspaceId) {
      // Visibilité partagée : Membres du workspace + Ressources affectées
      where.OR = [
        { workspaceId: targetWorkspaceId },
        {
          assignments: {
            some: {
              targetWorkspaceId: targetWorkspaceId,
              expiresAt: { gt: new Date() }
            }
          }
        }
      ];
    }

    if (userRole !== 'SUPER_ADMIN') {
      where.role = { not: 'SUPER_ADMIN' };
    }

    const users = await (this.prisma as any).user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        manager: { select: { id: true, name: true, email: true, role: true } },
        admin: { select: { id: true, name: true, email: true, role: true } },
        managedAgents: { select: { id: true, name: true, email: true, role: true } },
        workspace: { select: { id: true, name: true } },
        assignments: {
          select: { targetWorkspaceId: true, expiresAt: true }
        }
      }
    });

    // Enrichir les partenaires avec les données du lead associé (contactName, company)
    const partnerEmails = users.filter(u => u.role === 'PARTNER').map(u => u.email);
    let leadsByEmail: Record<string, { contactName: string | null; company: string | null }> = {};

    if (partnerEmails.length > 0) {
      const leads = await this.prisma.lead.findMany({
        where: { email: { in: partnerEmails } },
        select: { email: true, contactName: true, company: true },
        distinct: ['email'],
      });
      leadsByEmail = leads.reduce((acc, lead) => {
        acc[lead.email] = { contactName: lead.contactName, company: lead.company };
        return acc;
      }, {} as Record<string, { contactName: string | null; company: string | null }>);
    }

    // V10 Recovery Logic : Restauration automatique du rang pour le compte fondateur
    // Si ibrahimizem2@gmail.com n'est plus SUPER_ADMIN, on le remonte immédiatement.
    const founder = users.find(u => u.email === 'ibrahimizem2@gmail.com');
    if (founder && founder.role !== 'SUPER_ADMIN') {
      this.logger.warn(`Restauration critique du rang SUPER_ADMIN pour ${founder.email}`);
      await this.prisma.user.update({
        where: { email: founder.email },
        data: { role: 'SUPER_ADMIN' }
      });
      founder.role = 'SUPER_ADMIN'; // Mise à jour de la référence locale
    }

    return users.map(u => {
      if (u.role === 'PARTNER' && leadsByEmail[u.email]) {
        const lead = leadsByEmail[u.email];
        return {
          ...u,
          contactName: lead.contactName || null,
          company: u.company || lead.company || null,
        };
      }
      return u;
    });
  }

  /**
   * Invite un nouvel utilisateur dans l'OS.
   * Génère un mot de passe sécurisé et notifie les administrateurs en parallèle.
   */
  async inviteUser(data: {
    email: string;
    firstName: string;
    lastName: string;
    company?: string;
    role?: string;
    workspaceId?: string;
  }): Promise<User> {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException("Un utilisateur avec cet email existe déjà.");
    }

    // --- SÉCURITÉ V10 : UNICITÉ DES RÔLES DÉCISIONNAIRES ---
    if (data.role === 'SUPER_ADMIN') {
      const superAdminCount = await this.prisma.user.count({ where: { role: 'SUPER_ADMIN' } });
      if (superAdminCount > 0) {
        throw new ForbiddenException("Sécurité V10 : Un Super Admin existe déjà dans le système. Unicité requise.");
      }
    }

    if (data.role === 'ADMIN') {
      const workspaceId = data.workspaceId;
      // --- SÉCURITÉ V11 : ISOLATION NATIVE ---
      // Si un workspaceId est spécifié, on vérifie l'unicité.
      // S'il est absent, la logique V11 plus bas créera un nouveau workspace.
      if (workspaceId) {
        const adminCount = await this.prisma.user.count({
          where: { workspaceId, role: 'ADMIN' }
        });
        if (adminCount > 0) {
          throw new ForbiddenException(`Sécurité V10 : Un Administrateur existe déjà pour le workspace [${workspaceId}].`);
        }
      }
    }
    // -------------------------------------------------------

    // Générer un mot de passe temporaire cryptographiquement sûr
    const tempPassword = crypto.randomBytes(6).toString("hex") + "Aa1!";
    const hashedPassword = await bcrypt.hash(tempPassword, 12); // Cost factor augmenté à 12 pour V10

    // --- SÉCURITÉ V11 : ISOLATION NATIVE ---
    let finalWorkspaceId = data.workspaceId;

    if (data.role === 'ADMIN') {
      // Si aucun workspaceId n'est fourni
      if (!finalWorkspaceId) {
        const newWorkspace = await this.prisma.workspace.create({
          data: { name: `Workspace ${data.company || data.email}` }
        });
        finalWorkspaceId = newWorkspace.id;

        // --- FACTURATION V11 : Création automatique de l'abonnement ---
        await this.prisma.saasSubscription.create({
          data: {
            workspaceId: finalWorkspaceId,
            status: 'TRIAL',
            pricePerWorkflow: 100.0,
            trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 jours d'essai par défaut
          }
        });

        this.logger.log(`Sécurité V11 : Nouveau workspace [${finalWorkspaceId}] et abonnement SaaS créés pour l'admin ${data.email}`);
      } else {
        // Vérifier que le workspace existe
        const ws = await this.prisma.workspace.findUnique({ where: { id: finalWorkspaceId } });
        if (!ws) {
          const newWorkspace = await this.prisma.workspace.create({
            data: { id: finalWorkspaceId, name: `Workspace ${data.company || finalWorkspaceId}` }
          });
          this.logger.log(`Sécurité V11 : Workspace réservé [${finalWorkspaceId}] créé pour l'admin ${data.email}`);
        }
      }
    } else {
      // Pour les autres rôles (Agent, Manager), on garde le workspaceId fourni
      finalWorkspaceId = finalWorkspaceId;
    }

    try {
      const newUser = await this.prisma.user.create({
        data: {
          email: data.email,
          name: `${data.firstName} ${data.lastName}`.trim(),
          role: (data.role as any) || UserRole.AGENT,
          image: "",
          workspaceId: finalWorkspaceId,
          accounts: {
            create: {
              providerId: "credential",
              accountId: data.email,
              password: hashedPassword,
            },
          },
        },
      });

      // Envoi de l'email d'invitation (Critical path)
      await this.mailService.sendInvitationEmail(data.email, tempPassword);

      // Notifications asynchrones parallèles (Non-blocking for the response)
      this.notifyAdminsOfNewUser(newUser).catch(err =>
        this.logger.error(`Échec de notification admin pour ${newUser.email}`, err.stack)
      );

      // Audit Log
      await this.auditService.log({
        userId: newUser.id,
        action: 'USER_INVITED',
        targetId: newUser.id,
        targetType: 'User',
        metadata: { email: newUser.email, role: newUser.role, workspaceId: newUser.workspaceId }
      });

      return newUser;
    } catch (error) {
      this.logger.error(`Erreur lors de la création de l'utilisateur ${data.email}`, error.stack);
      throw error;
    }
  }

  /**
   * Notifie les administrateurs de l'arrivée d'un nouveau membre.
   * Utilise le parallélisme pour minimiser l'impact sur le thread.
   */
  private async notifyAdminsOfNewUser(newUser: User): Promise<void> {
    const admins = await this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] as UserRole[] },
        id: { not: newUser.id }
      },
      select: { id: true }
    });

    if (admins.length === 0) return;

    const notificationPayload = {
      title: 'Nouveau membre invité',
      message: `${newUser.name} (${newUser.email}) a été invité en tant que ${newUser.role}.`,
      linkLabel: 'Gérer l\'équipe',
      linkUrl: '/team'
    };

    // Parallélisation SOTA des notifications
    await Promise.allSettled(
      admins.map(admin => this.notificationsService.notifyUser(admin.id, 'teamAct', notificationPayload))
    );
  }

  async updateUser(
    id: string,
    data: {
      firstName?: string;
      lastName?: string;
      email?: string;
      password?: string;
      role?: string;
      company?: string;
      phone?: string;
      managerId?: string | null;
      adminId?: string | null;
      workspaceId?: string;
      sectors?: any;
    },
    operatorRole?: string
  ): Promise<any> {
    const updateData: any = {};
    const currentUser = await this.prisma.user.findUnique({
      where: { id },
      select: { name: true, role: true, workspaceId: true }
    });

    if (!currentUser) throw new NotFoundException("Utilisateur introuvable.");

    // --- SÉCURITÉ V10 : VÉRIFICATIONS D'UNICITÉ LORS DE L'UPDATE ---
    if (data.role && data.role !== currentUser.role) {
      if (data.role === 'SUPER_ADMIN') {
        const superAdminExists = await this.prisma.user.findFirst({
          where: { role: 'SUPER_ADMIN', id: { not: id } }
        });
        if (superAdminExists) {
          throw new ForbiddenException("Sécurité V10 : Un Super Admin existe déjà. Transmission de rôle requise ou suppression du précédent.");
        }
      }

      if (data.role === 'ADMIN') {
        const targetWorkspaceId = data.workspaceId || currentUser.workspaceId;
        const adminExists = await this.prisma.user.findFirst({
          where: { workspaceId: targetWorkspaceId, role: 'ADMIN', id: { not: id } }
        });
        if (adminExists) {
          throw new ForbiddenException(`Sécurité V10 : Le workspace [${targetWorkspaceId}] a déjà un administrateur.`);
        }
      }
    }
    // -------------------------------------------------------------

    // Protection V10 : Seul un SUPER_ADMIN peut promouvoir au rang de SUPER_ADMIN
    if (data.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Sécurité V10 : Privilèges insuffisants pour cette promotion.");
    }

    if (data.firstName !== undefined || data.lastName !== undefined) {
      const [oldFirstName, ...oldLastNameParts] = (currentUser.name || "").split(" ");
      const firstName = data.firstName !== undefined ? data.firstName : oldFirstName;
      const lastName = data.lastName !== undefined ? data.lastName : oldLastNameParts.join(" ");
      updateData.name = `${firstName} ${lastName}`.trim();
    }

    if (data.email) updateData.email = data.email;
    if (data.role) updateData.role = data.role as any;
    if (data.company !== undefined) updateData.company = data.company;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.workspaceId) updateData.workspaceId = data.workspaceId;

    // Relations hiérarchiques — null est accepté pour délier
    if (data.managerId !== undefined) updateData.managerId = data.managerId || null;
    if (data.adminId !== undefined) updateData.adminId = data.adminId || null;
    if (data.sectors !== undefined) updateData.sectors = data.sectors;

    if (data.password) {
      const hashedPassword = await bcrypt.hash(data.password, 12);
      await this.prisma.account.updateMany({
        where: { userId: id, providerId: "credential" },
        data: { password: hashedPassword, passwordUpdatedAt: new Date() },
      });
    }

    try {
      const updatedUser = await this.prisma.user.update({
        where: { id },
        data: updateData,
        include: {
          manager: { select: { id: true, name: true, email: true, role: true } },
          admin: { select: { id: true, name: true, email: true, role: true } },
        },
      });

      // Audit Log
      await this.auditService.log({
        userId: id, // Ou mieux, passer l'ID de l'opérateur si disponible
        action: 'USER_UPDATED',
        targetId: id,
        targetType: 'User',
        metadata: updateData
      });

      return updatedUser;
    } catch (error) {
      if ((error as any).code === "P2002") {
        throw new ConflictException("Cet email est déjà utilisé.");
      }
      this.logger.error(`Erreur lors de l'update de l'utilisateur ${id}`, error.stack);
      throw error;
    }
  }

  async resetPassword(id: string, operatorRole: string, operatorId: string): Promise<{ tempPassword: string }> {
    const userToReset = await this.prisma.user.findUnique({
      where: { id },
      select: { email: true, role: true }
    });

    if (!userToReset) {
      throw new ConflictException("Utilisateur introuvable.");
    }

    if (userToReset.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Seul un SUPER_ADMIN peut réinitialiser le mot de passe d'un compte SUPER_ADMIN.");
    }

    if (operatorRole === 'MANAGER' && (userToReset.role === UserRole.ADMIN || userToReset.role === 'SUPER_ADMIN' as any)) {
      throw new ForbiddenException("Permission insuffisante pour réinitialiser ce rôle.");
    }

    const tempPassword = crypto.randomBytes(6).toString("hex") + "Aa1!";
    const hashedPassword = await bcrypt.hash(tempPassword, 12);

    await this.prisma.account.updateMany({
      where: { userId: id, providerId: "credential" },
      data: {
        password: hashedPassword,
        passwordUpdatedAt: new Date()
      },
    });

    // Email asynchrone non-bloquant pour la réponse API si nécessaire, 
    // mais ici on attend pour garantir la délivrabilité avant de confirmer à l'opérateur.
    await this.mailService.sendInvitationEmail(userToReset.email, tempPassword);

    return { tempPassword };
  }

  async deleteUser(id: string, operatorRole?: string, operatorId?: string): Promise<User> {
    const targetUser = await this.prisma.user.findUnique({ where: { id }, select: { role: true } });

    if (operatorId === id) {
      throw new ConflictException("Auto-suppression interdite.");
    }

    if (targetUser?.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Seul un SUPER_ADMIN peut supprimer un autre SUPER_ADMIN.");
    }

    if (operatorRole !== (UserRole.SUPER_ADMIN as string) && operatorRole !== 'ADMIN') {
      throw new ForbiddenException("Privilèges insuffisants pour supprimer un utilisateur.");
    }

    return await this.prisma.$transaction(async (tx) => {
      this.logger.log(`Suppression définitive de l'utilisateur ${id} par ${operatorId}`);

      return await tx.user.delete({
        where: { id },
      });
    });
  }

  async getUserById(id: string): Promise<any> {
    return this.prisma.user.findUnique({
      where: { id },
      include: {
        manager: { select: { id: true, name: true, email: true, role: true } },
        admin: { select: { id: true, name: true, email: true, role: true } },
        workspace: { select: { id: true, name: true } },
      }
    });
  }

  async getAllWorkspaces(): Promise<any[]> {
    return this.prisma.workspace.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' }
    });
  }

  async assignUserToWorkspace(
    userId: string,
    targetWorkspaceId: string,
    expiresAt: Date,
    operatorId: string
  ) {
    const userToAssign = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, name: true, email: true }
    });

    if (!userToAssign) throw new NotFoundException("Utilisateur introuvable.");

    // Restriction des rôles
    const allowedRoles = ['AGENT', 'MANAGER', 'VALIDATOR'];
    if (!allowedRoles.includes(userToAssign.role)) {
      throw new ForbiddenException("Seuls les rôles Agent, Manager et Validateur peuvent être affectés.");
    }

    // Création ou mise à jour de l'affectation (upsert via @@unique([userId, targetWorkspaceId]))
    const assignment = await (this.prisma as any).userAssignment.upsert({
      where: {
        userId_targetWorkspaceId: {
          userId,
          targetWorkspaceId
        }
      },
      update: {
        expiresAt,
        assignedById: operatorId
      },
      create: {
        userId,
        targetWorkspaceId,
        expiresAt,
        assignedById: operatorId
      }
    });

    // Audit Log
    await this.auditService.log({
      userId: operatorId,
      action: 'USER_ASSIGNED',
      targetId: userId,
      targetType: 'User',
      metadata: { targetWorkspaceId, expiresAt }
    });

    return assignment;
  }
}
