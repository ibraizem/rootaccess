import { Injectable, CanActivate, ExecutionContext, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Guard to ensure only MANAGER, ADMIN, or SUPER_ADMIN can submit a ResultUnit
 * and that all checklist items are valid.
 */
@Injectable()
export class SubmitResultUnitGuard implements CanActivate {
    constructor(private prisma: PrismaService) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const user = request.user;
        const id = request.params.id;

        if (!user) {
            throw new ForbiddenException('User not authenticated');
        }

        const allowedRoles = ['MANAGER', 'ADMIN', 'SUPER_ADMIN'];
        if (!allowedRoles.includes(user.role)) {
            throw new ForbiddenException('Only MANAGER, ADMIN, or SUPER_ADMIN can submit a ResultUnit');
        }

        // Check checklist items
        const checklist = await this.prisma.resultUnitChecklistItem.findMany({
            where: { resultUnitId: id }
        });

        const allValid = checklist.every(item => item.isValid);
        if (!allValid) {
            throw new BadRequestException('CHECKLIST_INCOMPLETE: Tous les critères de validation doivent être cochés avant la soumission.');
        }

        return true;
    }
}
