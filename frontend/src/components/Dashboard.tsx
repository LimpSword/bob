import React, { useState, useEffect } from 'react';
import {
  Search,
  Bell,
  Plus,
  Zap,
  Cpu,
  Activity,
  Server,
  Database,
  Filter,
  ChevronDown
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ResourceCard } from './ResourceCards';
import { SpendTrendChart, ServiceBreakdownChart, CloudDistributionChart } from './Charts';
import { Recommendations } from './Intelligence';
import { AIMonitorPanel } from './AIMonitorPanel';
import { AIChat } from './AIChat';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { fetchDashboardSummary, fetchMetricsSummary } from '../api';
import { useAgentStream } from '../hooks/useAgentStream';
import type { MetricSummary, DashboardSummary, RecommendationFinding } from '../types';

const METRIC_CONFIG: Record<string, { title: string; icon: any; color: string }> = {
  CPUUtilization: { title: 'CPU Usage', icon: Cpu, color: '#06b6d4' },
  MemoryUtilization: { title: 'Memory Usage', icon: Activity, color: '#a855f7' },
  GPUUtilization: { title: 'GPU Usage', icon: Database, color: '#3b82f6' },
};

// Fallback static data for when API has no metric data
const fallbackMetrics = [
  { time: '0:00', value: 65 }, { time: '1:00', value: 52 }, { time: '2:00', value: 58 },
  { time: '3:00', value: 55 }, { time: '4:00', value: 68 }, { time: '5:00', value: 62 },
  { time: '6:00', value: 72 }, { time: '7:00', value: 65 }, { time: '8:00', value: 75 },
  { time: '9:00', value: 68 }, { time: '10:00', value: 70 }, { time: '11:00', value: 78 },
  { time: '12:00', value: 72 }, { time: '13:00', value: 75 }, { time: '14:00', value: 82 },
  { time: '15:00', value: 75 }, { time: '16:00', value: 78 }, { time: '17:00', value: 70 },
  { time: '18:00', value: 75 }, { time: '19:00', value: 82 }, { time: '20:00', value: 78 },
  { time: '21:00', value: 72 }, { time: '22:00', value: 75 }, { time: '23:00', value: 68 },
];

