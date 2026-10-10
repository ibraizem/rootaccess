import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityType } from "@prisma/client";

export interface ScoreRule {
    condition: string;
    points: number;
    description: string;
}

// Default scoring rules
const DEFAULT_SCORING_RULES: ScoreRule[] = [
    { condition: "status_qualified", points: 20, description: "Lead qualified" },
    { condition: "status_contacted", points: 10, description: "Lead contacted" },
    { condition: "email_opened", points: 5, description: "Email opened" },
    { condition: "email_clicked", points: 10, description: "Email link clicked" },
    { condition: "has_value", points: 15, description: "Has potential value" },
    { condition: "high_value", points: 10, description: "High value (>10k€)" },
    { condition: "has_phone", points: 5, description: "Phone number provided" },
    { condition: "recent_activity", points: 5, description: "Activity in last 7 days" },
];

@Injectable()
export class LeadScoringService {
    constructor(private prisma: PrismaService) { }

    /**
     * Calculate score for a lead based on various factors
     */
    async calculateScore(leadId: string): Promise<number> {
        const lead = await (this.prisma as any).lead.findUnique({
            where: { id: leadId },
            include: {
                events: true,
                activities: {
                    orderBy: { createdAt: "desc" },
                    take: 10,
                },
            },
        });

        if (!lead) return 0;

        let score = 0;

        // Status-based scoring
        if (lead.status === "QUALIFIED") score += 20;
        else if (lead.status === "CONTACTED") score += 10;
        else if (lead.status === "WON") score += 30;

        // Email engagement scoring
        const emailEvents = lead.events || [];
        const openedEmails = emailEvents.filter((e: any) => e.type === "email.opened").length;
        const clickedEmails = emailEvents.filter((e: any) => e.type === "email.clicked").length;
        score += Math.min(openedEmails * 5, 15); // Max 15 points from opens
        score += Math.min(clickedEmails * 10, 20); // Max 20 points from clicks

        // Value-based scoring
        if (lead.value && lead.value > 0) {
            score += 10;
            if (lead.value >= 10000) score += 10; // High value bonus
        }

        // Contact info scoring
        if (lead.phone) score += 5;

        // Recent activity scoring
        const recentActivities = lead.activities || [];
        if (recentActivities.length > 0) {
            const lastActivity = recentActivities[0];
            const daysSinceActivity = Math.floor(
                (Date.now() - new Date(lastActivity.createdAt).getTime()) / (1000 * 60 * 60 * 24)
            );
            if (daysSinceActivity <= 7) score += 10;
            else if (daysSinceActivity <= 30) score += 5;
        }

        // Cap score at 100
        return Math.min(score, 100);
    }

    /**
     * Update lead score and record the change
     */
    async updateLeadScore(leadId: string, userId?: string): Promise<number> {
        const newScore = await this.calculateScore(leadId);

        const lead = await (this.prisma as any).lead.findUnique({
            where: { id: leadId },
            select: { score: true },
        });

        const oldScore = lead?.score || 0;

        // Update lead score
        await (this.prisma as any).lead.update({
            where: { id: leadId },
            data: { score: newScore },
        });

        // If score changed significantly, log it as activity
        if (Math.abs(newScore - oldScore) >= 5) {
            await (this.prisma as any).leadActivity.create({
                data: {
                    leadId,
                    type: "SCORE_CHANGE" as ActivityType,
                    title: `Score updated: ${oldScore} → ${newScore}`,
                    description: `Lead score changed by ${newScore - oldScore} points`,
                    metadata: { oldScore, newScore, change: newScore - oldScore },
                    createdBy: userId,
                },
            });
        }

        return newScore;
    }

    /**
     * Batch update scores for all leads
     */
    async recalculateAllScores(): Promise<{ updated: number }> {
        const leads = await (this.prisma as any).lead.findMany({
            select: { id: true },
        });

        for (const lead of leads) {
            await this.updateLeadScore(lead.id);
        }

        return { updated: leads.length };
    }

    /**
     * Get leads sorted by score (hot leads first)
     */
    async getHotLeads(limit: number = 10) {
        return (this.prisma as any).lead.findMany({
            where: {
                score: { gte: 50 },
                status: { notIn: ["WON", "LOST", "REJECTED"] },
                frozenAt: null,
                campaigns: {
                    some: {
                        campaign: {
                            status: { not: 'ARCHIVED' }
                        }
                    }
                }
            },
            orderBy: { score: "desc" },
            take: limit,
            include: {
                campaigns: {
                    select: {
                        campaign: {
                            select: {
                                id: true,
                                name: true,
                                status: true
                            }
                        }
                    },
                    take: 1
                }
            },
        });
    }
}
