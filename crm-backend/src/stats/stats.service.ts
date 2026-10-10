import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CampaignType } from "@prisma/client";

@Injectable()
export class StatsService {
  constructor(private prisma: PrismaService) { }

  private getDateRange(period: string = "30d"): Date {
    const now = new Date();
    const date = new Date();

    switch (period) {
      case "7d":
        date.setDate(now.getDate() - 7);
        break;
      case "30d":
        date.setDate(now.getDate() - 30);
        break;
      case "year":
        date.setFullYear(now.getFullYear() - 1);
        break;
      default:
        date.setDate(now.getDate() - 30);
    }
    return date;
  }

  async getDashboardStats(period: string = "30d", type?: CampaignType, workspaceId?: string, userRole?: string) {
    const startDate = this.getDateRange(period);

    const leadWhere: any = { createdAt: { gte: startDate } };
    const campaignWhere: any = { createdAt: { gte: startDate } };
    const taskWhere: any = { createdAt: { gte: startDate } };
    const emailEventWhere: any = { createdAt: { gte: startDate } };

    // Isolation stricte par workspace (V11 : Plus d'exception SUPER_ADMIN globale)
    const wId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';
    leadWhere.workspaceId = wId;
    campaignWhere.workspaceId = wId;
    taskWhere.lead = { workspaceId: wId };
    emailEventWhere.campaign = { workspaceId: wId };

    if (type) {
      campaignWhere.type = type;
      leadWhere.campaigns = { some: { campaign: { type } } };
      taskWhere.lead = { campaigns: { some: { campaign: { type } } } };
      emailEventWhere.campaign = { type };
    }

    const [
      totalLeads,
      opportunities,
      activeCampaigns,
      revenueData,
      totalSent,
      totalOpened,
      totalClicked,
      pendingReplies,
      totalLeadsEver,
      wonLeads,
      channelsReport,
      taskCounts,
      upcomingTasksCount,
      activityCount,
      urInProgress,
      urHorsSla,
      urValidees,
      agentLoad
    ] = await Promise.all([
      this.prisma.lead.count({ where: leadWhere }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          // Note ArtiLinK: Statuts à rendre dynamiques plus tard via config workspace
          OR: [{ status: 'QUALIFIED' }, { status: 'WON' }, { status: 'SIGNATURE_LANCÉE' }],
        },
      }),
      this.prisma.campaign.count({ where: campaignWhere }),
      this.prisma.lead.count({
        where: { ...leadWhere, status: 'WON' },
      }),
      this.prisma.emailEvent.count({
        where: { ...emailEventWhere, type: "email.sent" },
      }),
      this.prisma.emailEvent.count({
        where: { ...emailEventWhere, type: "email.opened" },
      }),
      this.prisma.emailEvent.count({
        where: { ...emailEventWhere, type: "email.clicked" },
      }),
      this.prisma.lead.count({
        where: { ...leadWhere, status: 'CONTACTED' },
      }),
      this.prisma.lead.count({ where: leadWhere }),
      this.prisma.lead.count({
        where: { ...leadWhere, status: 'WON' },
      }),
      this.prisma.campaign.groupBy({
        by: ["type"],
        _count: { id: true },
        where: campaignWhere,
      }),
      this.prisma.task.groupBy({
        by: ["type"],
        _count: { id: true },
        where: taskWhere,
      }),
      this.prisma.task.count({
        where: { ...taskWhere, status: 'PENDING', dueAt: { gte: new Date() } }
      }),
      type && type !== CampaignType.EMAIL ? this.prisma.leadActivity.count({
        where: {
          type: type as any,
          createdAt: { gte: startDate },
          lead: { campaigns: { some: { campaign: { type } } } }
        }
      }) : Promise.resolve(0),
      // Industrial Metrics
      this.prisma.task.count({
        where: { ...taskWhere, status: 'IN_PROGRESS', processId: { not: null } }
      }),
      this.prisma.sLARecord.count({
        where: { status: 'KO', createdAt: { gte: startDate } }
      }),
      this.prisma.task.count({
        where: { ...taskWhere, status: 'VALIDATED' }
      }),
      this.prisma.task.groupBy({
        by: ['userId'],
        _count: { id: true },
        where: { ...taskWhere, status: { in: ['PENDING', 'IN_PROGRESS'] } }
      })
    ]);

    const channelBreakdown = channelsReport.map((item: any) => ({
      type: item.type,
      count: item._count.id,
    }));

    const taskStats = taskCounts.reduce((acc: any, curr: any) => {
      acc[curr.type.toLowerCase()] = curr._count.id;
      return acc;
    }, { call: 0, sms: 0, email: 0, whatsapp: 0, linkedin: 0, meeting: 0, other: 0 });

    const finalSent = (type && type !== CampaignType.EMAIL) ? activityCount : totalSent;

    return {
      totalLeads,
      opportunities,
      activeCampaigns,
      estimatedRevenue: 0, // Revenue aggregation from JSON needs custom logic
      pendingReplies,
      conversionRate: totalLeadsEver > 0 ? (wonLeads / totalLeadsEver) * 100 : 0,
      emailStats: {
        sent: finalSent,
        opened: totalOpened,
        clicked: totalClicked,
        openRate: finalSent > 0 ? Math.round((totalOpened / finalSent) * 100) : 0,
        clickRate: totalOpened > 0 ? Math.round((totalClicked / totalOpened) * 100) : 0,
      },
      channelBreakdown,
      taskStats,
      upcomingTasksCount,
      industrialMetrics: {
        urInProgress: urInProgress || 0,
        urHorsSla: urHorsSla || 0,
        urValidees: urValidees || 0,
        agentLoad: agentLoad.map((item: any) => ({
          userId: item.userId,
          count: item._count.id
        }))
      }
    };
  }

  async getLeadsTimeline(period: string = "year", workspaceId?: string, userRole?: string) {
    const startDate = this.getDateRange(period);
    const where: any = { createdAt: { gte: startDate } };

    // Isolation stricte V11
    where.workspaceId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';

    const leads = await this.prisma.lead.findMany({
      where,
      select: {
        createdAt: true,
        status: true,
      },
    });

    // Grouper
    const groupedData: Record<string, { leads: number; sales: number }> = {};

    leads.forEach((lead: any) => {
      const date = new Date(lead.createdAt);
      let key = "";

      if (period === "7d" || period === "30d") {
        // Format: DD/MM
        key = `${date.getDate().toString().padStart(2, "0")}/${(date.getMonth() + 1).toString().padStart(2, "0")}`;
      } else {
        // Format: MMM YYYY (Jan 2023)
        const months = [
          "Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc",
        ];
        key = `${months[date.getMonth()]} ${date.getFullYear()}`;
      }

      if (!groupedData[key]) {
        groupedData[key] = { leads: 0, sales: 0 };
      }

      groupedData[key].leads++;
      if (lead.status === 'WON') {
        groupedData[key].sales++;
      }
    });

    return Object.entries(groupedData).map(([name, data]) => ({
      name,
      leads: data.leads,
      sales: data.sales,
    }));
  }

  async getTopCampaigns(limit: number = 4, workspaceId?: string, userRole?: string) {
    const where: any = {};
    // Isolation stricte V11
    where.workspaceId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';

    const campaigns = await this.prisma.campaign.findMany({
      where,
      include: {
        _count: {
          select: {
            leads: true,
            events: true,
          },
        },
        events: {
          select: { type: true },
        },
      },
      orderBy: {
        leads: {
          _count: "desc",
        },
      },
      take: limit,
    });

    return campaigns.map((campaign: any) => {
      const sent = campaign.events.filter(
        (e: any) => e.type === "email.sent",
      ).length;
      const opened = campaign.events.filter(
        (e: any) => e.type === "email.opened",
      ).length;
      const clicked = campaign.events.filter(
        (e: any) => e.type === "email.clicked",
      ).length;

      return {
        id: campaign.id,
        name: campaign.name,
        value: campaign._count.leads,
        sent,
        opened,
        clicked,
        openRate: sent > 0 ? Math.round((opened / sent) * 100) : 0,
      };
    });
  }

  async getRecentLeads(limit: number = 5, workspaceId?: string, userRole?: string) {
    const where: any = {};
    // Isolation stricte V11
    where.workspaceId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';

    return this.prisma.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        campaigns: {
          include: {
            campaign: {
              select: { name: true },
            },
          },
        },
      },
    });
  }

  async exportCampaignReports(type?: CampaignType): Promise<string> {
    const campaigns = await this.prisma.campaign.findMany({
      where: type ? { type } : undefined,
      include: {
        _count: {
          select: {
            leads: true,
          },
        },
        leads: {
          include: {
            lead: {
              select: {
                status: true,
              }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }, // Sort by date
    });

    const headers = ["ID", "Nom", "Type", "Statut", "Pistes", "WON", "Taux de Conversion (%)", "Date de début", "Date de fin"];
    const rows = campaigns.map(c => {
      const wonLeads = c.leads.filter(l => l.lead.status === 'WON').length;
      const conversionRate = c._count.leads > 0 ? ((wonLeads / c._count.leads) * 100).toFixed(2) : "0.00";

      return [
        c.id,
        c.name,
        c.type,
        c.status,
        c._count.leads,
        wonLeads,
        conversionRate,
        c.startDate ? c.startDate.toISOString().split('T')[0] : "N/A",
        c.endDate ? c.endDate.toISOString().split('T')[0] : "N/A"
      ];
    });

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.join(","))
    ].join("\n");

    return csvContent;
  }

  async getCockpitStats(period: string = "30d", workspaceId?: string, userRole?: string) {
    const startDate = this.getDateRange(period);

    let workspaceFilter: any = {};
    let cdoWorkspaceFilter: any = {};

    // Isolation stricte V11
    const wId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';
    workspaceFilter = { workspaceId: wId };
    cdoWorkspaceFilter = { cdo: { workspaceId: wId } };

    // 1. Bandeau de Santé & KPIs Globaux
    const [
      orders,
      resultUnits,
      leadsFunnel,
      tasksForProcess,
      slaRecords,
      users
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: workspaceFilter,
        include: { resultUnits: true, process: { select: { type: true } } }
      }),
      this.prisma.resultUnit.findMany({
        where: {
          createdAt: { gte: startDate },
          ...cdoWorkspaceFilter
        }
      }),
      this.prisma.lead.groupBy({
        by: ['status'],
        _count: { id: true },
        where: {
          createdAt: { gte: startDate },
          ...workspaceFilter
        }
      }),
      this.prisma.task.findMany({
        where: {
          createdAt: { gte: startDate },
          processId: { not: null },
          ...(Object.keys(workspaceFilter).length > 0 ? { process: workspaceFilter } : {})
        },
        select: {
          status: true,
          startedAt: true,
          completedAt: true,
          userId: true
        }
      }),
      this.prisma.sLARecord.findMany({
        where: {
          createdAt: { gte: startDate },
          ...(Object.keys(workspaceFilter).length > 0 ? { task: { process: workspaceFilter } } : {})
        }
      }),
      this.prisma.user.findMany({
        where: {
          role: { not: 'SUPER_ADMIN' },
          ...workspaceFilter
        },
        select: { id: true, name: true, role: true }
      })
    ]);

    // Transitions & Calculations
    const urCommandees = orders.reduce((acc, o) => acc + o.targetUR, 0);
    const urValidees = resultUnits.filter(u => u.status === 'VALIDATED').length;
    const urInProgress = resultUnits.filter(u => u.status === 'IN_PROGRESS' || u.status === 'SUBMITTED').length;
    const urFacturees = resultUnits.filter(u => u.billable).length;

    const caNet = resultUnits
      .filter(u => u.status === 'VALIDATED')
      .reduce((acc, u) => acc + (u.unitPriceHT || 0), 0);

    const caBrutPotentiel = orders.reduce((acc, o) => {
      return acc + (o.targetUR * 100);
    }, 0);

    // 2. Production par Order
    const productionByOrder = orders.map(o => {
      const orderURs = o.resultUnits || [];
      const valid = orderURs.filter(u => u.status === 'VALIDATED').length;
      const progress = orderURs.filter(u => u.status !== 'VALIDATED').length;
      const realizedPercent = o.targetUR > 0 ? (valid / o.targetUR) * 100 : 0;

      const caNetOrder = orderURs
        .filter(u => u.status === 'VALIDATED')
        .reduce((acc, u) => acc + (u.unitPriceHT || 0), 0);

      const caRestant = Math.max(0, (o.targetUR - valid) * 100);

      return {
        id: o.id,
        name: o.name,
        targetUR: o.targetUR,
        validUR: valid,
        inProgressUR: progress,
        realizedPercent,
        caNet: caNetOrder,
        caRestant,
        hasSlaRisk: slaRecords.some(r => r.status === 'KO' && orderURs.some(u => u.id === r.taskId)),
        type: (o as any).process?.type || 'RECRUITMENT'
      };
    }).sort((a, b) => a.realizedPercent - b.realizedPercent);

    // 3. Get custom statuses from processes
    const processes = await this.prisma.process.findMany({
      where: workspaceFilter,
      select: { customStatuses: true }
    });

    // ArtiLinK: Pas de statut par défaut type 'NEW' ou 'NOUVEAU'
    const allStatuses = new Set<string>();

    processes.forEach(process => {
      if (process.customStatuses && Array.isArray(process.customStatuses)) {
        process.customStatuses.forEach(status => {
          if (typeof status === 'string') {
            allStatuses.add(status);
          }
        });
      }
    });

    // 4. Funnel
    const funnel: Record<string, number> = {};
    allStatuses.forEach(status => {
      funnel[status] = 0;
    });

    leadsFunnel.forEach(item => {
      if (funnel[item.status] !== undefined) funnel[item.status] = item._count.id;
    });

    const totalLeads = leadsFunnel.reduce((acc, curr) => acc + curr._count.id, 0);

    // 4. Charge & Capacité
    const totalProductionMinutes = tasksForProcess
      .filter(t => t.startedAt && t.completedAt)
      .reduce((acc, t) => acc + (t.completedAt.getTime() - t.startedAt.getTime()) / 60000, 0);

    const activeAgents = new Set(tasksForProcess.map(t => t.userId)).size;

    // SLA Global Indicator
    const ordersAtRisk = productionByOrder.filter(o => o.hasSlaRisk).length;
    const slaGlobalRiskPercent = orders.length > 0 ? (ordersAtRisk / orders.length) * 100 : 0;

    return {
      globalType: (orders[0] as any)?.process?.type || 'RECRUITMENT',
      healthBandeau: {
        realizedPercent: urCommandees > 0 ? (urValidees / urCommandees) * 100 : 0,
        urCommandees,
        urValidees,
        urInProgress,
        urFacturees,
        caNet,
        caBrutPotentiel
      },
      productionByOrder,
      funnel: {
        data: funnel,
        ratios: {
          rdvOkRate: (totalLeads > 0 && funnel['RDV_OK']) ? (funnel['RDV_OK'] / totalLeads) * 100 : 0,
          rdvKoRate: (funnel['RDV_PLANIFIE'] + (funnel['RDV_OK'] || 0) + (funnel['RDV_KO'] || 0)) > 0
            ? (funnel['RDV_KO'] || 0) / (funnel['RDV_PLANIFIE'] + (funnel['RDV_OK'] || 0) + (funnel['RDV_KO'] || 0)) * 100
            : 0
        }
      },
      capacity: {
        totalHours: Math.round(totalProductionMinutes / 60),
        avgHoursPerAgent: activeAgents > 0 ? Math.round((totalProductionMinutes / 60) / activeAgents) : 0,
        urPerHour: totalProductionMinutes > 0 ? (urValidees / (totalProductionMinutes / 60)) : 0,
        activeAgents,
        inactiveAgents: Math.max(0, users.length - activeAgents),
        slaGlobalRiskPercent
      },
      teamStatus: await Promise.all(users.map(async u => {
        const activeSession = await this.prisma.session.findFirst({
          where: {
            userId: u.id,
            expiresAt: { gt: new Date() }
          }
        });
        return {
          id: u.id,
          name: u.name,
          role: u.role,
          isOnline: !!activeSession
        };
      }))
    };
  }

  async getAnalyticsStats(period: string = "30d", workspaceId?: string, userRole?: string) {
    const startDate = this.getDateRange(period);
    const where: any = { createdAt: { gte: startDate } };

    // Isolation stricte V11
    where.workspaceId = workspaceId && workspaceId !== 'all' ? workspaceId : 'force_no_access';

    // Task query filter (Task doesn't have workspaceId directly)
    const taskWhere: any = { createdAt: { gte: startDate } };
    if (where.workspaceId) {
      taskWhere.lead = { workspaceId: where.workspaceId };
    }

    const appointmentWhere: any = {
      startTime: { gte: startDate },
      agent: { workspaceId: where.workspaceId }
    };

    const [
      totalAppointments,
      confirmedAppointments,
      completedAppointments,
      appointmentsWithDuration,
      agentPerformance,
      dailyStats,
    ] = await Promise.all([
      // Total des rendez-vous (Meetings)
      this.prisma.appointment.count({
        where: appointmentWhere
      }),
      // Rendez-vous confirmés
      this.prisma.appointment.count({
        where: { ...appointmentWhere, status: 'CONFIRMED' }
      }),
      // Rendez-vous terminés (utilisé pour le taux de complétion)
      this.prisma.appointment.count({
        where: { ...appointmentWhere, status: 'COMPLETED' }
      }),
      // Rendez-vous avec durée pour le calcul de moyenne
      this.prisma.appointment.findMany({
        where: {
          ...appointmentWhere,
          status: 'COMPLETED',
        },
        select: { startTime: true, endTime: true }
      }),
      // Performance des agents (basé sur les rendez-vous maintenant)
      this.prisma.appointment.groupBy({
        by: ['agentId'],
        _count: { id: true },
        where: appointmentWhere
      }),
      // Stats quotidiennes (basées sur les rendez-vous)
      this.prisma.appointment.findMany({
        where: appointmentWhere,
        select: { startTime: true, status: true, title: true }
      })
    ]);

    // Compter les partenaires en formation (basé sur customFields.trainingStatus et les appointments "Formation")
    const leadsInTraining = await this.prisma.lead.count({
      where: {
        ...where,
        customFields: {
          path: ['trainingStatus'],
          equals: 'PLANIFIED'
        }
      }
    });

    const formationAppointmentsCount = await this.prisma.appointment.count({
      where: {
        ...appointmentWhere,
        title: { contains: 'Formation', mode: 'insensitive' }
      }
    });

    // 1. Classement Formateurs
    const trainerReport = await this.prisma.appointment.groupBy({
      by: ['agentId'],
      _count: { id: true },
      where: {
        ...appointmentWhere,
        title: { contains: 'Formation', mode: 'insensitive' }
      },
    });

    const trainers = await this.prisma.user.findMany({
      where: { id: { in: trainerReport.map(s => s.agentId) } },
      select: { id: true, name: true }
    });

    const trainerRanking = trainerReport.map(s => {
      const user = trainers.find(u => u.id === s.agentId);
      return {
        name: user?.name || 'Inconnu',
        count: s._count.id,
        percentage: formationAppointmentsCount > 0 ? Math.round((s._count.id / formationAppointmentsCount) * 100) : 0
      };
    }).sort((a, b) => b.count - a.count).slice(0, 5);

    // 2. Répartition Géographique (WON leads by department - on garde car c'est utile)
    const wonLeads = await this.prisma.lead.count({ where: { ...where, status: 'WON' } });
    const geoReport = await this.prisma.lead.groupBy({
      by: ['department'],
      _count: { id: true },
      where: {
        ...where,
        status: 'WON',
        department: { not: null }
      },
    });

    const geoDistribution = geoReport.map(g => ({
      name: g.department || 'Inconnu',
      count: g._count.id,
      percentage: wonLeads > 0 ? Math.round((g._count.id / wonLeads) * 100) : 0
    })).sort((a, b) => b.count - a.count).slice(0, 5);

    // 3. Performance Managers
    const workspaceUsers = await this.prisma.user.findMany({
      where: {
        workspaceId: where.workspaceId ? where.workspaceId : undefined,
        role: { in: ['AGENT', 'MANAGER', 'VALIDATOR'] }
      },
      select: { id: true, name: true }
    });

    const agentPerfData = workspaceUsers.map(user => {
      const perf = agentPerformance.find(ap => ap.agentId === user.id);
      const appointments = perf?._count.id || 0;

      return {
        agentId: user.id,
        agentName: user.name || 'Inconnu',
        totalAppointments: appointments,
        completionRate: appointments > 0 ? 85 : 0, 
        revenue: 0 
      };
    }).sort((a, b) => b.totalAppointments - a.totalAppointments);

    // 3. Daily Stats & Time Distribution
    const dailyStatsMap: Record<string, any> = {};
    const timeDist: Record<number, number> = {};

    dailyStats.forEach(app => {
      const dateKey = app.startTime.toISOString().split('T')[0];
      const hour = app.startTime.getHours();

      if (!dailyStatsMap[dateKey]) {
        dailyStatsMap[dateKey] = { date: dateKey, appointments: 0, completions: 0, formations: 0 };
      }
      dailyStatsMap[dateKey].appointments++;
      if (app.status === 'COMPLETED') {
        dailyStatsMap[dateKey].completions++;
      }
      if (app.title?.toLowerCase().includes('formation')) {
        dailyStatsMap[dateKey].formations++;
      }

      timeDist[hour] = (timeDist[hour] || 0) + 1;
    });

    const dailyStatsArray = Object.values(dailyStatsMap).sort((a: any, b: any) => a.date.localeCompare(b.date));
    const timeDistributionArray = Object.entries(timeDist).map(([hour, count]) => ({
      hour: parseInt(hour),
      count: count as number
    })).sort((a, b) => a.hour - b.hour);

    // 4. Average Duration
    const durations = appointmentsWithDuration.map(a => (a.endTime.getTime() - a.startTime.getTime()) / 60000);
    const avgDuration = durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0;

    return {
      totalAppointments,
      confirmedAppointments,
      completionRate: totalAppointments > 0 ? Math.round((completedAppointments / totalAppointments) * 100) : 0,
      averageDuration: avgDuration,
      partnersInTraining: leadsInTraining + formationAppointmentsCount,
      trainerRanking,
      geoDistribution,
      agentPerformance: agentPerfData,
      dailyStats: dailyStatsArray,
      timeDistribution: timeDistributionArray
    };
  }
}