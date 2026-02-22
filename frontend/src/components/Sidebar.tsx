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
    <div className="w-64 h-screen bg-white text-zinc-700 flex flex-col border-r border-zinc-200 relative z-20">
      <div className="p-6 flex items-center gap-3">
        <div className="w-8 h-8 bg-zinc-900 rounded-lg flex items-center justify-center">
          <Zap className="w-5 h-5 text-white fill-white" />
        </div>
        <span className="font-bold text-xl tracking-tight text-zinc-900">Bob</span>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-2">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group relative overflow-hidden",
              activeTab === item.id 
                ? "bg-zinc-100 text-zinc-900 border border-zinc-200" 
                : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
            )}
          >
            <item.icon className={cn(
              "w-5 h-5 transition-colors",
              activeTab === item.id ? "text-zinc-900" : "text-zinc-400 group-hover:text-zinc-600"
            )} />
            <span className="font-bold text-sm tracking-wide">{item.label}</span>
            {activeTab === item.id && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full bg-zinc-900" />
            )}
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-zinc-200 space-y-4">
        <div className="flex items-center gap-3 px-3 py-2 bg-zinc-50 rounded-xl border border-zinc-200">
          <div className="w-8 h-8 rounded-full bg-zinc-200 flex items-center justify-center border border-zinc-300 overflow-hidden">
            <img src="https://picsum.photos/seed/user/64/64" alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-zinc-900">Admin User</span>
            <span className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Enterprise Plan</span>
          </div>
        </div>

      </div>
    </div>
  );
}
