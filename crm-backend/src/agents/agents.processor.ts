import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';

type AgentChatParams = {
  message: string;
  workspaceId: string;
  userId: string;
  persona?: string;
  leadId?: string;
  campaignId?: string;
  brainCampaignId?: string;
  integrationIds?: string[];
};

interface AgentJobData {
  runId: string;
  params: AgentChatParams;
  persona: string;
}

@Processor('agents', {
  lockDuration: 600_000,
  stalledInterval: 60_000,
})
export class AgentProcessor extends WorkerHost {
  private readonly logger = new Logger(AgentProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<AgentJobData, any, string>): Promise<any> {
    const { runId, params } = job.data;
    this.logger.log(`Agent job ${job.id} runId=${runId} persona=${params.persona}`);

    try {
      this.logger.log(`Agent job ${job.id} done — orchestrator déconnecté`);
      return { text: 'Orchestrator déconnecté' };
    } catch (e: any) {
      this.logger.error(`Agent job ${job.id} failed: ${e.message}`);
      if (runId) {
        await this.prisma.agentRun.update({
          where: { id: runId },
          data: { status: 'failed', output: { error: e.message } as any },
        }).catch((dbErr) => {
          this.logger.error(`Processor fallback DB update also failed for run ${runId}: ${dbErr.message}`);
        });
      }
      throw e;
    }
  }
}
