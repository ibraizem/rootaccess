import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Delete,
  Param,
  UseGuards,
  Req,
  Query,
  ForbiddenException,
} from "@nestjs/common";
import { UsersService } from "./users.service";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { InviteUserDto } from "./dto/invite-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";

@Controller("users")
@UseGuards(AuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Get()
  async getAllUsers(@Req() req: any, @Query('workspaceId') workspaceIdQuery?: string) {
    const userRole = req.user?.role;
    // Sécurité V10 : Seul le SUPER_ADMIN peut filtrer par workspace via la query
    const workspaceId = (userRole === 'SUPER_ADMIN')
      ? (workspaceIdQuery || 'all')
      : (req.user?.workspaceId);

    return this.usersService.getAllUsers(workspaceId, userRole);
  }

  @Get("workspaces")
  @Roles("SUPER_ADMIN")
  async getAllWorkspaces() {
    return this.usersService.getAllWorkspaces();
  }

  @Post("invite")
  @Roles("SUPER_ADMIN", "ADMIN")
  inviteUser(@Body() inviteUserDto: any, @Req() req: any) {
    const operatorRole = req.user.role;

    // Protection V10 : Seul un SUPER_ADMIN peut créer un autre SUPER_ADMIN
    if (inviteUserDto.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Permission insuffisante pour inviter un Super Admin.");
    }

    // Si c'est un ADMIN, on impose son propre workspaceId
    if (operatorRole === 'ADMIN') {
      inviteUserDto.workspaceId = req.user.workspaceId;
    }

    // Sécurité V11 : ISOLATION NATIVE
    // Si le Super Admin crée un ADMIN (Nouveau Client), on ne force pas de workspaceId 
    // afin de déclencher la création d'un nouveau workspace dédié dans UsersService.
    if (operatorRole === 'SUPER_ADMIN' && !inviteUserDto.workspaceId && inviteUserDto.role !== 'ADMIN') {
      inviteUserDto.workspaceId = req.user.workspaceId;
    }

    return this.usersService.inviteUser(inviteUserDto);
  }

  @Put(":id")
  async updateUser(
    @Param("id") id: string,
    @Body() updateUserDto: UpdateUserDto & { role?: string },
    @Req() req: any
  ) {
    const operatorRole = req.user.role;
    const operatorId = req.user.id;
    const targetUser = await this.usersService.getUserById(id);

    if (!targetUser) {
      throw new ForbiddenException("Utilisateur cible introuvable.");
    }

    if (!targetUser) {
      throw new ForbiddenException("Utilisateur cible introuvable.");
    }

    // 1. Protection du rang : Seul un SUPER_ADMIN peut modifier un SUPER_ADMIN
    if (targetUser.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Seul un SUPER_ADMIN peut modifier un compte de rang équivalent.");
    }

    // 2. Protection de la promotion : Seul un SUPER_ADMIN peut promouvoir au rang de SUPER_ADMIN
    if (updateUserDto.role === 'SUPER_ADMIN' && operatorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Promotion au rang SUPER_ADMIN interdite.");
    }

    // 3. Sécurité V10 : Isolation inter-workspace pour les ADMIN
    if (operatorRole === 'ADMIN' && targetUser.workspaceId !== req.user.workspaceId) {
      throw new ForbiddenException("Sécurité V10 : Opération interdite sur un utilisateur hors de votre workspace.");
    }

    const isSelf = operatorId === id;
    const isAdmin = operatorRole === 'ADMIN' || operatorRole === 'SUPER_ADMIN';

    if (!isSelf && !isAdmin) {
      throw new ForbiddenException("Vous n'avez pas la permission de modifier cet utilisateur.");
    }

    // 3. Empêcher les ADMIN non-SUPER_ADMIN de gérer d'autres ADMIN si besoin, 
    // mais ici on reste sur la consigne : admin gère son workspace.

    // Security: Only admins can change roles
    if (!isAdmin && updateUserDto.role) {
      delete updateUserDto.role;
    }

    // Security: Non-admins cannot change email
    if (!isAdmin && updateUserDto.email) {
      delete updateUserDto.email;
    }

    return this.usersService.updateUser(id, updateUserDto, operatorRole);
  }

  @Post(":id/reset-password")
  @Roles("ADMIN", "SUPER_ADMIN", "MANAGER")
  async resetPassword(@Param("id") id: string, @Req() req: any) {
    const targetUser = await this.usersService.getUserById(id);
    if (targetUser?.role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Seul un SUPER_ADMIN peut réinitialiser le mot de passe d'un autre SUPER_ADMIN.");
    }
    // Sécurité V10 : Isolation inter-workspace pour les ADMIN
    if (req.user.role === 'ADMIN' && targetUser?.workspaceId !== req.user.workspaceId) {
      throw new ForbiddenException("Sécurité V10 : Opération interdite sur un utilisateur hors de votre workspace.");
    }
    return this.usersService.resetPassword(id, req.user.role, req.user.id);
  }

  @Delete(":id")
  @Roles("SUPER_ADMIN", "ADMIN")
  async deleteUser(@Param("id") id: string, @Req() req: any) {
    const targetUser = await this.usersService.getUserById(id);
    if (targetUser?.role === 'SUPER_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException("Protection V10 : Opération interdite sur un compte SUPER_ADMIN.");
    }
    // Sécurité V10 : Isolation inter-workspace pour les ADMIN
    if (req.user.role === 'ADMIN' && targetUser?.workspaceId !== req.user.workspaceId) {
      throw new ForbiddenException("Sécurité V10 : Opération interdite sur un utilisateur hors de votre workspace.");
    }
    return this.usersService.deleteUser(id, req.user.role, req.user.id);
  }

  @Post(":id/assign")
  @Roles("SUPER_ADMIN")
  async assignUser(
    @Param("id") id: string,
    @Body() body: { targetWorkspaceId: string; durationDays: number },
    @Req() req: any
  ) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + body.durationDays);

    return this.usersService.assignUserToWorkspace(
      id,
      body.targetWorkspaceId,
      expiresAt,
      req.user.id
    );
  }
}
