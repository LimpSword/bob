import React from 'react';
import {
  Cloud,
  Server,
  Database,
  HardDrive,
  Cpu,
  Globe,
  TrendingDown,
  Shield,
  Clock,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { AgentEvent, AnomalyFinding, ForecastFinding, RecommendationFinding } from '../types';

export interface Insight {
  id: string;
  title: string;
  service: string;
  region: string;
  current_cost: number;
  potential_saving: number;
  saving_percent: number;
  confidence: number;
  related_resources: string[];
  detected_at: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  type: 'anomaly' | 'forecast' | 'recommendation';
  raw?: AgentEvent;
}

const SERVICE_ICONS: Record<string, any> = {
  Lambda: Cpu,
  EC2: Server,
  S3: HardDrive,
  RDS: Database,
  CloudFront: Globe,
  default: Cloud,
};

function getServiceIcon(service: string) {
  const key = Object.keys(SERVICE_ICONS).find((k) => service.toLowerCase().includes(k.toLowerCase()));
  return key ? SERVICE_ICONS[key] : SERVICE_ICONS.default;
}

/** Convert raw SSE events into Insight objects */
export function eventsToInsights(events: AgentEvent[]): Insight[] {
  const insights: Insight[] = [];
  let counter = 0;

  for (const evt of events) {
    if (evt.type === 'anomaly' && evt.data) {
      const d = evt.data as AnomalyFinding;
      insights.push({
        id: evt.id || String(++counter),
        title: d.title,
        service: d.resource_id?.split('/')[0] || 'AWS Service',
        region: d.resource_id?.includes('eu-') ? 'EU-CENTRAL-1' : 'US-EAST-1',
        current_cost: d.deviation_pct ? d.deviation_pct * 2.5 : 50,
        potential_saving: d.deviation_pct ? d.deviation_pct * 1.2 : 25,
        saving_percent: d.deviation_pct ? Math.min(Math.round(d.deviation_pct), 100) : 30,
        confidence: d.severity === 'critical' ? 95 : d.severity === 'high' ? 90 : 80,
        related_resources: [d.resource_id],
        detected_at: evt.timestamp ? new Date(evt.timestamp * 1000).toISOString() : new Date().toISOString(),
        severity: (d.severity as Insight['severity']) || 'medium',
        type: 'anomaly',
        raw: evt,
      });
    }

    if (evt.type === 'forecast' && evt.data) {
      const d = evt.data as ForecastFinding;
      insights.push({
        id: evt.id || String(++counter),
        title: `${d.service} cost ${d.trend === 'up' ? 'increase' : 'decrease'} forecast`,
        service: d.service,
        region: 'Global',
        current_cost: d.predicted_total_usd || 100,
        potential_saving: d.trend === 'up' ? d.predicted_total_usd * (d.trend_pct / 100) : 0,
        saving_percent: Math.abs(Math.round(d.trend_pct)),
        confidence: 85,
        related_resources: [d.service],
        detected_at: evt.timestamp ? new Date(evt.timestamp * 1000).toISOString() : new Date().toISOString(),
        severity: d.trend_pct > 20 ? 'high' : 'medium',
        type: 'forecast',
        raw: evt,
      });
    }

    if (evt.type === 'recommendation' && evt.data) {
      const d = evt.data as RecommendationFinding;
      insights.push({
        id: evt.id || String(++counter),
        title: d.title,
        service: 'AWS',
        region: 'Global',
        current_cost: d.savings_usd * 3,
        potential_saving: d.savings_usd,
        saving_percent: Math.round((d.savings_usd / (d.savings_usd * 3)) * 100),
        confidence: d.priority === 'high' ? 92 : d.priority === 'medium' ? 85 : 75,
        related_resources: [],
        detected_at: evt.timestamp ? new Date(evt.timestamp * 1000).toISOString() : new Date().toISOString(),
        severity: d.priority === 'high' ? 'high' : d.priority === 'medium' ? 'medium' : 'low',
        type: 'recommendation',
        raw: evt,
      });
    }
  }

  // Sort by saving potential (descending)
  return insights.sort((a, b) => b.potential_saving - a.potential_saving);
}

// Fallback demo insights when no live data
export const DEMO_INSIGHTS: Insight[] = [
  {
    id: 'demo-1',
    title: 'Idle EC2 instances detected',
    service: 'AWS EC2',
    region: 'US-EAST-1',
    current_cost: 450.0,
    potential_saving: 450.0,
    saving_percent: 100,
    confidence: 95,
    related_resources: ['i-0a1b2c3d4e', 'i-5f6g7h8i9j'],
    detected_at: new Date(Date.now() - 3600000).toISOString(),
    severity: 'critical',
    type: 'anomaly',
  },
  {
    id: 'demo-2',
    title: 'Lambda over-provisioned memory',
    service: 'AWS Lambda',
    region: 'EU-CENTRAL-1',
    current_cost: 124.5,
    potential_saving: 45.2,
    saving_percent: 36,
    confidence: 92,
    related_resources: ['process-images', 'api-handler'],
    detected_at: new Date(Date.now() - 7200000).toISOString(),
    severity: 'high',
    type: 'recommendation',
  },
  {
    id: 'demo-3',
    title: 'Unused S3 cross-region replication',
    service: 'AWS S3',
    region: 'EU-CENTRAL-1',
    current_cost: 87.3,
    potential_saving: 32.6,
    saving_percent: 37,
    confidence: 88,
    related_resources: ['s3-data-backup'],
    detected_at: new Date(Date.now() - 14400000).toISOString(),
    severity: 'medium',
    type: 'anomaly',
  },
  {
    id: 'demo-4',
    title: 'RDS storage auto-scaling inefficiency',
    service: 'AWS RDS',
    region: 'US-WEST-2',
    current_cost: 210.0,
    potential_saving: 63.0,
    saving_percent: 30,
    confidence: 82,
    related_resources: ['prod-db-main'],
    detected_at: new Date(Date.now() - 28800000).toISOString(),
    severity: 'medium',
    type: 'forecast',
  },
  {
    id: 'demo-5',
    title: 'CloudFront cache hit ratio too low',
    service: 'AWS CloudFront',
    region: 'Global',
    current_cost: 156.0,
    potential_saving: 78.0,
    saving_percent: 50,
    confidence: 78,
    related_resources: ['d-abc123'],
    detected_at: new Date(Date.now() - 43200000).toISOString(),
    severity: 'high',
    type: 'recommendation',
  },
];

interface InsightsListProps {
  insights: Insight[];
  selectedId: string | null;
  onSelect: (insight: Insight) => void;
}

export function InsightsList({ insights, selectedId, onSelect }: InsightsListProps) {
  const Icon = Sparkles;
  const totalSaving = insights.reduce((sum, i) => sum + i.potential_saving, 0);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-zinc-100">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-1.5 bg-rose-50 rounded-lg border border-rose-200">
            <Sparkles className="w-4 h-4 text-rose-500" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-900">AI Findings</h2>
            <p className="text-[10px] text-zinc-400 font-medium">Sorted by saving potential</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold border border-zinc-200">
            {insights.length} found
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
            ${totalSaving.toFixed(0)}/mo saveable
          </span>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {insights.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-zinc-400 px-6">
            <Shield className="w-8 h-8 mb-3 opacity-30" />
            <p className="text-xs font-bold text-center">Waiting for AI analysis...</p>
            <p className="text-[10px] mt-1 text-center">Findings will appear here as the agent scans your infrastructure.</p>
          </div>
        )}

        {insights.map((insight) => {
          const SvcIcon = getServiceIcon(insight.service);
          const isSelected = selectedId === insight.id;
          const sevColor =
            insight.severity === 'critical' ? 'bg-red-500' :
            insight.severity === 'high' ? 'bg-orange-500' :
            insight.severity === 'medium' ? 'bg-amber-500' : 'bg-blue-500';
          const typeColor =
            insight.type === 'anomaly' ? 'bg-red-50 text-red-600 border-red-200' :
            insight.type === 'forecast' ? 'bg-violet-50 text-violet-600 border-violet-200' :
            'bg-amber-50 text-amber-600 border-amber-200';

          return (
            <button
              key={insight.id}
              onClick={() => onSelect(insight)}
              className={cn(
                'w-full text-left p-4 border-b border-zinc-50 transition-all duration-200 group relative',
                isSelected
                  ? 'bg-zinc-50 border-l-2 border-l-zinc-900'
                  : 'hover:bg-zinc-50/50 border-l-2 border-l-transparent',
              )}
            >
              {/* Severity dot */}
              <div className={cn('absolute top-5 left-1 w-1.5 h-1.5 rounded-full', sevColor)} />

              <div className="pl-2">
                {/* Service + type row */}
                <div className="flex items-center gap-2 mb-1.5">
                  <SvcIcon className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="text-[10px] text-zinc-500 font-medium">{insight.service}</span>
                  <span className="text-[9px] text-zinc-300">•</span>
                  <span className="text-[10px] text-zinc-400 font-medium">{insight.region}</span>
                  <span className={cn('text-[8px] px-1.5 py-0.5 rounded-full font-bold uppercase border ml-auto', typeColor)}>
                    {insight.type}
                  </span>
                </div>

                {/* Title */}
                <h4 className="text-xs font-bold text-zinc-800 mb-2 leading-snug group-hover:text-zinc-900">
                  {insight.title}
                </h4>

                {/* Saving highlight */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <TrendingDown className="w-3 h-3 text-emerald-500" />
                      <span className="text-sm font-bold text-emerald-600">${insight.potential_saving.toFixed(0)}</span>
                      <span className="text-[9px] text-zinc-400">/mo</span>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 font-bold border border-emerald-200">
                      -{insight.saving_percent}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                      <span className="text-[10px] text-zinc-500 font-medium">{insight.confidence}%</span>
                    </div>
                    <ChevronRight className={cn(
                      'w-3 h-3 transition-all',
                      isSelected ? 'text-zinc-900 translate-x-0.5' : 'text-zinc-300 group-hover:text-zinc-500'
                    )} />
                  </div>
                </div>

                {/* Time */}
                <div className="flex items-center gap-1 mt-2">
                  <Clock className="w-2.5 h-2.5 text-zinc-300" />
                  <span className="text-[9px] text-zinc-400">
                    {new Date(insight.detected_at).toLocaleString([], {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
