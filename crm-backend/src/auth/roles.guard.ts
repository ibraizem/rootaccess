import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ROLES_KEY } from "./roles.decorator";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) { }

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      return false;
    }

    // SUPER_ADMIN bypasses all role checks
    if (user.role === 'SUPER_ADMIN') {
      return true;
    }

    // Role check (case insensitive to handle legacy 'admin' vs 'ADMIN')
    const hasRole = user.role && requiredRoles.some(role =>
      role.toUpperCase() === user.role.toUpperCase()
    );

    if (!hasRole) {
      throw new ForbiddenException(
        "Vous n'avez pas les permissions nécessaires pour cette action",
      );
    }

    return true;
  }
}
