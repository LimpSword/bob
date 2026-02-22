import React from 'react';
import {
  Calendar,
  Cloud,
  Sparkles,
  DollarSign,
  Loader2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '../lib/utils';

interface TopAnalysisBarProps {
  insightsCount: number;
  totalSaving: number;
  isConnected: boolean;
  isCycleActive: boolean;
  timeRange: string;
}

export function TopAnalysisBar({ insightsCount, totalSaving, isConnected, isCycleActive, timeRange }: TopAnalysisBarProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/80 backdrop-blur border border-zinc-200/60 shadow-sm">
      {/* Connection status — left side */}
      <div className={cn(
        'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all shrink-0',
        isConnected
          ? 'bg-emerald-50 text-emerald-600'
          : 'bg-red-50 text-red-500 animate-pulse',
      )}>
        {isConnected ? (
          <>
            {isCycleActive ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Wifi className="w-3 h-3" />
            )}
            {isCycleActive ? 'Analyzing...' : 'Connected'}
          </>
        ) : (
          <>
            <WifiOff className="w-3 h-3" />
            Disconnected
          </>
        )}
      </div>

      <div className="w-px h-4 bg-zinc-200" />

      {/* Info items — center, evenly spaced */}
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 font-medium shrink-0">
          <Calendar className="w-3.5 h-3.5 text-blue-500" />
          <span>Past {timeRange}</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 font-medium shrink-0">
          <Cloud className="w-3.5 h-3.5 text-zinc-400" />
          <span>All AWS Services</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{insightsCount} Optimization {insightsCount === 1 ? 'Opportunity' : 'Opportunities'}</span>
        </div>
      </div>

      <div className="w-px h-4 bg-zinc-200" />

      {/* Savings — right side, prominent */}
      <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-50 text-emerald-600 text-[11px] font-bold shrink-0">
        <DollarSign className="w-3.5 h-3.5" />
        ${totalSaving.toFixed(0)}/mo saved
      </div>
    </div>
  );
}
