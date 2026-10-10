import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { VideoService } from './video.service';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class FlashMeetService {
    private readonly logger = new Logger(FlashMeetService.name);

    constructor(
        private prisma: PrismaService,
        private video: VideoService,
        private readonly cls: ClsService,
    ) { }

    async createFlashMeet(data: {
        title: string;
        description?: string;
        startTime: string;
        duration: number;
        organizerId: string;
        participantIds: string[];
    }) {
        const flashMeet = await this.prisma.flashMeet.create({
            data: {
                title: data.title,
                description: data.description,
                startTime: new Date(data.startTime),
                duration: data.duration,
                organizer: { connect: { id: data.organizerId } },
                participants: {
                    connect: data.participantIds.map((id) => ({ id })),
                },
            },
            include: {
                organizer: { select: { id: true, name: true, email: true } },
                participants: { select: { id: true, name: true, email: true } },
            },
        });

        // Garantir que la salle LiveKit est créée
        try {
            await this.video.createFlashMeeting(flashMeet.id);
        } catch (err) {
            this.logger.error(`Failed to initialize LiveKit room for Flash Meet ${flashMeet.id}`, err);
        }

        return flashMeet;
    }

    async getJoinToken(flashMeetId: string, userId: string, userName: string) {
        return this.video.getFlashMeetJoinToken(flashMeetId, userId, userName);
    }

    async getFlashMeetsForUser(userId: string) {
        return this.prisma.flashMeet.findMany({
            where: {
                OR: [
                    { organizerId: userId },
                    { participants: { some: { id: userId } } },
                ],
            },
            include: {
                organizer: { select: { id: true, name: true, email: true } },
                participants: { select: { id: true, name: true, email: true } },
            },
            orderBy: { startTime: 'desc' },
        });
    }

    async getAllFlashMeets() {
        // Le workspaceId est injecté automatiquement par l'extension Prisma via ClsService
        return this.prisma.flashMeet.findMany({
            include: {
                organizer: { select: { id: true, name: true, email: true } },
                participants: { select: { id: true, name: true, email: true } },
            },
            orderBy: { startTime: 'desc' },
        });
    }

    async startRecording(flashMeetId: string) {
        this.logger.log(`Triggering recording for Flash Meet: ${flashMeetId}`);
        return this.video.startRecording(`flash-${flashMeetId}`);
    }
}
