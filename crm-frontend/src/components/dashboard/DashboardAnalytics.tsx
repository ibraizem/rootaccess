import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiService } from '../../services/api';
import { motion } from 'framer-motion';
import {
  TrendingUp,
  Users,
  Calendar,
  Clock,
  Target,
  Activity,
  BarChart3,
  PieChart,
  ArrowUp,
  ArrowDown,
  Filter,
  Download,
  Eye,
  GraduationCap
} from 'lucide-react';
import { Card } from '../ui/Card';
import { cn } from '../../lib/utils';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import { getWorkflowTerm } from '../../lib/workflowTerms';
import { useProcess } from '../../contexts/ProcessContext';

interface AnalyticsData {
  totalAppointments: number;
  confirmedAppointments: number;
  completionRate: number;
  averageDuration: number;
  partnersInTraining: number;
  trainerRanking: Array<{
    name: string;
    count: number;
    percentage: number;
  }>;
  geoDistribution: Array<{
    name: string;
    count: number;
    percentage: number;
  }>;
  agentPerformance: Array<{
    agentId: string;
    agentName: string;
    totalAppointments: number;
    completionRate: number;
  }>;
  dailyStats: Array<{
    date: string;
    appointments: number;
    completions: number;
    formations: number;
  }>;
  timeDistribution: Array<{
    hour: number;
    count: number;
  }>;
}

