import React, { useState, useEffect, useRef } from 'react';
import { 
  ShieldCheck, 
  Clock, 
  Database, 
  Cpu, 
  Globe, 
  Zap, 
  Search, 
  FileJson, 
  BarChart3, 
  Lightbulb,
  Loader2
} from 'lucide-react';
import { cn } from '../lib/utils';

interface LogEntry {
  id: string;
  timestamp: string;
  service: string;
  region: string;
  cost: string;
  severity: 'critical' | 'warning' | 'info';
  type: string;
}

const AGENT_STEPS = [
  { id: 'extract', label: 'Extracting Data', icon: Search, color: 'text-blue-400' },
  { id: 'structure', label: 'Structuring Data', icon: FileJson, color: 'text-purple-400' },
  { id: 'analyze', label: 'Analyzing Patterns', icon: BarChart3, color: 'text-amber-400' },
  { id: 'recommend', label: 'Generating Insights', icon: Lightbulb, color: 'text-emerald-400' },
];

const MOCK_SERVICES = ['S3 Transfer', 'Lambda Function', 'RDS Instance', 'EC2 Compute', 'CloudFront', 'DynamoDB'];
const MOCK_REGIONS = ['us-east-1', 'eu-central-1', 'ap-southeast-2', 'us-west-2', 'sa-east-1'];

export function AIMonitorPanel() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeStep, setActiveStep] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Simulate sub-agent steps
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % AGENT_STEPS.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Simulate real-time log scrolling
  useEffect(() => {
    const interval = setInterval(() => {
      const newEntry: LogEntry = {
        id: Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        service: MOCK_SERVICES[Math.floor(Math.random() * MOCK_SERVICES.length)],
        region: MOCK_REGIONS[Math.floor(Math.random() * MOCK_REGIONS.length)],
        cost: `+$${(Math.random() * 50).toFixed(2)}`,
        severity: Math.random() > 0.8 ? 'critical' : Math.random() > 0.5 ? 'warning' : 'info',
        type: 'Anomaly Detected'
      };
      setLogs((prev) => [newEntry, ...prev].slice(0, 50));
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Sub-Agent Status Bar */}
      <div className="glass-card rounded-xl p-4 border-indigo-500/20 bg-indigo-500/5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Sub-Agent Pipeline</span>
          </div>
          <span className="text-[9px] font-bold text-indigo-400/60 uppercase tracking-tighter">Active Session</span>
        </div>
        <div className="flex items-center justify-between px-2">
          {AGENT_STEPS.map((step, idx) => (
            <div key={step.id} className="flex flex-col items-center gap-2 relative">
              <div className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-500 border",
                activeStep === idx 
                  ? cn("bg-white/10 border-white/20 scale-110 shadow-[0_0_15px_rgba(255,255,255,0.1)]", step.color) 
                  : "bg-white/[0.02] border-white/[0.05] text-zinc-600"
              )}>
                <step.icon className="w-4 h-4" />
              </div>
              <span className={cn(
                "text-[8px] font-bold uppercase tracking-tight transition-opacity duration-500",
                activeStep === idx ? "opacity-100" : "opacity-30"
              )}>
                {step.label}
              </span>
              {idx < AGENT_STEPS.length - 1 && (
                <div className="absolute left-[120%] top-4 w-8 h-[1px] bg-white/5" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Real-time Monitor Feed */}
      <div className="flex-1 glass-card rounded-2xl p-6 flex flex-col overflow-hidden relative">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            AI Live Surveillance
          </h3>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
            <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Live Feed</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2">
          {logs.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-zinc-600 space-y-2">
              <Loader2 className="w-6 h-6 animate-spin opacity-20" />
              <p className="text-[10px] font-bold uppercase tracking-widest">Initializing Feed...</p>
            </div>
          )}
          {logs.map((log) => (
            <div 
              key={log.id} 
              className="flex items-center justify-between p-3 bg-white/[0.02] rounded-xl border border-white/[0.05] hover:bg-white/[0.04] transition-all group animate-in fade-in slide-in-from-top-2 duration-500"
            >
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  log.severity === 'critical' ? "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]" :
                  log.severity === 'warning' ? "bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.4)]" : "bg-blue-500"
                )} />
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-zinc-200 group-hover:text-white transition-colors">{log.service}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-zinc-500 font-bold uppercase tracking-tighter">{log.type}</span>
                  </div>
                  <span className="text-[10px] text-zinc-600 uppercase tracking-widest font-medium">{log.region}</span>
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className={cn(
                  "text-xs font-bold tracking-tight",
                  log.severity === 'critical' ? "text-red-400" : 
                  log.severity === 'warning' ? "text-amber-400" : "text-blue-400"
                )}>{log.cost}</span>
                <div className="flex items-center gap-1 text-[9px] text-zinc-700 font-bold">
                  <Clock className="w-2.5 h-2.5" />
                  {log.timestamp}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Fade Gradient */}
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-[#0A0A0A] to-transparent pointer-events-none" />
      </div>
    </div>
  );
}
