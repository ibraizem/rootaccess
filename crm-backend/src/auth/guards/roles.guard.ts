import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (!requiredRoles || requiredRoles.length === 0) {
            return true; // No roles required, allow access
        }

        const request = context.switchToHttp().getRequest();
        const user = request.user;

        if (!user) {
            throw new ForbiddenException('Accès refusé: utilisateur non authentifié');
        }

        // SUPER_ADMIN bypasses all role checks
        if (user.role === 'SUPER_ADMIN') {
            return true;
        }

        const hasRole = user.role && requiredRoles.some((role) =>
            role.toUpperCase() === user.role.toUpperCase()
        );

        if (!hasRole) {
            throw new ForbiddenException(
                `Accès refusé: rôle ${requiredRoles.join(' ou ')} requis. Votre rôle: ${user.role}`
            );
        }

        return true;
    }
}
