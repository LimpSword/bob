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
