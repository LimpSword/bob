import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import type { ServiceSpend } from '../types';

const COLORS = ['#18181b', '#3f3f46', '#52525b', '#71717a', '#a1a1aa', '#d4d4d8', '#e4e4e7'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-zinc-200 p-3 rounded-xl shadow-lg">
        <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-widest mb-1">{label}</p>
        <p className="text-zinc-900 font-bold text-lg tracking-tight">${payload[0].value.toLocaleString()}</p>
      </div>
    );
  }
  return null;
};

interface SpendTrendChartProps {
  data?: { date: string; amount: number }[];
}

export function SpendTrendChart({ data = [] }: SpendTrendChartProps) {
  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="colorSpend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#18181b" stopOpacity={0.1}/>
              <stop offset="95%" stopColor="#18181b" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
            tickFormatter={(str) => {
              const parts = str.split('-');
              return `${parts[2]}/${parts[1]}`;
            }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
            tickFormatter={(val) => `$${val}`}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="amount"
            stroke="#18181b"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#colorSpend)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface ServiceBreakdownChartProps {
  data?: { name: string; value: number; color?: string }[];
}

export function ServiceBreakdownChart({ data = [] }: ServiceBreakdownChartProps) {
  const coloredData = data.map((d, i) => ({ ...d, color: d.color || COLORS[i % COLORS.length] }));
  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={coloredData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" horizontal={false} />
          <XAxis type="number" hide />
          <YAxis
            dataKey="name"
            type="category"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#71717a', fontSize: 10 }}
            width={100}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.02)' }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
            {coloredData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface CloudDistributionChartProps {
  data?: ServiceSpend[];
}

export function CloudDistributionChart({ data = [] }: CloudDistributionChartProps) {
  const coloredData = data.map((d, i) => ({ ...d, color: d.color || COLORS[i % COLORS.length] }));
  return (
    <div className="h-[200px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={coloredData}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={80}
            paddingAngle={5}
            dataKey="value"
          >
            {coloredData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="flex justify-center gap-4 mt-2">
        {coloredData.map((item) => (
          <div key={item.name} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="text-[10px] text-zinc-500 font-medium uppercase">{item.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  warning: '#eab308',
  medium: '#eab308',
  low: '#06b6d4',
  info: '#a1a1aa',
};

interface AnomalyByDay {
  date: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

interface AnomaliesBySeverityChartProps {
  data?: { severity: string; detected_at: string }[];
}

export function AnomaliesBySeverityChart({ data = [] }: AnomaliesBySeverityChartProps) {
  const byDay: Record<string, AnomalyByDay> = {};
  data.forEach((a) => {
    const day = a.detected_at?.slice(0, 10);
    if (!day) return;
    if (!byDay[day]) byDay[day] = { date: day, critical: 0, high: 0, medium: 0, low: 0 };
    const sev = (a.severity || 'low').toLowerCase();
    if (sev === 'critical') byDay[day].critical++;
    else if (sev === 'high' || sev === 'warning') byDay[day].high++;
    else if (sev === 'medium') byDay[day].medium++;
    else byDay[day].low++;
  });
  const chartData = Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
            tickFormatter={(str) => str.slice(5)}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
            allowDecimals={false}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <div className="bg-white border border-zinc-200 p-3 rounded-xl shadow-lg">
                  <p className="text-zinc-500 text-[10px] uppercase font-bold tracking-widest mb-1">{label}</p>
                  {payload.map((p: any) => (
                    <p key={p.dataKey} className="text-xs">
                      <span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ backgroundColor: p.fill }} />
                      {p.dataKey}: {p.value}
                    </p>
                  ))}
                </div>
              );
            }}
          />
          <Bar dataKey="critical" stackId="a" fill={SEVERITY_COLORS.critical} radius={[0, 0, 0, 0]} />
          <Bar dataKey="high" stackId="a" fill={SEVERITY_COLORS.high} radius={[0, 0, 0, 0]} />
          <Bar dataKey="medium" stackId="a" fill={SEVERITY_COLORS.medium} radius={[0, 0, 0, 0]} />
          <Bar dataKey="low" stackId="a" fill={SEVERITY_COLORS.low} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <div className="flex justify-center gap-4 mt-2">
        {['critical', 'high', 'medium', 'low'].map((sev) => (
          <div key={sev} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: SEVERITY_COLORS[sev] }} />
            <span className="text-[10px] text-zinc-500 font-medium uppercase">{sev}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GPUClusterChart() {
  const data = [
    { name: 'GPU-1', value: 82 },
    { name: 'GPU-2', value: 68 },
    { name: 'GPU-3', value: 92 },
    { name: 'GPU-4', value: 45 },
    { name: 'GPU-5', value: 78 },
    { name: 'GPU-6', value: 54 },
    { name: 'GPU-7', value: 88 },
    { name: 'GPU-8', value: 62 },
  ];

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#a1a1aa', fontSize: 10, fontWeight: 600 }}
            tickFormatter={(val) => `${val}%`}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0,0,0,0.02)' }} />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} fill="#3f3f46" barSize={30} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
