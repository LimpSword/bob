import React, { useState } from 'react';
import {
  X,
  Link2,
  Lightbulb,
  Activity,
  FileText,
  GitPullRequest,
  DollarSign,
  Clock,
  Check,
  Code,
  Cloud,
  MessageCircle,
  ShieldCheck,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import type { AgentEvent, AnomalyFinding, RootCauseData, ActionPlanData } from '../types';

interface FindingDetailModalProps {
  event: AgentEvent;
  onClose: () => void;
}

const EVIDENCE_ICON_MAP: Record<string, { icon: typeof Activity; color: string; bg: string; border: string }> = {
  metric: { icon: Activity, color: 'text-blue-500', bg: 'bg-blue-50', border: 'border-blue-200' },
  log: { icon: FileText, color: 'text-red-500', bg: 'bg-red-50', border: 'border-red-200' },
  code: { icon: GitPullRequest, color: 'text-purple-500', bg: 'bg-purple-50', border: 'border-purple-200' },
  cost: { icon: DollarSign, color: 'text-emerald-500', bg: 'bg-emerald-50', border: 'border-emerald-200' },
};

function RootCauseSection({ rootCause }: { rootCause: RootCauseData }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-violet-50 rounded-lg border border-violet-200">
          <Link2 className="w-4 h-4 text-violet-500" />
        </div>
        <h3 className="text-sm font-bold text-zinc-900">Root Cause Analysis</h3>
      </div>

      {/* Summary */}
      <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-200 mb-4">
        <p className="text-xs text-zinc-700 leading-relaxed">{rootCause.summary}</p>
      </div>

      {/* Evidence */}
      {rootCause.evidence && rootCause.evidence.length > 0 && (
        <div className="mb-4">
          <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-3">Evidence</h4>
          <div className="space-y-2">
            {rootCause.evidence.map((ev, i) => {
              const config = EVIDENCE_ICON_MAP[ev.type] || EVIDENCE_ICON_MAP.metric;
              const Icon = config.icon;
              return (
                <div key={i} className={cn('p-3 rounded-xl border', config.bg, config.border)}>
                  <div className="flex items-start gap-2.5">
                    <Icon className={cn('w-3.5 h-3.5 mt-0.5 flex-shrink-0', config.color)} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-zinc-800">{ev.description}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5 leading-relaxed">{ev.details}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Timeline */}
      {rootCause.timeline && rootCause.timeline.length > 0 && (
        <div>
          <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-3">Timeline</h4>
          <div className="relative">
            <div className="absolute left-3 top-2 bottom-2 w-px bg-zinc-200" />
            <div className="space-y-3">
              {rootCause.timeline.map((item, i) => (
                <div key={i} className="relative pl-8">
                  <div className="absolute left-1.5 top-1 w-3 h-3 rounded-full bg-white border-2 border-zinc-300" />
                  <div>
                    <span className="text-[9px] font-bold text-zinc-400">{item.timestamp}</span>
                    <p className="text-[11px] text-zinc-700 leading-relaxed">{item.event}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ActionPlanSection({ actionPlan }: { actionPlan: ActionPlanData }) {
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  const toggleStep = (idx: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const riskColor =
    actionPlan.risk === 'low' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
    actionPlan.risk === 'medium' ? 'bg-amber-50 text-amber-600 border-amber-200' :
    'bg-red-50 text-red-600 border-red-200';

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <div className="p-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
          <Lightbulb className="w-4 h-4 text-emerald-500" />
        </div>
        <h3 className="text-sm font-bold text-zinc-900">Action Plan</h3>
      </div>

      {/* Summary badges */}
      <div className="flex items-center gap-2 flex-wrap mb-4">
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 font-bold border border-zinc-200">
          {actionPlan.title}
        </span>
        <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-bold border', riskColor)}>
          {actionPlan.risk} risk
        </span>
        {actionPlan.estimated_saving_usd > 0 && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
            Save ~${actionPlan.estimated_saving_usd.toFixed(0)}/mo
          </span>
        )}
      </div>

      {/* Steps */}
      <div className="space-y-2 mb-4">
        {actionPlan.steps.map((step, idx) => {
          const isDone = completedSteps.has(idx);
          return (
            <button
              key={idx}
              onClick={() => toggleStep(idx)}
              className={cn(
                'w-full text-left p-3 rounded-xl border transition-all duration-200 group',
                isDone
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-white border-zinc-200 hover:border-zinc-300 hover:shadow-sm',
              )}
            >
              <div className="flex items-start gap-3">
                <div className={cn(
                  'w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 border transition-all',
                  isDone
                    ? 'bg-emerald-500 border-emerald-500'
                    : 'bg-white border-zinc-300 group-hover:border-zinc-400',
                )}>
                  {isDone ? (
                    <Check className="w-2.5 h-2.5 text-white" />
                  ) : (
                    <span className="text-[9px] font-bold text-zinc-400">{idx + 1}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className={cn(
                    'text-xs font-bold mb-0.5 transition-colors',
                    isDone ? 'text-emerald-700 line-through' : 'text-zinc-800',
                  )}>
                    {step.title}
                  </h4>
                  <p className={cn(
                    'text-[10px] leading-relaxed',
                    isDone ? 'text-emerald-600/60' : 'text-zinc-500',
                  )}>
                    {step.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Action buttons */}
      <div className="space-y-2">
        <button className="w-full flex items-center justify-center gap-2 py-2.5 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-zinc-800 transition-colors">
          <Code className="w-3.5 h-3.5" />
          Generate Optimization PR
        </button>
        <div className="flex gap-2">
          <button className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 hover:bg-zinc-50 transition-colors">
            <Cloud className="w-3.5 h-3.5" />
            Apply in AWS
          </button>
          <button className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 hover:bg-zinc-50 transition-colors">
            <MessageCircle className="w-3.5 h-3.5" />
            Ask Bob
          </button>
        </div>
      </div>

      {/* EU AI Act notice */}
      <div className="flex items-start gap-2.5 p-3 bg-blue-50 rounded-xl border border-blue-200 mt-4">
        <ShieldCheck className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[10px] font-bold text-blue-700">Human Review Required</p>
          <p className="text-[9px] text-blue-600 mt-0.5 leading-relaxed">
            Per EU AI Act requirements, this optimization requires human approval before deployment.
          </p>
        </div>
      </div>
    </div>
  );
}

function LoadingPlaceholder({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-zinc-400">
      <Loader2 className="w-6 h-6 animate-spin mb-2 opacity-40" />
      <p className="text-[10px] font-bold uppercase tracking-widest">{label}</p>
      <p className="text-[9px] mt-1">AI agents are analyzing this finding...</p>
    </div>
  );
}

export function FindingDetailModal({ event, onClose }: FindingDetailModalProps) {
  const data = event.data as AnomalyFinding | undefined;

  const sevColor =
    data?.severity === 'critical' || data?.severity === 'high'
      ? 'bg-red-50 text-red-600 border-red-200'
      : data?.severity === 'warning' || data?.severity === 'medium'
        ? 'bg-amber-50 text-amber-600 border-amber-200'
        : 'bg-blue-50 text-blue-600 border-blue-200';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />

      {/* Modal content */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative bg-white rounded-2xl shadow-2xl shadow-black/10 w-[700px] max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-zinc-100 flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <h2 className="text-base font-bold text-zinc-900 truncate">{data?.title || 'Finding Details'}</h2>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {data?.severity && (
                <span className={cn('text-[9px] px-2 py-0.5 rounded-full font-bold uppercase border', sevColor)}>
                  {data.severity}
                </span>
              )}
              {data?.resource_id && (
                <span className="text-[10px] text-zinc-500 font-medium">{data.resource_id}</span>
              )}
              {data?.deviation_pct != null && (
                <span className="text-[10px] text-red-500 font-bold">+{data.deviation_pct.toFixed(1)}% deviation</span>
              )}
            </div>
            {data?.description && (
              <p className="text-xs text-zinc-500 mt-2 leading-relaxed">{data.description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 transition-colors flex-shrink-0 ml-4"
          >
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-6">
          {/* Root Cause */}
          {data?.root_cause ? (
            <RootCauseSection rootCause={data.root_cause} />
          ) : (
            <LoadingPlaceholder label="Investigating root cause..." />
          )}

          {/* Divider */}
          <div className="border-t border-zinc-100" />

          {/* Action Plan */}
          {data?.action_plan ? (
            <ActionPlanSection actionPlan={data.action_plan} />
          ) : (
            <LoadingPlaceholder label="Building action plan..." />
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
