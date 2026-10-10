import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LiveKitService } from '../livekit/livekit.service';

@Injectable()
export class VideoService {
    private readonly logger = new Logger(VideoService.name);

    constructor(
        private configService: ConfigService,
        private livekitService: LiveKitService,
    ) { }

    /**
     * Crée la session de réunion en base et retourne l'URL frontend du meeting.
     * Le token JWT LiveKit est généré à la demande lors du join (GET /appointments/:id/token).
     * @param appointmentId L'ID interne du rendez-vous.
     * @returns L'URL de la page de réunion frontend (ex: http://frontend/meeting/{id}).
     */
    async createMeeting(appointmentId: string): Promise<string> {
        this.logger.log(`Creating LiveKit meeting session for appointment: ${appointmentId}`);
        const roomName = `appointment-${appointmentId}`;
        await this.livekitService.ensureMeetingSession(roomName);
        const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
        return `${frontendUrl}/meeting/${appointmentId}`;
    }

    async createFlashMeeting(flashMeetId: string): Promise<string> {
        this.logger.log(`Creating LiveKit meeting session for flash meet: ${flashMeetId}`);
        const roomName = `flash-${flashMeetId}`;
        await this.livekitService.ensureMeetingSession(roomName);
        const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
        return `${frontendUrl}/meeting/flash-${flashMeetId}`;
    }

    /**
     * Génère un token JWT LiveKit pour rejoindre un rendez-vous existant.
     * @param appointmentId L'ID du rendez-vous.
     * @param userId L'identité de l'utilisateur qui rejoint.
     * @param userName Le nom affiché du participant.
     * @returns Le token JWT LiveKit.
     */
    async getJoinToken(appointmentId: string, userId: string, userName: string): Promise<string> {
        const roomName = `appointment-${appointmentId}`;
        return this.livekitService.createToken(roomName, userName, userId);
    }

    async getFlashMeetJoinToken(flashMeetId: string, userId: string, userName: string): Promise<string> {
        const roomName = `flash-${flashMeetId}`;
        return this.livekitService.createToken(roomName, userName, userId);
    }

    /**
     * Supprime une réunion et ferme la salle sur LiveKit.
     * @param roomName Le nom de la salle.
     */
    async deleteMeeting(roomName: string): Promise<void> {
        this.logger.log(`Closing meeting room: ${roomName}`);
        await this.livekitService.deleteRoom(roomName);
    }

    /**
     * Déclenche l'enregistrement LiveKit pour une salle donnée.
     */
    async startRecording(roomName: string): Promise<string> {
        this.logger.log(`Manually triggering recording for room: ${roomName}`);
        return this.livekitService.startRoomRecording(roomName);
    }
}
