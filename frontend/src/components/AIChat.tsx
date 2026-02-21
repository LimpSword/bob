import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, Loader2, Zap, MessageSquare } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import { cn } from '../lib/utils';
import { recommendations } from '../data/mockData';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export function AIChat() {
  const [messages, setMessages] = useState<Message[]>([
    { 
      role: 'assistant', 
      content: "Hello! I'm Bob, your AI assistant. I've analyzed your multi-cloud infrastructure and found several optimization opportunities. How can I help you save costs today?" 
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const chat = ai.chats.create({
        model: "gemini-3-flash-preview",
        config: {
          systemInstruction: `You are Bob, an expert cloud cost optimization assistant. 
          You have access to the following current recommendations for the user:
          ${JSON.stringify(recommendations)}
          
          Your goal is to help users understand their cloud spend, explain recommendations, and provide actionable advice for AWS, Azure, and GCP.
          Keep responses concise, professional, and data-driven. Use markdown for formatting.`,
        },
      });

      const response = await chat.sendMessage({ message: userMessage });
      const aiContent = response.text || "I'm sorry, I couldn't process that request.";
      
      setMessages(prev => [...prev, { role: 'assistant', content: aiContent }]);
    } catch (error) {
      console.error('Gemini Error:', error);
      setMessages(prev => [...prev, { role: 'assistant', content: "I encountered an error connecting to my brain. Please try again in a moment." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full glass-card rounded-2xl overflow-hidden border-indigo-500/20 shadow-[0_0_40px_rgba(99,102,241,0.1)]">
      {/* Chat Header */}
      <div className="p-4 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Bob Assistant
              <Sparkles className="w-3 h-3 text-indigo-400 animate-pulse" />
            </h3>
            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1">
              <div className="w-1 h-1 bg-emerald-400 rounded-full animate-pulse" />
              Online & Analyzing
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="p-2 hover:bg-white/5 rounded-lg transition-colors text-zinc-500">
            <MessageSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-gradient-to-b from-transparent to-indigo-500/[0.02]"
      >
        {messages.map((msg, i) => (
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
                ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" 
                : "bg-zinc-800 border-white/10 text-zinc-400"
            )}>
              {msg.role === 'assistant' ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>
            <div className={cn(
              "p-4 rounded-2xl text-sm leading-relaxed",
              msg.role === 'assistant' 
                ? "bg-white/[0.03] border border-white/[0.05] text-zinc-300" 
                : "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20"
            )}>
              <div className="markdown-body prose prose-invert prose-sm max-w-none">
                <ReactMarkdown>
                  {msg.content}
                </ReactMarkdown>
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex gap-4 max-w-[85%]">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.05] flex items-center gap-2">
              <span className="text-xs text-zinc-500 font-medium italic">AI is thinking...</span>
            </div>
          </div>
        )}

        {/* Quick Suggestions */}
        {messages.length === 1 && (
          <div className="pt-4 space-y-3">
            <p className="text-[10px] text-zinc-600 font-bold uppercase tracking-[0.2em] mb-2">Suggested Actions</p>
            <div className="grid grid-cols-1 gap-2">
              {recommendations.slice(0, 2).map((rec) => (
                <button 
                  key={rec.id}
                  onClick={() => setInput(`Tell me more about the ${rec.title} recommendation.`)}
                  className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:bg-white/[0.05] hover:border-indigo-500/30 transition-all text-left group"
                >
                  <div className="p-2 bg-indigo-500/10 rounded-lg group-hover:bg-indigo-500/20 transition-colors">
                    <Zap className="w-3.5 h-3.5 text-indigo-400" />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-bold text-zinc-300 group-hover:text-indigo-400 transition-colors">{rec.title}</p>
                    <p className="text-[10px] text-zinc-500">Save ${rec.savings}/mo</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white/[0.02] border-t border-white/[0.08]">
        <div className="relative flex items-center gap-2">
          <input 
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ask AI about your cloud costs..."
            className="flex-1 bg-white/[0.05] border border-white/[0.1] rounded-xl py-3 px-4 text-sm focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-zinc-600 pr-12"
          />
          <button 
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className={cn(
              "absolute right-1.5 p-2 rounded-lg transition-all",
              input.trim() && !isLoading 
                ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 hover:bg-indigo-600" 
                : "text-zinc-600 cursor-not-allowed"
            )}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="mt-2 text-[9px] text-center text-zinc-600 font-medium">
          Powered by Bob AI Engine • Data updated 5m ago
        </p>
      </div>
    </div>
  );
}
