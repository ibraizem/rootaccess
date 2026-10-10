import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { IsOptional, IsString } from 'class-validator';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AuthGuard } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';

class AgentChatDto {
  @IsString()
  message!: string;

  @IsString()
  workspaceId!: string;

  @IsString()
  @IsOptional()
  persona?: string;

  @IsString()
  @IsOptional()
  leadId?: string;

  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsString()
  @IsOptional()
  brainCampaignId?: string;

  @IsOptional()
  integrationIds?: string[];
}

@Controller('agents')
@UseGuards(AuthGuard)
export class AgentsController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('agents') private agentQueue: Queue,
  ) {}

  private async assertAccess(workspaceId: string, userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { workspaceId: true },
    });
    if (!user || user.workspaceId !== workspaceId) {
      throw new ForbiddenException('Accès workspace refusé');
    }
  }

  @Get('status/:runId')
  async getStatus(@Param('runId') runId: string) {
    const run = await this.prisma.agentRun.findUnique({
      where: { id: runId },
      select: { id: true, status: true, output: true, createdAt: true },
    });
    if (!run) throw new NotFoundException('AgentRun introuvable');
    return run;
  }

  @Get('history')
  async getHistory(
    @Query('workspaceId') workspaceId: string,
    @Query('persona') persona: string | undefined,
    @Query('limit') limit: string | undefined,
    @Req() req: Request & { user: { id: string } },
  ) {
    if (!workspaceId) {
      throw new BadRequestException('workspaceId requis');
    }

    await this.assertAccess(workspaceId, req.user.id);

    const take = Math.min(parseInt(limit ?? '20', 10) || 20, 50);

    const runs = await this.prisma.agentRun.findMany({
      where: {
        workspaceId,
        ...(persona ? { persona: persona.toLowerCase() } : {}),
      },
      select: {
        id: true,
        persona: true,
        input: true,
        output: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return { runs };
  }

  @Post('chat')
  async chat(
    @Body() body: AgentChatDto,
    @Req() req: Request & { user: { id: string } },
  ) {
    if (!body?.message?.trim()) {
      throw new BadRequestException('message requis');
    }
    if (!body?.workspaceId) {
      throw new BadRequestException('workspaceId requis');
    }

    await this.assertAccess(body.workspaceId, req.user.id);

    const persona = (body.persona ?? 'thomas').toLowerCase();

    const run = await this.prisma.agentRun.create({
      data: {
        workspaceId: body.workspaceId,
        userId: req.user.id,
        persona,
        input: body.message.trim(),
        status: 'pending',
      },
    });

    await this.agentQueue.add('agent-chat', {
      runId: run.id,
      params: {
        message: body.message.trim(),
        workspaceId: body.workspaceId,
        userId: req.user.id,
        persona,
        leadId: body.leadId,
        campaignId: body.campaignId,
        brainCampaignId: body.brainCampaignId,
        integrationIds: body.integrationIds,
      },
      persona,
    });

    return { runId: run.id, status: 'accepted' };
  }
}
