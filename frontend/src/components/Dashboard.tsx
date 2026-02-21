import React, { useState } from 'react';
import { 
  Search, 
  Bell, 
  Calendar, 
  Plus,
  DollarSign,
  Zap,
  ChevronDown,
  Cpu,
  Activity,
  Server,
  TrendingDown,
  Database
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ResourceCard, ChangeCard } from './ResourceCards';
import { SpendTrendChart, ServiceBreakdownChart, CloudDistributionChart, GPUClusterChart } from './Charts';
import { Recommendations } from './Intelligence';
import { AIMonitorPanel } from './AIMonitorPanel';
import { AIChat } from './AIChat';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Filter, ChevronDown } from 'lucide-react';

// Mock data for resource charts (Granular hourly monitoring for "wiggly" look)
const generateWigglyData = (baseValue: number, variance: number) => {
  return Array.from({ length: 24 }, (_, i) => ({
    time: `${i}:00`,
    value: Math.max(10, Math.min(95, baseValue + (Math.random() - 0.5) * variance))
  }));
};

const cpuData = [
  { time: '0:00', value: 65 }, { time: '1:00', value: 52 }, { time: '2:00', value: 58 },
  { time: '3:00', value: 55 }, { time: '4:00', value: 68 }, { time: '5:00', value: 62 },
  { time: '6:00', value: 72 }, { time: '7:00', value: 65 }, { time: '8:00', value: 75 },
  { time: '9:00', value: 68 }, { time: '10:00', value: 70 }, { time: '11:00', value: 78 },
  { time: '12:00', value: 72 }, { time: '13:00', value: 75 }, { time: '14:00', value: 82 },
  { time: '15:00', value: 75 }, { time: '16:00', value: 78 }, { time: '17:00', value: 70 },
  { time: '18:00', value: 75 }, { time: '19:00', value: 82 }, { time: '20:00', value: 78 },
  { time: '21:00', value: 72 }, { time: '22:00', value: 75 }, { time: '23:00', value: 68 },
];

