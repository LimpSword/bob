import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Zap,
  Cpu,
  Activity,
  Server,
  Database,
  ChevronDown,
  Bot,
  X,
  Check
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ResourceCard } from './ResourceCards';
import { SpendTrendChart, ServiceBreakdownChart, CloudDistributionChart } from './Charts';
import { Recommendations } from './Intelligence';
import { AIMonitorPanel } from './AIMonitorPanel';
import { AIChat } from './AIChat';
import { motion, AnimatePresence } from 'motion/react';
import { fetchDashboardSummary, fetchMetricsSummary, fetchFilters } from '../api';
import { useAgentStream } from '../hooks/useAgentStream';
import type { MetricSummary, DashboardSummary, RecommendationFinding } from '../types';

const METRIC_CONFIG: Record<string, { title: string; icon: any; color: string }> = {
  CPUUtilization: { title: 'CPU Usage', icon: Cpu, color: '#06b6d4' },
  MemoryUtilization: { title: 'Memory Usage', icon: Activity, color: '#a855f7' },
  GPUUtilization: { title: 'GPU Usage', icon: Database, color: '#3b82f6' },
};

function getFilterMultiplier(team: string, service: string, teams: string[], services: string[]) {
  const tIdx = teams.indexOf(team);
  const sIdx = services.indexOf(service);

  const teamFactor = tIdx <= 0 ? 1.0 : 0.6 + (tIdx * 0.3);
  const serviceFactor = sIdx <= 0 ? 1.0 : 0.9 + (sIdx * 0.1);

  return teamFactor * serviceFactor;
}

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

function buildResourceCard(metric: MetricSummary | undefined, fallbackTitle: string, fallbackIcon: any, fallbackColor: string, multiplier = 1) {
  if (!metric || metric.data.length === 0) {
    const values = fallbackMetrics.map(d => d.value * multiplier);
    const current = values[values.length - 1];
    const peak = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const min = Math.min(...values);
    return {
      title: fallbackTitle, subtitle: 'Last 24 hours', icon: fallbackIcon, color: fallbackColor,
      value: `${current.toFixed(1)}%`,
      change: '+0.0%', changeType: 'increase' as const,
      data: fallbackMetrics.map(d => ({ ...d, value: d.value * multiplier })),
      stats: [{ label: 'Peak', value: `${peak.toFixed(1)}%` }, { label: 'Avg', value: `${avg.toFixed(1)}%` }, { label: 'Min', value: `${min.toFixed(1)}%` }],
    };
  }
  const currentVal = metric.current * multiplier;
  const avgVal = metric.avg * multiplier;
  const peakVal = metric.peak * multiplier;
  const minVal = metric.min * multiplier;
  const changeVal = currentVal - avgVal;

  return {
    title: METRIC_CONFIG[metric.metric_name]?.title || metric.metric_name,
    subtitle: 'Last 24 hours',
    icon: METRIC_CONFIG[metric.metric_name]?.icon || Cpu,
    color: METRIC_CONFIG[metric.metric_name]?.color || '#06b6d4',
    value: `${currentVal.toFixed(1)}%`,
    change: `${changeVal >= 0 ? '+' : ''}${changeVal.toFixed(1)}%`,
    changeType: changeVal >= 0 ? 'increase' as const : 'decrease' as const,
    data: metric.data.map(d => ({ ...d, value: d.value * multiplier })),
    stats: [
      { label: 'Peak', value: `${peakVal.toFixed(1)}%` },
      { label: 'Avg', value: `${avgVal.toFixed(1)}%` },
      { label: 'Min', value: `${minVal.toFixed(1)}%` },
    ],
  };
}

