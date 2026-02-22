import React, { useState, useEffect } from 'react';
import { Zap, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import { cn } from '../lib/utils';
import { fetchDashboardSummary } from '../api';
import type { Recommendation, RecommendationFinding } from '../types';

interface RecommendationsProps {
  data?: Recommendation[];
  liveRecommendations?: RecommendationFinding[];
}

export function Recommendations({ data, liveRecommendations }: RecommendationsProps) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>(data || []);

  useEffect(() => {
    if (data) {
      setRecommendations(data);
      return;
    }
    fetchDashboardSummary()
      .then((summary) => setRecommendations(summary.recommendations))
      .catch((err) => console.error('Failed to fetch recommendations:', err));
  }, [data]);

  // Merge live recommendations from the agent stream
  useEffect(() => {
    if (!liveRecommendations || liveRecommendations.length === 0) return;
    setRecommendations((prev) => {
      const liveAsRecs: Recommendation[] = liveRecommendations.map((lr, i) => ({
        id: `live-${i}-${lr.title}`,
        title: lr.title,
        description: lr.reason
          ? `${lr.action}\n\nWhy: ${lr.reason}`
          : lr.action,
        impact: lr.priority === 'high' ? 'High' : lr.priority === 'medium' ? 'Medium' : 'Low',
        savings: lr.savings_usd,
        service: 'Agent',
      }));
      // Deduplicate by title
      const existingTitles = new Set(prev.map((r) => r.title));
      const newOnes = liveAsRecs.filter((r) => !existingTitles.has(r.title));
      return [...newOnes, ...prev];
    });
  }, [liveRecommendations]);

  return (
    <div className="space-y-4">
      {recommendations.length === 0 && (
        <p className="text-zinc-400 text-sm text-center py-8">No recommendations available.</p>
      )}
      {recommendations.map((rec) => (
        <div
          key={rec.id}
          className="glass-card glass-card-hover rounded-xl p-4 group cursor-pointer"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-zinc-100 rounded-md border border-zinc-200">
                <Zap className="w-4 h-4 text-zinc-700" />
              </div>
              <h4 className="text-sm font-bold text-zinc-900 group-hover:text-zinc-600 transition-colors">{rec.title}</h4>
            </div>
            <span className={cn(
              "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider",
              rec.impact === 'High' ? "bg-red-50 text-red-600 border border-red-200" :
              rec.impact === 'Medium' ? "bg-amber-50 text-amber-600 border border-amber-200" :
              "bg-blue-50 text-blue-600 border border-blue-200"
            )}>
              {rec.impact} Impact
            </span>
          </div>
          <p className="text-zinc-500 text-xs mb-4 leading-relaxed">{rec.description}</p>
          <div className="flex items-center justify-between pt-3 border-t border-zinc-100">
            <div className="flex items-center gap-4">
              <div className="flex flex-col">
                <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-tighter">Est. Savings</span>
                <span className="text-emerald-600 font-bold text-sm tracking-tight">${rec.savings}/mo</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-zinc-400 uppercase font-bold tracking-tighter">Service</span>
                <span className="text-zinc-700 font-medium text-xs">{rec.service}</span>
              </div>
            </div>
            <button className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 hover:text-zinc-600 transition-colors">
              Apply Fix <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      ))}
      <button className="w-full py-3 border border-dashed border-zinc-300 rounded-xl text-zinc-400 text-xs font-bold hover:bg-zinc-50 hover:border-zinc-400 transition-all uppercase tracking-widest">
        Scan for new opportunities
      </button>
    </div>
  );
}

export function AnomalyFeed() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Recent Anomalies
        </h3>
        <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Last 24h</span>
      </div>
      <div className="space-y-2">
        {[
          { id: 1, service: 'S3 Transfer', region: 'us-west-2', cost: '+$132.70', time: '2h ago', severity: 'critical' },
          { id: 2, service: 'Lambda', region: 'eu-central-1', cost: '+$23.50', time: '5h ago', severity: 'warning' },
          { id: 3, service: 'RDS Storage', region: 'us-east-1', cost: '+$12.10', time: '12h ago', severity: 'info' },
        ].map((item) => (
          <div key={item.id} className="flex items-center justify-between p-3 bg-white/[0.03] rounded-lg border border-white/[0.05] hover:bg-white/[0.07] transition-colors group">
            <div className="flex items-center gap-3">
              <div className={cn(
                "w-1.5 h-1.5 rounded-full",
                item.severity === 'critical' ? "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]" :
                item.severity === 'warning' ? "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.4)]" : "bg-blue-500"
              )} />
              <div className="flex flex-col">
                <span className="text-xs font-bold text-zinc-200 group-hover:text-white transition-colors">{item.service}</span>
                <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-medium">{item.region}</span>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className={cn(
                "text-xs font-bold tracking-tight",
                item.severity === 'critical' ? "text-red-400" : "text-amber-400"
              )}>{item.cost}</span>
              <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-medium">
                <Clock className="w-2.5 h-2.5" />
                {item.time}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
