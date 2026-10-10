import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Param,
    Body,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ChatService } from './chat.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('chat')
@UseGuards(AuthGuard, RolesGuard)
@Roles('AGENT', 'MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN')
export class ChatController {
    constructor(private readonly chatService: ChatService) { }

    @Get('rooms')
    getRooms(@Req() req: any) {
        return this.chatService.getRooms(req.user.id, req.user.workspaceId);
    }

    @Post('rooms')
    createRoom(@Req() req: any, @Body() body: { name: string; leadId?: string }) {
        return this.chatService.getOrCreateRoom(req.user.id, req.user.workspaceId, body);
    }

    @Get('rooms/:id/messages')
    getMessages(
        @Req() req: any,
        @Param('id') id: string,
        @Query('cursor') cursor?: string,
        @Query('limit') limit?: string,
    ) {
        return this.chatService.getMessages(
            id,
            req.user.workspaceId,
            cursor,
            limit ? parseInt(limit, 10) : 30,
        );
    }

    @Post('rooms/:id/archive')
    @Roles('ADMIN', 'SUPER_ADMIN')
    archiveRoom(@Req() req: any, @Param('id') id: string) {
        return this.chatService.archiveRoom(id, req.user.workspaceId);
    }

    @Patch('rooms/:id')
    updateRoom(@Req() req: any, @Param('id') id: string, @Body() body: { name: string }) {
        return this.chatService.updateRoom(id, req.user.workspaceId, body);
    }

    @Post('rooms/:id/participants')
    addParticipant(@Req() req: any, @Param('id') id: string, @Body() body: { userId: string }) {
        return this.chatService.addParticipant(id, req.user.workspaceId, body.userId);
    }

    @Delete('rooms/:id/participants/:userId')
    removeParticipant(
        @Req() req: any,
        @Param('id') id: string,
        @Param('userId') userId: string
    ) {
        return this.chatService.removeParticipant(id, req.user.workspaceId, userId);
    }
}
