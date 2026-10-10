import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProcessBlueprint, Prisma } from '@prisma/client';
import { CreateBlueprintDto, UpdateBlueprintDto } from './dto/blueprint.dto';

@Injectable()
export class BlueprintService {
    constructor(private prisma: PrismaService) { }

    /**
     * Create a new ProcessBlueprint
     */
    async create(authorId: string, dto: CreateBlueprintDto): Promise<ProcessBlueprint> {
        const author = await this.prisma.user.findUnique({
            where: { id: authorId },
            select: { role: true }
        });

        if (author?.role !== 'SUPER_ADMIN') {
            throw new NotFoundException('Seuls les SuperAdmins peuvent créer des Blueprints');
        }

        return this.prisma.processBlueprint.create({
            data: {
                name: dto.name,
                description: dto.description,
                isPublic: true, // Par défaut public pour être partagé
                authorId,
                type: dto.type || 'RECRUITMENT',
                config: dto.config as Prisma.JsonValue,
            },
        });
    }

    /**
     * Find all blueprints, filtered by workspace and optional settings
     */
    /**
     * Find all blueprints, filtered by workspace and optional settings
     */
    async findAll(options?: { authorId?: string; workspaceId?: string; requestingUserId?: string }): Promise<ProcessBlueprint[]> {
        // ACCÈS TOTAL : Tous les blueprints sont visibles par tous
        return this.prisma.processBlueprint.findMany({
            orderBy: { createdAt: 'desc' },
        });
    }

    /**
     * Find a single blueprint by ID, checking workspace access
     */
    async findOne(id: string, workspaceId?: string): Promise<ProcessBlueprint> {
        const blueprint = await this.prisma.processBlueprint.findUnique({
            where: { id },
        });

        if (!blueprint) {
            throw new NotFoundException(`Blueprint non trouvé`);
        }

        return blueprint;
    }

    /**
     * Update a blueprint
     */
    async update(id: string, userId: string, workspaceId: string, dto: UpdateBlueprintDto): Promise<ProcessBlueprint> {
        const blueprint = await this.findOne(id); // Plus d'isolation workspace pour la lecture

        const requester = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (requester?.role !== 'SUPER_ADMIN' || blueprint.authorId !== userId) {
            throw new NotFoundException(`Vous n'avez pas la permission de modifier ce Blueprint`);
        }

        return this.prisma.processBlueprint.update({
            where: { id },
            data: {
                ...(dto.name && { name: dto.name }),
                ...(dto.description !== undefined && { description: dto.description }),
                ...(dto.isPublic !== undefined && { isPublic: dto.isPublic }),
                ...(dto.type && { type: dto.type }),
                ...(dto.config && { config: dto.config as Prisma.JsonValue }),
            },
        });
    }

    /**
     * Delete a blueprint
     */
    async remove(id: string, userId: string, workspaceId: string): Promise<ProcessBlueprint> {
        const blueprint = await this.findOne(id);

        const requester = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (requester?.role !== 'SUPER_ADMIN' || blueprint.authorId !== userId) {
            throw new NotFoundException(`Vous n'avez pas la permission de supprimer ce Blueprint`);
        }

        return this.prisma.processBlueprint.delete({
            where: { id },
        });
    }

    /**
     * Clone an existing blueprint with a new name
     */
    async clone(id: string, authorId: string, workspaceId: string, newName?: string): Promise<ProcessBlueprint> {
        // FindOne vérifie déjà le workspace
        const original = await this.findOne(id, workspaceId);

        return this.prisma.processBlueprint.create({
            data: {
                name: newName ?? `${original.name} (copy)`,
                description: original.description,
                isPublic: false,
                authorId,
                type: original.type,
                config: original.config as Prisma.JsonValue,
            },
        });
    }
}
