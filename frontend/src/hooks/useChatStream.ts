import { useState, useCallback, useRef } from 'react';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  chartData?: unknown; // Plotly JSON when content starts with %%CHART%%
}

const CHART_PREFIX = '%%CHART%%';

// Persistent session ID for conversation memory
const SESSION_ID = crypto.randomUUID();

export function useChatStream() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        "Hello! I'm Bob, your AI cloud-cost assistant. I can analyze your infrastructure, detect anomalies, forecast spend, and generate charts. How can I help?",
    },
  ]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming) return;

    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setIsStreaming(true);
    setCurrentStep(null);

    const controller = new AbortController();
    abortRef.current = controller;

    let assistantContent = '';
    let chartData: unknown = undefined;

    try {
      const res = await fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, session_id: SESSION_ID }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Chat request failed: ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();

          if (payload === '[DONE]') continue;

          try {
            const evt = JSON.parse(payload);

            if (evt.type === 'step') {
              setCurrentStep(evt.content);
            } else if (evt.type === 'answer') {
              const text = evt.content || '';
              if (text.startsWith(CHART_PREFIX)) {
                try {
                  chartData = JSON.parse(text.slice(CHART_PREFIX.length));
                } catch {
                  assistantContent += text;
                }
              } else {
                assistantContent += text;
              }
            }
          } catch {
            // ignore unparseable lines
          }
        }
      }

      const msg: ChatMessage = { role: 'assistant', content: assistantContent || 'No response received.' };
      if (chartData) msg.chartData = chartData;
      setMessages((prev) => [...prev, msg]);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'I encountered an error connecting to the agent. Please try again.' },
      ]);
    } finally {
      setIsStreaming(false);
      setCurrentStep(null);
      abortRef.current = null;
    }
  }, [isStreaming]);

  const cancelStream = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { messages, sendMessage, isStreaming, currentStep, cancelStream };
}
