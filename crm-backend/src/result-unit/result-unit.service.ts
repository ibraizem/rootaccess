import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ResultUnitStatus, Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { ResultUnitOrchestratorService } from './result-unit-orchestrator.service';
import { MagikaService } from '../lib/magika.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ResultUnitService {
    constructor(
        private prisma: PrismaService,
        private orchestrator: ResultUnitOrchestratorService,
        private magika: MagikaService,
        private auditService: AuditService,
    ) { }

    private async ensureInProgress(resultUnitId: string, actorId: string, actorRole: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: { status: true },
        });

        if (ur && ur.status === ResultUnitStatus.DRAFT) {
            await this.orchestrator.transitionTo(resultUnitId, ResultUnitStatus.IN_PROGRESS, actorId, actorRole);
        }
    }

    private async assertMutable(resultUnitId: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: { status: true },
        });

        if (!ur) {
            throw new BadRequestException('UR_NOT_FOUND');
        }

        if (ur.status === ResultUnitStatus.VALIDATED) {
            throw new BadRequestException('RESULT_UNIT_IMMUTABLE');
        }
    }

    /**
     * Link tasks to a ResultUnit
     */
    async linkTasks(resultUnitId: string, taskIds: string[], actorId: string, actorRole: string) {
        await this.assertMutable(resultUnitId);
        await this.ensureInProgress(resultUnitId, actorId, actorRole);

        return this.prisma.task.updateMany({
            where: { id: { in: taskIds } },
            data: { resultUnitId }
        });
    }

    /**
     * Get ResultUnit by ID with relations
     */
    async findOne(id: string) {
        return this.prisma.resultUnit.findUnique({
            where: { id },
            include: {
                lead: true,
                tasks: true,
                checklistItems: {
                    include: { validatedByUser: { select: { name: true } } }
                },
                events: { orderBy: { createdAt: 'asc' } },
            },
        });
    }

    /**
     * Get ResultUnits with filters
     */
    async findMany(filters: { cdoId?: string; status?: ResultUnitStatus; search?: string; page?: number; limit?: number; processId?: string; workspaceId?: string }) {
        const { cdoId, status, search, page = 1, limit = 20, processId, workspaceId } = filters;
        const where = this.getWhereClause({ cdoId, status, search, processId, workspaceId });

        const [data, total] = await Promise.all([
            this.prisma.resultUnit.findMany({
                where,
                skip: (page - 1) * limit,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: { tasks: true, checklistItems: true, lead: true },
            }),
            this.prisma.resultUnit.count({ where }),
        ]);

        const totalPages = Math.ceil(total / limit);

        return { data, total, page, limit, totalPages };
    }

    public getWhereClause(filters: { cdoId?: string; status?: ResultUnitStatus; search?: string; processId?: string; workspaceId?: string }) {
        const { cdoId, status, search, processId, workspaceId } = filters;
        const where: Prisma.ResultUnitWhereInput = {};
        if (cdoId) where.cdoId = cdoId;
        if (processId) where.processId = processId;
        if (status) where.status = status;

        // Sécurité V10 : Isolation par workspace via la relation Lead
        if (workspaceId && workspaceId !== 'all') {
            where.lead = { ...where.lead as any, workspaceId };
        }

        if (search) {
            const searchCondition = {
                OR: [
                    { lead: { contactName: { contains: search, mode: 'insensitive' as const } } },
                    { lead: { company: { contains: search, mode: 'insensitive' as const } } },
                    { lead: { email: { contains: search, mode: 'insensitive' as const } } },
                ]
            };
            Object.assign(where, searchCondition);
        }
        return where;
    }

    /**
     * Toggle a checklist item status with Audit Trail
     */
    async toggleChecklistItem(itemId: string, isValid: boolean, userId: string, userRole: string) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            select: { resultUnitId: true },
        });

        if (!item) {
            throw new BadRequestException('CHECKLIST_ITEM_NOT_FOUND');
        }

        await this.assertMutable(item.resultUnitId);
        await this.ensureInProgress(item.resultUnitId, userId, userRole);

        return this.prisma.resultUnitChecklistItem.update({
            where: { id: itemId },
            data: {
                isValid,
                validatedByUserId: isValid ? userId : null,
                validatedAt: isValid ? new Date() : null
            },
        });
    }

    /**
     * Sync checklist items from process template to an existing UR
     * Used to populate checklist items for URs that were created without them
     */
    async syncChecklistItems(resultUnitId: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: {
                id: true,
                status: true,
                processId: true,
                checklistItems: { select: { id: true } }
            },
        });

        if (!ur) {
            throw new NotFoundException('UR_NOT_FOUND');
        }

        if (ur.status === ResultUnitStatus.VALIDATED) {
            throw new BadRequestException('RESULT_UNIT_IMMUTABLE');
        }

        // Find active template for this process
        const template = await this.prisma.checklistTemplate.findFirst({
            where: {
                processId: ur.processId,
                isActive: true,
            },
            include: { items: true },
            orderBy: { version: 'desc' },
        });

        if (!template || template.items.length === 0) {
            throw new BadRequestException('NO_CHECKLIST_TEMPLATE_FOUND');
        }

        // Delete existing items if any (to allow re-sync)
        if (ur.checklistItems.length > 0) {
            await this.prisma.resultUnitChecklistItem.deleteMany({
                where: { resultUnitId: ur.id }
            });
        }

        // Create new items from template
        await this.prisma.resultUnitChecklistItem.createMany({
            data: template.items.map((item) => ({
                resultUnitId: ur.id,
                checklistItemId: item.id,
                code: item.code,
                label: item.label,
                required: item.required,
                requiresSignature: item.requiresSignature,
                signatureProvider: (item as any).signatureProvider,
                documentTemplatePath: item.documentTemplatePath,
            })),
        });

        return this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            include: { checklistItems: true },
        });
    }

    /**
     * Sync the price of an UR from its current Process price
     * Only allowed for non-validated URs
     */
    async syncPriceFromProcess(resultUnitId: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: {
                id: true,
                status: true,
                processId: true,
                unitPriceHT: true,
            },
        });

        if (!ur) {
            throw new NotFoundException('UR_NOT_FOUND');
        }

        if (ur.status === ResultUnitStatus.VALIDATED) {
            throw new BadRequestException('RESULT_UNIT_IMMUTABLE');
        }

        // Get current price from Process
        const process = await this.prisma.process.findUnique({
            where: { id: ur.processId },
            select: { unitPriceHT: true },
        });

        if (!process) {
            throw new NotFoundException('PROCESS_NOT_FOUND');
        }

        const oldPrice = ur.unitPriceHT;
        const newPrice = process.unitPriceHT;

        // Update the UR with the new price
        const updatedUR = await this.prisma.resultUnit.update({
            where: { id: resultUnitId },
            data: { unitPriceHT: newPrice },
            include: { process: { select: { name: true, unitPriceHT: true } } },
        });

        return {
            success: true,
            message: `Prix synchronisé: ${oldPrice}€ → ${newPrice}€`,
            oldPrice,
            newPrice,
            resultUnit: updatedUR,
        };
    }

    /**
     * Upload a document for a checklist item
     */
    async uploadDocument(
        itemId: string,
        file: { filename: string; originalname: string; mimetype: string; path: string },
        userId: string,
        userRole: string
    ) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            select: { resultUnitId: true, documentPath: true },
        });

        if (!item) {
            throw new NotFoundException('CHECKLIST_ITEM_NOT_FOUND');
        }

        await this.assertMutable(item.resultUnitId);
        await this.ensureInProgress(item.resultUnitId, userId, userRole);

        // Delete existing document if present
        if (item.documentPath) {
            const existingPath = path.join(process.cwd(), 'uploads', 'documents', item.documentPath);
            if (fs.existsSync(existingPath)) {
                fs.unlinkSync(existingPath);
            }
        }

        // Detect real MIME type with Magika
        const fileContent = fs.readFileSync(file.path);
        const prediction = await this.magika.identify(fileContent);

        console.log(`[ResultUnitService] Magika identification for ${file.originalname}: ${prediction.label} (score: ${prediction.score})`);

        // Security check: reject scripts
        if (this.magika.isPotentiallyDangerous(prediction.label)) {
            // Delete the uploaded file before throwing
            if (fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
            throw new BadRequestException(`Fichier refusé : Le type détecté (${prediction.label}) est considéré comme dangereux.`);
        }

        // Update with new document info
        return this.prisma.resultUnitChecklistItem.update({
            where: { id: itemId },
            data: {
                documentPath: file.filename,
                documentName: file.originalname,
                documentType: prediction.label || file.mimetype, // Use Magika label if available
                documentUploadedAt: new Date(),
            },
        });
    }

    /**
     * Get document information for a checklist item
     */
    async getDocument(itemId: string) {
        console.log(`[ResultUnitService] getDocument called for itemId: ${itemId}`);
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            select: {
                documentPath: true,
                documentName: true,
                documentType: true,
            },
        });

        if (!item) {
            console.error(`[ResultUnitService] Item not found: ${itemId}`);
            throw new NotFoundException('CHECKLIST_ITEM_NOT_FOUND');
        }

        if (!item.documentPath) {
            console.error(`[ResultUnitService] No documentPath for item: ${itemId}`);
            throw new NotFoundException('NO_DOCUMENT_UPLOADED');
        }

        console.log(`[ResultUnitService] Found item. DocumentPath: ${item.documentPath}`);

        // Robust path resolution strategy
        let resolvedPath: string | null = null;

        // 1. Try as absolute path (if applicable) or relative to CWD directly
        const directPath = path.resolve(process.cwd(), item.documentPath);

        // 2. Try legacy path (uploads/documents/)
        const legacyPath = path.resolve(process.cwd(), 'uploads', 'documents', item.documentPath);

        // Check existence
        if (fs.existsSync(directPath)) {
            resolvedPath = directPath;
        } else if (fs.existsSync(legacyPath)) {
            resolvedPath = legacyPath;
        }

        console.log(`[ResultUnitService] Resolution attempts:\n - Direct: ${directPath}\n - Legacy: ${legacyPath}\n -> Resolved: ${resolvedPath}`);

        if (!resolvedPath) {
            console.error(`[ResultUnitService] File not found in any expected location.`);
            throw new NotFoundException('DOCUMENT_FILE_NOT_FOUND');
        }

        const stats = fs.statSync(resolvedPath);
        console.log(`[ResultUnitService] File exists. Size: ${stats.size} bytes. MIME: ${item.documentType}`);

        return {
            filePath: resolvedPath,
            fileName: item.documentName,
            mimeType: item.documentType,
        };
    }

    /**
     * Delete a document from a checklist item
     */
    async deleteDocument(itemId: string, userId: string, userRole: string) {
        const item = await this.prisma.resultUnitChecklistItem.findUnique({
            where: { id: itemId },
            select: { resultUnitId: true, documentPath: true },
        });

        if (!item) {
            throw new NotFoundException('CHECKLIST_ITEM_NOT_FOUND');
        }

        await this.assertMutable(item.resultUnitId);
        await this.ensureInProgress(item.resultUnitId, userId, userRole);

        if (!item.documentPath) {
            throw new BadRequestException('NO_DOCUMENT_TO_DELETE');
        }

        // Delete file from disk
        // Robust path resolution strategy
        let resolvedPath: string | null = null;

        // 1. Try as absolute path (if applicable) or relative to CWD directly
        const directPath = path.resolve(process.cwd(), item.documentPath);

        // 2. Try legacy path (uploads/documents/)
        const legacyPath = path.resolve(process.cwd(), 'uploads', 'documents', item.documentPath);

        // Check existence
        if (fs.existsSync(directPath)) {
            resolvedPath = directPath;
        } else if (fs.existsSync(legacyPath)) {
            resolvedPath = legacyPath;
        }

        if (resolvedPath && fs.existsSync(resolvedPath)) {
            fs.unlinkSync(resolvedPath);
        }

        // Clear document fields in DB
        return this.prisma.resultUnitChecklistItem.update({
            where: { id: itemId },
            data: {
                documentPath: null,
                documentName: null,
                documentType: null,
                documentUploadedAt: null,
            },
        });
    }

    async getEvents(resultUnitId: string) {
        const events = await this.prisma.domainEvent.findMany({
            where: { aggregateId: resultUnitId },
            orderBy: { createdAt: 'desc' },
        });

        // Enrich with user info
        const actorIds = [...new Set(events.map(e => e.actorId).filter(Boolean))] as string[];
        const users = actorIds.length > 0
            ? await this.prisma.user.findMany({
                where: { id: { in: actorIds } },
                select: { id: true, name: true, image: true }
            })
            : [];

        const userMap = new Map(users.map(u => [u.id, u]));

        return events.map(event => ({
            ...event,
            actor: event.actorId ? userMap.get(event.actorId) : null
        }));
    }
}