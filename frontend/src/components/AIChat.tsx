import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, Loader2, Zap, MessageSquare } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { cn } from '../lib/utils';
import { useChatStream } from '../hooks/useChatStream';
import type { ChatMessage } from '../hooks/useChatStream';
import { fetchDashboardSummary } from '../api';
import type { Recommendation } from '../types';

let Plot: React.ComponentType<any> | null = null;
try {
  // Dynamically import Plotly only if available
  Plot = require('react-plotly.js').default;
} catch {
  // react-plotly.js not installed — chart rendering disabled
}

function PlotlyChart({ chartData }: { chartData: unknown }) {
  if (!Plot || !chartData || typeof chartData !== 'object') return null;

  const { data, layout } = chartData as { data?: unknown[]; layout?: Record<string, unknown> };
  if (!data) return null;

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50">
      <Plot
        data={data}
        layout={{
          ...layout,
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          font: { color: '#52525b', size: 11 },
          margin: { t: 30, r: 20, b: 40, l: 50 },
          autosize: true,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%', height: 280 }}
      />
    </div>
  );
}

export function AIChat() {
  const { messages, sendMessage, isStreaming, currentStep, cancelStream } = useChatStream();
  const [input, setInput] = useState('');
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchDashboardSummary()
      .then((summary) => setRecommendations(summary.recommendations))
      .catch((err) => console.error('Failed to fetch recommendations for chat:', err));
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, currentStep]);

  const handleSend = () => {
    if (!input.trim() || isStreaming) return;
    const text = input.trim();
    setInput('');
    sendMessage(text);
  };

  return (
    <div className="flex flex-col h-full glass-card rounded-2xl overflow-hidden">
      {/* Chat Header */}
      <div className="p-4 border-b border-zinc-200 bg-zinc-900 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Bob Assistant
              <Sparkles className="w-3 h-3 text-zinc-400 animate-pulse" />
            </h3>
            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1">
              <div className="w-1 h-1 bg-emerald-400 rounded-full animate-pulse" />
              Online & Analyzing
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="p-2 hover:bg-white/10 rounded-lg transition-colors text-zinc-400">
            <MessageSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar"
      >
        {messages.map((msg: ChatMessage, i: number) => (
          <div
            key={i}
            className={cn(
              "flex gap-4 max-w-[85%]",
              msg.role === 'user' ? "ml-auto flex-row-reverse" : ""
            )}
          >
            <div className={cn(
              "w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center border",
              msg.role === 'assistant'
                ? "bg-violet-50 border-violet-200 text-violet-600"
                : "bg-zinc-100 border-zinc-200 text-zinc-600"
            )}>
              {msg.role === 'assistant' ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>
            <div className={cn(
              "p-4 rounded-2xl text-sm leading-relaxed",
              msg.role === 'assistant'
                ? "bg-zinc-50 border border-zinc-200 text-zinc-700"
                : "bg-zinc-900 text-white shadow-sm"
            )}>
              <div className="markdown-body prose prose-sm max-w-none prose-zinc">
                <ReactMarkdown>{msg.content}</ReactMarkdown>
              </div>
              {msg.chartData && <PlotlyChart chartData={msg.chartData} />}
            </div>
          </div>
        ))}

        {/* Streaming indicator */}
        {isStreaming && (
          <div className="flex gap-4 max-w-[85%]">
            <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-200 text-violet-600 flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col gap-1.5">
              <span className="text-xs text-zinc-500 font-medium italic">
                {currentStep || 'Agent is thinking...'}
              </span>
              {currentStep && (
                <div className="flex items-center gap-1.5">
                  <div className="w-1 h-1 bg-zinc-900 rounded-full animate-pulse" />
                  <div className="w-1 h-1 bg-zinc-900 rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
                  <div className="w-1 h-1 bg-zinc-900 rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Quick Suggestions */}
        {messages.length === 1 && recommendations.length > 0 && (
          <div className="pt-4 space-y-3">
            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.2em] mb-2">Suggested Actions</p>
            <div className="grid grid-cols-1 gap-2">
              {recommendations.slice(0, 2).map((rec) => (
                <button
                  key={rec.id}
                  onClick={() => setInput(`Tell me more about the ${rec.title} recommendation.`)}
                  className="flex items-center gap-3 p-3 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 hover:border-zinc-300 transition-all text-left group"
                >
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg group-hover:bg-amber-100 transition-colors">
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-bold text-zinc-800 group-hover:text-zinc-900 transition-colors">{rec.title}</p>
                    <p className="text-[10px] text-zinc-500">Save ${rec.savings}/mo</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 bg-zinc-50 border-t border-zinc-200">
        <div className="relative flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask AI about your cloud costs..."
            className="flex-1 bg-white border border-zinc-200 rounded-xl py-3 px-4 text-sm text-zinc-800 focus:outline-none focus:border-zinc-400 transition-all placeholder:text-zinc-400 pr-12"
          />
          <button
            onClick={isStreaming ? cancelStream : handleSend}
            disabled={!isStreaming && (!input.trim())}
            className={cn(
              "absolute right-1.5 p-2 rounded-lg transition-all",
              isStreaming
                ? "bg-red-500 text-white shadow-lg shadow-red-500/20 hover:bg-red-600"
                : input.trim()
                  ? "bg-zinc-900 text-white hover:bg-zinc-800"
                  : "text-zinc-400 cursor-not-allowed"
            )}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 text-[9px] text-center text-zinc-400 font-medium">
          Powered by Bob AI Engine
        </p>
      </div>
    </div>
  );
}
