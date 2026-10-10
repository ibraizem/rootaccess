import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { addMinutes, isAfter, isBefore, startOfDay, endOfDay } from 'date-fns';

export interface RoundRobinAssignment {
  agentId: string;
  priority: number;
  workload: number;
  availabilityScore: number;
  finalScore: number;
}

export interface RoundRobinConfig {
  mode: 'PRIORITY' | 'WORKLOAD' | 'AVAILABILITY' | 'BALANCED';
  priorityWeights?: {
    priority: number;
    workload: number;
    availability: number;
  };
  maxDailyAppointments?: number;
  bufferTime?: number; // minutes
}

@Injectable()
export class RoundRobinService {
  private readonly logger = new Logger(RoundRobinService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Assign appointment to best agent based on round robin strategy
   */
  async assignAppointment(
    workspaceId: string,
    startTime: Date,
    duration: number,
    config: RoundRobinConfig = { mode: 'BALANCED' },
  ): Promise<string | null> {
    const availableAgents = await this.getAvailableAgents(
      workspaceId,
      startTime,
      duration,
      config,
    );

    if (availableAgents.length === 0) {
      return null;
    }

    // Calculate scores and select best agent
    const assignments = await this.calculateAgentScores(
      availableAgents,
      startTime,
      config,
    );

    // Sort by final score (descending) and return best agent
    assignments.sort((a, b) => b.finalScore - a.finalScore);
    
    const selectedAgent = assignments[0];
    this.logger.log(
      `Round Robin assigned appointment to agent ${selectedAgent.agentId} with score ${selectedAgent.finalScore}`,
    );

    return selectedAgent.agentId;
  }

  /**
   * Get agents available for the time slot
   */
  public async getAvailableAgents(
    workspaceId: string,
    startTime: Date,
    duration: number,
    config: RoundRobinConfig,
  ): Promise<any[]> {
    const endTime = addMinutes(startTime, duration);
    const startOfBusinessDay = startOfDay(startTime);
    const endOfBusinessDay = endOfDay(startTime);

    // Get all agents in workspace (excluding partners)
    const agents = await this.prisma.user.findMany({
      where: {
        workspaceId,
        role: { in: ['AGENT', 'MANAGER', 'ADMIN'] },
        banned: false,
      },
      include: {
        calendarCredentials: true,
        appointments: {
          where: {
            startTime: { gte: startOfBusinessDay, lt: endOfBusinessDay },
            status: { in: ['CONFIRMED', 'PENDING'] },
          },
        },
        availabilities: {
          where: {
            startTime: { lte: startTime },
            endTime: { gte: endTime },
          },
        },
      },
    });

    // Filter agents who are actually available
    const availableAgents = agents.filter(agent => {
      // Check if within defined availability
      const hasAvailability = agent.availabilities.length > 0 ||
        this.isWithinDefaultHours(startTime, endTime);

      // Check for appointment conflicts
      const hasConflict = agent.appointments.some(apt => {
        const aptStart = new Date(apt.startTime);
        const aptEnd = new Date(apt.endTime);
        return (
          (isAfter(endTime, aptStart) && isBefore(startTime, aptEnd)) ||
          startTime.getTime() === aptStart.getTime()
        );
      });

      // Check daily limit
      const dailyCount = agent.appointments.length;
      const withinLimit = !config.maxDailyAppointments || 
        dailyCount < config.maxDailyAppointments;

      return hasAvailability && !hasConflict && withinLimit;
    });

    return availableAgents;
  }

  /**
   * Calculate scores for each agent based on round robin strategy
   */
  private async calculateAgentScores(
    agents: any[],
    startTime: Date,
    config: RoundRobinConfig,
  ): Promise<RoundRobinAssignment[]> {
    const weights = config.priorityWeights || {
      priority: 0.4,
      workload: 0.3,
      availability: 0.3,
    };

    const assignments: RoundRobinAssignment[] = [];

    for (const agent of agents) {
      // Priority score (based on role)
      const priorityScore = this.getPriorityScore(agent.role);

      // Workload score (inverse of current workload)
      const workloadScore = this.getWorkloadScore(agent.appointments.length);

      // Availability score (based on calendar sync)
      const availabilityScore = await this.getAvailabilityScore(agent, startTime);

      // Calculate final weighted score
      let finalScore = 0;
      switch (config.mode) {
        case 'PRIORITY':
          finalScore = priorityScore;
          break;
        case 'WORKLOAD':
          finalScore = workloadScore;
          break;
        case 'AVAILABILITY':
          finalScore = availabilityScore;
          break;
        case 'BALANCED':
        default:
          finalScore = 
            priorityScore * weights.priority +
            workloadScore * weights.workload +
            availabilityScore * weights.availability;
          break;
      }

      assignments.push({
        agentId: agent.id,
        priority: priorityScore,
        workload: agent.appointments.length,
        availabilityScore,
        finalScore,
      });
    }

    return assignments;
  }

  /**
   * Get priority score based on user role
   */
  private getPriorityScore(role: string): number {
    switch (role) {
      case 'ADMIN':
        return 100;
      case 'MANAGER':
        return 80;
      case 'AGENT':
        return 60;
      default:
        return 40;
    }
  }

  /**
   * Get workload score (inverse of current appointments)
   */
  private getWorkloadScore(appointmentCount: number): number {
    // Lower workload = higher score
    return Math.max(0, 100 - (appointmentCount * 10));
  }

  /**
   * Get availability score based on calendar sync
   */
  private async getAvailabilityScore(agent: any, startTime: Date): Promise<number> {
    let score = 50; // Base score

    // Bonus for having calendar sync
    if (agent.calendarCredentials.length > 0) {
      score += 20;

      // Check for external calendar conflicts
      try {
        // This would integrate with the calendar sync service
        // For now, just give bonus for having sync
        score += 10;
      } catch (error) {
        this.logger.warn(`Failed to check calendar availability for agent ${agent.id}`, error);
      }
    }

    return Math.min(100, score);
  }

  /**
   * Check if time is within default business hours (9-18)
   */
  private isWithinDefaultHours(startTime: Date, endTime: Date): boolean {
    const hour = startTime.getHours();
    const endHour = endTime.getHours();
    
    return hour >= 9 && endHour <= 18;
  }

  /**
   * Get round robin statistics for workspace
   */
  async getRoundRobinStats(workspaceId: string, startDate: Date, endDate: Date) {
    const agents = await this.prisma.user.findMany({
      where: {
        workspaceId,
        role: { in: ['AGENT', 'MANAGER', 'ADMIN'] },
      },
      include: {
        appointments: {
          where: {
            startTime: { gte: startDate, lte: endDate },
            status: 'CONFIRMED',
          },
        },
      },
    });

    return agents.map(agent => ({
      agentId: agent.id,
      agentName: agent.name || agent.email,
      role: agent.role,
      totalAppointments: agent.appointments.length,
      averagePerDay: this.calculateAveragePerDay(agent.appointments, startDate, endDate),
      utilizationRate: this.calculateUtilizationRate(agent.appointments, startDate, endDate),
    }));
  }

  /**
   * Calculate average appointments per day
   */
  private calculateAveragePerDay(appointments: any[], startDate: Date, endDate: Date): number {
    const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    return days > 0 ? appointments.length / days : 0;
  }

  /**
   * Calculate utilization rate (percentage of available time booked)
   */
  private calculateUtilizationRate(appointments: any[], startDate: Date, endDate: Date): number {
    const totalMinutes = appointments.reduce((sum, apt) => {
      const start = new Date(apt.startTime);
      const end = new Date(apt.endTime);
      return sum + (end.getTime() - start.getTime()) / (1000 * 60);
    }, 0);

    const totalAvailableMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
    const businessHoursPerDay = 9 * 60; // 9 hours
    const totalBusinessMinutes = businessHoursPerDay * Math.ceil(totalAvailableMinutes / (24 * 60));

    return totalBusinessMinutes > 0 ? (totalMinutes / totalBusinessMinutes) * 100 : 0;
  }

  /**
   * Update round robin configuration for workspace
   */
  async updateRoundRobinConfig(workspaceId: string, config: RoundRobinConfig) {
    // Store config in workspace settings or a dedicated table
    // For now, just log the update
    this.logger.log(`Updated Round Robin config for workspace ${workspaceId}:`, config);
    return { success: true };
  }
}
