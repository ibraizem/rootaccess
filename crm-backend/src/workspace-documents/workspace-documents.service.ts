import {
    Injectable,
    NotFoundException,
    ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { join } from 'path';
import { existsSync, unlinkSync } from 'fs';

@Injectable()
export class WorkspaceDocumentsService {
    constructor(private prisma: PrismaService) { }

    // ========== Admin ==========

    async listForAdmin(workspaceId: string) {
        return this.prisma.workspaceDocument.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                title: true,
                description: true,
                category: true,
                fileName: true,
                fileSize: true,
                createdAt: true,
                _count: { select: { acceptances: true } },
            },
        });
    }

    async create(workspaceId: string, file: Express.Multer.File, body: {
        title: string;
        description?: string;
        category?: string;
    }) {
        return this.prisma.workspaceDocument.create({
            data: {
                workspaceId,
                title: body.title,
                description: body.description,
                category: body.category ?? 'tarifs',
                filePath: file.path,
                fileName: file.originalname,
                fileSize: file.size,
            },
        });
    }

    async delete(workspaceId: string, documentId: string) {
        const doc = await this.prisma.workspaceDocument.findUnique({
            where: { id: documentId },
        });
        if (!doc) throw new NotFoundException('Document introuvable.');
        if (doc.workspaceId !== workspaceId) throw new ForbiddenException();

        // Remove file from disk
        const fullPath = join(process.cwd(), doc.filePath);
        if (existsSync(fullPath)) {
            unlinkSync(fullPath);
        }

        await this.prisma.workspaceDocument.delete({ where: { id: documentId } });
        return { message: 'Document supprimé.' };
    }

    // ========== Partner ==========

    async listForPartner(userId: string, workspaceId: string) {
        const docs = await this.prisma.workspaceDocument.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' },
            include: {
                acceptances: {
                    where: { userId },
                    select: { acceptedAt: true },
                    take: 1,
                },
            },
        });

        return docs.map(doc => ({
            id: doc.id,
            title: doc.title,
            description: doc.description,
            category: doc.category,
            fileName: doc.fileName,
            fileSize: doc.fileSize,
            createdAt: doc.createdAt,
            acceptance: doc.acceptances[0] ?? null,
        }));
    }

    async getFilePath(workspaceId: string, documentId: string): Promise<{ filePath: string; fileName: string }> {
        const doc = await this.prisma.workspaceDocument.findUnique({
            where: { id: documentId },
        });
        if (!doc) throw new NotFoundException('Document introuvable.');
        if (doc.workspaceId !== workspaceId) throw new ForbiddenException();
        return { filePath: doc.filePath, fileName: doc.fileName };
    }

    async accept(userId: string, workspaceId: string, documentId: string, ipAddress?: string) {
        const doc = await this.prisma.workspaceDocument.findUnique({
            where: { id: documentId },
        });
        if (!doc) throw new NotFoundException('Document introuvable.');
        if (doc.workspaceId !== workspaceId) throw new ForbiddenException();

        await this.prisma.workspaceDocumentAcceptance.upsert({
            where: { documentId_userId: { documentId, userId } },
            create: { documentId, userId, acceptedAt: new Date(), ipAddress },
            update: { acceptedAt: new Date(), ipAddress },
        });

        return { message: 'Acceptation enregistrée.', acceptedAt: new Date() };
    }
}
