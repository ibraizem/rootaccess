import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ResultUnitStatus, Prisma } from '@prisma/client';
import { EventsService } from '../events/events.service';
import { DomainEventType } from '../events/domain-event.types';
import { NotificationsService } from '../notifications/notifications.service';
import { TeamsWebhookService } from '../notifications/teams-webhook.service';
import { AuditService } from '../audit/audit.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ResultUnitOrchestratorService {
    /**
     * Delete a ResultUnit (only before validation, with logging)
     */
    async remove(resultUnitId: string, actorId: string, actorRole: string, reason?: string) {
        return this.delete(resultUnitId, actorId, actorRole, reason);
    }
    constructor(
        private prisma: PrismaService,
        private events: EventsService,
        private notifications: NotificationsService,
        private teamsWebhook: TeamsWebhookService,
        private auditService: AuditService,
        private configService: ConfigService,
    ) { }

    private readonly ALLOWED_TRANSITIONS: Record<ResultUnitStatus, ResultUnitStatus[]> = {
        [ResultUnitStatus.DRAFT]: [ResultUnitStatus.IN_PROGRESS, ResultUnitStatus.CANCELLED],
        [ResultUnitStatus.IN_PROGRESS]: [ResultUnitStatus.SUBMITTED, ResultUnitStatus.VALIDATED, ResultUnitStatus.REJECTED, ResultUnitStatus.CANCELLED],
        [ResultUnitStatus.SUBMITTED]: [ResultUnitStatus.VALIDATED, ResultUnitStatus.REJECTED, ResultUnitStatus.CANCELLED],
        [ResultUnitStatus.VALIDATED]: [], // Terminal state
        [ResultUnitStatus.REJECTED]: [ResultUnitStatus.IN_PROGRESS, ResultUnitStatus.CANCELLED],
        [ResultUnitStatus.CANCELLED]: [], // Terminal state
    };

    /**
     * Centralized transition method
     */
    async transitionTo(resultUnitId: string, targetStatus: ResultUnitStatus, actorId: string, actorRole: string, payload: any = {}) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: { status: true },
        });

        if (!ur) throw new BadRequestException('UR_NOT_FOUND');

        if (!this.ALLOWED_TRANSITIONS[ur.status].includes(targetStatus)) {
            throw new BadRequestException(`TRANSITION_NOT_ALLOWED: ${ur.status} -> ${targetStatus}`);
        }

        const updateData: Prisma.ResultUnitUpdateInput = { status: targetStatus };

        if (targetStatus === ResultUnitStatus.SUBMITTED) {
            updateData.completedAt = new Date();
        }
        if (targetStatus === ResultUnitStatus.VALIDATED) {
            updateData.validatedAt = new Date();
            updateData.validatedBy = actorId;
            updateData.billable = true;
        }

        const updatedUR = await this.prisma.resultUnit.update({
            where: { id: resultUnitId },
            data: updateData,
        });

        // Map status to event type
        const eventTypeMap: Partial<Record<ResultUnitStatus, DomainEventType>> = {
            [ResultUnitStatus.IN_PROGRESS]: DomainEventType.RESULT_UNIT_STARTED,
            [ResultUnitStatus.SUBMITTED]: DomainEventType.RESULT_UNIT_SUBMITTED,
            [ResultUnitStatus.VALIDATED]: DomainEventType.RESULT_UNIT_VALIDATED,
            [ResultUnitStatus.REJECTED]: DomainEventType.RESULT_UNIT_REJECTED,
            [ResultUnitStatus.CANCELLED]: DomainEventType.RESULT_UNIT_CANCELLED,
        };

        const eventType = eventTypeMap[targetStatus];
        if (eventType) {
            await this.events.emit({
                aggregateId: resultUnitId,
                aggregateType: 'ResultUnit',
                type: eventType,
                payload,
                actorId,
                actorRole,
            });

            // --- NOTIFICATIONS WORKFLOW ---
            try {
                if (targetStatus === ResultUnitStatus.SUBMITTED) {
                    const supervisors = await this.prisma.user.findMany({
                        where: { role: { in: ['MANAGER', 'VALIDATOR', 'ADMIN', 'SUPER_ADMIN'] } },
                        select: { id: true }
                    });

                    await Promise.all(supervisors.map(s =>
                        this.notifications.notifyUser(s.id, 'teamAct', {
                            title: 'Dossier soumis pour validation',
                            message: `Un nouveau dossier est prêt à être certifié (ID: ${resultUnitId.slice(-6)}).`,
                            linkUrl: `/dossiers?cdoId=${updatedUR.cdoId}`
                        })
                    ));
                }

                if (targetStatus === ResultUnitStatus.VALIDATED || targetStatus === ResultUnitStatus.REJECTED) {
                    const urWithCreator = await this.prisma.resultUnit.findUnique({
                        where: { id: resultUnitId },
                        select: { createdBy: true }
                    });

                    if (urWithCreator?.createdBy) {
                        await this.notifications.notifyUser(urWithCreator.createdBy, 'teamAct', {
                            title: targetStatus === ResultUnitStatus.VALIDATED ? 'Dossier Validé !' : 'Dossier Rejeté',
                            message: targetStatus === ResultUnitStatus.VALIDATED
                                ? 'Votre dossier a été validé contractuellement par un superviseur.'
                                : `Votre dossier a été refusé. Raison : ${payload.reason || 'Non spécifiée'}`,
                            linkUrl: `/dossiers?cdoId=${updatedUR.cdoId}`
                        });
                    }
                }

                // --- TEAMS BRIDGE (UR validée → facturation) ---
                if (targetStatus === ResultUnitStatus.VALIDATED) {
                    try {
                        const urFull = await this.prisma.resultUnit.findUnique({
                            where: { id: resultUnitId },
                            include: {
                                lead: { select: { contactName: true, email: true, workspaceId: true } },
                            },
                        });
                        const actor = await this.prisma.user.findUnique({
                            where: { id: actorId },
                            select: { name: true },
                        });
                        if (urFull?.lead?.workspaceId) {
                            await this.teamsWebhook.sendResultUnitValidated({
                                resultUnitId,
                                leadName: urFull.lead.contactName,
                                leadEmail: urFull.lead.email,
                                validatedByName: actor?.name ?? 'Superviseur',
                                unitPriceHT: urFull.unitPriceHT ?? 0,
                                workspaceId: urFull.lead.workspaceId,
                                frontendUrl: this.configService.get('FRONTEND_URL') ?? 'http://localhost:5173',
                            });
                        }
                    } catch (teamsError) {
                        console.error('Teams Webhook Error:', teamsError);
                    }
                }
            } catch (error) {
                console.error('Workflow Notification Error:', error);
            }

            // --- AUDIT LOG ---
            try {
                await this.auditService.log({
                    userId: actorId,
                    action: `UR_${targetStatus}`,
                    targetId: resultUnitId,
                    targetType: 'ResultUnit',
                    metadata: { from: ur.status, to: targetStatus, ...payload }
                });
            } catch (error) {
                console.error('Audit Log Error:', error);
            }
        }

        return updatedUR;
    }

    /**
     * Create a new ResultUnit with frozen checklist snapshot and initial metadata
     */
    async create(data: {
        cdoId: string;
        leadId: string;
        campaignId: string;
        processId: string;
        checklistTemplateId?: string;
    }, actorId: string, actorRole: string) {
        // Fetch campaign to see if it's linked to an Order
        const campaign = await this.prisma.campaign.findUnique({
            where: { id: data.campaignId },
            select: { orderId: true, processId: true }
        });

        // Fetch SLA policy for this CDO + Process
        const slaPolicy = await this.prisma.slaPolicy.findFirst({
            where: { cdoId: data.cdoId, processId: data.processId },
        });

        // Fetch process to get current price
        const process = await this.prisma.process.findUnique({
            where: { id: data.processId },
        });

        // Fetch lead at the beginning to know its type and for later notifications
        const lead = await this.prisma.lead.findUnique({
            where: { id: data.leadId },
            select: { 
                id: true,
                contactName: true, 
                company: true, 
                workspaceId: true, 
                categorieEntreprise: true, 
                companyDetails: true 
            },
        });

        if (!lead) throw new BadRequestException('LEAD_NOT_FOUND');

        // Freeze the lead upon UR creation
        await this.prisma.lead.update({
            where: { id: data.leadId },
            data: { frozenAt: new Date() },
        });

        // Create ResultUnit via Transaction to ensure checklist snapshot
        const resultUnit = await this.prisma.$transaction(async (tx) => {
            const ur = await tx.resultUnit.create({
                data: {
                    cdoId: data.cdoId,
                    leadId: data.leadId,
                    campaignId: data.campaignId,
                    orderId: campaign?.orderId || null,
                    processId: data.processId,
                    unitPriceHT: process?.unitPriceHT ?? 0,
                    slaDuration: slaPolicy?.duration ?? null,
                    frozenAt: new Date(),
                    status: ResultUnitStatus.DRAFT,
                    createdBy: actorId,
                },
            });

            // Determine which checklist template to use
            let templateId = data.checklistTemplateId;

            // If not provided, try to find the active template for this process
            if (!templateId) {
                const activeProcessTemplate = await tx.checklistTemplate.findFirst({
                    where: {
                        processId: data.processId,
                        isActive: true,
                    },
                    orderBy: { version: 'desc' },
                });
                
                if (activeProcessTemplate) {
                    templateId = activeProcessTemplate.id;
                } else {
                    // Fallback to global CDO template (where processId is null)
                    const activeCdoTemplate = await tx.checklistTemplate.findFirst({
                        where: {
                            cdoId: data.cdoId,
                            processId: null,
                            isActive: true,
                        },
                        orderBy: { version: 'desc' },
                    });
                    templateId = activeCdoTemplate?.id;
                }
            }

            // Snapshot checklist items if template found
            if (templateId) {
                const template = await tx.checklistTemplate.findUnique({
                    where: { id: templateId },
                    include: { items: true },
                });
                
                if (template && template.items.length > 0) {
                    // Logic: Auto-entrepreneurs don't need RBE
                    const isMicroEntreprise = 
                        lead.categorieEntreprise?.toLowerCase().includes('micro') ||
                        lead.categorieEntreprise?.toLowerCase().includes('auto') ||
                        (lead.companyDetails as any)?.formeJuridique?.toLowerCase().includes('entrepreneur individuel') ||
                        (lead.companyDetails as any)?.formeJuridique?.toLowerCase().includes('artisan');

                    const filteredItems = template.items.filter(item => {
                        if (item.code === 'RBE' && isMicroEntreprise) {
                            return false; // Skip RBE
                        }
                        return true;
                    });

                    if (filteredItems.length > 0) {
                        await tx.resultUnitChecklistItem.createMany({
                            data: filteredItems.map((item) => ({
                                resultUnitId: ur.id,
                                checklistItemId: item.id,
                                code: item.code,
                                label: item.label,
                                required: item.required,
                                requiresSignature: item.requiresSignature,
                                documentTemplatePath: item.documentTemplatePath,
                                verificationStatus: 'UNVERIFIED',
                            })),
                        });
                    }
                }
            }

            return ur;
        });

        // Emit creation event
        await this.events.emit({
            aggregateId: resultUnit.id,
            aggregateType: 'ResultUnit',
            type: DomainEventType.RESULT_UNIT_CREATED,
            payload: { ...data, unitPriceHT: resultUnit.unitPriceHT },
            actorId,
            actorRole,
        });

        // --- CHAT ROOM AUTO-CREATION + WORKSPACE NOTIFICATION ---
        try {
            if (lead?.workspaceId) {
                // Créer la room de chat pour cet artisan (get-or-create)
                await this.prisma.chatRoom.upsert({
                    where: { leadId_workspaceId: { leadId: data.leadId, workspaceId: lead.workspaceId } },
                    create: {
                        name: lead.contactName,
                        leadId: data.leadId,
                        workspaceId: lead.workspaceId,
                    },
                    update: {},
                });

                // Notifier tous les users du workspace (non-PARTNER)
                const workspaceUsers = await this.prisma.user.findMany({
                    where: {
                        workspaceId: lead.workspaceId,
                        role: { not: 'PARTNER' },
                        id: { not: actorId },
                    },
                    select: { id: true },
                });

                await Promise.all(workspaceUsers.map(u =>
                    this.notifications.create({
                        userId: u.id,
                        title: 'Nouveau dossier ouvert',
                        message: `Dossier ouvert pour ${lead.contactName} (${lead.company}). Room de chat disponible.`,
                        type: 'info',
                        link: '/dossiers',
                    })
                ));
            }
        } catch (err) {
            console.error('Chat room / notification creation error:', err);
        }

        return resultUnit;
    }

    /**
     * Delete a ResultUnit (only before validation, with logging)
     */
    async delete(resultUnitId: string, actorId: string, actorRole: string, reason?: string) {
        const ur = await this.prisma.resultUnit.findUnique({
            where: { id: resultUnitId },
            select: { status: true, leadId: true, processId: true }
        });

        if (!ur) throw new BadRequestException('UR_NOT_FOUND');

        if (ur.status === ResultUnitStatus.VALIDATED) {
            throw new BadRequestException('RESULT_UNIT_IMMUTABLE');
        }

        // Rollback lead status and unfreeze
        if (ur.leadId && ur.processId) {
            const process = await this.prisma.process.findUnique({
                where: { id: ur.processId },
                select: { triggerStatus: true, step2TriggerStatus: true, productionSteps: true }
            });

            let previousStatus = 'A_Traiter'; // Fallback par défaut

            if (process) {
                // Tenter de trouver l'étape précédente via productionSteps
                if (process.productionSteps && Array.isArray(process.productionSteps)) {
                    const steps = process.productionSteps as any[];
                    const urTriggerIndex = steps.findIndex(s => s.triggerStatus === process.triggerStatus);

                    if (urTriggerIndex > 0) {
                        previousStatus = steps[urTriggerIndex - 1].triggerStatus;
                    } else if (urTriggerIndex === 0) {
                        // Si c'était la 1ère étape de prod, on revient à la qualification (step2)
                        previousStatus = process.step2TriggerStatus || 'A_Traiter';
                    } else {
                        // Sécurité: Si le statut de trigger UR n'est pas dans les étapes (rare)
                        previousStatus = process.step2TriggerStatus || 'A_Traiter';
                    }
                } else {
                    // Ancien système ou sans productionSteps complexe
                    previousStatus = process.step2TriggerStatus || 'A_Traiter';
                }
            }

            const newStatus = 'REJETE';

            await this.prisma.$transaction([
                this.prisma.lead.update({
                    where: { id: ur.leadId },
                    data: {
                        frozenAt: null,
                        status: newStatus
                    }
                }),
                this.prisma.leadActivity.create({
                    data: {
                        leadId: ur.leadId,
                        type: 'NOTE',
                        title: 'Dossier (UR) annulé et supprimé',
                        description: `Le dossier a été annulé avant validation. Raison : ${reason || 'Non spécifiée'}. Le statut a été modifié pour : ${newStatus}.`,
                        createdBy: actorId
                    }
                })
            ]);
        } else if (ur.leadId) {
            await this.prisma.lead.update({
                where: { id: ur.leadId },
                data: { frozenAt: null }
            });
        }

        // Delete the related domain events to satisfy DB constraints
        await this.prisma.domainEvent.deleteMany({
            where: { aggregateId: resultUnitId }
        });

        // Unlink or delete related Tasks if any exist
        await this.prisma.task.updateMany({
            where: { resultUnitId },
            data: { resultUnitId: null }
        });

        // Delete the UR
        await this.prisma.resultUnit.delete({
            where: { id: resultUnitId }
        });

        return { success: true, message: 'UR supprimée avec succès' };
    }
}
