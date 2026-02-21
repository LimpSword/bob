import { CostData, ServiceSpend, Recommendation, Anomaly } from '../types';

export const dailySpend: { date: string; amount: number }[] = [
  { date: '2024-02-01', amount: 1240 },
  { date: '2024-02-02', amount: 1320 },
  { date: '2024-02-03', amount: 1280 },
  { date: '2024-02-04', amount: 1450 },
  { date: '2024-02-05', amount: 1680 },
  { date: '2024-02-06', amount: 1590 },
  { date: '2024-02-07', amount: 1720 },
  { date: '2024-02-08', amount: 1850 },
  { date: '2024-02-09', amount: 1920 },
  { date: '2024-02-10', amount: 1880 },
  { date: '2024-02-11', amount: 1950 },
  { date: '2024-02-12', amount: 2100 },
  { date: '2024-02-13', amount: 2250 },
  { date: '2024-02-14', amount: 2180 },
];

export const serviceSpend: ServiceSpend[] = [
  { name: 'EC2 / Compute', value: 4500, color: '#6366f1' },
  { name: 'RDS / Database', value: 2800, color: '#8b5cf6' },
  { name: 'S3 / Storage', value: 1200, color: '#ec4899' },
  { name: 'Lambda / Serverless', value: 800, color: '#f43f5e' },
  { name: 'CloudFront / CDN', value: 600, color: '#f59e0b' },
];

export const cloudDistribution: ServiceSpend[] = [
  { name: 'AWS', value: 6500, color: '#FF9900' },
  { name: 'Azure', value: 2400, color: '#0089D6' },
  { name: 'GCP', value: 1100, color: '#4285F4' },
];

export const recommendations: Recommendation[] = [
  {
    id: '1',
    title: 'Rightsizing: EC2 Instances',
    description: '3 instances in us-east-1 are underutilized (< 5% CPU). Downgrade from t3.large to t3.medium.',
    impact: 'High',
    savings: 450,
    service: 'EC2',
  },
  {
    id: '2',
    title: 'Idle RDS Instances',
    description: 'Database "staging-db-01" has had no connections for 14 days. Consider snapshotting and deleting.',
    impact: 'Medium',
    savings: 120,
    service: 'RDS',
  },
  {
    id: '3',
    title: 'Unused EBS Volumes',
    description: '12 unattached EBS volumes found across 4 regions. Delete to stop storage costs.',
    impact: 'Low',
    savings: 45,
    service: 'EBS',
  },
];

export const anomalies: Anomaly[] = [
  {
    id: 'a1',
    date: '2024-02-14 08:45',
    service: 'S3 Data Transfer',
    region: 'us-west-2',
    expected: 12.50,
    actual: 145.20,
    severity: 'Critical',
  },
  {
    id: 'a2',
    date: '2024-02-13 14:20',
    service: 'Lambda Invocations',
    region: 'eu-central-1',
    expected: 5.00,
    actual: 28.50,
    severity: 'Warning',
  },
];
