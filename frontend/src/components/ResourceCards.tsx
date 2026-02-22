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
  unit?: '%' | 'ms' | 'count';
  hideValue?: boolean;
}

function formatTickValue(v: number, unit?: string): string {
  if (unit === 'ms') return `${v}ms`;
  if (unit === 'count') return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v);
  return `${v}%`;
}

/** Fill missing hours so the chart shows a continuous time axis */
function fillTimeGaps(data: { time: string; value: number }[]): { time: string; value: number }[] {
  if (data.length < 2) return data;

  const byHour = new Map(data.map((d) => [d.time, d.value]));
  const startHour = parseInt(data[0].time.split(':')[0], 10);
  const endHour = parseInt(data[data.length - 1].time.split(':')[0], 10);

  const filled: { time: string; value: number }[] = [];
  // Handle wrap-around (e.g., 22:00 → 04:00)
  const count = endHour >= startHour
    ? endHour - startHour + 1
    : 24 - startHour + endHour + 1;

  for (let i = 0; i < count; i++) {
    const h = (startHour + i) % 24;
    const key = `${String(h).padStart(2, '0')}:00`;
    filled.push({ time: key, value: byHour.get(key) ?? 0 });
  }
  return filled;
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
  color,
  unit = '%',
  hideValue = false,
}: ResourceCardProps) {
  const gradientId = `color-${title.replace(/\s+/g, '-')}`;
  const filledData = fillTimeGaps(data);

  return (
    <div className="glass-card rounded-2xl p-5 group relative overflow-hidden flex flex-col h-full">
      <div className="flex justify-between items-start mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-zinc-100 rounded-lg border border-zinc-200 text-zinc-600 group-hover:text-zinc-900 transition-colors">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-zinc-900 tracking-tight">{title}</h4>
            <p className="text-[10px] text-zinc-500 font-medium">{subtitle}</p>
          </div>
        </div>
        {!hideValue && (
          <div className="text-right">
            <h3 className="text-xl font-bold text-zinc-900 tracking-tight leading-none mb-1">{value}</h3>
            <p className={cn(
              "text-[10px] font-bold",
              changeType === 'increase' ? "text-red-500" : "text-emerald-600"
            )}>
              {change} vs avg
            </p>
          </div>
        )}
      </div>

      <div className="flex-1 h-40 -mx-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={filledData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.15}/>
                <stop offset="95%" stopColor={color} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid 
              strokeDasharray="3 3" 
              vertical={false} 
              stroke="rgba(0,0,0,0.04)" 
            />
            <XAxis 
              dataKey="time" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#a1a1aa', fontSize: 9, fontWeight: 500 }}
              dy={10}
              interval="preserveStartEnd"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#a1a1aa', fontSize: 9, fontWeight: 500 }}
              domain={unit === '%' ? [0, 100] : ['auto', 'auto']}
              tickFormatter={(v: number) => formatTickValue(v, unit)}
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

      {stats.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-zinc-100">
          {stats.map((stat, i) => (
            <div key={i}>
              <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-wider mb-0.5">{stat.label}</p>
              <p className="text-xs font-bold text-zinc-700">{stat.value}</p>
            </div>
          ))}
        </div>
      )}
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
    <div className="glass-card rounded-2xl p-6 flex items-center gap-6 group hover:shadow-md transition-all">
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
