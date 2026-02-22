import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Zap,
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
import { AIMonitorPanel } from './AIMonitorPanel';
import { AIChat } from './AIChat';
import { InsightsList, eventsToInsights } from './InsightsList';
import { RootCauseAnalysis } from './RootCauseAnalysis';
import { ActionPlan } from './ActionPlan';
import { TopAnalysisBar } from './TopAnalysisBar';
import { motion, AnimatePresence } from 'motion/react';
import { fetchDashboardSummary, fetchLambdaMetrics, fetchFilters } from '../api';
import type { LambdaMetricSummary } from '../api';
import { useAgentStream } from '../hooks/useAgentStream';
import type { DashboardSummary } from '../types';
import type { Insight } from './InsightsList';

/* ─── helpers for Investigation tab ─── */

const LAMBDA_METRIC_CONFIG: Record<string, { title: string; icon: any; color: string; unit: '%' | 'ms' | 'count' }> = {
  Invocations: { title: 'Invocations', icon: Zap, color: '#06b6d4', unit: 'count' },
  Duration: { title: 'Duration (Latency)', icon: Activity, color: '#a855f7', unit: 'ms' },
  Errors: { title: 'Errors', icon: Database, color: '#ef4444', unit: 'count' },
};

const FALLBACK_TIMERANGES = ['Last 24h', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

function formatMetricValue(v: number, unit: string): string {
  if (unit === 'ms') return `${v.toFixed(1)}ms`;
  if (unit === 'count') return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v));
  return `${v.toFixed(1)}%`;
}

function buildLambdaCard(metric: LambdaMetricSummary | undefined, metricName: string) {
  const config = LAMBDA_METRIC_CONFIG[metricName];
  if (!config) return null;

  if (!metric || metric.data.length === 0) {
    return {
      title: config.title,
      subtitle: 'Last 24 hours',
      icon: config.icon,
      color: config.color,
      unit: config.unit,
      value: '—',
      change: '—',
      changeType: 'increase' as const,
      data: [],
      stats: [
        { label: 'Peak', value: '—' },
        { label: 'Avg', value: '—' },
        { label: 'Min', value: '—' },
      ],
    };
  }

  const changeVal = metric.current - metric.avg;
  return {
    title: config.title,
    subtitle: 'Last 24 hours',
    icon: config.icon,
    color: config.color,
    unit: config.unit,
    value: formatMetricValue(metric.current, config.unit),
    change: `${changeVal >= 0 ? '+' : ''}${formatMetricValue(Math.abs(changeVal), config.unit)}`,
    changeType: changeVal >= 0 ? ('increase' as const) : ('decrease' as const),
    data: metric.data,
    stats: [
      { label: 'Peak', value: formatMetricValue(metric.peak, config.unit) },
      { label: 'Avg', value: formatMetricValue(metric.avg, config.unit) },
      { label: 'Min', value: formatMetricValue(metric.min, config.unit) },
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
  const [teams, setTeams] = useState<string[]>(['All Teams']);
  const [services, setServices] = useState<string[]>(['All Services']);
  const [timeRanges] = useState<string[]>(FALLBACK_TIMERANGES);
  const [selectedTeam, setSelectedTeam] = useState('All Teams');
  const [selectedService, setSelectedService] = useState('All Services');
  const [selectedTimeRange, setSelectedTimeRange] = useState('Last 24h');
  const [metricCards, setMetricCards] = useState<ReturnType<typeof buildLambdaCard>[]>([]);

  // Dashboard (Intelligence Workshop) tab state
  const [selectedInsight, setSelectedInsight] = useState<Insight | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);

  const [chatOpen, setChatOpen] = useState(false);
  const agentStream = useAgentStream();

  // Convert live SSE events into insight objects
  const insights = useMemo(() => eventsToInsights(agentStream.events), [agentStream.events]);

  const totalSaving = useMemo(() => insights.reduce((s, i) => s + i.potential_saving, 0), [insights]);

  // Auto-select first insight
  useEffect(() => {
    if (!selectedInsight && insights.length > 0) {
      setSelectedInsight(insights[0]);
    }
  }, [insights, selectedInsight]);

  // Fetch filters for Investigation tab from backend only
  useEffect(() => {
    fetchFilters()
      .then(({ teams: t, services: s }) => {
        setTeams(['All Teams', ...t]);
        setServices(['All Services', ...s]);
      })
      .catch(() => {});
  }, []);

  // Fetch Lambda metrics for Investigation tab
  useEffect(() => {
    const days = selectedTimeRange === 'Last 7 Days' ? 7
      : selectedTimeRange === 'Last 30 Days' ? 30
      : selectedTimeRange === 'Last 90 Days' ? 90
      : 1;

    fetchLambdaMetrics(days)
      .then((metrics) => {
        const invocations = metrics.find((m) => m.metric_name === 'Invocations');
        const duration = metrics.find((m) => m.metric_name === 'Duration');
        const errors = metrics.find((m) => m.metric_name === 'Errors');
        setMetricCards([
          buildLambdaCard(invocations, 'Invocations'),
          buildLambdaCard(duration, 'Duration'),
          buildLambdaCard(errors, 'Errors'),
        ]);
      })
      .catch(() => {
        setMetricCards([
          buildLambdaCard(undefined, 'Invocations'),
          buildLambdaCard(undefined, 'Duration'),
          buildLambdaCard(undefined, 'Errors'),
        ]);
      });

    fetchDashboardSummary()
      .then(setDashboard)
      .catch((err) => console.error('Failed to fetch dashboard summary:', err));
  }, [selectedTeam, selectedService, selectedTimeRange]);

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

                    {/* Lambda Metric Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
                      {metricCards.filter(Boolean).map((card, i) => (
                        <ResourceCard
                          key={i}
                          title={card!.title}
                          subtitle={card!.subtitle}
                          value={card!.value}
                          change={card!.change}
                          changeType={card!.changeType}
                          icon={card!.icon}
                          color={card!.color}
                          data={card!.data}
                          stats={card!.stats}
                          unit={card!.unit}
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
