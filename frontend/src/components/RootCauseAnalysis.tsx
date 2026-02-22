import React from 'react';
import {
  BarChart3,
  GitPullRequest,
  FileText,
  Clock,
  TrendingUp,
  AlertTriangle,
  DollarSign,
  Activity,
  Server,
  Cpu,
  Link2,
  ChevronRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { cn } from '../lib/utils';
import type { Insight } from './InsightsList';
import type { ThinkingStep } from '../types';

// ---- Evidence Types ----

interface MetricEvidence {
  kind: 'metric';
  label: string;
  before: string;
  after: string;
  timestamp: string;
  chartData: { time: string; value: number }[];
}

interface CodeEvidence {
  kind: 'code';
  pr_number: number;
  pr_title: string;
  merged_at: string;
  files_changed: string[];
  diff_snippet: string;
}

interface LogEvidence {
  kind: 'log';
  timestamp: string;
  entries: string[];
}

interface CostEvidence {
  kind: 'cost';
  timestamp: string;
  amount: string;
  description: string;
}

type Evidence = MetricEvidence | CodeEvidence | LogEvidence | CostEvidence;

// Generate evidence chain from insight data
function buildEvidenceChain(insight: Insight): Evidence[] {
  const chain: Evidence[] = [];

  // Metric evidence
  const detectedTime = new Date(insight.detected_at);
  const chartData = Array.from({ length: 12 }, (_, i) => ({
    time: `${String((detectedTime.getHours() - 11 + i + 24) % 24).padStart(2, '0')}:00`,
    value: i < 8
      ? 20 + Math.random() * 15
      : 20 + Math.random() * 15 + (insight.saving_percent * 0.6 * ((i - 7) / 4)),
  }));

  chain.push({
    kind: 'metric',
    label: insight.type === 'anomaly' ? 'Usage Spike Detected' : 'Cost Trend Change',
    before: `${(20 + Math.random() * 10).toFixed(0)}%`,
    after: `${(20 + insight.saving_percent * 0.8).toFixed(0)}%`,
    timestamp: detectedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    chartData,
  });

  // Code evidence (if related resources available)
  if (insight.related_resources.length > 0) {
    const prTime = new Date(detectedTime.getTime() - 30 * 60 * 1000);
    chain.push({
      kind: 'code',
      pr_number: 100 + Math.floor(Math.random() * 50),
      pr_title: `Update ${insight.service.toLowerCase().replace('aws ', '')} configuration`,
      merged_at: prTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      files_changed: insight.related_resources.map((r) => `config/${r}.yaml`),
      diff_snippet: `- memory_size: 1024\n+ memory_size: 512\n- timeout: 300\n+ timeout: 60`,
    });
  }

  // Log evidence
  const logTime = new Date(detectedTime.getTime() + 5 * 60 * 1000);
  chain.push({
    kind: 'log',
    timestamp: logTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    entries: [
      `WARN: High resource utilization on ${insight.related_resources[0] || insight.service}`,
      `INFO: Auto-scaling triggered, current usage: ${insight.saving_percent + 60}%`,
      `ERROR: Retry count exceeded threshold (count: 5)`,
    ],
  });

  // Cost evidence
  const costTime = new Date(detectedTime.getTime() + 10 * 60 * 1000);
  chain.push({
    kind: 'cost',
    timestamp: costTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    amount: `+$${insight.potential_saving.toFixed(2)}`,
    description: `${insight.service} cost surge detected in ${insight.region}`,
  });

  return chain;
}

const MiniTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-zinc-200 px-2.5 py-1.5 rounded-lg shadow-lg">
        <p className="text-[10px] text-zinc-400 font-bold">{label}</p>
        <p className="text-xs text-zinc-900 font-bold">{payload[0].value.toFixed(1)}%</p>
      </div>
    );
  }
  return null;
};

interface RootCauseAnalysisProps {
  insight: Insight | null;
  thinkingSteps: ThinkingStep[];
}

