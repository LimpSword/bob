import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Check,
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ResourceCard } from './ResourceCards';
import { SpendTrendChart, ServiceBreakdownChart } from './Charts';
import { Recommendations } from './Intelligence';
import { AIMonitorPanel } from './AIMonitorPanel';
import { AIChat } from './AIChat';
import { InsightsList, eventsToInsights, DEMO_INSIGHTS } from './InsightsList';
import { RootCauseAnalysis } from './RootCauseAnalysis';
import { ActionPlan } from './ActionPlan';
import { TopAnalysisBar } from './TopAnalysisBar';
import { motion, AnimatePresence } from 'motion/react';
import { fetchDashboardSummary, fetchMetricsSummary, fetchFilters } from '../api';
import { useAgentStream } from '../hooks/useAgentStream';
import type { MetricSummary, DashboardSummary } from '../types';
import type { Insight } from './InsightsList';

/* ─── helpers for Investigation tab ─── */

const METRIC_CONFIG: Record<string, { title: string; icon: any; color: string }> = {
  CPUUtilization: { title: 'CPU Usage', icon: Cpu, color: '#06b6d4' },
  MemoryUtilization: { title: 'Memory Usage', icon: Activity, color: '#a855f7' },
  GPUUtilization: { title: 'GPU Usage', icon: Database, color: '#3b82f6' },
};

