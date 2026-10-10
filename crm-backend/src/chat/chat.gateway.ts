import {
    WebSocketGateway,
    WebSocketServer,
    SubscribeMessage,
    OnGatewayConnection,
    OnGatewayDisconnect,
    MessageBody,
    ConnectedSocket,
    WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Inject, Logger } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { Auth } from 'better-auth';
import { AUTH_PROVIDER } from '../auth/auth.provider';
import { ChatService } from './chat.service';

interface AuthenticatedSocket extends Socket {
    user?: { id: string; email: string; role: string; workspaceId: string; name?: string };
}

@WebSocketGateway({
    namespace: '/chat',
    cors: {
        origin: [
            process.env.FRONTEND_URL ?? 'http://localhost:5173',
            'http://localhost:5173',
            'http://localhost:3002',
            'http://localhost:3000',
            'http://localhost:3001',
        ],
        credentials: true,
    },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(ChatGateway.name);

    constructor(
        @Inject(AUTH_PROVIDER) private readonly auth: Auth,
        private readonly chatService: ChatService,
    ) { }

    async handleConnection(client: AuthenticatedSocket) {
        try {
            const session = await this.auth.api.getSession({
                headers: fromNodeHeaders(client.handshake.headers as any),
            });

            if (!session) {
                client.disconnect();
                return;
            }

            const user = session.user as any;

            // Chat interne uniquement : bloquer les PARTNER
            if (user.role === 'PARTNER') {
                client.disconnect();
                return;
            }

            client.user = {
                id: user.id,
                email: user.email,
                role: user.role,
                workspaceId: user.workspaceId,
                name: user.name,
            };

            this.logger.log(`Client connected: ${user.email} (${user.role})`);
        } catch {
            client.disconnect();
        }
    }

    handleDisconnect(client: AuthenticatedSocket) {
        if (client.user) {
            this.logger.log(`Client disconnected: ${client.user.email}`);
        }
    }

    @SubscribeMessage('join-room')
    async handleJoinRoom(
        @ConnectedSocket() client: AuthenticatedSocket,
        @MessageBody() roomId: string,
    ) {
        if (!client.user) throw new WsException('Non authentifié');

        const hasAccess = await this.chatService.verifyRoomAccess(roomId, client.user.workspaceId);
        if (!hasAccess) throw new WsException('Accès refusé');

        client.join(roomId);
        return { event: 'joined', roomId };
    }

    @SubscribeMessage('leave-room')
    handleLeaveRoom(
        @ConnectedSocket() client: AuthenticatedSocket,
        @MessageBody() roomId: string,
    ) {
        client.leave(roomId);
        return { event: 'left', roomId };
    }

    @SubscribeMessage('send-message')
    async handleSendMessage(
        @ConnectedSocket() client: AuthenticatedSocket,
        @MessageBody() data: { roomId: string; content: string },
    ) {
        if (!client.user) throw new WsException('Non authentifié');
        if (!data.content?.trim()) return;

        const hasAccess = await this.chatService.verifyRoomAccess(data.roomId, client.user.workspaceId);
        if (!hasAccess) throw new WsException('Accès refusé');

        const message = await this.chatService.createMessage(
            data.roomId,
            client.user.id,
            data.content.trim(),
        );

        this.server.to(data.roomId).emit('message-received', message);
        return message;
    }

    @SubscribeMessage('typing')
    handleTyping(
        @ConnectedSocket() client: AuthenticatedSocket,
        @MessageBody() data: { roomId: string; isTyping: boolean },
    ) {
        if (!client.user) return;

        client.to(data.roomId).emit('user-typing', {
            userId: client.user.id,
            userName: client.user.name,
            isTyping: data.isTyping,
        });
    }
}
