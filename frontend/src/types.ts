export interface CostData {
  date: string;
  amount: number;
  service: string;
  cloud: 'AWS' | 'Azure' | 'GCP';
}

export interface ServiceSpend {
  name: string;
  value: number;
  color: string;
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  impact: 'High' | 'Medium' | 'Low';
  savings: number;
  service: string;
}

export interface Anomaly {
  id: string;
  date: string;
  service: string;
  region: string;
  expected: number;
  actual: number;
  severity: 'Critical' | 'Warning' | 'Info';
}

export interface DailySpend {
  date: string;
  amount: number;
}

export interface MetricDataPoint {
  time: string;
  value: number;
}

export interface MetricSummary {
  metric_name: string;
  namespace: string;
  current: number;
  peak: number;
  avg: number;
  min: number;
  data: MetricDataPoint[];
}

export interface DashboardSummary {
  daily_spend: DailySpend[];
  service_spend: { name: string; value: number }[];
  recommendations: Recommendation[];
  anomalies: ApiAnomaly[];
}

export interface ApiAnomaly {
  id: number;
  title: string;
  description: string;
  anomaly_type: string;
  severity: string;
  status: string;
  resource_id: string;
  expected_value: number;
  actual_value: number;
  detected_at: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  service: string;
  region: string;
  cost: string;
  severity: 'critical' | 'warning' | 'info';
  type: string;
}

export interface ApiLogEvent {
  id: number;
  message: string;
  severity: string;
  resource_id: string;
  event_timestamp: string;
  log_group: string;
}

export interface LogsRecentResponse {
  logs: ApiLogEvent[];
  anomalies: ApiAnomaly[];
  server_time: string;
}

// --- Agent SSE Event Types ---

export interface RootCauseData {
  summary: string;
  evidence: { type: string; description: string; details: string }[];
  timeline: { timestamp: string; event: string }[];
}

export interface ActionPlanData {
  title: string;
  risk: string;
  estimated_saving_usd: number;
  steps: { title: string; description: string }[];
}

export interface AnomalyFinding {
  title: string;
  severity: string;
  resource_id: string;
  description: string;
  deviation_pct?: number;
  root_cause?: RootCauseData;
  action_plan?: ActionPlanData;
}

export interface ForecastFinding {
  service: string;
  trend: string;
  trend_pct: number;
  predicted_total_usd: number;
}

export interface RecommendationFinding {
  title: string;
  priority: string;
  savings_usd: number;
  action: string;
  reason?: string;
  root_cause?: RootCauseData;
  action_plan?: ActionPlanData;
}

export interface PrFinding {
  pr_number?: number;
  pr_url?: string;
  branch?: string;
  title?: string;
}

export interface AgentEvent {
  type: 'status' | 'thinking' | 'anomaly' | 'forecast' | 'recommendation' | 'pr' | 'cycle_complete' | 'error' | 'heartbeat' | 'finding_enriched';
  content?: string;
  action?: 'start' | 'investigating' | 'found' | 'insight' | 'pr_created';
  data?: AnomalyFinding | ForecastFinding | RecommendationFinding | PrFinding;
  timestamp?: number;
  id?: string; // client-generated for React keys
}

export interface ThinkingStep {
  id: string;
  action: 'start' | 'investigating' | 'found' | 'insight' | 'pr_created';
  content: string;
  time: string;
}

export interface ChatStepEvent {
  type: 'step' | 'answer';
  content: string;
}
