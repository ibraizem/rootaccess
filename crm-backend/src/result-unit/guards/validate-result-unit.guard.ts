import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

/**
 * Guard to ensure only VALIDATOR, ADMIN, or SUPER_ADMIN can validate/reject a ResultUnit
 */
@Injectable()
export class ValidateResultUnitGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest();
        const user = request.user;

        if (!user) {
            throw new ForbiddenException('User not authenticated');
        }

        const allowedRoles = ['VALIDATOR', 'ADMIN', 'SUPER_ADMIN'];
        if (!allowedRoles.includes(user.role)) {
            throw new ForbiddenException('Only VALIDATOR, ADMIN, or SUPER_ADMIN can validate a ResultUnit');
        }

        return true;
    }
}
