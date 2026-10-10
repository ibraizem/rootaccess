import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityType } from "@prisma/client";

export interface CreateActivityDto {
    leadId: string;
    type: ActivityType;
    title: string;
    description?: string;
    metadata?: any;
    createdBy?: string;
}

@Injectable()
export class LeadActivityService {
    constructor(private prisma: PrismaService) { }

    /**
     * Create a new activity for a lead
     */
    async createActivity(data: CreateActivityDto) {
        const activity = await (this.prisma as any).leadActivity.create({
            data: {
                leadId: data.leadId,
                type: data.type,
                title: data.title,
                description: data.description,
                metadata: data.metadata,
                createdBy: data.createdBy,
            },
        });

        // Inject manual communications into the unified Omnichannel history
        // Onoff webhooks create activities via prisma directly, avoiding this interceptor.
        if (['CALL', 'SMS', 'EMAIL_SENT'].includes(data.type as string)) {
            let commType: 'CALL' | 'SMS' | 'EMAIL' = 'CALL';
            if (data.type as string === 'SMS') commType = 'SMS';
            if (data.type as string === 'EMAIL_SENT') commType = 'EMAIL';

            try {
                // Fetch lead's workspaceId which is required by Communication model
                const leadData = await (this.prisma as any).lead.findUnique({
                    where: { id: data.leadId },
                    select: { workspaceId: true }
                });

                if (leadData?.workspaceId) {
                    await (this.prisma as any).communication.create({
                        data: {
                            type: commType,
                            direction: 'OUTBOUND', // Actions defined in devlink UI are mostly outbound
                            status: data.metadata?.outcome || 'COMPLETED',
                            duration: data.metadata?.duration ? parseInt(data.metadata.duration, 10) : null,
                            content: data.description || data.title,
                            leadId: data.leadId,
                            userId: data.createdBy || null,
                            workspaceId: leadData.workspaceId
                        }
                    });
                    console.log(`[LeadActivityService] Created fallback communication for manual action ${data.type}`);
                } else {
                    console.warn(`[LeadActivityService] Cannot create fallback communication: no workspaceId found for lead ${data.leadId}`);
                }
            } catch (error) {
                console.error(`[LeadActivityService] Failed to create unified communication`, error);
            }
        }

        return activity;
    }

    /**
     * Get all activities for a lead
     */
    async getActivitiesByLead(leadId: string, limit?: number) {
        return (this.prisma as any).leadActivity.findMany({
            where: { leadId },
            orderBy: { createdAt: "desc" },
            take: limit,
        });
    }

    /**
     * Log a status change
     */
    async logStatusChange(
        leadId: string,
        oldStatus: string,
        newStatus: string,
        userId?: string
    ) {
        return this.createActivity({
            leadId,
            type: "STATUS_CHANGE" as ActivityType,
            title: `Status changed: ${oldStatus} → ${newStatus}`,
            metadata: { oldStatus, newStatus },
            createdBy: userId,
        });
    }

    /**
     * Log an email sent
     */
    async logEmailSent(
        leadId: string,
        subject: string,
        emailId: string,
        userId?: string
    ) {
        return this.createActivity({
            leadId,
            type: "EMAIL_SENT" as ActivityType,
            title: `Email sent: ${subject}`,
            metadata: { emailId, subject },
            createdBy: userId,
        });
    }

    /**
     * Log a call
     */
    async logCall(
        leadId: string,
        outcome: string,
        notes?: string,
        duration?: number,
        userId?: string
    ) {
        return this.createActivity({
            leadId,
            type: "CALL" as ActivityType,
            title: `Call: ${outcome}`,
            description: notes,
            metadata: { outcome, duration },
            createdBy: userId,
        });
    }

    /**
     * Log a meeting
     */
    async logMeeting(
        leadId: string,
        title: string,
        notes?: string,
        meetingDate?: Date,
        userId?: string
    ) {
        return this.createActivity({
            leadId,
            type: "MEETING" as ActivityType,
            title: `Meeting: ${title}`,
            description: notes,
            metadata: { meetingDate },
            createdBy: userId,
        });
    }

    /**
     * Add a note
     */
    async addNote(leadId: string, content: string, userId?: string) {
        return this.createActivity({
            leadId,
            type: "NOTE" as ActivityType,
            title: "Note added",
            description: content,
            createdBy: userId,
        });
    }

    /**
     * Get activity timeline (grouped by date)
     */
    async getTimeline(leadId: string) {
        const activities = await this.getActivitiesByLead(leadId, 50);

        // Group by date
        const timeline: Record<string, any[]> = {};
        for (const activity of activities) {
            const date = new Date(activity.createdAt).toLocaleDateString("fr-FR");
            if (!timeline[date]) timeline[date] = [];
            timeline[date].push(activity);
        }

        return timeline;
    }
}