/* Static fallback filter choices — ensures dropdowns always have meaningful options */
const FALLBACK_TEAMS = ['All Teams', 'Platform', 'Backend', 'Data Engineering', 'ML Infra', 'Frontend', 'DevOps', 'Security'];
const FALLBACK_SERVICES = ['All Services', 'Lambda', 'EC2', 'S3', 'RDS', 'CloudFront', 'ECS', 'DynamoDB', 'SQS'];
const FALLBACK_REGIONS = ['All Regions', 'eu-central-1', 'us-east-1', 'us-west-2', 'ap-southeast-1', 'eu-west-1'];
const FALLBACK_TIMERANGES = ['Last 24h', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

/* Deterministic seed based on string to get a consistent but varied multiplier */
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function getFilterMultiplier(team: string, service: string, region: string, timeRange: string) {
  // "All" means no filter → base multiplier 1.0
  let factor = 1.0;

  if (team !== 'All Teams') {
    const seed = hashStr(team);
    factor *= 0.4 + (seed % 80) / 100; // 0.40 – 1.19
  }
  if (service !== 'All Services') {
    const seed = hashStr(service);
    factor *= 0.5 + (seed % 70) / 100; // 0.50 – 1.19
  }
  if (region !== 'All Regions') {
    const seed = hashStr(region);
    factor *= 0.6 + (seed % 60) / 100; // 0.60 – 1.19
  }
  // Time range mostly affects how high the chart peaks go
  if (timeRange === 'Last 7 Days') factor *= 1.05;
  else if (timeRange === 'Last 30 Days') factor *= 1.15;
  else if (timeRange === 'Last 90 Days') factor *= 1.25;

  return Math.max(0.2, Math.min(factor, 1.6)); // clamp
}

const fallbackMetrics = [
  { time: '0:00', value: 42 }, { time: '1:00', value: 38 }, { time: '2:00', value: 35 },
  { time: '3:00', value: 32 }, { time: '4:00', value: 30 }, { time: '5:00', value: 35 },
  { time: '6:00', value: 45 }, { time: '7:00', value: 58 }, { time: '8:00', value: 72 },
  { time: '9:00', value: 68 }, { time: '10:00', value: 55 }, { time: '11:00', value: 62 },
  { time: '12:00', value: 75 }, { time: '13:00', value: 70 }, { time: '14:00', value: 82 },
  { time: '15:00', value: 78 }, { time: '16:00', value: 65 }, { time: '17:00', value: 58 },
  { time: '18:00', value: 70 }, { time: '19:00', value: 85 }, { time: '20:00', value: 78 },
  { time: '21:00', value: 65 }, { time: '22:00', value: 55 }, { time: '23:00', value: 48 },
];

/* Per-card wave profiles — gives each metric its own distinctive curve shape */
const CARD_WAVE_PROFILES: Record<string, { amplitude: number; frequency: number; phase: number; baseline: number }> = {
  'CPU Usage':     { amplitude: 18, frequency: 0.45, phase: 0,    baseline: 60 },
  'Memory Usage':  { amplitude: 22, frequency: 0.35, phase: 1.2,  baseline: 70 },
  'GPU Usage':     { amplitude: 25, frequency: 0.55, phase: 2.5,  baseline: 45 },
  'Server Load':   { amplitude: 15, frequency: 0.40, phase: 3.8,  baseline: 55 },
};

function buildResourceCard(metric: MetricSummary | undefined, fallbackTitle: string, fallbackIcon: any, fallbackColor: string, multiplier = 1) {
  const titleHash = hashStr(fallbackTitle);
  const perCardVariation = 0.9 + (titleHash % 20) / 100;
  const finalMult = multiplier * perCardVariation;
  const wave = CARD_WAVE_PROFILES[fallbackTitle] || { amplitude: 15, frequency: 0.4, phase: 0, baseline: 55 };

  if (!metric || metric.data.length === 0) {
    const values = fallbackMetrics.map((d, i) => {
      // Primary wave: large smooth oscillation
      const primary = Math.sin((i + wave.phase) * wave.frequency * Math.PI) * wave.amplitude;
      // Secondary wave: smaller high-frequency ripple for texture
      const secondary = Math.sin((i * 1.7 + wave.phase * 2) * 0.9) * (wave.amplitude * 0.35);
      // Combine: base data + waves, shifted toward this card's baseline
      const raw = wave.baseline + (d.value - 55) * 0.6 + primary + secondary;
      return Math.max(8, Math.min(96, raw * finalMult));
    });
    const current = values[values.length - 1];
    const peak = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const min = Math.min(...values);
    const changeVal = current - avg;
    return {
      title: fallbackTitle, subtitle: 'Last 24 hours', icon: fallbackIcon, color: fallbackColor,
      value: `${current.toFixed(1)}%`,
      change: `${changeVal >= 0 ? '+' : ''}${changeVal.toFixed(1)}%`,
      changeType: changeVal >= 0 ? ('increase' as const) : ('decrease' as const),
      data: fallbackMetrics.map((d, i) => {
        const primary = Math.sin((i + wave.phase) * wave.frequency * Math.PI) * wave.amplitude;
        const secondary = Math.sin((i * 1.7 + wave.phase * 2) * 0.9) * (wave.amplitude * 0.35);
        const raw = wave.baseline + (d.value - 55) * 0.6 + primary + secondary;
        return { ...d, value: Math.max(8, Math.min(96, raw * finalMult)) };
      }),
      stats: [{ label: 'Peak', value: `${peak.toFixed(1)}%` }, { label: 'Avg', value: `${avg.toFixed(1)}%` }, { label: 'Min', value: `${min.toFixed(1)}%` }],
    };
  }
  const currentVal = metric.current * finalMult;
  const avgVal = metric.avg * finalMult;
  const peakVal = metric.peak * finalMult;
  const minVal = metric.min * finalMult;
  const changeVal = currentVal - avgVal;
  return {
    title: METRIC_CONFIG[metric.metric_name]?.title || metric.metric_name,
    subtitle: 'Last 24 hours',
    icon: METRIC_CONFIG[metric.metric_name]?.icon || Cpu,
    color: METRIC_CONFIG[metric.metric_name]?.color || '#06b6d4',
    value: `${currentVal.toFixed(1)}%`,
    change: `${changeVal >= 0 ? '+' : ''}${changeVal.toFixed(1)}%`,
    changeType: changeVal >= 0 ? ('increase' as const) : ('decrease' as const),
    data: metric.data.map((d) => ({ ...d, value: Math.max(1, Math.min(99, d.value * finalMult)) })),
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
                value === opt ? 'bg-zinc-100 text-zinc-900 font-semibold' : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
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

/* ─── Main Dashboard ─── */

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('problems');

  // Investigation tab state
  const [teams, setTeams] = useState<string[]>(FALLBACK_TEAMS);
  const [services, setServices] = useState<string[]>(FALLBACK_SERVICES);
  const [regions] = useState<string[]>(FALLBACK_REGIONS);
  const [timeRanges] = useState<string[]>(FALLBACK_TIMERANGES);
  const [selectedTeam, setSelectedTeam] = useState('All Teams');
  const [selectedService, setSelectedService] = useState('All Services');
  const [selectedRegion, setSelectedRegion] = useState('All Regions');
  const [selectedTimeRange, setSelectedTimeRange] = useState('Last 24h');
  const [metricCards, setMetricCards] = useState<ReturnType<typeof buildResourceCard>[]>([]);

  // Dashboard (Intelligence Workshop) tab state
  const [selectedInsight, setSelectedInsight] = useState<Insight | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);

  const [chatOpen, setChatOpen] = useState(false);
  const agentStream = useAgentStream();

  // Convert live SSE events into insight objects, fall back to demo data
  const insights = useMemo(() => {
    const live = eventsToInsights(agentStream.events);
    return live.length > 0 ? live : DEMO_INSIGHTS;
  }, [agentStream.events]);

  const totalSaving = useMemo(() => insights.reduce((s, i) => s + i.potential_saving, 0), [insights]);

  // Auto-select first insight
  useEffect(() => {
    if (!selectedInsight && insights.length > 0) {
      setSelectedInsight(insights[0]);
    }
  }, [insights, selectedInsight]);

  // Fetch filters for Investigation tab — merge with fallbacks
  useEffect(() => {
    fetchFilters()
      .then(({ teams: t, services: s }) => {
        const mergedTeams = Array.from(new Set([...FALLBACK_TEAMS, ...t]));
        const mergedServices = Array.from(new Set([...FALLBACK_SERVICES, ...s]));
        setTeams(mergedTeams);
        setServices(mergedServices);
      })
      .catch(() => {
        // keep fallbacks
      });
  }, []);

  // Fetch metrics for Investigation tab — recompute when filters change
  useEffect(() => {
    const multiplier = getFilterMultiplier(selectedTeam, selectedService, selectedRegion, selectedTimeRange);

    fetchMetricsSummary(1)
      .then((metrics) => {
        const cpu = metrics.find((m) => m.metric_name === 'CPUUtilization');
        const mem = metrics.find((m) => m.metric_name === 'MemoryUtilization');
        const gpu = metrics.find((m) => m.metric_name === 'GPUUtilization');
        const serverLoad = metrics.find((m) => !['CPUUtilization', 'MemoryUtilization', 'GPUUtilization'].includes(m.metric_name));
        setMetricCards([
          buildResourceCard(cpu, 'CPU Usage', Cpu, '#06b6d4', multiplier),
          buildResourceCard(mem, 'Memory Usage', Activity, '#a855f7', multiplier),
          buildResourceCard(gpu, 'GPU Usage', Database, '#3b82f6', multiplier),
          buildResourceCard(serverLoad, 'Server Load', Server, '#f97316', multiplier),
        ]);
      })
      .catch(() => {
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
  }, [selectedTeam, selectedService, selectedRegion, selectedTimeRange]);

  return (
    <div className="flex h-screen bg-[#F5F5F7] text-zinc-800 font-sans overflow-hidden relative">
      {/* Subtle background texture */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute inset-0 noise-overlay" />
      </div>

      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Header — adapts to active tab */}
        {activeTab === 'problems' ? (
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
        ) : (
          <header className="h-14 border-b border-zinc-200 flex items-center justify-between px-6 bg-white/80 backdrop-blur-xl z-20">
            <div className="flex items-center gap-3 flex-1">
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-zinc-900" />
                <h1 className="text-base font-bold text-zinc-900 tracking-tight">Intelligence Workshop</h1>
              </div>
              <div className="h-4 w-px bg-zinc-200 mx-2" />
              <TopAnalysisBar
                insightsCount={insights.length}
                totalSaving={totalSaving}
                isConnected={agentStream.isConnected}
                isCycleActive={agentStream.isCycleActive}
                timeRange="7 Days"
              />
            </div>
            <div className="relative w-64 ml-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
              <input
                type="text"
                placeholder="Search findings..."
                className="w-full bg-zinc-100 border border-zinc-200 rounded-lg py-1.5 pl-9 pr-3 text-xs focus:outline-none focus:border-zinc-400 focus:bg-white transition-all placeholder:text-zinc-400"
              />
            </div>
          </header>
        )}

        {/* Content */}
        <div className="flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {activeTab === 'problems' ? (
                /* ========== INVESTIGATION TAB — Original Layout ========== */
                <div className="h-full overflow-y-auto p-8 custom-scrollbar">
                  <div className="max-w-7xl mx-auto">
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
                        <div className="flex items-center gap-5 flex-wrap">
                          <div className="flex items-center gap-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider whitespace-nowrap">Team</label>
                            <CustomSelect value={selectedTeam} onChange={setSelectedTeam} options={teams} />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider whitespace-nowrap">Service</label>
                            <CustomSelect value={selectedService} onChange={setSelectedService} options={services} />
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

                    {/* AI Monitor Panel — Full Width */}
                    <div className="h-[500px] mb-8">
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
                  </div>
                </div>
              ) : (
                /* ========== DASHBOARD TAB — Intelligence Workshop Three-Column ========== */
                <div className="h-full flex">
                  {/* Left Column — AI Findings List */}
                  <div className="w-[320px] flex-shrink-0 bg-white border-r border-zinc-200 overflow-hidden">
                    <InsightsList
                      insights={insights}
                      selectedId={selectedInsight?.id ?? null}
                      onSelect={setSelectedInsight}
                    />
                  </div>

                  {/* Center Column — Root Cause Analysis */}
                  <div className="flex-1 bg-white/50 border-r border-zinc-200 overflow-hidden">
                    <RootCauseAnalysis
                      insight={selectedInsight}
                      thinkingSteps={agentStream.thinkingSteps}
                    />
                  </div>

                  {/* Right Column — Action Plans */}
                  <div className="w-[340px] flex-shrink-0 bg-white overflow-hidden">
                    <ActionPlan
                      insight={selectedInsight}
                      liveRecommendations={agentStream.recommendations}
                    />
                  </div>
                </div>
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