export function RootCauseAnalysis({ insight, thinkingSteps }: RootCauseAnalysisProps) {
  if (!insight) {
    return (
      <div className="flex flex-col h-full">
        <div className="px-5 pt-5 pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-violet-50 rounded-lg border border-violet-200">
              <Link2 className="w-4 h-4 text-violet-500" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-900">Root Cause Analysis</h2>
              <p className="text-[10px] text-zinc-400 font-medium">Evidence chain & correlations</p>
            </div>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 px-8">
          <BarChart3 className="w-10 h-10 mb-3 opacity-20" />
          <p className="text-xs font-bold text-center">Select a finding on the left</p>
          <p className="text-[10px] mt-1 text-center leading-relaxed">
            The evidence chain will show how AI connected metrics, code changes, logs and costs.
          </p>
        </div>
      </div>
    );
  }

  const evidence = buildEvidenceChain(insight);

  const ICON_MAP = {
    metric: { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-blue-200', tag: 'Metrics', tagColor: 'bg-blue-50 text-blue-600 border-blue-200' },
    code: { icon: GitPullRequest, color: 'text-purple-500', bg: 'bg-purple-50', border: 'border-purple-200', tag: 'Code Change', tagColor: 'bg-purple-50 text-purple-600 border-purple-200' },
    log: { icon: FileText, color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-200', tag: 'Log Evidence', tagColor: 'bg-red-50 text-red-600 border-red-200' },
    cost: { icon: DollarSign, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-200', tag: 'Cost Impact', tagColor: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-zinc-100">
        <div className="flex items-center gap-2 mb-2">
          <div className="p-1.5 bg-violet-50 rounded-lg border border-violet-200">
            <Link2 className="w-4 h-4 text-violet-500" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-900">Root Cause Analysis</h2>
            <p className="text-[10px] text-zinc-400 font-medium">Evidence chain for: {insight.title}</p>
          </div>
        </div>

        {/* Resource tags */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {insight.related_resources.map((r) => (
            <span key={r} className="text-[9px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold border border-zinc-200">
              <Server className="w-2.5 h-2.5 inline mr-1" />
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* Evidence Timeline */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4">
        <div className="relative">
          {/* Timeline line */}
          <div className="absolute left-4 top-4 bottom-4 w-px bg-zinc-200" />

          <div className="space-y-5">
            {evidence.map((ev, i) => {
              const config = ICON_MAP[ev.kind];
              const EvidenceIcon = config.icon;

              return (
                <div key={i} className="relative pl-10">
                  {/* Timeline dot */}
                  <div className={cn(
                    'absolute left-1.5 top-1 w-5 h-5 rounded-full flex items-center justify-center border',
                    config.bg, config.border,
                  )}>
                    <EvidenceIcon className={cn('w-2.5 h-2.5', config.color)} />
                  </div>

                  {/* Evidence card */}
                  <div className="glass-card rounded-xl p-4 glass-card-hover">
                    <div className="flex items-center justify-between mb-2">
                      <span className={cn(
                        'text-[9px] px-2 py-0.5 rounded-full font-bold uppercase border',
                        config.tagColor,
                      )}>
                        {config.tag}
                      </span>
                      <div className="flex items-center gap-1 text-[9px] text-zinc-400 font-medium">
                        <Clock className="w-2.5 h-2.5" />
                        {ev.kind === 'metric' ? ev.timestamp :
                         ev.kind === 'code' ? ev.merged_at :
                         ev.timestamp}
                      </div>
                    </div>

                    {ev.kind === 'metric' && (
                      <>
                        <p className="text-xs font-bold text-zinc-800 mb-1">{ev.label}</p>
                        <div className="flex items-center gap-3 mb-3">
                          <span className="text-[10px] text-zinc-500">
                            Before: <span className="font-bold text-zinc-700">{ev.before}</span>
                          </span>
                          <ChevronRight className="w-3 h-3 text-zinc-300" />
                          <span className="text-[10px] text-zinc-500">
                            After: <span className="font-bold text-red-600">{ev.after}</span>
                          </span>
                        </div>
                        {/* Mini Chart */}
                        <div className="h-24 -mx-1">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={ev.chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                              <defs>
                                <linearGradient id="evidenceGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
                              <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 8 }} interval={2} />
                              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#a1a1aa', fontSize: 8 }} />
                              <Tooltip content={<MiniTooltip />} />
                              <Area type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={1.5} fill="url(#evidenceGrad)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </>
                    )}

                    {ev.kind === 'code' && (
                      <>
                        <div className="flex items-center gap-2 mb-2">
                          <GitPullRequest className="w-3.5 h-3.5 text-purple-500" />
                          <span className="text-xs font-bold text-zinc-800">PR #{ev.pr_number}: {ev.pr_title}</span>
                        </div>
                        <div className="flex flex-wrap gap-1 mb-2">
                          {ev.files_changed.map((f) => (
                            <span key={f} className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 font-mono border border-zinc-200">
                              {f}
                            </span>
                          ))}
                        </div>
                        <pre className="text-[10px] font-mono bg-zinc-900 text-zinc-300 p-3 rounded-lg overflow-x-auto leading-relaxed">
                          {ev.diff_snippet.split('\n').map((line, li) => (
                            <div key={li} className={cn(
                              line.startsWith('+') ? 'text-emerald-400' :
                              line.startsWith('-') ? 'text-red-400' : 'text-zinc-400',
                            )}>
                              {line}
                            </div>
                          ))}
                        </pre>
                      </>
                    )}

                    {ev.kind === 'log' && (
                      <>
                        <p className="text-xs font-bold text-zinc-800 mb-2">Log Evidence</p>
                        <div className="space-y-1.5">
                          {ev.entries.map((entry, ei) => {
                            const isError = entry.startsWith('ERROR');
                            const isWarn = entry.startsWith('WARN');
                            return (
                              <div
                                key={ei}
                                className={cn(
                                  'text-[10px] font-mono px-2.5 py-1.5 rounded-lg border',
                                  isError ? 'bg-red-50 text-red-700 border-red-200' :
                                  isWarn ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                  'bg-zinc-50 text-zinc-600 border-zinc-200',
                                )}
                              >
                                {entry}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {ev.kind === 'cost' && (
                      <>
                        <p className="text-xs font-bold text-zinc-800 mb-1">{ev.description}</p>
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-4 h-4 text-emerald-500" />
                          <span className="text-lg font-bold text-red-600">{ev.amount}</span>
                          <span className="text-[10px] text-zinc-400 font-medium">cost impact</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* AI Thinking Trail */}
        {thinkingSteps.length > 0 && (
          <div className="mt-6 pt-5 border-t border-zinc-100">
            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-3">AI Reasoning Trail</h4>
            <div className="space-y-1.5">
              {thinkingSteps.slice(-6).map((step) => (
                <div key={step.id} className="flex items-start gap-2 text-[10px]">
                  <span className="text-zinc-300 font-mono flex-shrink-0">{step.time}</span>
                  <span className={cn(
                    'leading-relaxed',
                    step.action === 'found' ? 'text-emerald-600 font-medium' :
                    step.action === 'insight' ? 'text-amber-600 font-medium' :
                    'text-zinc-500',
                  )}>
                    {step.content}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