interface DashboardAnalyticsProps {
  workspaceId: string;
  period: '7d' | '30d' | 'year';
}

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  workspaceId,
  period,
}) => {
  const [selectedMetric, setSelectedMetric] = useState<'overview' | 'agents' | 'services'>('overview');
  const [dateRange, setDateRange] = useState({
    start: startOfDay(subDays(new Date(), period === '7d' ? 7 : period === '30d' ? 30 : 365)),
    end: endOfDay(new Date()),
  });
  const { processes, activeProcessId } = useProcess();
  const activeProcess = processes.find(p => p.id === activeProcessId);
  const terms = getWorkflowTerm(activeProcess?.type);

  const { data: analyticsData, isLoading } = useQuery({
    queryKey: ['analytics-stats', period, workspaceId],
    queryFn: () => apiService.getAnalyticsStats(period, workspaceId === 'all' ? undefined : workspaceId),
    refetchInterval: 300000, // 5 minutes
  });

  if (isLoading || !analyticsData) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const MetricCard = ({ title, value, icon, color }: {
    title: string;
    value: string | number;
    icon: React.ReactNode;
    color: 'blue' | 'green' | 'amber' | 'slate';
  }) => {
    const colorClasses = {
      blue: 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-50 dark:text-blue-600 dark:border-blue-200',
      green: 'bg-green-50 text-green-600 border-green-200 dark:bg-green-50 dark:text-green-600 dark:border-green-200',
      amber: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-50 dark:text-amber-600 dark:border-amber-200',
      slate: 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-50 dark:text-slate-600 dark:border-slate-200',
    };

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="h-full"
      >
        <Card className="p-3 border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className={cn("p-2 rounded-lg transition-colors", colorClasses[color])}>
            {icon}
          </div>
          <div>
            <div className="text-[11px] font-black text-slate-900 dark:text-slate-100">{value}</div>
            <div className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-tighter mt-1">{title}</div>
          </div>
        </Card>
      </motion.div>
    );
  };

  const renderOverview = () => (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Meetings"
          value={analyticsData.totalAppointments}
          icon={<Calendar className="h-4 w-4" />}
          color="blue"
        />
        <MetricCard
          title="Taux de complétion"
          value={`${analyticsData.completionRate}%`}
          icon={<Target className="h-4 w-4" />}
          color="green"
        />
        <MetricCard
          title="Durée moyenne"
          value={`${analyticsData.averageDuration} min`}
          icon={<Clock className="h-4 w-4" />}
          color="amber"
        />
        <MetricCard
          title="Total Formations"
          value={analyticsData.partnersInTraining}
          icon={<GraduationCap className="h-4 w-4" />}
          color="slate"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Trends */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tendances quotidiennes</h3>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <select className="text-[9px] font-black uppercase tracking-tighter border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                <option>30 derniers jours</option>
                <option>7 derniers jours</option>
                <option>3 derniers mois</option>
              </select>
            </div>
          </div>

          <div className="h-64 flex items-end justify-between gap-2">
            {analyticsData.dailyStats.slice(-14).map((day, index) => {
              const maxVal = Math.max(...analyticsData.dailyStats.map(d => d.appointments), 10);
              return (
                <div key={index} className="flex-1 flex flex-col items-center group relative">
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[8px] font-black p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-none whitespace-nowrap">
                    {day.appointments} RDV / {day.formations || 0} FORM.
                  </div>
                  <div className="w-full flex flex-col justify-end gap-0.5" style={{ height: '100%' }}>
                    <div
                      className="w-full bg-blue-600 rounded-t"
                      style={{
                        height: `${(day.appointments / maxVal) * 100}%`,
                        minHeight: '2px'
                      }}
                    />
                    {day.formations > 0 && (
                      <div
                        className="w-full bg-slate-400 dark:bg-slate-500 rounded-t"
                        style={{
                          height: `${(day.formations / maxVal) * 100}%`,
                          minHeight: '2px'
                        }}
                      />
                    )}
                  </div>
                  <div className="text-[8px] font-bold text-slate-500 mt-2 rotate-45 origin-left">
                    {format(new Date(day.date), 'd MMM')}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Time Distribution */}
        <Card className="p-3 border-slate-200 dark:border-slate-800">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Distribution horaire</h3>

          <div className="h-64 flex items-end justify-between gap-1">
            {analyticsData.timeDistribution.map((slot, index) => (
              <div key={index} className="flex-1 flex flex-col items-center">
                <div
                  className="w-full bg-blue-400 dark:bg-blue-500 rounded-t"
                  style={{
                    height: `${(slot.count / 20) * 100}%`,
                    minHeight: '4px'
                  }}
                />
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  {slot.hour}h
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Top Services */}
      <Card className="p-3 border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Classement formateur</h3>
          <Download className="h-4 w-4 text-slate-400 cursor-pointer hover:text-slate-600" />
        </div>

        <div className="space-y-4">
          {analyticsData.trainerRanking.map((trainer, index) => (
            <div key={index} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                  <span className="text-[10px] font-bold text-blue-600">{index + 1}</span>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-900 dark:text-slate-100">{trainer.name}</div>
                  <div className="text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-tighter">{trainer.count} sessions</div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="font-black text-slate-900 dark:text-slate-100 text-[10px]">{trainer.percentage}%</div>
                  <div className="text-[8px] text-slate-500 dark:text-slate-400 uppercase font-black tracking-tighter">PART</div>
                </div>
                <div className="w-16 bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                  <div
                    className="bg-blue-500 h-2 rounded-full"
                    style={{ width: `${trainer.percentage}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderAgents = () => (
    <div className="space-y-6">
      <Card className="p-3 border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Performance des agents</h3>
          <Link
            to="/appointments"
            className="flex items-center gap-2 hover:bg-slate-100 px-2 py-1 rounded transition-colors"
          >
            <Eye className="h-4 w-4 text-slate-400" />
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-tight">Détails</span>
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="text-left py-2 px-3 text-[10px] font-black text-slate-500 uppercase tracking-tighter">Agent</th>
                <th className="text-right py-2 px-3 text-[10px] font-black text-slate-500 uppercase tracking-tighter">Rendez-vous</th>
                <th className="text-right py-2 px-3 text-[10px] font-black text-slate-500 uppercase tracking-tighter">Taux complétion</th>
                <th className="text-center py-2 px-3 text-[10px] font-black text-slate-500 uppercase tracking-tighter">Performance</th>
              </tr>
            </thead>
            <tbody>
              {analyticsData.agentPerformance.map((agent, index) => (
                <tr key={agent.agentId} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center text-white text-[9px] font-black">
                        {agent.agentName.split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-slate-900 dark:text-slate-100">{agent.agentName}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right py-2 px-3 text-[10px] font-bold text-slate-900 dark:text-slate-100 tabular-nums">{agent.totalAppointments}</td>
                  <td className="text-right py-2 px-3">
                    <div className="flex items-center justify-end gap-2 text-slate-900 dark:text-slate-100">
                      <span className="font-bold text-[10px]">{agent.completionRate}%</span>
                      <div className={`w-2 h-2 rounded-full ${agent.completionRate >= 90 ? 'bg-green-500' :
                        agent.completionRate >= 80 ? 'bg-amber-500' : 'bg-red-500'
                        }`} />
                    </div>
                  </td>

                  <td className="text-center py-2 px-3">
                    <div className="flex items-center justify-center opacity-30 hover:opacity-100">
                      <BarChart3 className="h-3 w-3 text-blue-500" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );

  const renderServices = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Services Pie Chart */}
        <Card className="p-3 border-slate-200 dark:border-slate-800">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">répartition géo des {terms.units} {terms.validation}s</h3>

          <div className="relative h-64 flex items-center justify-center">
            {/* Simple pie chart visualization */}
            <div className="w-48 h-48 relative">
              {analyticsData.geoDistribution.map((geo, index) => {
                const colors = ['bg-blue-600', 'bg-green-600', 'bg-amber-600', 'bg-slate-600', 'bg-blue-800'];
                const angle = (geo.percentage / 100) * 360;
                const previousAngle = analyticsData.geoDistribution
                  .slice(0, index)
                  .reduce((sum, s) => sum + (s.percentage / 100) * 360, 0);

                return (
                  <div
                    key={geo.name}
                    className={`absolute inset-0 ${colors[index % colors.length]}`}
                    style={{
                      clipPath: `polygon(50% 50%, ${50 + 50 * Math.cos((previousAngle - 90) * Math.PI / 180)}% ${50 + 50 * Math.sin((previousAngle - 90) * Math.PI / 180)}%, ${50 + 50 * Math.cos((previousAngle + angle - 90) * Math.PI / 180)}% ${50 + 50 * Math.sin((previousAngle + angle - 90) * Math.PI / 180)}%)`,
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-6 space-y-2">
            {analyticsData.geoDistribution.map((geo, index) => {
              const colors = ['bg-blue-600', 'bg-green-600', 'bg-amber-600', 'bg-slate-600', 'bg-blue-800'];
              return (
                <div key={geo.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded ${colors[index % colors.length]}`} />
                    <span className="text-sm text-slate-700 dark:text-slate-300">{geo.name}</span>
                  </div>
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{geo.percentage}%</span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Service Metrics */}
        <Card className="p-3 border-slate-200 dark:border-slate-800">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Performances managers</h3>

          <div className="space-y-4">
            {analyticsData.trainerRanking.map((trainer, index) => (
              <div key={trainer.name} className="border-l-4 border-blue-500 pl-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[10px] font-black text-slate-900 dark:text-slate-100 uppercase tracking-widest">{trainer.name}</h4>
                  <span className="text-[9px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-tighter">{trainer.count} FORMATIONS</span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-[10px]">
                  <div>
                    <span className="text-slate-500 uppercase font-bold tracking-tighter">Volume training:</span>
                    <span className="font-black ml-1 text-primary-600">{trainer.count}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase font-bold tracking-tighter">Part:</span>
                    <span className="font-black ml-1 text-primary-600">{trainer.percentage}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Metric Selector (Harmonized with Primary Tabs) */}
      <div className="flex gap-4 border-b border-slate-200 dark:border-slate-800 -mx-6 px-6 mb-2">
        {[
          { id: 'overview', label: 'Vue d\'ensemble', icon: <Activity /> },
          { id: 'agents', label: 'Agents', icon: <Users /> },
          { id: 'services', label: 'Managers', icon: <PieChart /> },
        ].map((metric) => (
          <button
            key={metric.id}
            onClick={() => setSelectedMetric(metric.id as any)}
            className={cn(
              "pb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all transition-colors",
              selectedMetric === metric.id
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            {React.isValidElement(metric.icon) && React.cloneElement(metric.icon as React.ReactElement<{ className: string }>, { className: 'h-3.5 w-3.5' })}
            {metric.label}
          </button>
        ))}
      </div>

      {/* Render selected metric view */}
      {selectedMetric === 'overview' && renderOverview()}
      {selectedMetric === 'agents' && renderAgents()}
      {selectedMetric === 'services' && renderServices()}
    </div>
  );
};
