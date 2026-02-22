import React, { useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Clock,
  Search,
  FileJson,
  BarChart3,
  Lightbulb,
  Loader2,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle,
  XCircle,
  Play,
  Eye,
  Sparkles,
  Brain,
  GitPullRequest,
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { AgentEvent, AnomalyFinding, ForecastFinding, RecommendationFinding, PrFinding, ThinkingStep } from '../types';

const AGENT_STEPS = [
  { id: 'anomaly', label: 'Anomaly Scan', icon: Search, color: 'text-rose-500', bg: 'bg-rose-50', border: 'border-rose-200' },
  { id: 'forecast', label: 'Forecasting', icon: FileJson, color: 'text-violet-500', bg: 'bg-violet-50', border: 'border-violet-200' },
  { id: 'recommendation', label: 'Analyzing', icon: BarChart3, color: 'text-amber-500', bg: 'bg-amber-50', border: 'border-amber-200' },
  { id: 'insights', label: 'Insights', icon: Lightbulb, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-200' },
];

function stepIndexFromStatus(content: string | null | undefined): number | null {
  if (!content) return null;
  const lower = content.toLowerCase();
  if (lower.includes('anomaly')) return 0;
  if (lower.includes('forecast')) return 1;
  if (lower.includes('recommend') || lower.includes('analys')) return 2;
  if (lower.includes('insight') || lower.includes('complete')) return 3;
  return null;
}

interface AIMonitorPanelProps {
  events: AgentEvent[];
  thinkingSteps: ThinkingStep[];
  activeStep: string | null;
  toolSteps: string[];
  findingsCount: { anomalies: number; forecasts: number; recommendations: number };
  isConnected: boolean;
  isCycleActive: boolean;
}

function AnomalyCard({ data }: { data: AnomalyFinding }) {
  const sevColor =
    data.severity === 'critical' || data.severity === 'high'
      ? 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.3)]'
      : data.severity === 'warning' || data.severity === 'medium'
        ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.3)]'
        : 'bg-blue-500';

  return (
    <div className="flex items-start gap-3">
      <div className={cn('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', sevColor)} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-bold text-zinc-800 truncate">{data.title}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 font-bold uppercase tracking-tighter flex-shrink-0">
            {data.severity}
          </span>
        </div>
        <p className="text-[10px] text-zinc-500 truncate">{data.resource_id}</p>
        {data.deviation_pct != null && (
          <span className="text-[10px] text-red-500 font-medium">+{data.deviation_pct.toFixed(1)}% deviation</span>
        )}
      </div>
    </div>
  );
}