function buildResourceCard(metric: MetricSummary | undefined, fallbackTitle: string, fallbackIcon: any, fallbackColor: string) {
  if (!metric || metric.data.length === 0) {
    const values = fallbackMetrics.map(d => d.value);
    const current = values[values.length - 1];
    const peak = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const min = Math.min(...values);
    return {
      title: fallbackTitle, subtitle: 'Last 24 hours', icon: fallbackIcon, color: fallbackColor,
      value: `${current.toFixed(1)}%`,
      change: '+0.0%', changeType: 'increase' as const,
      data: fallbackMetrics,
      stats: [{ label: 'Peak', value: `${peak.toFixed(1)}%` }, { label: 'Avg', value: `${avg.toFixed(1)}%` }, { label: 'Min', value: `${min.toFixed(1)}%` }],
    };
  }
  const changeVal = metric.current - metric.avg;
  return {
    title: METRIC_CONFIG[metric.metric_name]?.title || metric.metric_name,
    subtitle: 'Last 24 hours',
    icon: METRIC_CONFIG[metric.metric_name]?.icon || Cpu,
    color: METRIC_CONFIG[metric.metric_name]?.color || '#06b6d4',
    value: `${metric.current.toFixed(1)}%`,
    change: `${changeVal >= 0 ? '+' : ''}${changeVal.toFixed(1)}%`,
    changeType: changeVal >= 0 ? 'increase' as const : 'decrease' as const,
    data: metric.data,
    stats: [
      { label: 'Peak', value: `${metric.peak.toFixed(1)}%` },
      { label: 'Avg', value: `${metric.avg.toFixed(1)}%` },
      { label: 'Min', value: `${metric.min.toFixed(1)}%` },
    ],
  };
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('problems');
  const [showFilters, setShowFilters] = useState(false);
  const [metricCards, setMetricCards] = useState<ReturnType<typeof buildResourceCard>[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const agentStream = useAgentStream();

  useEffect(() => {
    fetchMetricsSummary(1)
      .then((metrics) => {
        const cpu = metrics.find(m => m.metric_name === 'CPUUtilization');
        const mem = metrics.find(m => m.metric_name === 'MemoryUtilization');
        const gpu = metrics.find(m => m.metric_name === 'GPUUtilization');
        // Use any remaining metric for server load, or undefined
        const serverLoad = metrics.find(m => !['CPUUtilization', 'MemoryUtilization', 'GPUUtilization'].includes(m.metric_name));

        setMetricCards([
          buildResourceCard(cpu, 'CPU Usage', Cpu, '#06b6d4'),
          buildResourceCard(mem, 'Memory Usage', Activity, '#a855f7'),
          buildResourceCard(gpu, 'GPU Usage', Database, '#3b82f6'),
          buildResourceCard(serverLoad, 'Server Load', Server, '#f97316'),
        ]);
      })
      .catch((err) => {
        console.error('Failed to fetch metrics summary:', err);
        setMetricCards([
          buildResourceCard(undefined, 'CPU Usage', Cpu, '#06b6d4'),
          buildResourceCard(undefined, 'Memory Usage', Activity, '#a855f7'),
          buildResourceCard(undefined, 'GPU Usage', Database, '#3b82f6'),
          buildResourceCard(undefined, 'Server Load', Server, '#f97316'),
        ]);
      });

    fetchDashboardSummary()
      .then(setDashboard)
      .catch((err) => console.error('Failed to fetch dashboard summary:', err));
  }, []);

  return (
    <div className="flex h-screen bg-[#030303] text-zinc-300 font-sans overflow-hidden relative">
      {/* Background Lighting System */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[20%] -left-[10%] w-[60%] h-[60%] bg-cyan-glow/20 rounded-full blur-[120px] animate-float-cyan" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[60%] h-[60%] bg-purple-glow/20 rounded-full blur-[120px] animate-float-purple" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40%] h-[40%] bg-green-glow/10 rounded-full blur-[100px] animate-breathe" />
        <div className="absolute inset-0 noise-overlay" />
      </div>

      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 border-b border-white/[0.08] flex items-center justify-between px-8 bg-white/[0.02] backdrop-blur-xl z-20">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Live</span>
            </div>
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Search resources, costs, or anomalies..."
                className="w-full bg-white/[0.05] border border-white/[0.1] rounded-lg py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-zinc-600"
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button className="p-2 text-zinc-500 hover:text-white transition-colors relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-[#0A0A0A]" />
            </button>
            <div className="h-8 w-px bg-white/10 mx-2" />
            <button className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-lg shadow-indigo-500/20">
              <Plus className="w-4 h-4" />
              New Report
            </button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="max-w-7xl mx-auto"
            >
              {activeTab === 'problems' ? (
                <>
                  {/* Page Title & Filter Toggle */}
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
                        <Server className="w-6 h-6 text-indigo-400" />
                      </div>
                      <div>
                        <h1 className="text-2xl font-bold text-white tracking-tight">Investigation</h1>
                        <p className="text-zinc-500 text-xs font-medium">Real-time monitoring across all resources</p>
                      </div>
                    </div>

                    <button
                      onClick={() => setShowFilters(!showFilters)}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all font-bold text-sm",
                        showFilters
                          ? "bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/20"
                          : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                      )}
                    >
                      <Filter className="w-4 h-4" />
                      Filters
                    </button>
                  </div>

                  {/* Filter Options Bar */}
                  <AnimatePresence>
                    {showFilters && (
                      <motion.div
                        initial={{ height: 0, opacity: 0, marginBottom: 0 }}
                        animate={{ height: 'auto', opacity: 1, marginBottom: 32 }}
                        exit={{ height: 0, opacity: 0, marginBottom: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="glass-card rounded-2xl p-6 border-white/[0.05] bg-white/[0.01]">
                          <div className="flex items-center gap-2 mb-4">
                            <Filter className="w-3.5 h-3.5 text-indigo-400" />
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Filter Options</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                            {[
                              { label: 'Team', options: 'All Teams' },
                              { label: 'Environment', options: 'All Environments' },
                              { label: 'Cloud Provider', options: 'All Providers' },
                              { label: 'Region', options: 'All Regions' },
                              { label: 'Service Type', options: 'All Services' },
                            ].map((filter, i) => (
                              <div key={i} className="space-y-2">
                                <label className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider ml-1">{filter.label}</label>
                                <div className="relative group">
                                  <select className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl py-2.5 px-4 text-xs text-zinc-300 appearance-none focus:outline-none focus:border-indigo-500/50 transition-all cursor-pointer group-hover:bg-white/[0.05]">
                                    <option>{filter.options}</option>
                                  </select>
                                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 pointer-events-none group-hover:text-zinc-400 transition-colors" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Resource Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
                    {metricCards.map((card, i) => (
                      <ResourceCard
                        key={i}
                        title={card.title}
                        subtitle={card.subtitle}
                        value={card.value}
                        change={card.change}
                        changeType={card.changeType}
                        icon={card.icon}
                        color={card.color}
                        data={card.data}
                        stats={card.stats}
                      />
                    ))}
                  </div>

                  {/* Main Content Grid - 50/50 Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-[500px] mb-8">
                    {/* Left Column - AI Monitor */}
                    <div className="h-full overflow-hidden">
                      <AIMonitorPanel
                        events={agentStream.events}
                        activeStep={agentStream.activeStep}
                        toolSteps={agentStream.toolSteps}
                        findingsCount={agentStream.findingsCount}
                        isConnected={agentStream.isConnected}
                      />
                    </div>

                    {/* Right Column - AI Assistant */}
                    <div className="h-full overflow-hidden">
                      <AIChat />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Solutions Tab */}
                  <div className="flex items-end justify-between mb-8">
                    <div>
                      <h1 className="text-3xl font-bold text-white tracking-tight mb-1 capitalize">Dashboard</h1>
                      <p className="text-zinc-500 text-sm">Actionable insights to optimize your cloud infrastructure.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6">
                      <div className="glass-card rounded-2xl p-8">
                        <h3 className="text-xl font-bold text-white mb-8 flex items-center gap-3">
                          <Zap className="w-6 h-6 text-indigo-400" />
                          Recommended Actions
                        </h3>
                        <Recommendations data={dashboard?.recommendations} liveRecommendations={agentStream.recommendations} />
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold text-white mb-6 uppercase tracking-wider text-zinc-400">Cost by Service</h3>
                        <ServiceBreakdownChart data={dashboard?.service_spend} />
                      </div>
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold text-white mb-6 uppercase tracking-wider text-zinc-400">Daily Spend Trend</h3>
                        <SpendTrendChart data={dashboard?.daily_spend} />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
