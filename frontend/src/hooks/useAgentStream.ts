import { useState, useEffect, useRef, useCallback } from 'react';
import type { AgentEvent, AnomalyFinding, RecommendationFinding, ForecastFinding, ThinkingStep } from '../types';

const MAX_EVENTS = 50;
const MAX_THINKING = 30;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;

export function useAgentStream() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [thinkingSteps, setThinkingSteps] = useState<ThinkingStep[]>([]);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [toolSteps, setToolSteps] = useState<string[]>([]);
  const [findingsCount, setFindingsCount] = useState({ anomalies: 0, forecasts: 0, recommendations: 0 });
  const [recommendations, setRecommendations] = useState<RecommendationFinding[]>([]);
  const [forecasts, setForecasts] = useState<ForecastFinding[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isCycleActive, setIsCycleActive] = useState(false);
  const retryCount = useRef(0);
  const esRef = useRef<EventSource | null>(null);
  const eventIdCounter = useRef(0);
  const thinkingIdCounter = useRef(0);

  const addEvent = useCallback((evt: AgentEvent) => {
    const withId = { ...evt, id: String(++eventIdCounter.current) };
    setEvents((prev) => [withId, ...prev].slice(0, MAX_EVENTS));
  }, []);

  const addThinkingStep = useCallback((action: ThinkingStep['action'], content: string) => {
    const now = new Date();
    const step: ThinkingStep = {
      id: String(++thinkingIdCounter.current),
      action,
      content,
      time: now.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
    setThinkingSteps((prev) => [...prev, step].slice(-MAX_THINKING));
  }, []);

  useEffect(() => {
    let mounted = true;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      if (!mounted) return;

      const es = new EventSource('/stream/alerts');
      esRef.current = es;

      es.onopen = () => {
        if (!mounted) return;
        setIsConnected(true);
        retryCount.current = 0;
      };

      es.onmessage = (e) => {
        if (!mounted) return;

        try {
          const parsed: AgentEvent = JSON.parse(e.data);

          switch (parsed.type) {
            case 'heartbeat':
              return;

            case 'thinking': {
              const action = parsed.action || 'investigating';
              const content = parsed.content || '';
              setIsCycleActive(true);
              addThinkingStep(action, content);

              // Also update activeStep + toolSteps for the pipeline bar
              setActiveStep(content);
              if (content) {
                setToolSteps((prev) => [...prev, content].slice(-8));
              }
              break;
            }

            // Backward compat: handle old 'status' events the same way
            case 'status':
              setIsCycleActive(true);
              setActiveStep(parsed.content || null);
              if (parsed.content) {
                addThinkingStep('investigating', parsed.content);
                setToolSteps((prev) => [...prev, parsed.content!].slice(-8));
              }
              break;

            case 'anomaly':
              addEvent(parsed);
              setFindingsCount((prev) => ({ ...prev, anomalies: prev.anomalies + 1 }));
              break;

            case 'forecast':
              if (parsed.data) {
                setForecasts((prev) => [parsed.data as ForecastFinding, ...prev].slice(0, 20));
              }
              addEvent(parsed);
              setFindingsCount((prev) => ({ ...prev, forecasts: prev.forecasts + 1 }));
              break;

            case 'recommendation':
              if (parsed.data) {
                setRecommendations((prev) => [parsed.data as RecommendationFinding, ...prev].slice(0, 20));
              }
              addEvent(parsed);
              setFindingsCount((prev) => ({ ...prev, recommendations: prev.recommendations + 1 }));
              break;

            case 'pr':
              addEvent(parsed);
              break;

            case 'finding_enriched':
              // Update existing anomaly event with enriched data (root_cause + action_plan)
              if (parsed.data) {
                const enrichedData = parsed.data as AnomalyFinding;
                setEvents((prev) =>
                  prev.map((evt) => {
                    if (
                      evt.type === 'anomaly' &&
                      evt.data &&
                      (evt.data as AnomalyFinding).title === enrichedData.title
                    ) {
                      return { ...evt, data: enrichedData };
                    }
                    return evt;
                  })
                );
              }
              break;

            case 'cycle_complete':
              setActiveStep(null);
              setToolSteps([]);
              setIsCycleActive(false);
              setFindingsCount({ anomalies: 0, forecasts: 0, recommendations: 0 });
              break;

            case 'error':
              addEvent(parsed);
              addThinkingStep('found', `Error: ${parsed.content || 'unknown'}`);
              break;

            default:
              break;
          }
        } catch {
          // ignore unparseable messages
        }
      };

      es.onerror = () => {
        if (!mounted) return;
        es.close();
        setIsConnected(false);
        setIsCycleActive(false);

        const delay = Math.min(
          RECONNECT_BASE_MS * Math.pow(2, retryCount.current),
          RECONNECT_MAX_MS,
        );
        retryCount.current++;
        reconnectTimer = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      mounted = false;
      clearTimeout(reconnectTimer);
      esRef.current?.close();
    };
  }, [addEvent, addThinkingStep]);

  return { events, thinkingSteps, activeStep, toolSteps, findingsCount, recommendations, forecasts, isConnected, isCycleActive };
}