const memoryData = cpuData.map(d => ({ ...d, value: Math.min(98, d.value + 10 + (Math.random() - 0.5) * 10) }));
const gpuData = cpuData.map(d => ({ ...d, value: Math.max(5, d.value - 15 + (Math.random() - 0.5) * 15) }));
const serverData = cpuData.map(d => ({ ...d, value: Math.min(95, d.value + 2 + (Math.random() - 0.5) * 5) }));

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('problems');
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="flex h-screen bg-[#030303] text-zinc-300 font-sans overflow-hidden relative">
      {/* Background Lighting System */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[20%] -left-[10%] w-[60%] h-[60%] bg-cyan-glow/20 rounded-full blur-[120px] animate-float-cyan" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[60%] h-[60%] bg-purple-glow/20 rounded-full blur-[120px] animate-float-purple" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40%] h-[40%] bg-green-glow/10 rounded-full blur-[100px] animate-breathe" />
        <div className="absolute inset-0 noise-overlay" />
      </div>

      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
      
      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Header */}
        <header className="h-16 border-b border-white/[0.08] flex items-center justify-between px-8 bg-white/[0.02] backdrop-blur-xl z-20">
          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Live</span>
            </div>
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input 
                type="text" 
                placeholder="Search resources, costs, or anomalies..." 
                className="w-full bg-white/[0.05] border border-white/[0.1] rounded-lg py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-zinc-600"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <button className="p-2 text-zinc-500 hover:text-white transition-colors relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-[#0A0A0A]" />
            </button>
            <div className="h-8 w-px bg-white/10 mx-2" />
            <button className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-lg shadow-indigo-500/20">
              <Plus className="w-4 h-4" />
              New Report
            </button>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="max-w-7xl mx-auto"
            >
              {activeTab === 'problems' ? (
                <>
                  {/* Page Title & Filter Toggle */}
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
                        <Server className="w-6 h-6 text-indigo-400" />
                      </div>
                      <div>
                        <h1 className="text-2xl font-bold text-white tracking-tight">Investigation</h1>
                        <p className="text-zinc-500 text-xs font-medium">Real-time monitoring across all resources</p>
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => setShowFilters(!showFilters)}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all font-bold text-sm",
                        showFilters 
                          ? "bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/20" 
                          : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                      )}
                    >
                      <Filter className="w-4 h-4" />
                      Filters
                    </button>
                  </div>

                  {/* Filter Options Bar */}
                  <AnimatePresence>
                    {showFilters && (
                      <motion.div
                        initial={{ height: 0, opacity: 0, marginBottom: 0 }}
                        animate={{ height: 'auto', opacity: 1, marginBottom: 32 }}
                        exit={{ height: 0, opacity: 0, marginBottom: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="glass-card rounded-2xl p-6 border-white/[0.05] bg-white/[0.01]">
                          <div className="flex items-center gap-2 mb-4">
                            <Filter className="w-3.5 h-3.5 text-indigo-400" />
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Filter Options</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                            {[
                              { label: 'Team', options: 'All Teams' },
                              { label: 'Environment', options: 'All Environments' },
                              { label: 'Cloud Provider', options: 'All Providers' },
                              { label: 'Region', options: 'All Regions' },
                              { label: 'Service Type', options: 'All Services' },
                            ].map((filter, i) => (
                              <div key={i} className="space-y-2">
                                <label className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider ml-1">{filter.label}</label>
                                <div className="relative group">
                                  <select className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl py-2.5 px-4 text-xs text-zinc-300 appearance-none focus:outline-none focus:border-indigo-500/50 transition-all cursor-pointer group-hover:bg-white/[0.05]">
                                    <option>{filter.options}</option>
                                  </select>
                                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 pointer-events-none group-hover:text-zinc-400 transition-colors" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Resource Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
                    <ResourceCard 
                      title="CPU Usage" subtitle="Last 24 hours" value="62.4%" change="+5.2%" changeType="increase" icon={Cpu} color="#06b6d4"
                      data={cpuData} stats={[{label:'Peak', value:'75.0%'}, {label:'Avg', value:'61.1%'}, {label:'Min', value:'45.1%'}]}
                    />
                    <ResourceCard 
                      title="Memory Usage" subtitle="Last 24 hours" value="73.2%" change="+8.1%" changeType="increase" icon={Activity} color="#a855f7"
                      data={memoryData} stats={[{label:'Peak', value:'84.8%'}, {label:'Avg', value:'71.7%'}, {label:'Min', value:'60.8%'}]}
                    />
                    <ResourceCard 
                      title="GPU Usage" subtitle="Last 24 hours" value="48.7%" change="-3.4%" changeType="decrease" icon={Database} color="#3b82f6"
                      data={gpuData} stats={[{label:'Peak', value:'70.0%'}, {label:'Avg', value:'53.3%'}, {label:'Min', value:'31.8%'}]}
                    />
                    <ResourceCard 
                      title="Server Load" subtitle="Last 24 hours" value="64.1%" change="+2.8%" changeType="increase" icon={Server} color="#f97316"
                      data={serverData} stats={[{label:'Peak', value:'73.7%'}, {label:'Avg', value:'64.0%'}, {label:'Min', value:'55.6%'}]}
                    />
                  </div>

                  {/* Main Content Grid - 50/50 Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-[500px] mb-8">
                    {/* Left Column - AI Monitor */}
                    <div className="h-full overflow-hidden">
                      <AIMonitorPanel />
                    </div>

                    {/* Right Column - AI Assistant */}
                    <div className="h-full overflow-hidden">
                      <AIChat />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Solutions Tab */}
                  <div className="flex items-end justify-between mb-8">
                    <div>
                      <h1 className="text-3xl font-bold text-white tracking-tight mb-1 capitalize">Dashboard</h1>
                      <p className="text-zinc-500 text-sm">Actionable insights to optimize your cloud infrastructure.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6">
                      <div className="glass-card rounded-2xl p-8">
                        <h3 className="text-xl font-bold text-white mb-8 flex items-center gap-3">
                          <Zap className="w-6 h-6 text-indigo-400" />
                          Recommended Actions
                        </h3>
                        <Recommendations />
                      </div>
                    </div>
                    
                    <div className="space-y-6">
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold text-white mb-6 uppercase tracking-wider text-zinc-400">Cost by Service</h3>
                        <ServiceBreakdownChart />
                      </div>
                      <div className="glass-card rounded-2xl p-6">
                        <h3 className="text-sm font-bold text-white mb-6 uppercase tracking-wider text-zinc-400">Cloud Distribution</h3>
                        <CloudDistributionChart />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
