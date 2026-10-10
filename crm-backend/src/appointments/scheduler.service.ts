import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { addMinutes, isAfter, isBefore, isEqual, format, startOfDay, endOfDay } from 'date-fns';
import { RoundRobinService, RoundRobinConfig } from './round-robin.service';

@Injectable()
export class SchedulerService {
    private readonly logger = new Logger(SchedulerService.name);

    constructor(
        private prisma: PrismaService,
        private roundRobinService: RoundRobinService,
    ) {}

    /**
     * Calculates available slots for an agent on a specific date.
     * @param agentId The ID of the agent.
     * @param date The date to check availability for.
     * @param durationMin The duration of the appointment in minutes.
     * @returns Array of start times for available slots.
     */
    async getAvailableSlots(agentId: string, date: Date, durationMin: number): Promise<Date[]> {
        const start = startOfDay(date);
        const end = endOfDay(date);

        // 1. Get agent defined availabilities
        let availabilities = await this.prisma.agentAvailability.findMany({
            where: {
                agentId,
                startTime: { gte: start },
                endTime: { lte: end },
            },
        });

        // Fallback to default business hours (9h-18h) if no specific availability defined
        if (availabilities.length === 0) {
            this.logger.log(`No specific availability for agent ${agentId} on ${format(date, 'yyyy-MM-dd')}, using default 09:00-18:00`);
            const defaultStart = new Date(date);
            defaultStart.setHours(10, 0, 0, 0);
            const defaultEnd = new Date(date);
            defaultEnd.setHours(17, 0, 0, 0);

            availabilities = [{
                id: 'default',
                agentId,
                startTime: defaultStart,
                endTime: defaultEnd
            } as any];
        }

        // 2. Get existing confirmed appointments
        const appointments = await this.prisma.appointment.findMany({
            where: {
                agentId,
                status: { in: ['CONFIRMED', 'PENDING'] },
                startTime: { gte: start },
                endTime: { lte: end },
            },
            orderBy: { startTime: 'asc' },
        });

        const availableSlots: Date[] = [];

        // 3. Generate slots from availabilities and filter by appointments
        for (const availability of availabilities) {
            let currentSlot = new Date(availability.startTime);
            const availEnd = new Date(availability.endTime);

            while (isBefore(addMinutes(currentSlot, durationMin), availEnd) || isEqual(addMinutes(currentSlot, durationMin), availEnd)) {
                const slotEnd = addMinutes(currentSlot, durationMin);

                // Check for conflicts
                const isConflicting = appointments.some(appt => {
                    const apptStart = new Date(appt.startTime);
                    const apptEnd = new Date(appt.endTime);

                    // Overlap check
                    return (
                        (isAfter(slotEnd, apptStart) && isBefore(currentSlot, apptEnd)) ||
                        isEqual(currentSlot, apptStart)
                    );
                });

                if (!isConflicting) {
                    availableSlots.push(new Date(currentSlot));
                }

                currentSlot = addMinutes(currentSlot, 15); // 15min step
            }
        }

        return availableSlots;
    }

    /**
     * Get available slots for workspace with round robin assignment
     */
    async getAvailableSlotsWithRoundRobin(
        workspaceId: string,
        date: Date,
        durationMin: number,
        roundRobinConfig?: RoundRobinConfig,
    ): Promise<{ agentId: string; slots: Date[] }[]> {
        // Get all available agents for this time slot
        const availableAgents = await this.roundRobinService.getAvailableAgents(
            workspaceId,
            date,
            durationMin,
            roundRobinConfig || { mode: 'BALANCED' },
        );

        // Get slots for each available agent
        const results = await Promise.all(
            availableAgents.map(async (agent) => ({
                agentId: agent.id,
                slots: await this.getAvailableSlots(agent.id, date, durationMin),
            })),
        );

        return results.filter(result => result.slots.length > 0);
    }

    /**
     * Assign best agent for appointment using round robin
     */
    async assignBestAgent(
        workspaceId: string,
        startTime: Date,
        durationMin: number,
        roundRobinConfig?: RoundRobinConfig,
    ): Promise<string | null> {
        return this.roundRobinService.assignAppointment(
            workspaceId,
            startTime,
            durationMin,
            roundRobinConfig || { mode: 'BALANCED' },
        );
    }

    /**
     * Validates if a specific slot is available by checking overlap and business hours.
     * @throws ConflictException if slot is occupied or out of bounds.
     */
    async validateSlotAvailability(agentId: string, startTime: Date, durationMin: number): Promise<void> {
        const endTime = addMinutes(startTime, durationMin);
        const dayStart = startOfDay(startTime);
        const dayEnd = endOfDay(startTime);

        // 1. Get agent defined availabilities for that day
        let availabilities = await this.prisma.agentAvailability.findMany({
            where: {
                agentId,
                startTime: { lte: endTime },
                endTime: { gte: startTime },
            },
        });

        // Fallback to default 09:00-18:00
        if (availabilities.length === 0) {
            const defaultStart = new Date(dayStart);
            defaultStart.setHours(9, 0, 0, 0);
            const defaultEnd = new Date(dayEnd);
            defaultEnd.setHours(18, 0, 0, 0);

            availabilities = [{
                agentId,
                startTime: defaultStart,
                endTime: defaultEnd
            } as any];
        }

        // 2. Check if requested interval [startTime, endTime] fits in any availability block
        const isWithinAvailability = availabilities.some(avail => {
            const availStart = new Date(avail.startTime);
            const availEnd = new Date(avail.endTime);
            return (isEqual(startTime, availStart) || isAfter(startTime, availStart)) &&
                   (isEqual(endTime, availEnd) || isBefore(endTime, availEnd));
        });

        if (!isWithinAvailability) {
            this.logger.warn(`L'agent ${agentId} est hors service ou sur un créneau non défini le ${format(startTime, 'HH:mm')}-${format(endTime, 'HH:mm')}.`);
            throw new ConflictException("Ce créneau est hors des heures de travail de l'agent.");
        }

        // 3. Check for overlapping appointments
        const overlappingAppointments = await this.prisma.appointment.findMany({
            where: {
                agentId,
                status: { in: ['CONFIRMED', 'PENDING'] },
                startTime: { lt: endTime },
                endTime: { gt: startTime },
            },
        });

        if (overlappingAppointments.length > 0) {
            const conflict = overlappingAppointments[0];
            this.logger.warn(`Conflit détecté pour l'agent ${agentId} avec le RDV ${conflict.id} (${format(conflict.startTime, 'HH:mm')}-${format(conflict.endTime, 'HH:mm')}).`);
            throw new ConflictException("Ce créneau est déjà réservé par un autre rendez-vous.");
        }
    }
}
