import { useState, useEffect, useRef, useCallback } from 'react';
import type { AgentEvent, RecommendationFinding, ForecastFinding } from '../types';

const MAX_EVENTS = 50;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;

export function useAgentStream() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [toolSteps, setToolSteps] = useState<string[]>([]);
  const [findingsCount, setFindingsCount] = useState({ anomalies: 0, forecasts: 0, recommendations: 0 });
  const [recommendations, setRecommendations] = useState<RecommendationFinding[]>([]);
  const [forecasts, setForecasts] = useState<ForecastFinding[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const retryCount = useRef(0);
  const esRef = useRef<EventSource | null>(null);
  const eventIdCounter = useRef(0);

  const addEvent = useCallback((evt: AgentEvent) => {
    const withId = { ...evt, id: String(++eventIdCounter.current) };
    setEvents((prev) => [withId, ...prev].slice(0, MAX_EVENTS));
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
              return; // no-op

            case 'status':
              setActiveStep(parsed.content || null);
              // Track tool call steps (keep last 8 for display)
              if (parsed.content) {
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

            case 'cycle_complete':
              setActiveStep(null);
              setToolSteps([]);
              setFindingsCount({ anomalies: 0, forecasts: 0, recommendations: 0 });
              break;

            case 'error':
              addEvent(parsed);
              break;

            default:
              break; // ignore unknown types
          }
        } catch {
          // ignore unparseable messages
        }
      };

      es.onerror = () => {
        if (!mounted) return;
        es.close();
        setIsConnected(false);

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
  }, [addEvent]);

  return { events, activeStep, toolSteps, findingsCount, recommendations, forecasts, isConnected };
}
