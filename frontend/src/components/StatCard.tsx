import React from 'react';
import { TrendingUp, TrendingDown, LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';

interface StatCardProps {
  title: string;
  value: string;
  status: string;
  statusType: 'high' | 'normal' | 'ok' | 'ml';
  progress: number;
  footer: string;
  color: string;
}

export function StatCard({ title, value, status, statusType, progress, footer, color }: StatCardProps) {
  const getStatusColor = () => {
    switch (statusType) {
      case 'high': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'ml': return 'text-purple-400 bg-purple-400/10 border-purple-400/20';
      case 'normal': return 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20';
      case 'ok': return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
      default: return 'text-zinc-400 bg-zinc-400/10 border-zinc-400/20';
    }
  };

  const getProgressColor = () => {
    switch (statusType) {
      case 'high': return 'from-orange-500 to-red-500';
      case 'ml': return 'from-purple-500 to-pink-500';
      case 'normal': return 'from-cyan-500 to-blue-500';
      case 'ok': return 'from-emerald-500 to-teal-500';
      default: return 'from-zinc-500 to-zinc-400';
    }
  };

  return (
    <div className="glass-card rounded-2xl p-6 group relative overflow-hidden">
      <div className="flex justify-between items-center mb-6">
        <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em]">{title}</span>
        <span className={cn(
          "text-[10px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-wider",
          getStatusColor()
        )}>
          {status}
        </span>
      </div>
      
      <div className="mb-6">
        <h3 className={cn(
          "text-5xl font-extralight tracking-tighter",
          statusType === 'high' ? 'text-gradient-orange' :
          statusType === 'ml' ? 'text-gradient-purple' :
          statusType === 'normal' ? 'text-gradient-cyan' :
          'text-gradient-green'
        )}>
          {value}
        </h3>
      </div>

      <div className="space-y-3">
        <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden relative">
          <div 
            className={cn("absolute inset-y-0 left-0 rounded-full bg-gradient-to-r shadow-[0_0_10px_rgba(255,255,255,0.2)]", getProgressColor())} 
            style={{ width: `${progress}%` }} 
          />
          {/* Glow point */}
          <div 
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full blur-[2px] shadow-[0_0_10px_#fff]"
            style={{ left: `calc(${progress}% - 6px)` }}
          />
        </div>
        <p className="text-[10px] text-zinc-600 font-medium tracking-wide">{footer}</p>
      </div>
    </div>
  );
}
