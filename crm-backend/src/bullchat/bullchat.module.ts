import { Module } from '@nestjs/common';
import { BullChatController } from './bullchat.controller';
import { BullChatService } from './bullchat.service';
import { AgentsModule } from '../agents/agents.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [AgentsModule, AuthModule, PrismaModule],
  controllers: [BullChatController],
  providers: [BullChatService],
  exports: [BullChatService],
})
export class BullChatModule {}
