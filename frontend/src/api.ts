import type { DashboardSummary, MetricSummary, LogsRecentResponse } from './types';

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error: ${res.status} ${res.statusText}`);
  return res.json();
}

export function fetchDashboardSummary(days = 7): Promise<DashboardSummary> {
  return fetchJson(`/api/dashboard_summary?days=${days}`);
}

export function fetchMetricsSummary(days = 1): Promise<MetricSummary[]> {
  return fetchJson(`/api/metrics_summary?days=${days}`);
}

export function fetchLogsRecent(since?: string): Promise<LogsRecentResponse> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : '';
  return fetchJson(`/api/logs/recent${qs}`);
}

export function fetchAnomalies(params?: { status?: string; severity?: string }) {
  const qs = new URLSearchParams(params as Record<string, string>).toString();
  return fetchJson(`/api/anomalies${qs ? `?${qs}` : ''}`);
}

export function fetchCosts(days = 7) {
  return fetchJson(`/api/costs?days=${days}`);
}

export function fetchMetrics(params?: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return fetchJson(`/api/metrics${qs ? `?${qs}` : ''}`);
}

export function fetchLogs(params?: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return fetchJson(`/api/logs${qs ? `?${qs}` : ''}`);
}

export function fetchCommits(params?: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return fetchJson(`/api/commits${qs ? `?${qs}` : ''}`);
}

export function fetchResourceTags(params?: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return fetchJson(`/api/resource_tags${qs ? `?${qs}` : ''}`);
}

export function fetchFilters(): Promise<{ teams: string[]; services: string[] }> {
  return fetchJson('/api/filters');
}

export interface LambdaMetricPoint {
  time: string;
  value: number;
}

export interface LambdaMetricSummary {
  metric_name: string;
  stat: string;
  current: number;
  peak: number;
  avg: number;
  min: number;
  data: LambdaMetricPoint[];
}

export function fetchLambdaMetrics(days = 1): Promise<LambdaMetricSummary[]> {
  return fetchJson(`/api/lambda_metrics?days=${days}`);
}
