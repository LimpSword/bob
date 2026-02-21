import React from 'react';
import { 
  LayoutDashboard, 
  BarChart3, 
  Zap, 
  AlertTriangle, 
  Settings, 
  Cloud, 
  PieChart,
  ChevronRight,
  LogOut,
  User
} from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const menuItems = [
  { id: 'problems', label: 'Investigation', icon: AlertTriangle },
  { id: 'solutions', label: 'Dashboard', icon: Zap },
];

export function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  return (
    <div className="w-64 h-screen bg-white/[0.02] backdrop-blur-2xl text-white flex flex-col border-r border-white/[0.08] relative z-20">
      <div className="p-6 flex items-center gap-3">
        <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <Zap className="w-5 h-5 text-white fill-white" />
        </div>
        <span className="font-bold text-xl tracking-tight bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">Bob</span>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-2">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group relative overflow-hidden",
              activeTab === item.id 
                ? "bg-gradient-to-r from-indigo-500/20 to-purple-500/20 text-white border border-white/10 shadow-[0_0_20px_rgba(99,102,241,0.15)]" 
                : "text-zinc-500 hover:text-zinc-200 hover:bg-white/5"
            )}
          >
            {activeTab === item.id && (
              <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-transparent pointer-events-none" />
            )}
            <item.icon className={cn(
              "w-5 h-5 transition-colors",
              activeTab === item.id ? "text-indigo-400" : "text-zinc-500 group-hover:text-zinc-400"
            )} />
            <span className="font-bold text-sm tracking-wide">{item.label}</span>
            {activeTab === item.id && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" />
            )}
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-white/[0.08] space-y-4">
        <div className="flex items-center gap-3 px-3 py-2 bg-white/[0.03] rounded-xl border border-white/[0.05]">
          <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center border border-white/10 overflow-hidden">
            <img src="https://picsum.photos/seed/user/64/64" alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-white">Admin User</span>
            <span className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Enterprise Plan</span>
          </div>
        </div>
        <button className="w-full flex items-center gap-3 px-3 py-2 text-zinc-500 hover:text-red-400 transition-colors text-sm font-bold">
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
