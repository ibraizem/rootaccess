import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { BullChatService } from './bullchat.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

class StartBullChatDto {
  workspaceId: string;
  phoneNumber?: string;
  authDir?: string;
}

@Controller('bullchat')
@UseGuards(AuthGuard, RolesGuard)
export class BullChatController {
  constructor(private readonly bullchat: BullChatService) {}

  @Get('status')
  @Roles('SUPER_ADMIN')
  getStatus() {
    return this.bullchat.getStatus();
  }

  @Post('start')
  @Roles('SUPER_ADMIN')
  async start(@Body() dto: StartBullChatDto) {
    await this.bullchat.start({
      workspaceId: dto.workspaceId,
      phoneNumber: dto.phoneNumber,
      authDir: dto.authDir,
    });
    return { ok: true, status: this.bullchat.getStatus() };
  }

  @Post('stop')
  @Roles('SUPER_ADMIN')
  async stop() {
    await this.bullchat.disconnect();
    return { ok: true };
  }
}
