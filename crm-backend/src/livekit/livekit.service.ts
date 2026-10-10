import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RoomServiceClient, AccessToken, EgressClient, EncodedFileOutput } from 'livekit-server-sdk';
import { PrismaService } from '../prisma/prisma.service';
import { ClsService } from 'nestjs-cls';

@Injectable()
export class LiveKitService {
    private readonly logger = new Logger(LiveKitService.name);
    private roomService: RoomServiceClient;
    private egressClient: EgressClient;

    constructor(
        private configService: ConfigService,
        private prisma: PrismaService,
        private readonly cls: ClsService,
    ) {
        const livekitHost = this.configService.get<string>('LIVEKIT_API_URL', 'http://localhost:7880');
        const apiKey = this.configService.get<string>('LIVEKIT_API_KEY', 'devkey');
        const apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET', 'secret');

        this.roomService = new RoomServiceClient(livekitHost, apiKey, apiSecret);
        this.egressClient = new EgressClient(livekitHost, apiKey, apiSecret);
    }

    async createToken(roomName: string, participantName: string, identity: string, isAdmin: boolean = false): Promise<string> {
        const apiKey = this.configService.get<string>('LIVEKIT_API_KEY', 'devkey');
        const apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET', 'secret');

        const at = new AccessToken(apiKey, apiSecret, {
            identity,
            name: participantName,
        });

        at.addGrant({
            roomJoin: true,
            room: roomName,
            canPublish: true,
            canSubscribe: true,
            canPublishData: true,
        });

        // Enregistrer la session en base si pas déjà existante
        await this.ensureMeetingSession(roomName);

        return at.toJwt();
    }

    async ensureMeetingSession(roomName: string) {
        try {
            const exists = await this.prisma.meetingSession.findUnique({
                where: { roomName },
            });

            if (!exists) {
                const workspaceId = this.cls.get('workspaceId');
                
                // Essayer de lier via appointmentId ou flashMeetId si le roomName contient l'ID
                let appointmentId: string | undefined;
                let flashMeetId: string | undefined;

                if (roomName.startsWith('appointment-')) {
                    appointmentId = roomName.replace('appointment-', '');
                } else if (roomName.startsWith('flash-')) {
                    flashMeetId = roomName.replace('flash-', '');
                }

                await (this.prisma.meetingSession as any).create({
                    data: {
                        roomName,
                        appointmentId,
                        flashMeetId,
                        workspaceId
                    }
                });
            }
        } catch (error) {
            this.logger.error(`Error ensuring meeting session for ${roomName}`, error);
        }
    }

    /**
     * Lance l'enregistrement de la salle et exporte vers S3
     */
    async startRoomRecording(roomName: string): Promise<string> {
        try {
            this.logger.log(`Starting recording for room: ${roomName}`);
            
            const bucket = this.configService.get<string>('AWS_S3_BUCKET');
            const region = this.configService.get<string>('AWS_REGION');
            
            // Correction des propriétés pour le SDK LiveKit
            const fileOutput: any = {
              fileType: 1, // MP4
              filepath: `recordings/${roomName}-${Date.now()}.mp4`,
              s3: {
                bucket,
                region,
                accessKey: this.configService.get<string>('AWS_ACCESS_KEY_ID'),
                secret: this.configService.get<string>('AWS_SECRET_ACCESS_KEY'),
              }
            };

            const info = await this.egressClient.startRoomCompositeEgress(roomName, {
              file: fileOutput,
            });

            this.logger.log(`Recording started with egressId: ${info.egressId}`);
            return info.egressId;
        } catch (error) {
            this.logger.error(`Failed to start recording for room ${roomName}`, error.stack);
            throw error;
        }
    }

    /**
     * Récupère l'URL d'enregistrement d'une session
     */
    async getMeetingRecording(roomName: string): Promise<string | null> {
        const session = await (this.prisma.meetingSession as any).findUnique({
            where: { roomName },
            select: { recordingUrl: true }
        });
        return session?.recordingUrl || null;
    }

    async handleWebhook(event: any) {
        this.logger.debug(`LiveKit Webhook received: ${event.event}`);

        if (event.event === 'room_finished') {
            const room = event.room;
            if (room && room.name) {
                this.logger.log(`Room finished: ${room.name}`);
                await (this.prisma.meetingSession as any).update({
                    where: { roomName: room.name },
                    data: {
                        status: 'finished',
                        endTime: new Date(),
                        duration: room.duration,
                        roomSid: room.sid
                    }
                });
            }
        }

        if (event.event === 'egress_ended') {
            const egress = event.egressInfo;
            if (egress && egress.roomName) {
                const recordingUrl = egress.file?.location;
                this.logger.log(`Recording ended for room: ${egress.roomName}, location: ${recordingUrl}`);
                
                // Mettre à jour la session avec l'URL S3
                await (this.prisma.meetingSession as any).update({
                    where: { roomName: egress.roomName },
                    data: { recordingUrl }
                });

                // Si c'est un FlashMeet, on met aussi à jour le modèle FlashMeet pour accès rapide
                if (egress.roomName.startsWith('flash-')) {
                    const flashMeetId = egress.roomName.replace('flash-', '');
                    await (this.prisma.flashMeet as any).update({
                        where: { id: flashMeetId },
                        data: { recordingUrl }
                    });
                }
            }
        }
    }

    /**
     * Supprime définitivement la salle sur LiveKit via l'API.
     */
    async deleteRoom(roomName: string): Promise<void> {
        try {
            await this.roomService.deleteRoom(roomName);
            this.logger.log(`LiveKit room ${roomName} effectively closed via API.`);
        } catch (error) {
            this.logger.error(`Failed to close LiveKit room ${roomName}`, error.stack);
        }
    }
}