function ForecastCard({ data }: { data: ForecastFinding }) {
  const TrendIcon = data.trend === 'up' ? TrendingUp : data.trend === 'down' ? TrendingDown : Minus;
  const trendColor = data.trend === 'up' ? 'text-red-500' : data.trend === 'down' ? 'text-emerald-600' : 'text-zinc-400';

  return (
    <div className="flex items-start gap-3">
      <TrendIcon className={cn('w-4 h-4 mt-0.5 flex-shrink-0', trendColor)} />
      <div className="flex-1 min-w-0">
        <span className="text-xs font-bold text-zinc-800">{data.service}</span>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-zinc-500">
            Predicted: <span className="text-zinc-800 font-medium">${data.predicted_total_usd?.toFixed(2)}</span>
          </span>
          <span className={cn('text-[10px] font-medium', trendColor)}>
            {data.trend_pct > 0 ? '+' : ''}{data.trend_pct?.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}

function RecommendationCard({ data }: { data: RecommendationFinding }) {
  const prioColor =
    data.priority === 'high' ? 'bg-red-50 text-red-600 border border-red-200' :
    data.priority === 'medium' ? 'bg-amber-50 text-amber-600 border border-amber-200' :
    'bg-blue-50 text-blue-600 border border-blue-200';

  return (
    <div className="flex items-start gap-3">
      <Lightbulb className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-500" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-bold text-zinc-800 truncate">{data.title}</span>
          <span className={cn('text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-tighter flex-shrink-0', prioColor)}>
            {data.priority}
          </span>
        </div>
        <p className="text-[10px] text-zinc-500 truncate">{data.action}</p>
        {data.reason && (
          <span className="text-[10px] text-zinc-400 mt-1 leading-relaxed italic">{data.reason}</span>
        )}
        {data.savings_usd > 0 && (
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 inline-block">Save ~${data.savings_usd.toFixed(0)}/mo</span>
        )}
      </div>
    </div>
  );
}

function PrCard({ data }: { data: PrFinding }) {
  return (
    <div className="flex items-start gap-3">
      <GitPullRequest className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-400" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-bold text-zinc-200 truncate">{data.title || `PR #${data.pr_number}`}</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold uppercase tracking-tighter flex-shrink-0">
            Fix submitted
          </span>
        </div>
        {data.pr_url && (
          <a
            href={data.pr_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] text-purple-400 hover:text-purple-300 underline underline-offset-2 inline-block"
          >
            PR #{data.pr_number} — View on GitHub
          </a>
        )}
      </div>
    </div>
  );
}

function EventCard({ event }: { event: AgentEvent; key?: React.Key }) {
  const time = event.timestamp
    ? new Date(event.timestamp * 1000).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';

  if (event.type === 'anomaly' && event.data) {
    return (
      <div className="p-3 bg-red-50/50 rounded-xl border border-red-100 hover:bg-red-50 transition-all animate-in fade-in slide-in-from-top-2 duration-500">
        <AnomalyCard data={event.data as AnomalyFinding} />
        {time && (
          <div className="flex items-center gap-1 text-[9px] text-zinc-700 font-bold mt-2 ml-5">
            <Clock className="w-2.5 h-2.5" />
            {time}
          </div>
        )}
      </div>
    );
  }

  if (event.type === 'forecast' && event.data) {
    return (
      <div className="p-3 bg-violet-50/50 rounded-xl border border-violet-100 hover:bg-violet-50 transition-all animate-in fade-in slide-in-from-top-2 duration-500">
        <ForecastCard data={event.data as ForecastFinding} />
        {time && (
          <div className="flex items-center gap-1 text-[9px] text-zinc-700 font-bold mt-2 ml-7">
            <Clock className="w-2.5 h-2.5" />
            {time}
          </div>
        )}
      </div>
    );
  }

  if (event.type === 'recommendation' && event.data) {
    return (
      <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-100 hover:bg-amber-50 transition-all animate-in fade-in slide-in-from-top-2 duration-500">
        <RecommendationCard data={event.data as RecommendationFinding} />
        {time && (
          <div className="flex items-center gap-1 text-[9px] text-zinc-700 font-bold mt-2 ml-7">
            <Clock className="w-2.5 h-2.5" />
            {time}
          </div>
        )}
      </div>
    );
  }

  if (event.type === 'pr' && event.data) {
    return (
      <div className="p-3 bg-emerald-500/[0.03] rounded-xl border border-emerald-500/15 hover:bg-emerald-500/[0.05] transition-all animate-in fade-in slide-in-from-top-2 duration-500">
        <PrCard data={event.data as PrFinding} />
        {time && (
          <div className="flex items-center gap-1 text-[9px] text-zinc-700 font-bold mt-2 ml-7">
            <Clock className="w-2.5 h-2.5" />
            {time}
          </div>
        )}
      </div>
    );
  }

  if (event.type === 'error') {
    return (
      <div className="p-3 bg-red-50 rounded-xl border border-red-200 animate-in fade-in slide-in-from-top-2 duration-500">
        <div className="flex items-center gap-2">
          <XCircle className="w-3.5 h-3.5 text-red-500" />
          <span className="text-xs text-red-600 font-medium">{event.content}</span>
        </div>
      </div>
    );
  }

  return null;
}

function ThinkingStepItem({ step }: { step: ThinkingStep; key?: React.Key }) {
  const iconMap: Record<string, React.ReactNode> = {
    start: <Play className="w-3 h-3 text-indigo-400" />,
    investigating: <Eye className="w-3 h-3 text-blue-400" />,
    found: <Sparkles className="w-3 h-3 text-emerald-400" />,
    insight: <Brain className="w-3 h-3 text-amber-400" />,
    pr_created: <GitPullRequest className="w-3 h-3 text-purple-400" />,
  };
  const textColor: Record<string, string> = {
    start: 'text-indigo-300 font-semibold',
    investigating: 'text-zinc-400',
    found: 'text-emerald-300',
    insight: 'text-amber-300 font-medium',
    pr_created: 'text-purple-300 font-medium',
  };

  return (
    <div className="flex items-start gap-2.5 py-1 animate-in fade-in slide-in-from-bottom-1 duration-300">
      <div className="mt-0.5 flex-shrink-0">{iconMap[step.action] || iconMap.investigating}</div>
      <span className={cn('text-[11px] leading-relaxed flex-1', textColor[step.action] || textColor.investigating)}>
        {step.content}
      </span>
      <span className="text-[9px] text-zinc-700 flex-shrink-0 mt-0.5 tabular-nums">{step.time}</span>
    </div>
  );
}

export function AIMonitorPanel({ events, thinkingSteps, activeStep, toolSteps, findingsCount, isConnected, isCycleActive }: AIMonitorPanelProps) {
  const stepIdx = stepIndexFromStatus(activeStep);
  const totalFindings = findingsCount.anomalies + findingsCount.forecasts + findingsCount.recommendations;
  const thinkingFeedRef = useRef<HTMLDivElement>(null);

  // Auto-scroll thinking feed to bottom
  useEffect(() => {
    if (thinkingFeedRef.current) {
      thinkingFeedRef.current.scrollTop = thinkingFeedRef.current.scrollHeight;
    }
  }, [thinkingSteps]);

  return (
    <div className="flex flex-col h-full">
      {/* Single unified card — AI Live Surveillance with embedded pipeline */}
      <div className="flex-1 glass-card rounded-2xl p-6 flex flex-col overflow-hidden relative">
        {/* Header with inline pipeline steps */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-4">
            <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2 flex-shrink-0">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              AI Live Surveillance
            </h3>

<<<<<<< HEAD
        {/* Pipeline steps */}
        <div className="flex items-center justify-between px-2">
          {AGENT_STEPS.map((step, idx) => (
            <div key={step.id} className="flex flex-col items-center gap-2 relative">
              <div className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-500 border",
                stepIdx === idx
                  ? cn("bg-white/10 border-white/20 scale-110 shadow-[0_0_15px_rgba(255,255,255,0.1)]", step.color)
                  : stepIdx != null && idx < stepIdx
                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                    : "bg-white/[0.02] border-white/[0.05] text-zinc-600"
              )}>
                {stepIdx != null && idx < stepIdx ? (
                  <CheckCircle className="w-4 h-4" />
                ) : (
                  <step.icon className="w-4 h-4" />
                )}
              </div>
              <span className={cn(
                "text-[8px] font-bold uppercase tracking-tight transition-opacity duration-500",
                stepIdx === idx ? "opacity-100" : stepIdx != null && idx < stepIdx ? "opacity-60" : "opacity-30"
              )}>
                {step.label}
              </span>
              {idx < AGENT_STEPS.length - 1 && (
                <div className="absolute left-[120%] top-4 w-8 h-[1px] bg-white/5" />
              )}
            </div>
          ))}
        </div>

        {/* Findings counter */}
        {totalFindings > 0 && (
          <div className="flex items-center gap-3 px-2 pt-3">
            {findingsCount.anomalies > 0 && (
              <span className="text-[9px] font-bold text-red-400/80">
                {findingsCount.anomalies} anomal{findingsCount.anomalies === 1 ? 'y' : 'ies'}
              </span>
            )}
            {findingsCount.forecasts > 0 && (
              <span className="text-[9px] font-bold text-purple-400/80">
                {findingsCount.forecasts} forecast{findingsCount.forecasts === 1 ? '' : 's'}
              </span>
            )}
            {findingsCount.recommendations > 0 && (
              <span className="text-[9px] font-bold text-amber-400/80">
                {findingsCount.recommendations} rec{findingsCount.recommendations === 1 ? '' : 's'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* AI Thinking Feed — live investigation trail */}
      <div className="glass-card rounded-xl p-4 border-indigo-500/10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            {isCycleActive ? (
              <div className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse" />
            ) : (
              <div className="w-2 h-2 bg-zinc-700 rounded-full" />
            )}
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">
              {isCycleActive ? 'AI Thinking' : 'AI Idle'}
            </span>
          </div>
          <span className="text-[9px] text-zinc-600">{thinkingSteps.length} steps</span>
        </div>
        <div
          ref={thinkingFeedRef}
          className="max-h-[160px] overflow-y-auto custom-scrollbar space-y-0.5 pr-1"
        >
          {thinkingSteps.length === 0 ? (
            <p className="text-[10px] text-zinc-700 italic py-2">Waiting for agent to start analyzing...</p>
          ) : (
            thinkingSteps.map((step) => (
              <ThinkingStepItem key={step.id} step={step} />
            ))
          )}
        </div>
      </div>

      {/* Real-time Monitor Feed */}
      <div className="flex-1 glass-card rounded-2xl p-6 flex flex-col overflow-hidden relative">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            AI Findings Feed
          </h3>
          <div className="flex items-center gap-2">
            <div className={cn('w-1.5 h-1.5 rounded-full', isConnected ? 'bg-red-500 animate-pulse' : 'bg-zinc-600')} />
            <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Live Feed</span>
=======
            {/* Pipeline steps — inline beside title */}
            <div className="flex items-center gap-2">
              {AGENT_STEPS.map((step, idx) => (
                <div key={step.id} className="flex items-center gap-2">
                  <div className="flex flex-col items-center gap-1">
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-500 border",
                      stepIdx === idx
                        ? cn(step.bg, step.border, "scale-110 shadow-sm", step.color)
                        : stepIdx != null && idx < stepIdx
                          ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                          : "bg-zinc-50 border-zinc-200 text-zinc-400"
                    )}>
                      {stepIdx != null && idx < stepIdx ? (
                        <CheckCircle className="w-3.5 h-3.5" />
                      ) : (
                        <step.icon className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <span className={cn(
                      "text-[7px] font-bold uppercase tracking-tight transition-opacity duration-500 whitespace-nowrap",
                      stepIdx === idx ? "opacity-100 text-zinc-800" : stepIdx != null && idx < stepIdx ? "opacity-60 text-zinc-600" : "opacity-40 text-zinc-400"
                    )}>
                      {step.label}
                    </span>
                  </div>
                  {idx < AGENT_STEPS.length - 1 && (
                    <div className={cn(
                      "w-6 h-[2px] rounded-full -mt-3",
                      stepIdx != null && idx < stepIdx ? "bg-emerald-200" : "bg-zinc-200"
                    )} />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="flex items-center gap-2">
              <div className={cn('w-1.5 h-1.5 rounded-full', isConnected ? 'bg-emerald-500' : 'bg-red-500 animate-pulse')} />
              <span className="text-[9px] font-bold uppercase tracking-tighter" style={{ color: isConnected ? '#059669' : '#ef4444' }}>
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className={cn('w-1.5 h-1.5 rounded-full', isConnected ? 'bg-red-500 animate-pulse' : 'bg-zinc-300')} />
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Live</span>
            </div>
>>>>>>> b7e70e9 (frontend2)
          </div>
        </div>

        {/* Activity detail + findings — compact bar */}
        {(activeStep || toolSteps.length > 1 || totalFindings > 0) && (
          <div className="mb-4 pb-4 border-b border-zinc-100 flex items-center gap-4 flex-wrap">
            {activeStep && (
              <div className="flex items-center gap-2">
                {isCycleActive ? (
                  <Loader2 className="w-3 h-3 text-zinc-900 animate-spin" />
                ) : (
                  <CheckCircle className="w-3 h-3 text-emerald-500" />
                )}
                <span className="text-[10px] text-zinc-500 font-medium truncate">{activeStep}</span>
              </div>
            )}

            {toolSteps.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {toolSteps.slice(-4, -1).map((step, i) => (
                  <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-500 font-medium border border-zinc-200">
                    {step.replace(/^.*?:\s*/, '').replace(/\.\.\.$/, '')}
                  </span>
                ))}
              </div>
            )}

            {totalFindings > 0 && (
              <div className="flex items-center gap-2 ml-auto">
                {findingsCount.anomalies > 0 && (
                  <span className="text-[9px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                    {findingsCount.anomalies} anomal{findingsCount.anomalies === 1 ? 'y' : 'ies'}
                  </span>
                )}
                {findingsCount.forecasts > 0 && (
                  <span className="text-[9px] font-bold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full border border-violet-200">
                    {findingsCount.forecasts} forecast{findingsCount.forecasts === 1 ? '' : 's'}
                  </span>
                )}
                {findingsCount.recommendations > 0 && (
                  <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    {findingsCount.recommendations} rec{findingsCount.recommendations === 1 ? '' : 's'}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Event Feed */}
        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2">
          {events.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-zinc-400 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin opacity-30" />
              <p className="text-[10px] font-bold uppercase tracking-widest">
                {isConnected ? 'Waiting for agent activity...' : 'Connecting to agent...'}
              </p>
            </div>
          )}
          {events.map((evt) => (
            <EventCard key={evt.id} event={evt} />
          ))}
        </div>

        {/* Bottom Fade Gradient */}
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-white to-transparent pointer-events-none" />
      </div>
    </div>
  );
}