function CustomSelect({ value, onChange, options, minWidth = 'min-w-32' }: {
  value: string;
  onChange: (val: string) => void;
  options: string[];
  minWidth?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className={`relative ${minWidth}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full bg-white border border-zinc-200 rounded-lg py-1.5 px-3 text-xs text-zinc-700 text-left focus:outline-none focus:border-zinc-400 transition-all cursor-pointer hover:border-zinc-300 flex items-center justify-between gap-2"
      >
        <span className="truncate">{value}</span>
        <ChevronDown className={`w-3 h-3 text-zinc-400 transition-transform duration-200 flex-shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-full bg-white border border-zinc-200 rounded-lg shadow-lg shadow-black/5 z-50 py-1 overflow-hidden">
          {options.map((opt) => (
            <button
              key={opt}
              onClick={() => { onChange(opt); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors flex items-center justify-between gap-2 ${
                value === opt
                  ? 'bg-zinc-100 text-zinc-900 font-semibold'
                  : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
              }`}
            >
              <span>{opt}</span>
              {value === opt && <Check className="w-3 h-3 text-zinc-900" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('problems');
  const [teams, setTeams] = useState<string[]>(['All Teams']);
  const [services, setServices] = useState<string[]>(['All Services']);
  const [selectedTeam, setSelectedTeam] = useState('All Teams');
  const [selectedService, setSelectedService] = useState('All Services');
  const [metricCards, setMetricCards] = useState<ReturnType<typeof buildResourceCard>[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const agentStream = useAgentStream();

  useEffect(() => {
    fetchFilters()
      .then(({ teams: t, services: s }) => {
        setTeams(['All Teams', ...t]);
        setServices(['All Services', ...s]);
      })
      .catch((err) => console.error('Failed to fetch filters:', err));
  }, []);

  useEffect(() => {
    fetchMetricsSummary(1)
      .then((metrics) => {
        const multiplier = getFilterMultiplier(selectedTeam, selectedService, teams, services);
        const cpu = metrics.find(m => m.metric_name === 'CPUUtilization');
        const mem = metrics.find(m => m.metric_name === 'MemoryUtilization');
        const gpu = metrics.find(m => m.metric_name === 'GPUUtilization');
        const serverLoad = metrics.find(m => !['CPUUtilization', 'MemoryUtilization', 'GPUUtilization'].includes(m.metric_name));

        setMetricCards([
          buildResourceCard(cpu, 'CPU Usage', Cpu, '#06b6d4', multiplier),
          buildResourceCard(mem, 'Memory Usage', Activity, '#a855f7', multiplier),
          buildResourceCard(gpu, 'GPU Usage', Database, '#3b82f6', multiplier),
          buildResourceCard(serverLoad, 'Server Load', Server, '#f97316', multiplier),
        ]);
      })
      .catch((err) => {
        console.error('Failed to fetch metrics summary:', err);
        const multiplier = getFilterMultiplier(selectedTeam, selectedService, teams, services);
        setMetricCards([
          buildResourceCard(undefined, 'CPU Usage', Cpu, '#06b6d4', multiplier),
          buildResourceCard(undefined, 'Memory Usage', Activity, '#a855f7', multiplier),
          buildResourceCard(undefined, 'GPU Usage', Database, '#3b82f6', multiplier),
          buildResourceCard(undefined, 'Server Load', Server, '#f97316', multiplier),
        ]);
      });

    fetchDashboardSummary()
      .then(setDashboard)
      .catch((err) => console.error('Failed to fetch dashboard summary:', err));
  }, [selectedTeam, selectedService, teams, services]);

  return (
    <div className="flex h-screen bg-[#F5F5F7] text-zinc-800 font-sans overflow-hidden relative">
      {/* Subtle background texture */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute inset-0 noise-overlay" />
      </div>

      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 border-b border-zinc-200 flex items-center justify-between px-8 bg-white/80 backdrop-blur-xl z-20">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <div className="flex items-center gap-2 px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-full">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Live</span>
            </div>
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                type="text"
                placeholder="Search resources, costs, or anomalies..."
                className="w-full bg-zinc-100 border border-zinc-200 rounded-lg py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-all placeholder:text-zinc-400"
              />
            </div>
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
                  {/* Page Title & Filters */}
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-12">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-zinc-100 rounded-lg border border-zinc-200">
                          <Server className="w-6 h-6 text-zinc-900" />
                        </div>
                        <div>
                          <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">Investigation</h1>
                          <p className="text-zinc-500 text-xs font-medium">Real-time monitoring across all resources</p>
                        </div>
                      </div>

                      {/* Filter Bar */}
                      <div className="flex items-center gap-6">
                        <div className="flex items-center gap-3">
<<<<<<< HEAD
                          <label className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider whitespace-nowrap">Team</label>
                          <div className="relative group">
                            <select
                              value={selectedTeam}
                              onChange={(e) => setSelectedTeam(e.target.value)}
                              className="min-w-32 bg-white/[0.03] border border-white/[0.08] rounded-xl py-1.5 px-3 text-xs text-zinc-300 appearance-none focus:outline-none focus:border-indigo-500/50 transition-all cursor-pointer group-hover:bg-white/[0.05]"
                            >
                              {teams.map(team => <option key={team} value={team}>{team}</option>)}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-600 pointer-events-none group-hover:text-zinc-400 transition-colors" />
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider whitespace-nowrap">Service Type</label>
                          <div className="relative group">
                            <select
                              value={selectedService}
                              onChange={(e) => setSelectedService(e.target.value)}
                              className="min-w-32 bg-white/[0.03] border border-white/[0.1] rounded-xl py-1.5 px-3 text-xs text-zinc-300 appearance-none focus:outline-none focus:border-indigo-500/50 transition-all cursor-pointer group-hover:bg-white/[0.05]"
                            >
                              {services.map(service => <option key={service} value={service}>{service}</option>)}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-zinc-600 pointer-events-none group-hover:text-zinc-400 transition-colors" />
                          </div>
=======
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider whitespace-nowrap">Team</label>
                          <CustomSelect
                            value={selectedTeam}
                            onChange={setSelectedTeam}
                            options={TEAMS}
                          />
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider whitespace-nowrap">Service Type</label>
                          <CustomSelect
                            value={selectedService}
                            onChange={setSelectedService}
                            options={SERVICES}
                          />
>>>>>>> b7e70e9 (frontend2)
                        </div>
                      </div>
                    </div>
                  </div>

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

<<<<<<< HEAD
                  {/* Main Content Grid - 50/50 Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 min-h-[700px] mb-8">
                    {/* Left Column - AI Monitor */}
                    <div className="h-full overflow-hidden">
                      <AIMonitorPanel
                        events={agentStream.events}
                        thinkingSteps={agentStream.thinkingSteps}
                        activeStep={agentStream.activeStep}
                        toolSteps={agentStream.toolSteps}
                        findingsCount={agentStream.findingsCount}
                        isConnected={agentStream.isConnected}
                        isCycleActive={agentStream.isCycleActive}
                      />
                    </div>

                    {/* Right Column - AI Assistant */}
                    <div className="h-full overflow-hidden">
                      <AIChat />
                    </div>
=======
                  {/* AI Monitor Panel - Full Width */}
                  <div className="h-[500px] mb-8">
                    <AIMonitorPanel
                      events={agentStream.events}
                      activeStep={agentStream.activeStep}
                      toolSteps={agentStream.toolSteps}
                      findingsCount={agentStream.findingsCount}
                      isConnected={agentStream.isConnected}
                    />
>>>>>>> b7e70e9 (frontend2)
                  </div>
                </>
              ) : (
                <>
                  {/* Solutions Tab */}
                  <div className="flex items-end justify-between mb-8">
                    <div>
                      <h1 className="text-3xl font-bold text-zinc-900 tracking-tight mb-1 capitalize">Dashboard</h1>
                      <p className="text-zinc-500 text-sm">Actionable insights to optimize your cloud infrastructure.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6">
                      <div className="glass-card rounded-2xl p-8">
                        <h3 className="text-xl font-bold text-zinc-900 mb-8 flex items-center gap-3">
                          <Zap className="w-6 h-6 text-zinc-900" />
                          Recommended Actions
                        </h3>
                        <Recommendations data={dashboard?.recommendations} liveRecommendations={agentStream.recommendations} />
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold mb-6 uppercase tracking-wider text-zinc-500">Cost by Service</h3>
                        <ServiceBreakdownChart data={dashboard?.service_spend} />
                      </div>
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold mb-6 uppercase tracking-wider text-zinc-500">Daily Spend Trend</h3>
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

      {/* Floating Chat Button */}
      <button
        onClick={() => setChatOpen(!chatOpen)}
        className={`fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 ${
          chatOpen
            ? 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
            : 'bg-zinc-900 text-white hover:bg-zinc-800 hover:scale-105'
        }`}
      >
        {chatOpen ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>

      {/* Chat Popup */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed bottom-24 right-6 z-50 w-[420px] h-[600px] shadow-2xl shadow-black/10 rounded-2xl overflow-hidden"
          >
            <AIChat />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
