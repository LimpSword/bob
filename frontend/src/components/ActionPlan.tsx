import React, { useState } from 'react';
import {
  Lightbulb,
  Code,
  Cloud,
  MessageCircle,
  ChevronRight,
  Check,
  AlertCircle,
  ShieldCheck,
  Zap,
  ArrowRight,
  Scale,
  ExternalLink,
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { Insight } from './InsightsList';
import type { RecommendationFinding } from '../types';

interface ActionStep {
  title: string;
  description: string;
  done: boolean;
}

interface ActionPlanData {
  title: string;
  estimated_saving: number;
  risk: 'low' | 'medium' | 'high';
  steps: ActionStep[];
  alternative?: {
    title: string;
    saving: number;
    description: string;
  };
}

function buildActionPlan(insight: Insight): ActionPlanData {
  if (insight.service.toLowerCase().includes('lambda')) {
    return {
      title: 'Optimize Lambda Configuration',
      estimated_saving: insight.potential_saving,
      risk: 'low',
      steps: [
        { title: 'Reduce memory allocation', description: `Lower from 1024MB to 512MB based on 7-day peak memory analysis of ${insight.related_resources[0] || 'function'}`, done: false },
        { title: 'Enable provisioned concurrency', description: 'Reduce cold starts and save ~30% on invocation costs for predictable workloads', done: false },
        { title: 'Optimize code execution path', description: 'Refactor loop processing to parallel map/reduce pattern', done: false },
      ],
      alternative: {
        title: 'Migrate to Step Functions',
        saving: insight.potential_saving * 0.6,
        description: 'Move orchestration logic to Step Functions for better cost control at lower risk',
      },
    };
  }

  if (insight.service.toLowerCase().includes('ec2')) {
    return {
      title: 'Right-size or Terminate EC2 Instances',
      estimated_saving: insight.potential_saving,
      risk: insight.saving_percent === 100 ? 'low' : 'medium',
      steps: [
        { title: 'Verify instance workload', description: `Check if ${insight.related_resources.join(', ') || 'instance'} has active connections or cron jobs`, done: false },
        { title: 'Create AMI snapshot', description: 'Back up instance state before termination for recovery safety', done: false },
        { title: 'Terminate idle instances', description: `Stop ${insight.related_resources.length || 1} instances with <5% CPU over 7 days`, done: false },
      ],
      alternative: {
        title: 'Switch to Spot Instances',
        saving: insight.potential_saving * 0.7,
        description: 'If workload is fault-tolerant, use spot instances for up to 90% savings',
      },
    };
  }

  if (insight.service.toLowerCase().includes('s3')) {
    return {
      title: 'Optimize S3 Storage Configuration',
      estimated_saving: insight.potential_saving,
      risk: 'low',
      steps: [
        { title: 'Disable unused cross-region replication', description: 'The replication rule has no active consumers and can be safely removed', done: false },
        { title: 'Enable Intelligent-Tiering', description: 'Automatically move infrequently accessed objects to cheaper storage tiers', done: false },
        { title: 'Set lifecycle policies', description: 'Auto-delete temporary objects older than 30 days', done: false },
      ],
    };
  }

  if (insight.service.toLowerCase().includes('rds')) {
    return {
      title: 'Optimize RDS Storage & Instance',
      estimated_saving: insight.potential_saving,
      risk: 'medium',
      steps: [
        { title: 'Review storage auto-scaling limits', description: 'Current max is 500GB but usage never exceeds 200GB. Reduce ceiling.', done: false },
        { title: 'Switch to Reserved Instance', description: 'Lock in 1-year RI for ~40% savings over on-demand pricing', done: false },
        { title: 'Enable Performance Insights', description: 'Monitor query performance to identify slow queries consuming resources', done: false },
      ],
      alternative: {
        title: 'Migrate to Aurora Serverless',
        saving: insight.potential_saving * 0.8,
        description: 'For variable workloads, Aurora Serverless scales to zero and reduces idle costs',
      },
    };
  }

  // Generic plan
  return {
    title: `Optimize ${insight.service} Usage`,
    estimated_saving: insight.potential_saving,
    risk: 'medium',
    steps: [
      { title: 'Audit resource utilization', description: `Review all ${insight.service} resources for waste and inefficiency`, done: false },
      { title: 'Apply right-sizing', description: 'Match resource allocation to actual usage patterns over 30 days', done: false },
      { title: 'Implement monitoring alerts', description: 'Set up budget alerts and usage anomaly detection', done: false },
    ],
  };
}

interface ActionPlanProps {
  insight: Insight | null;
  liveRecommendations: RecommendationFinding[];
}

export function ActionPlan({ insight, liveRecommendations }: ActionPlanProps) {
  const [activeTab, setActiveTab] = useState<'recommended' | 'alternative' | 'compare'>('recommended');
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  const toggleStep = (idx: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  if (!insight) {
    return (
      <div className="flex flex-col h-full">
        <div className="px-5 pt-5 pb-4 border-b border-zinc-100">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
              <Lightbulb className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-zinc-900">Action Plan</h2>
              <p className="text-[10px] text-zinc-400 font-medium">Concrete steps to save money</p>
            </div>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 px-8">
          <Lightbulb className="w-10 h-10 mb-3 opacity-20" />
          <p className="text-xs font-bold text-center">Select a finding to see action plans</p>
          <p className="text-[10px] mt-1 text-center leading-relaxed">
            Detailed optimization steps with estimated savings and risk levels.
          </p>
        </div>

        {/* Live recommendations preview */}
        {liveRecommendations.length > 0 && (
          <div className="px-5 pb-5 border-t border-zinc-100 pt-4">
            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-3">
              Recent AI Recommendations
            </h4>
            <div className="space-y-2">
              {liveRecommendations.slice(0, 3).map((rec, i) => (
                <div key={i} className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                  <p className="text-xs font-bold text-zinc-800">{rec.title}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">{rec.action}</p>
                  {rec.savings_usd > 0 && (
                    <span className="text-[10px] text-emerald-600 font-bold mt-1 inline-block">
                      Save ~${rec.savings_usd.toFixed(0)}/mo
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const plan = buildActionPlan(insight);
  const riskColor =
    plan.risk === 'low' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
    plan.risk === 'medium' ? 'bg-amber-50 text-amber-600 border-amber-200' :
    'bg-red-50 text-red-600 border-red-200';

  const tabs = [
    { id: 'recommended' as const, label: 'Recommended' },
    ...(plan.alternative ? [{ id: 'alternative' as const, label: 'Alternative' }] : []),
    ...(plan.alternative ? [{ id: 'compare' as const, label: 'Compare' }] : []),
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-zinc-100">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-1.5 bg-emerald-50 rounded-lg border border-emerald-200">
            <Lightbulb className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-900">Action Plan</h2>
            <p className="text-[10px] text-zinc-400 font-medium">{plan.title}</p>
          </div>
        </div>

        {/* Summary badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
            Save ${plan.estimated_saving.toFixed(0)}/mo
          </span>
          <span className={cn('text-[10px] px-2 py-0.5 rounded-full font-bold border', riskColor)}>
            {plan.risk} risk
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold border border-zinc-200">
            {plan.steps.length} steps
          </span>
        </div>

        {/* Tabs */}
        {tabs.length > 1 && (
          <div className="flex items-center gap-1 mt-3 bg-zinc-100 rounded-lg p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex-1 text-[10px] font-bold py-1.5 rounded-md transition-all',
                  activeTab === tab.id
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-700',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4">
        {activeTab === 'recommended' && (
          <div className="space-y-3">
            {plan.steps.map((step, idx) => {
              const isDone = completedSteps.has(idx);
              return (
                <button
                  key={idx}
                  onClick={() => toggleStep(idx)}
                  className={cn(
                    'w-full text-left p-4 rounded-xl border transition-all duration-200 group',
                    isDone
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-white border-zinc-200 hover:border-zinc-300 hover:shadow-sm',
                  )}
                >
                  <div className="flex items-start gap-3">
                    {/* Step indicator */}
                    <div className={cn(
                      'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 border transition-all',
                      isDone
                        ? 'bg-emerald-500 border-emerald-500'
                        : 'bg-white border-zinc-300 group-hover:border-zinc-400',
                    )}>
                      {isDone ? (
                        <Check className="w-3 h-3 text-white" />
                      ) : (
                        <span className="text-[10px] font-bold text-zinc-400">{idx + 1}</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className={cn(
                        'text-xs font-bold mb-1 transition-colors',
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

            {/* Action buttons */}
            <div className="pt-4 space-y-2">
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
        )}

        {activeTab === 'alternative' && plan.alternative && (
          <div className="space-y-4">
            <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-200">
              <h4 className="text-xs font-bold text-zinc-800 mb-1">{plan.alternative.title}</h4>
              <p className="text-[10px] text-zinc-500 leading-relaxed mb-3">{plan.alternative.description}</p>
              <div className="flex items-center gap-3">
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
                  Save ${plan.alternative.saving.toFixed(0)}/mo
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
                  Lower risk
                </span>
              </div>
            </div>

            <button className="w-full flex items-center justify-center gap-2 py-2.5 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 hover:bg-zinc-50 transition-colors">
              <ArrowRight className="w-3.5 h-3.5" />
              Use Alternative Plan
            </button>
          </div>
        )}

        {activeTab === 'compare' && plan.alternative && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-zinc-200">
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200">
                    <th className="text-left px-3 py-2 font-bold text-zinc-500 uppercase tracking-wider">Criteria</th>
                    <th className="text-left px-3 py-2 font-bold text-zinc-500 uppercase tracking-wider">Recommended</th>
                    <th className="text-left px-3 py-2 font-bold text-zinc-500 uppercase tracking-wider">Alternative</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-zinc-100">
                    <td className="px-3 py-2.5 font-bold text-zinc-700">Estimated Saving</td>
                    <td className="px-3 py-2.5 text-emerald-600 font-bold">${plan.estimated_saving.toFixed(0)}/mo</td>
                    <td className="px-3 py-2.5 text-emerald-600 font-bold">${plan.alternative.saving.toFixed(0)}/mo</td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="px-3 py-2.5 font-bold text-zinc-700">Risk Level</td>
                    <td className="px-3 py-2.5">
                      <span className={cn('px-1.5 py-0.5 rounded font-bold uppercase', riskColor)}>{plan.risk}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 border border-emerald-200 font-bold uppercase">low</span>
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="px-3 py-2.5 font-bold text-zinc-700">Effort</td>
                    <td className="px-3 py-2.5 text-zinc-600">{plan.steps.length} steps</td>
                    <td className="px-3 py-2.5 text-zinc-600">Migration needed</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-bold text-zinc-700">Time to Value</td>
                    <td className="px-3 py-2.5 text-zinc-600">Immediate</td>
                    <td className="px-3 py-2.5 text-zinc-600">1-2 weeks</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex items-start gap-2 p-3 bg-amber-50 rounded-xl border border-amber-200">
              <Scale className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-[10px] text-amber-700 leading-relaxed">
                <span className="font-bold">AI Recommendation:</span> Use the recommended plan for immediate savings.
                Consider the alternative for long-term cost optimization with lower risk.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
