import React from 'react';
import { LucideIcon } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, YAxis, XAxis, CartesianGrid } from 'recharts';
import { cn } from '../lib/utils';

export interface ResourceCardProps {
  key?: React.Key;
  title: string;
  subtitle: string;
  value: string;
  change: string;
  changeType: 'increase' | 'decrease';
  icon: LucideIcon;
  data: { time: string; value: number }[];
  stats: { label: string; value: string }[];
  color: string;
}

export function ResourceCard({ 
  title, 
  subtitle, 
  value, 
  change, 
  changeType, 
  icon: Icon, 
  data, 
  stats,
  color 
}: ResourceCardProps) {
  const gradientId = `color-${title.replace(/\s+/g, '-')}`;
  
  return (
    <div className="glass-card rounded-2xl p-5 group relative overflow-hidden flex flex-col h-full border-white/[0.05]">
      <div className="flex justify-between items-start mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/5 rounded-lg border border-white/10 text-zinc-400 group-hover:text-white transition-colors">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white tracking-tight">{title}</h4>
            <p className="text-[10px] text-zinc-500 font-medium">{subtitle}</p>
          </div>
        </div>
        <div className="text-right">
          <h3 className="text-xl font-bold text-white tracking-tight leading-none mb-1">{value}</h3>
          <p className={cn(
            "text-[10px] font-bold",
            changeType === 'increase' ? "text-red-400" : "text-emerald-400"
          )}>
            {change} vs avg
          </p>
        </div>
      </div>

      <div className="flex-1 h-40 -mx-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
                <stop offset="95%" stopColor={color} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid 
              strokeDasharray="3 3" 
              vertical={false} 
              stroke="rgba(255,255,255,0.03)" 
            />
            <XAxis 
              dataKey="time" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#52525b', fontSize: 9, fontWeight: 500 }}
              dy={10}
              interval="preserveStartEnd"
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#52525b', fontSize: 9, fontWeight: 500 }}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
            />
            <Area 
              type="monotone" 
              dataKey="value" 
              stroke={color} 
              strokeWidth={2} 
              fillOpacity={1} 
              fill={`url(#${gradientId})`} 
              animationDuration={1000}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-white/[0.05]">
        {stats.map((stat, i) => (
          <div key={i}>
            <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-wider mb-0.5">{stat.label}</p>
            <p className="text-xs font-bold text-zinc-200">{stat.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ChangeCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  color: string;
}

export function ChangeCard({ label, value, icon: Icon, color }: ChangeCardProps) {
  return (
    <div className="glass-card rounded-2xl p-6 flex items-center gap-6 group hover:bg-white/[0.05] transition-all">
      <div className={cn("p-3 rounded-xl bg-opacity-10", color.replace('text-', 'bg-'))}>
        <Icon className={cn("w-6 h-6", color)} />
      </div>
      <div>
        <p className="text-xs font-bold text-zinc-500 uppercase tracking-[0.1em] mb-1">{label}</p>
        <h3 className={cn("text-3xl font-bold tracking-tight", color)}>{value}</h3>
      </div>
    </div>
  );
}
