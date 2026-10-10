import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ComplianceService {
    constructor(private prisma: PrismaService) { }

    async createChecklistItem(taskId: string, label: string) {
        return this.prisma.taskChecklistItem.create({
            data: {
                taskId,
                label,
                isValid: false,
            },
        });
    }

    async toggleChecklistItem(id: string, isValid: boolean) {
        return this.prisma.taskChecklistItem.update({
            where: { id },
            data: { isValid },
        });
    }

    async getChecklist(taskId: string) {
        return this.prisma.taskChecklistItem.findMany({
            where: { taskId },
        });
    }

    async isTaskCompliant(taskId: string): Promise<boolean> {
        const checklist = await this.getChecklist(taskId);
        if (checklist.length === 0) return true; // No requirements = compliant? Or maybe assume at least one?
        return checklist.every((item) => item.isValid);
    }
}
