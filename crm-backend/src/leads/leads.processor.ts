import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { LeadsService } from './leads.service';
import { Logger } from '@nestjs/common';

@Processor('leads')
export class LeadsProcessor extends WorkerHost {
    private readonly logger = new Logger(LeadsProcessor.name);

    constructor(private readonly leadsService: LeadsService) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        this.logger.log(`Processing job ${job.id} of type ${job.name}`);

        switch (job.name) {
            case 'bulk-import':
                return this.handleBulkImport(job.data);
            case 'send-email':
                return this.handleSendEmail(job.data);
            default:
                this.logger.warn(`Unknown job type: ${job.name}`);
        }
    }


    private async handleBulkImport(data: any) {
        const { campaignId, leadsData, mapping, userId } = data;
        this.logger.log(`Starting bulk import for campaign ${campaignId} (${leadsData.length} leads)`);
        return this.leadsService.processBulkImport(campaignId, leadsData, mapping, userId);
    }

    private async handleSendEmail(data: any) {
        const { id, subject, content, userId, templateId } = data;
        this.logger.log(`Sending email to lead ${id}`);
        return this.leadsService.processSendEmail(id, subject, content, userId, templateId);
    }
}
