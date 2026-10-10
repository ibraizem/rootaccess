import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChatService {
    constructor(private prisma: PrismaService) { }

    async getRooms(userId: string, workspaceId: string, includeArchived = false) {
        return this.prisma.chatRoom.findMany({
            where: {
                workspaceId,
                participants: { some: { id: userId } },
                ...(includeArchived ? {} : { archived: false })
            },
            orderBy: { createdAt: 'desc' },
            include: {
                lead: { select: { id: true, contactName: true, company: true } },
                participants: { select: { id: true, name: true, image: true } },
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                    include: {
                        sender: { select: { id: true, name: true } },
                    },
                },
            },
        });
    }

    async getOrCreateRoom(userId: string, workspaceId: string, data: { name: string; leadId?: string }) {
        if (data.leadId) {
            const existing = await this.prisma.chatRoom.findFirst({
                where: {
                    leadId: data.leadId,
                    workspaceId
                },
            });
            if (existing) return existing;
        }

        return this.prisma.chatRoom.create({
            data: {
                name: data.name,
                workspaceId,
                leadId: data.leadId ?? null,
                participants: {
                    connect: { id: userId }
                }
            },
        });
    }

    async getMessages(roomId: string, workspaceId: string, cursor?: string, limit = 30) {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        if (!room) throw new NotFoundException('Room introuvable.');
        if (room.workspaceId !== workspaceId) throw new ForbiddenException();

        const messages = await this.prisma.chatMessage.findMany({
            where: { roomId },
            orderBy: { createdAt: 'desc' },
            take: limit,
            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
            include: {
                sender: { select: { id: true, name: true, image: true } },
            },
        });

        return messages.reverse();
    }

    async createMessage(roomId: string, senderId: string, content: string) {
        return this.prisma.chatMessage.create({
            data: { roomId, senderId, content },
            include: {
                sender: { select: { id: true, name: true, image: true } },
            },
        });
    }

    async verifyRoomAccess(roomId: string, workspaceId: string): Promise<boolean> {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        return !!room && room.workspaceId === workspaceId;
    }

    async archiveRoom(roomId: string, workspaceId: string) {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        if (!room) throw new NotFoundException('Room introuvable.');
        if (room.workspaceId !== workspaceId) throw new ForbiddenException();

        return this.prisma.chatRoom.update({
            where: { id: roomId },
            data: { archived: true },
        });
    }

    async updateRoom(roomId: string, workspaceId: string, data: { name: string }) {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        if (!room) throw new NotFoundException('Room introuvable.');
        if (room.workspaceId !== workspaceId) throw new ForbiddenException();

        return this.prisma.chatRoom.update({
            where: { id: roomId },
            data: { name: data.name },
        });
    }

    async addParticipant(roomId: string, workspaceId: string, targetUserId: string) {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        if (!room) throw new NotFoundException('Room introuvable.');
        if (room.workspaceId !== workspaceId) throw new ForbiddenException();

        return this.prisma.chatRoom.update({
            where: { id: roomId },
            data: {
                participants: {
                    connect: { id: targetUserId }
                }
            },
            include: {
                participants: { select: { id: true, name: true, image: true } }
            }
        });
    }

    async removeParticipant(roomId: string, workspaceId: string, targetUserId: string) {
        const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
        if (!room) throw new NotFoundException('Room introuvable.');
        if (room.workspaceId !== workspaceId) throw new ForbiddenException();

        return this.prisma.chatRoom.update({
            where: { id: roomId },
            data: {
                participants: {
                    disconnect: { id: targetUserId }
                }
            },
            include: {
                participants: { select: { id: true, name: true, image: true } }
            }
        });
    }
}
