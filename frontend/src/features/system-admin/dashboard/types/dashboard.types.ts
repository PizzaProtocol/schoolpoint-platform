export type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface KPIData {
  label: string;
  value: string;
  hint: string;
  icon: string;
  trend?: 'up' | 'down' | 'neutral';
}

export interface HealthItem {
  label: string;
  status: HealthStatus;
  icon: string;
  description?: string;
}

export interface CriticalEvent {
  id: string;
  timestamp: string;
  severity: Severity;
  component: string;
  description: string;
}

export interface SupportItem {
  label: string;
  count: number;
  icon: string;
  color: string;
}

export interface ActivityPoint {
  date: string;
  value: number;
}

export interface ActivityMetric {
  id: string;
  label: string;
  data: ActivityPoint[];
}

export interface AdminAction {
  id: string;
  adminName: string;
  action: string;
  target?: string;
  timestamp: string;
}

export interface DashboardData {
  kpi: KPIData[];
  health: HealthItem[];
  events: CriticalEvent[];
  support: SupportItem[];
  activity: ActivityMetric[];
  actions: AdminAction[];
}
